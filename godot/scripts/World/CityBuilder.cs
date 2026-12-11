using System;
using System.Collections.Generic;
using System.Linq;
using Godot;
using BananaLand.Characters;
using BananaLand.Core;

namespace BananaLand.World;

/// <summary>
/// Construit le vrai quartier de Mvog-Mbi (Yaoundé) à partir de <see cref="MapData"/> (OpenStreetMap + Copernicus DEM) :
/// - relief en tronçons de 60 m avec 3 niveaux de détail + HeightMapShape3D pour la collision,
/// - routes drapées sur le relief (goudron, latérite, béton), carrefours, vrais nids-de-poule (trous dans la collision),
///   dos-d'âne, planches à clous, trottoirs + bordures sur les axes principaux seulement,
/// - bâtiments extrudés depuis les empreintes OSM (murs crépis peints, toits en tôle ou dalles), fusionnés par zone,
/// - arbres OSM (MultiMesh), lieux du jeu recalés sur les vrais POI, piétons et taxis qui suivent le graphe routier.
/// </summary>
public partial class CityBuilder : Node3D
{
    [Export] public int Seed = 237;
    [Export] public int PedestrianCount = 24;
    [Export] public int TaxiCount = 6;
    [Export] public int OtherCarCount = 3;
    [Export] public int PotholeCount = 34;
    [Export] public int SpeedBumpCount = 12;
    [Export] public int NailBoardCount = 6;
    [Export] public float ActiveRadius = 420f;   // rayon autour du centre où l'on place la vie (clients, piétons, voitures)
    [Export] public NodePath PlayerPath;

    public static CityBuilder Instance { get; private set; }
    public MapData Map { get; private set; }

    /// <summary>Points d'arrivée des lieux (sur la chaussée, côté du lieu).</summary>
    public readonly Dictionary<string, Vector3> Landmarks = new();
    /// <summary>Nom affiché de chaque lieu (vrai nom OSM).</summary>
    public readonly Dictionary<string, string> LandmarkLabels = new();
    public readonly List<Vector3> Potholes = new();
    public readonly List<Vector3> SpeedBumps = new();
    /// <summary>Direction de la route (horizontale) au niveau de chaque dos-d'âne.</summary>
    public readonly List<Vector3> SpeedBumpDirs = new();
    /// <summary>Places où les clients attendent (bord de route / trottoir), avec la direction vers la chaussée.</summary>
    public readonly List<(Vector3 pos, Vector3 toRoad)> ClientSpots = new();
    public Transform3D StartTransform { get; private set; }
    public int TriangleCount { get; private set; }

    private Random _rng;
    private Random _characterRng;
    private Node3D _player;
    private ShaderMaterial _terrainMat, _wallMat, _roofMat;
    private readonly Dictionary<string, ShaderMaterial> _roadMats = new();
    private StandardMaterial3D _bump, _line, _wood, _white, _dark, _red;
    private PackedScene _taxi, _parasolA, _parasolB;
    private PackedScene[] _cars;
    private float[] _collisionHeights;

    private const float Chunk = 60f;        // tronçons de relief
    private const float Bin = 150f;         // regroupement des routes / bâtiments / arbres
    private const float CurbH = 0.15f;

    private sealed class Hole { public int Edge; public float S, Lat, Len, Wid; public Vector2 P, Dir; }
    private readonly List<Hole> _holes = new();
    private readonly Dictionary<int, List<Hole>> _holesByEdge = new();

    // bâtiments : boîtes englobantes pour les tests « est-ce dans un bâtiment ? »
    private readonly List<(Rect2 box, Vector2[] pts)> _bldIndex = new();

    private static readonly Color[] WallPalette =
    {
        new(0.93f, 0.87f, 0.72f), new(0.86f, 0.66f, 0.38f), new(0.95f, 0.88f, 0.56f), new(0.90f, 0.61f, 0.50f),
        new(0.62f, 0.76f, 0.83f), new(0.93f, 0.93f, 0.90f), new(0.74f, 0.40f, 0.26f), new(0.66f, 0.80f, 0.64f),
        new(0.88f, 0.67f, 0.71f), new(0.63f, 0.61f, 0.57f),
    };
    private static readonly (Color c, float rust)[] TinPalette =
    {
        (new Color(0.66f, 0.68f, 0.70f), 0.35f), (new Color(0.52f, 0.34f, 0.22f), 1f), (new Color(0.56f, 0.40f, 0.30f), 0.85f),
        (new Color(0.62f, 0.20f, 0.15f), 0.45f), (new Color(0.24f, 0.37f, 0.55f), 0.3f), (new Color(0.25f, 0.44f, 0.30f), 0.35f),
    };

    public override void _Ready()
    {
        Instance = this;
        _rng = new Random(Seed);
        _characterRng = Rng.Seeded(Seed);
        _player = PlayerPath != null && !PlayerPath.IsEmpty ? GetNodeOrNull<Node3D>(PlayerPath) : null;
        ulong t0 = Time.GetTicksMsec();
        Map = MapData.Load();
        LoadAssets();
        MakeMaterials();
        IndexBuildings();
        DensifyBuildings();
        PlanHazards();
        BuildTerrain();
        BuildRoads();
        BuildSidewalks();
        BuildBumps();
        BuildMarkings();
        BuildBuildings();
        BuildTrees();
        BuildLandmarks();
        BuildPoiSigns();
        BuildBorders();
        BuildNails();
        PlanClientSpots();
        PlanStart();
        BuildDressing();
        SpawnPedestrians();
        SpawnTraffic();
        GD.Print($"[carte] {Map.Name} : {Map.Edges.Count} routes ({Map.RoadKm:0.0} km), {Map.Buildings.Count} bâtiments, relief {Map.HMax - Map.HMin:0.0} m, " +
                 $"{TriangleCount} triangles générés, construit en {Time.GetTicksMsec() - t0} ms");
    }

    // ------------------------------------------------------------------ outils
    private float R(float a, float b) => a + (float)_rng.NextDouble() * (b - a);
    private int RI(int n) => _rng.Next(n);
    public float TerrainY(float x, float z) => Map.Height(x, z);
    private static Vector3 V3(Vector2 p, float y) => new(p.X, y, p.Y);
    private static Vector2 Right(Vector2 d) => new(-d.Y, d.X);   // droite du sens de parcours (x est, z sud)

    private static float RoadLift(MapData.RoadEdge e) => (e.Paved ? 0.045f : 0.03f) + e.Rank * 0.004f + (e.Index % 5) * 0.0012f;
    /// <summary>Hauteur de la surface de la route au point p.</summary>
    public float RoadY(MapData.RoadEdge e, Vector2 p) => Map.Height(p) + RoadLift(e);

    /// <summary>Position (sur la chaussée) et cap d'un point d'une route : lat &gt; 0 = à droite du sens de parcours.</summary>
    public (Vector3 pos, float yaw, Vector3 dir) RoadPose(int edge, float s, float lat, bool reverse = false)
    {
        var e = Map.Edges[edge];
        Vector2 d = e.SmoothDirAt(s, 2f);
        if (reverse) d = -d;
        Vector2 p = e.PointAt(s) + Right(d) * lat;
        return (V3(p, RoadY(e, p)), Mathf.Atan2(d.X, d.Y), new Vector3(d.X, 0, d.Y));
    }

    private void LoadAssets()
    {
        _taxi = GD.Load<PackedScene>("res://assets/models/vehicles/taxi.glb");
        _cars = new[] { "sedan", "van", "suv", "hatchback-sports" }.Select(n => GD.Load<PackedScene>($"res://assets/models/vehicles/{n}.glb")).Where(s => s != null).ToArray();
        _parasolA = GD.Load<PackedScene>("res://assets/models/props/detail-parasol-a.glb");
        _parasolB = GD.Load<PackedScene>("res://assets/models/props/detail-parasol-b.glb");
    }

    private static StandardMaterial3D Mat(Color c, float rough = 0.9f) => new() { AlbedoColor = c, Roughness = rough };

    private void MakeMaterials()
    {
        _terrainMat = MapShaders.Make(MapShaders.Terrain, ("cover", GD.Load<Texture2D>(Map.CoverPath)), ("map_size", Map.Size));
        ShaderMaterial RoadMat(Color a, Color b, float kind) => MapShaders.Make(MapShaders.Road, ("base", a), ("alt", b), ("kind", kind));
        _roadMats["asphalt"] = RoadMat(new Color(0.27f, 0.265f, 0.26f), new Color(0.19f, 0.185f, 0.18f), 0);
        _roadMats["laterite"] = RoadMat(new Color(0.69f, 0.38f, 0.21f), new Color(0.55f, 0.27f, 0.14f), 1);
        _roadMats["concrete"] = RoadMat(new Color(0.62f, 0.6f, 0.56f), new Color(0.5f, 0.48f, 0.45f), 2);
        _roadMats["sidewalk"] = RoadMat(new Color(0.66f, 0.62f, 0.56f), new Color(0.54f, 0.5f, 0.45f), 3);
        _roadMats["curb"] = RoadMat(new Color(0.85f, 0.85f, 0.82f), new Color(0.7f, 0.7f, 0.68f), 4);
        _wallMat = MapShaders.Make(MapShaders.Wall);
        _roofMat = MapShaders.Make(MapShaders.Roof);
        _bump = Mat(new Color(0.93f, 0.76f, 0.12f), 0.8f);
        _line = Mat(new Color(0.92f, 0.92f, 0.88f), 0.7f);
        _wood = Mat(new Color(0.45f, 0.28f, 0.15f));
        _white = Mat(new Color(0.95f, 0.95f, 0.93f), 0.8f);
        _dark = Mat(new Color(0.09f, 0.07f, 0.06f), 1f);
        _red = Mat(new Color(0.8f, 0.12f, 0.1f));
    }

    private MeshInstance3D AddMesh(Mesh mesh, Vector3 pos = default, float visEnd = 0f, float visBegin = 0f, bool shadows = true)
    {
        var mi = new MeshInstance3D { Mesh = mesh, Position = pos, VisibilityRangeEnd = visEnd, VisibilityRangeBegin = visBegin };
        if (!shadows) mi.CastShadow = GeometryInstance3D.ShadowCastingSetting.Off;
        AddChild(mi);
        return mi;
    }

    private StaticBody3D AddTrimesh(Vector3[] faces, string group)
    {
        if (faces.Length == 0) return null;
        var body = new StaticBody3D { CollisionLayer = 1, CollisionMask = 0 };
        body.AddToGroup(group);
        body.AddChild(new CollisionShape3D { Shape = new ConcavePolygonShape3D { Data = faces, BackfaceCollision = true } });
        AddChild(body);
        return body;
    }

    /// <summary>Boîte statique (visuelle et/ou collision).</summary>
    public StaticBody3D Box(Vector3 center, Vector3 size, Material mat, bool collide = true, string group = null, Node parent = null, float rotY = 0f)
    {
        parent ??= this;
        Node3D holder;
        StaticBody3D body = null;
        if (collide)
        {
            body = new StaticBody3D { CollisionLayer = 1, CollisionMask = 0 };
            body.AddChild(new CollisionShape3D { Shape = new BoxShape3D { Size = size } });
            if (group != null) body.AddToGroup(group);
            holder = body;
        }
        else holder = new Node3D();
        if (mat != null) holder.AddChild(new MeshInstance3D { Mesh = new BoxMesh { Size = size }, MaterialOverride = mat });
        holder.Position = center;
        holder.Rotation = new Vector3(0, rotY, 0);
        parent.AddChild(holder);
        return body;
    }

    public Label3D Label(Vector3 pos, string text, Color color, float pixelSize = 0.02f, int fontSize = 96, bool billboard = true, float visEnd = 0f)
    {
        var l = new Label3D
        {
            Text = text, Position = pos, PixelSize = pixelSize, FontSize = fontSize, OutlineSize = 18,
            Modulate = color, OutlineModulate = new Color(0.16f, 0.1f, 0.06f), VisibilityRangeEnd = visEnd,
            Billboard = billboard ? BaseMaterial3D.BillboardModeEnum.Enabled : BaseMaterial3D.BillboardModeEnum.Disabled,
        };
        AddChild(l);
        return l;
    }

    // ------------------------------------------------------------------ bâtiments : index
    private void IndexBuildings()
    {
        foreach (var b in Map.Buildings)
        {
            Vector2 mn = b.Pts[0], mx = b.Pts[0];
            foreach (var p in b.Pts) { mn = mn.Min(p); mx = mx.Max(p); }
            _bldIndex.Add((new Rect2(mn, mx - mn), b.Pts));
        }
    }

    /// <summary>Le point est-il dans (ou à moins de <paramref name="margin"/> m d'un) bâtiment ?</summary>
    public bool InBuilding(Vector2 p, float margin = 0f)
    {
        foreach (var (box, pts) in _bldIndex)
        {
            if (!box.Grow(margin).HasPoint(p)) continue;
            if (Geometry2D.IsPointInPolygon(p, pts)) return true;
            if (margin > 0f)
                for (int i = 0; i < pts.Length; i++)
                    if (Geometry2D.GetClosestPointToSegment(p, pts[i], pts[(i + 1) % pts.Length]).DistanceTo(p) < margin) return true;
        }
        return false;
    }

    // ------------------------------------------------------------------ dangers : nids-de-poule
    private bool NearNode(MapData.RoadEdge e, float s, float dist) => s < dist || s > e.Length - dist;

    private void PlanHazards()
    {
        var candidates = Map.Edges.Where(e => e.Length > 30f && Map.Component[e.A] == Map.MainComponent && e.PointAt(e.Length / 2).Length() < ActiveRadius + 100).ToList();
        for (int n = 0, guard = 0; n < PotholeCount && guard < 3000 && candidates.Count > 0; guard++)
        {
            var e = candidates[RI(candidates.Count)];
            if (e.Paved && _rng.NextDouble() < 0.4) continue;   // la latérite est plus abîmée
            float len = R(0.9f, 1.5f), wid = R(0.8f, 1.25f);
            float half = e.Width / 2;
            float maxLat = half - wid / 2 - 2.1f;            // la cuvette du relief (2 m) reste sous la chaussée
            if (maxLat < 0f) maxLat = Mathf.Max(0f, half - wid / 2 - 1.0f);
            if (half < 2.4f) continue;
            float s = R(8f, e.Length - 8f);
            if (NearNode(e, s, 10f)) continue;
            float lat = R(-maxLat, maxLat);
            if (_holes.Any(h => h.Edge == e.Index && Mathf.Abs(h.S - s) < 5f)) continue;
            var hole = new Hole { Edge = e.Index, S = s, Lat = lat, Len = len, Wid = wid, Dir = e.DirAt(s) };
            hole.P = e.PointAt(s) + Right(hole.Dir) * lat;
            _holes.Add(hole);
            if (!_holesByEdge.TryGetValue(e.Index, out var l)) _holesByEdge[e.Index] = l = new List<Hole>();
            l.Add(hole);
            Potholes.Add(V3(hole.P, RoadY(e, hole.P)));
            n++;
        }
    }

    private static bool InHole(Hole h, Vector2 p)
    {
        Vector2 d = p - h.P;
        float a = d.Dot(h.Dir) / (h.Len / 2), b = d.Dot(Right(h.Dir)) / (h.Wid / 2);
        return a * a + b * b < 1f;
    }

    // ------------------------------------------------------------------ vue d'ensemble (captures aériennes)
    private readonly List<(MeshInstance3D mi, int step)> _terrainLods = new();
    private readonly Dictionary<GeometryInstance3D, (float b, float e)> _savedRanges = new();

    /// <summary>Vue aérienne : tout le quartier visible (terrain au niveau de détail le plus bas), puis retour au réglage de jeu.</summary>
    public void SetOverview(bool on)
    {
        if (on)
        {
            foreach (Node n in GetChildren())
                if (n is GeometryInstance3D g) { _savedRanges[g] = (g.VisibilityRangeBegin, g.VisibilityRangeEnd); g.VisibilityRangeBegin = 0; g.VisibilityRangeEnd = 0; }
            foreach (var (mi, step) in _terrainLods) mi.Visible = step == 10;
        }
        else
        {
            foreach (var (g, r) in _savedRanges) if (IsInstanceValid(g)) { g.VisibilityRangeBegin = r.b; g.VisibilityRangeEnd = r.e; }
            _savedRanges.Clear();
            foreach (var (mi, _) in _terrainLods) mi.Visible = true;
        }
    }

    // ------------------------------------------------------------------ relief
    private void BuildTerrain()
    {
        int n = Map.N;
        // Collision : HeightMapShape3D à l'échelle uniforme res (hauteurs divisées par res) ; sous chaque
        // nid-de-poule on creuse la grille de 15 cm (la chaussée a un vrai trou au-dessus).
        _collisionHeights = (float[])Map.Heights.Clone();
        foreach (var h in _holes)
        {
            float r = Mathf.Max(h.Len, h.Wid) / 2 + 0.1f;
            int x0 = Mathf.FloorToInt((h.P.X - r + Map.Half) / Map.Res), x1 = Mathf.CeilToInt((h.P.X + r + Map.Half) / Map.Res);
            int z0 = Mathf.FloorToInt((h.P.Y - r + Map.Half) / Map.Res), z1 = Mathf.CeilToInt((h.P.Y + r + Map.Half) / Map.Res);
            for (int z = z0; z <= z1; z++)
                for (int x = x0; x <= x1; x++)
                    if (x >= 0 && z >= 0 && x < n && z < n) _collisionHeights[z * n + x] = Map.Heights[z * n + x] - 0.15f;
        }
        var scaled = new float[_collisionHeights.Length];
        for (int i = 0; i < scaled.Length; i++) scaled[i] = _collisionHeights[i] / Map.Res;
        var ground = new StaticBody3D { CollisionLayer = 1, CollisionMask = 0, Name = "Terrain" };
        ground.AddToGroup("ground");
        ground.AddChild(new CollisionShape3D
        {
            Shape = new HeightMapShape3D { MapWidth = n, MapDepth = n, MapData = scaled },
            Scale = Vector3.One * Map.Res,
        });
        AddChild(ground);

        // Visuel : tronçons de 60 m, 3 niveaux de détail (2 m, 4 m, 10 m) avec jupes pour cacher les fissures.
        int cells = Mathf.RoundToInt(Chunk / Map.Res);
        int chunks = Mathf.CeilToInt((n - 1) / (float)cells);
        var lods = new[] { (step: 1, begin: 0f, end: 90f), (step: 3, begin: 90f, end: 250f), (step: 10, begin: 250f, end: 0f) };
        for (int cz = 0; cz < chunks; cz++)
            for (int cx = 0; cx < chunks; cx++)
                foreach (var lod in lods)
                {
                    var buf = new MeshBuf();
                    int gx0 = cx * cells, gz0 = cz * cells;
                    int gx1 = Mathf.Min(gx0 + cells, n - 1), gz1 = Mathf.Min(gz0 + cells, n - 1);
                    var xs = Steps(gx0, gx1, lod.step); var zs = Steps(gz0, gz1, lod.step);
                    var idx = new int[zs.Count, xs.Count];
                    for (int j = 0; j < zs.Count; j++)
                        for (int i = 0; i < xs.Count; i++)
                        {
                            float x = xs[i] * Map.Res - Map.Half, z = zs[j] * Map.Res - Map.Half;
                            idx[j, i] = buf.Add(new Vector3(x, Map.GridH(xs[i], zs[j]), z), Map.Normal(x, z, Map.Res), Vector2.Zero);
                        }
                    for (int j = 0; j < zs.Count - 1; j++)
                        for (int i = 0; i < xs.Count - 1; i++)
                        {
                            // diagonale 10-01, comme HeightMapShape3D
                            buf.Tri(idx[j, i], idx[j, i + 1], idx[j + 1, i], Vector3.Up);
                            buf.Tri(idx[j, i + 1], idx[j + 1, i + 1], idx[j + 1, i], Vector3.Up);
                        }
                    // jupes
                    void Skirt(int a, int b, Vector3 outDir)
                    {
                        int a2 = buf.Add(buf.V[a] + Vector3.Down * 2.5f, buf.N[a], Vector2.Zero);
                        int b2 = buf.Add(buf.V[b] + Vector3.Down * 2.5f, buf.N[b], Vector2.Zero);
                        buf.Quad(a, b, b2, a2, outDir);
                    }
                    for (int i = 0; i < xs.Count - 1; i++) { Skirt(idx[0, i], idx[0, i + 1], Vector3.Forward); Skirt(idx[zs.Count - 1, i], idx[zs.Count - 1, i + 1], Vector3.Back); }
                    for (int j = 0; j < zs.Count - 1; j++) { Skirt(idx[j, 0], idx[j + 1, 0], Vector3.Left); Skirt(idx[j, xs.Count - 1], idx[j + 1, xs.Count - 1], Vector3.Right); }
                    if (lod.step == 1) TriangleCount += buf.Triangles;
                    var mi = AddMesh(buf.ToMesh(_terrainMat), default, lod.end, lod.begin, false);
                    _terrainLods.Add((mi, lod.step));
                    mi.VisibilityRangeEndMargin = lod.end > 0 ? 10f : 0f;
                    mi.VisibilityRangeBeginMargin = lod.begin > 0 ? 10f : 0f;
                }
    }

    private static List<int> Steps(int a, int b, int step)
    {
        var l = new List<int>();
        for (int i = a; i < b; i += step) l.Add(i);
        l.Add(b);
        return l;
    }

    // ------------------------------------------------------------------ routes
    private sealed class BinBufs
    {
        public readonly Dictionary<string, MeshBuf> Vis = new();
        public readonly MeshBuf Col = new();
        public MeshBuf Get(string m) => Vis.TryGetValue(m, out var b) ? b : Vis[m] = new MeshBuf { HasUV2 = true };
    }
    private readonly Dictionary<Vector2I, BinBufs> _roadBins = new();
    private BinBufs BinAt(Vector2 p)
    {
        var k = new Vector2I(Mathf.FloorToInt((p.X + Map.Half) / Bin), Mathf.FloorToInt((p.Y + Map.Half) / Bin));
        return _roadBins.TryGetValue(k, out var b) ? b : _roadBins[k] = new BinBufs();
    }

    private void BuildRoads()
    {
        foreach (var e in Map.Edges) BuildRoad(e);
        // carrefours : disque à chaque nœud partagé, couleur de la route la plus importante
        for (int ni = 0; ni < Map.Nodes.Length; ni++)
        {
            var inc = Map.NodeEdges[ni];
            if (inc.Count == 0) continue;
            var top = inc.Select(i => Map.Edges[i]).OrderByDescending(e => e.Rank).ThenByDescending(e => e.Width).First();
            float rad = inc.Max(i => Map.Edges[i].Width) / 2f;
            Vector2 c = Map.Nodes[ni];
            if (!Map.Inside(c, 2f)) continue;
            var bins = BinAt(c);
            float lift = RoadLift(top) + 0.002f;
            foreach (var buf in new[] { bins.Get(top.Surface), bins.Col })
            {
                int ci = buf.Add(V3(c, Map.Height(c) + lift), Map.Normal(c.X, c.Y), Vector2.Zero);
                const int segs = 16;
                int first = -1, prev = -1;
                for (int k = 0; k <= segs; k++)
                {
                    float a = k * Mathf.Tau / segs;
                    Vector2 p = c + new Vector2(Mathf.Cos(a), Mathf.Sin(a)) * rad;
                    int vi = k < segs ? buf.Add(V3(p, Map.Height(p) + lift), Map.Normal(p.X, p.Y), Vector2.Zero) : first;
                    if (k == 0) first = vi;
                    if (prev >= 0) buf.Tri(ci, prev, vi, Vector3.Up);
                    prev = vi;
                }
            }
        }
        foreach (var (k, b) in _roadBins)
        {
            var mesh = new ArrayMesh();
            foreach (var (m, buf) in b.Vis) { buf.ToMesh(_roadMats[m], mesh); TriangleCount += buf.Triangles; }
            if (mesh.GetSurfaceCount() > 0) AddMesh(mesh, default, 400f, 0f, false);
            AddTrimesh(b.Col.Faces(), "road");
        }
        _roadBins.Clear();
    }

    private void BuildRoad(MapData.RoadEdge e)
    {
        float half = e.Width / 2;
        int lanes = Mathf.Max(2, Mathf.CeilToInt(e.Width / 2.5f));
        // abscisses : sommets de la polyligne + subdivision tous les 2 m
        var ss = new List<float>();
        for (int i = 0; i < e.Pts.Length - 1; i++)
        {
            float a = e.Cum[i], b = e.Cum[i + 1];
            int k = Mathf.Max(1, Mathf.CeilToInt((b - a) / 2f));
            for (int j = 0; j < k; j++) ss.Add(a + (b - a) * j / k);
        }
        ss.Add(e.Length);
        _holesByEdge.TryGetValue(e.Index, out var holes);
        float lift = RoadLift(e);
        for (int i = 0; i < ss.Count - 1; i++)
        {
            float s0 = ss[i], s1 = ss[i + 1];
            Vector2 d0 = e.SmoothDirAt(s0, 1.5f), d1 = e.SmoothDirAt(s1, 1.5f);
            Vector2 c0 = e.PointAt(s0), c1 = e.PointAt(s1);
            Vector2 mid = (c0 + c1) / 2;
            if (!Map.Inside(mid, 1f)) continue;
            var bins = BinAt(mid);
            var vis = bins.Get(e.Surface);
            for (int l = 0; l < lanes; l++)
            {
                float la = -half + e.Width * l / lanes, lb = -half + e.Width * (l + 1) / lanes;
                Vector2 p00 = c0 + Right(d0) * la, p01 = c0 + Right(d0) * lb, p10 = c1 + Right(d1) * la, p11 = c1 + Right(d1) * lb;
                var hole = holes?.FirstOrDefault(h => h.P.DistanceTo((p00 + p11) / 2) < Mathf.Max(h.Len, h.Wid) / 2 + 2.2f);
                if (hole == null)
                {
                    foreach (var buf in new[] { vis, bins.Col })
                    {
                        Vector2 e0 = new(EndDist(e, s0), 0), e1 = new(EndDist(e, s1), 0);
                        int a = buf.Add(V3(p00, Map.Height(p00) + lift), Map.Normal(p00.X, p00.Y), new Vector2(la / half, s0), e0);
                        int b = buf.Add(V3(p01, Map.Height(p01) + lift), Map.Normal(p01.X, p01.Y), new Vector2(lb / half, s0), e0);
                        int c = buf.Add(V3(p11, Map.Height(p11) + lift), Map.Normal(p11.X, p11.Y), new Vector2(lb / half, s1), e1);
                        int d = buf.Add(V3(p10, Map.Height(p10) + lift), Map.Normal(p10.X, p10.Y), new Vector2(la / half, s1), e1);
                        buf.Quad(a, b, c, d, Vector3.Up);
                    }
                }
                else
                {
                    // case percée : grille fine de 20 cm, cellules dans l'ellipse du trou omises (visuel ET collision)
                    const int sub = 12;
                    for (int u = 0; u < sub; u++)
                        for (int v = 0; v < sub; v++)
                        {
                            float u0 = u / (float)sub, u1 = (u + 1) / (float)sub, v0 = v / (float)sub, v1 = (v + 1) / (float)sub;
                            Vector2 Bil(float uu, float vv) => p00.Lerp(p01, uu).Lerp(p10.Lerp(p11, uu), vv);
                            Vector2 q00 = Bil(u0, v0), q01 = Bil(u1, v0), q11 = Bil(u1, v1), q10 = Bil(u0, v1);
                            if (InHole(hole, (q00 + q11) / 2)) continue;
                            foreach (var buf in new[] { vis, bins.Col })
                            {
                                float lu0 = Mathf.Lerp(la, lb, u0) / half, lu1 = Mathf.Lerp(la, lb, u1) / half;
                                Vector2 ee = new(EndDist(e, s0), 0);
                                int a = buf.Add(V3(q00, Map.Height(q00) + lift), Vector3.Up, new Vector2(lu0, Mathf.Lerp(s0, s1, v0)), ee);
                                int b = buf.Add(V3(q01, Map.Height(q01) + lift), Vector3.Up, new Vector2(lu1, Mathf.Lerp(s0, s1, v0)), ee);
                                int c = buf.Add(V3(q11, Map.Height(q11) + lift), Vector3.Up, new Vector2(lu1, Mathf.Lerp(s0, s1, v1)), ee);
                                int d = buf.Add(V3(q10, Map.Height(q10) + lift), Vector3.Up, new Vector2(lu0, Mathf.Lerp(s0, s1, v1)), ee);
                                buf.Quad(a, b, c, d, Vector3.Up);
                            }
                        }
                }
            }
        }
        if (holes != null) foreach (var h in holes) BuildHoleBowl(e, h);
    }

    /// <summary>Distance au bout du ruban (0 dans les carrefours) : le shader n'y dessine pas la poussière de bord.</summary>
    private float EndDist(MapData.RoadEdge e, float s)
    {
        float a = Map.NodeEdges[e.A].Count > 1 ? s : 99f, b = Map.NodeEdges[e.B].Count > 1 ? e.Length - s : 99f;
        return Mathf.Min(a, b);
    }

    /// <summary>Cuvette visible sous le trou : paroi déchiquetée + fond boueux, 12 cm sous la chaussée.</summary>
    private void BuildHoleBowl(MapData.RoadEdge e, Hole h)
    {
        var buf = new MeshBuf();
        const int segs = 14;
        float top = RoadY(e, h.P);
        float bottom = Map.Height(h.P) - 0.12f;
        int center = buf.Add(V3(h.P, bottom), Vector3.Up, Vector2.Zero);
        var rim = new int[segs]; var low = new int[segs];
        for (int k = 0; k < segs; k++)
        {
            float a = k * Mathf.Tau / segs;
            Vector2 off = h.Dir * Mathf.Cos(a) * h.Len / 2 * 1.02f + Right(h.Dir) * Mathf.Sin(a) * h.Wid / 2 * 1.02f;
            rim[k] = buf.Add(V3(h.P + off, top), Vector3.Up, Vector2.Zero);
            low[k] = buf.Add(V3(h.P + off * 0.82f, bottom + 0.01f), Vector3.Up, Vector2.Zero);
        }
        for (int k = 0; k < segs; k++)
        {
            int k2 = (k + 1) % segs;
            Vector3 inward = V3(h.P, top) - buf.V[rim[k]];
            buf.Quad(rim[k], rim[k2], low[k2], low[k], inward);
            buf.Tri(center, low[k], low[k2], Vector3.Up);
        }
        AddMesh(buf.ToMesh(e.Paved ? _dark : MapShaders.Make(MapShaders.Road, ("base", new Color(0.42f, 0.2f, 0.1f)), ("alt", new Color(0.3f, 0.14f, 0.07f)), ("kind", 1f))), default, 160f, 0f, false);
        // éclats d'asphalte autour du trou
        if (e.Paved)
            for (int i = 0; i < 4; i++)
            {
                float ang = R(0, Mathf.Tau);
                Vector2 p = h.P + h.Dir * Mathf.Cos(ang) * h.Len * 0.62f + Right(h.Dir) * Mathf.Sin(ang) * h.Wid * 0.62f;
                Box(V3(p, RoadY(e, p) - 0.02f), new Vector3(R(0.15f, 0.3f), 0.05f, R(0.15f, 0.3f)), _dark, false, null, null, R(0, 3));
            }
    }

    // ------------------------------------------------------------------ trottoirs (axes principaux seulement)
    private void BuildSidewalks()
    {
        foreach (var sw in Map.Sidewalks)
        {
            if (sw.Pts.Length < 2) continue;
            float w = sw.Width;
            // hauteur de la chaussée au droit de la bordure
            float RoadAt(Vector2 p)
            {
                Map.Nearest(p, out int ei, out _, out _);
                return Map.Height(p) + (ei >= 0 ? RoadLift(Map.Edges[ei]) : 0.04f);
            }
            var inner = new Vector2[sw.Pts.Length]; var outer = new Vector2[sw.Pts.Length];
            var yRoad = new float[sw.Pts.Length]; var yTopIn = new float[sw.Pts.Length]; var yTopOut = new float[sw.Pts.Length]; var yGround = new float[sw.Pts.Length];
            for (int i = 0; i < sw.Pts.Length; i++)
            {
                Vector2 d = i == 0 ? sw.Pts[1] - sw.Pts[0] : i == sw.Pts.Length - 1 ? sw.Pts[i] - sw.Pts[i - 1] : sw.Pts[i + 1] - sw.Pts[i - 1];
                d = d.Normalized();
                inner[i] = sw.Pts[i];
                outer[i] = sw.Pts[i] + Right(d) * w;
                yRoad[i] = RoadAt(inner[i]) - 0.06f;
                yTopIn[i] = yRoad[i] + 0.06f + CurbH;
                yTopOut[i] = yTopIn[i] + Mathf.Clamp(Map.Height(outer[i]) - Map.Height(inner[i]), -0.1f, 0.3f);
                yGround[i] = Mathf.Min(Map.Height(outer[i]) - 0.25f, yTopOut[i] - 0.2f);
            }
            float along = 0;
            for (int i = 0; i < sw.Pts.Length - 1; i++)
            {
                float seg = inner[i].DistanceTo(inner[i + 1]);
                Vector2 mid = (inner[i] + outer[i + 1]) / 2;
                var bins = BinAt(mid);
                var top = bins.Get("sidewalk"); var curb = bins.Get("curb");
                Vector3 outN = V3(Right((inner[i + 1] - inner[i]).Normalized()), 0);
                foreach (var buf in new[] { top, bins.Col })
                {
                    int a = buf.Add(V3(inner[i], yTopIn[i]), Vector3.Up, new Vector2(0, along));
                    int b = buf.Add(V3(inner[i + 1], yTopIn[i + 1]), Vector3.Up, new Vector2(0, along + seg));
                    int c = buf.Add(V3(outer[i + 1], yTopOut[i + 1]), Vector3.Up, new Vector2(1, along + seg));
                    int d = buf.Add(V3(outer[i], yTopOut[i]), Vector3.Up, new Vector2(1, along));
                    buf.Quad(a, b, c, d, Vector3.Up);
                }
                foreach (var buf in new[] { curb, bins.Col })
                {
                    // face de bordure (côté chaussée) : c'est elle que la roue tape
                    int a = buf.Add(V3(inner[i], yRoad[i]), -outN, new Vector2(0, along));
                    int b = buf.Add(V3(inner[i + 1], yRoad[i + 1]), -outN, new Vector2(0, along + seg));
                    int c = buf.Add(V3(inner[i + 1], yTopIn[i + 1]), -outN, new Vector2(0, along + seg));
                    int d = buf.Add(V3(inner[i], yTopIn[i]), -outN, new Vector2(0, along));
                    buf.Quad(a, b, c, d, -outN);
                    // face extérieure (vers les maisons)
                    int e2 = buf.Add(V3(outer[i], yGround[i]), outN, new Vector2(0, along));
                    int f = buf.Add(V3(outer[i + 1], yGround[i + 1]), outN, new Vector2(0, along + seg));
                    int g = buf.Add(V3(outer[i + 1], yTopOut[i + 1]), outN, new Vector2(0, along + seg));
                    int h = buf.Add(V3(outer[i], yTopOut[i]), outN, new Vector2(0, along));
                    buf.Quad(e2, f, g, h, outN);
                }
                along += seg;
            }
            // extrémités (rampes d'about)
            foreach (int i in new[] { 0, sw.Pts.Length - 1 })
            {
                var bins = BinAt(inner[i]);
                var curb = bins.Get("curb");
                Vector2 dir = (i == 0 ? inner[0] - inner[1] : inner[i] - inner[i - 1]).Normalized();
                foreach (var buf in new[] { curb, bins.Col })
                {
                    int a = buf.Add(V3(inner[i], yRoad[i]), V3(dir, 0), Vector2.Zero);
                    int b = buf.Add(V3(outer[i], yGround[i]), V3(dir, 0), Vector2.Zero);
                    int c = buf.Add(V3(outer[i], yTopOut[i]), V3(dir, 0), new Vector2(0, 1));
                    int d = buf.Add(V3(inner[i], yTopIn[i]), V3(dir, 0), new Vector2(0, 1));
                    buf.Quad(a, b, c, d, V3(dir, 0));
                }
            }
        }
        foreach (var (k, b) in _roadBins)
        {
            var mesh = new ArrayMesh();
            foreach (var (m, buf) in b.Vis) { buf.ToMesh(_roadMats[m], mesh); TriangleCount += buf.Triangles; }
            if (mesh.GetSurfaceCount() > 0) AddMesh(mesh, default, 420f, 0f, false);
            AddTrimesh(b.Col.Faces(), "sidewalk");
        }
        _roadBins.Clear();
    }

    // ------------------------------------------------------------------ dos-d'âne
    private void BuildBumps()
    {
        // d'abord devant les lieux fréquentés (marché, école, carrefour), puis au hasard sur le goudron
        var wanted = new List<(int edge, float s)>();
        foreach (var key in new[] { "Marché Mvog-Mbi", "École", "Pharmacie", "Église" })
            if (Map.Landmarks.TryGetValue(key, out var lm) && lm.Edge >= 0)
            {
                var e = Map.Edges[lm.Edge];
                float s = e.Project(lm.Arrive, out _, out _);
                s += s > e.Length / 2 ? -14f : 14f;
                wanted.Add((lm.Edge, s));
            }
        var paved = Map.Edges.Where(e => e.Paved && e.Length > 40f && e.Width >= 5.5f && e.PointAt(e.Length / 2).Length() < ActiveRadius + 100).ToList();
        for (int guard = 0; wanted.Count < SpeedBumpCount + 4 && guard < 500 && paved.Count > 0; guard++)
        {
            var e = paved[RI(paved.Count)];
            wanted.Add((e.Index, R(12f, e.Length - 12f)));
        }
        foreach (var (ei, s) in wanted)
        {
            if (SpeedBumps.Count >= SpeedBumpCount) break;
            var e = Map.Edges[ei];
            if (NearNode(e, s, 10f) || s < 0 || s > e.Length) continue;
            Vector2 p = e.PointAt(s);
            if (_holes.Any(h => h.P.DistanceTo(p) < 6f) || SpeedBumps.Any(b => new Vector2(b.X, b.Z).DistanceTo(p) < 30f)) continue;
            Vector2 d = e.SmoothDirAt(s, 2f);
            float y0 = RoadY(e, p - d * 1f), y1 = RoadY(e, p + d * 1f);
            Vector3 along = new Vector3(d.X, (y1 - y0) / 2f, d.Y).Normalized();
            Vector3 axis = V3(Right(d), 0);                        // axe du cylindre : en travers de la route
            Vector3 third = along.Cross(axis);
            Vector3 up = third.Y > 0 ? third : -third;               // normale à la chaussée
            const float rad = 0.9f, h = 0.12f;
            var basis = new Basis(along, axis, third);
            var body = new StaticBody3D { CollisionLayer = 1, CollisionMask = 0 };
            body.AddToGroup("speed_bump");
            body.AddChild(new CollisionShape3D { Shape = new CylinderShape3D { Radius = rad, Height = e.Width } });
            body.AddChild(new MeshInstance3D { Mesh = new CylinderMesh { TopRadius = rad, BottomRadius = rad, Height = e.Width, RadialSegments = 32 }, MaterialOverride = _bump, VisibilityRangeEnd = 220f });
            body.Transform = new Transform3D(basis, V3(p, RoadY(e, p)) + up * (h - rad));
            AddChild(body);
            SpeedBumps.Add(V3(p, RoadY(e, p)));
            SpeedBumpDirs.Add(V3(d, 0));
            Vector2 sign = p - d * 7f + Right(d) * (e.Width / 2 + 0.8f);
            Label(V3(sign, Map.Height(sign) + 2.2f), "⚠ Dos-d'âne", new Color(1, 0.85f, 0.2f), 0.012f, 42, true, 60f);
        }
    }

    // ------------------------------------------------------------------ marquages
    private void BuildMarkings()
    {
        var xf = new List<Transform3D>();
        foreach (var e in Map.Edges)
        {
            if (!e.Paved || e.Width < 7.5f) continue;
            for (float s = 8f; s < e.Length - 8f; s += 6f)
            {
                Vector2 p = e.PointAt(s);
                if (!Map.Inside(p, 3f) || _holes.Any(h => h.P.DistanceTo(p) < 2.5f) || SpeedBumps.Any(b => new Vector2(b.X, b.Z).DistanceTo(p) < 2.5f)) continue;
                Vector2 d = e.SmoothDirAt(s, 1.5f);
                float y0 = RoadY(e, p - d * 1.2f), y1 = RoadY(e, p + d * 1.2f);
                Vector3 z = new Vector3(d.X, (y1 - y0) / 2.4f, d.Y).Normalized();
                Vector3 x = -V3(Right(d), 0);                 // repère direct : X à gauche quand Z pointe vers l'avant
                Vector3 y = z.Cross(x).Normalized();
                xf.Add(new Transform3D(new Basis(x, y, z), V3(p, RoadY(e, p) + 0.006f)));
            }
        }
        // passage piéton devant le marché
        if (Map.Landmarks.TryGetValue("Marché Mvog-Mbi", out var lm) && lm.Edge >= 0)
        {
            var e = Map.Edges[lm.Edge];
            float s = e.Project(lm.Arrive, out _, out _) + 6f;
            Vector2 d = e.SmoothDirAt(s);
            for (float l = -e.Width / 2 + 0.5f; l < e.Width / 2 - 0.3f; l += 1.0f)
            {
                Vector2 p = e.PointAt(s) + Right(d) * l;
                xf.Add(new Transform3D(new Basis(Vector3.Up, Mathf.Atan2(d.X, d.Y)) * Basis.FromScale(new Vector3(3.3f, 1, 1.2f)), V3(p, RoadY(e, p) + 0.007f)));
            }
        }
        var mm = new MultiMesh { TransformFormat = MultiMesh.TransformFormatEnum.Transform3D, Mesh = new BoxMesh { Size = new Vector3(0.15f, 0.01f, 2.5f) }, InstanceCount = xf.Count };
        for (int i = 0; i < xf.Count; i++) mm.SetInstanceTransform(i, xf[i]);
        AddChild(new MultiMeshInstance3D { Multimesh = mm, MaterialOverride = _line, CastShadow = GeometryInstance3D.ShadowCastingSetting.Off });
    }

    // ------------------------------------------------------------------ bâtiments
    private void BuildBuildings()
    {
        var bins = new Dictionary<Vector2I, (MeshBuf walls, MeshBuf roofs, StaticBody3D body)>();
        int idx = 0;
        foreach (var b in Map.Buildings)
        {
            idx++;
            Vector2 c = Vector2.Zero;
            foreach (var p in b.Pts) c += p;
            c /= b.Pts.Length;
            var key = new Vector2I(Mathf.FloorToInt((c.X + Map.Half) / Bin), Mathf.FloorToInt((c.Y + Map.Half) / Bin));
            if (!bins.TryGetValue(key, out var bb))
            {
                var body = new StaticBody3D { CollisionLayer = 1, CollisionMask = 0 };
                body.AddToGroup("building");
                AddChild(body);
                bins[key] = bb = (new MeshBuf { HasUV2 = true, HasColor = true }, new MeshBuf { HasUV2 = true, HasColor = true }, body);
            }
            BuildBuilding(b, idx, bb.walls, bb.roofs, bb.body);
        }
        foreach (var (k, bb) in bins)
        {
            var mesh = bb.walls.ToMesh(_wallMat);
            bb.roofs.ToMesh(_roofMat, mesh);
            TriangleCount += bb.walls.Triangles + bb.roofs.Triangles;
            var mi = AddMesh(mesh, default, 380f);
            mi.VisibilityRangeEndMargin = 20f;
        }
    }

    private void BuildBuilding(MapData.Building b, int id, MeshBuf walls, MeshBuf roofs, StaticBody3D body)
    {
        var pts = b.Pts;
        int n = pts.Length;
        float minH = float.MaxValue, maxH = float.MinValue;
        foreach (var p in pts) { float h = Map.Height(p); minH = Mathf.Min(minH, h); maxH = Mathf.Max(maxH, h); }
        float seed = (id * 0.6180339f) % 1f;
        float baseY = minH - 0.4f;
        float floorY = maxH + 0.15f;
        float levelH = b.Kind == 1 ? 3.6f : b.Kind == 4 ? 3.2f : 3.0f;
        float eave = floorY + b.Levels * levelH - 0.2f;
        Color paint = b.Kind == 1 ? new Color(0.95f, 0.94f, 0.9f) : b.Kind == 2 ? new Color(0.95f, 0.86f, 0.5f) : WallPalette[b.Color % WallPalette.Length];
        var (tinC, rust) = TinPalette[(int)(seed * 97) % TinPalette.Length];

        // toit : 0 = deux pans (rectangles), 1 = dalle plate, 2 = un pan
        int roof = b.Roof;
        if (roof == 0 && n != 4) roof = 2;
        // axe principal : arête la plus longue
        int li = 0; float ll = 0;
        for (int i = 0; i < n; i++) { float L = pts[i].DistanceSquaredTo(pts[(i + 1) % n]); if (L > ll) { ll = L; li = i; } }
        Vector2 ax = (pts[(li + 1) % n] - pts[li]).Normalized();
        Vector2 perp = Right(ax);
        float dmin = float.MaxValue, dmax = float.MinValue;
        foreach (var p in pts) { float d = p.Dot(perp); dmin = Mathf.Min(dmin, d); dmax = Mathf.Max(dmax, d); }
        float depth = Mathf.Max(dmax - dmin, 1f);
        float mono = Mathf.Clamp(depth * 0.12f, 0.4f, 1.4f);
        float TopAt(Vector2 p) => roof == 2 ? eave + mono * (1f - (p.Dot(perp) - dmin) / depth) : roof == 1 ? eave + 0.45f : eave;

        // murs (UV.x = distance le long de la façade, UV.y = hauteur au-dessus du plancher)
        float along = seed * 13f;
        for (int i = 0; i < n; i++)
        {
            Vector2 a = pts[i], c = pts[(i + 1) % n];
            float L = a.DistanceTo(c);
            Vector2 dir = (c - a) / Mathf.Max(L, 1e-3f);
            // Right() tourne de +90° dans le plan (x, z) : pour un anneau d'aire signée positive, l'extérieur est à l'opposé
            Vector3 outN = IsCcw(pts) ? -V3(Right(dir), 0) : V3(Right(dir), 0);
            Vector2 uv2 = new(seed, b.Levels);
            int v0 = walls.Add(V3(a, baseY), outN, new Vector2(along, baseY - floorY), uv2, paint);
            int v1 = walls.Add(V3(c, baseY), outN, new Vector2(along + L, baseY - floorY), uv2, paint);
            int v2 = walls.Add(V3(c, TopAt(c)), outN, new Vector2(along + L, TopAt(c) - floorY), uv2, paint);
            int v3 = walls.Add(V3(a, TopAt(a)), outN, new Vector2(along, TopAt(a) - floorY), uv2, paint);
            walls.Quad(v0, v1, v2, v3, outN);
            if (roof == 1)
            {
                // face intérieure de l'acrotère (visible du ciel)
                int w0 = walls.Add(V3(a, eave), -outN, new Vector2(along, eave - floorY), uv2, paint * 0.8f);
                int w1 = walls.Add(V3(c, eave), -outN, new Vector2(along + L, eave - floorY), uv2, paint * 0.8f);
                int w2 = walls.Add(V3(c, TopAt(c)), -outN, new Vector2(along + L, TopAt(c) - floorY), uv2, paint * 0.8f);
                int w3 = walls.Add(V3(a, TopAt(a)), -outN, new Vector2(along, TopAt(a) - floorY), uv2, paint * 0.8f);
                walls.Quad(w0, w1, w2, w3, -outN);
            }
            along += L;
        }

        // toit
        if (roof == 0)
        {
            // deux pans le long de l'arête la plus longue, débord de 45 cm
            Vector2 ctr = Vector2.Zero; foreach (var p in pts) ctr += p; ctr /= 4;
            float amin = float.MaxValue, amax = float.MinValue;
            foreach (var p in pts) { float d = (p - ctr).Dot(ax); amin = Mathf.Min(amin, d); amax = Mathf.Max(amax, d); }
            float pmin = dmin - ctr.Dot(perp), pmax = dmax - ctr.Dot(perp);
            const float o = 0.45f;
            float halfW = (pmax - pmin) / 2;
            float rise = Mathf.Clamp(halfW * 0.32f, 0.5f, 2.2f);
            float pc = (pmin + pmax) / 2;
            Vector2 P(float a, float p) => ctr + ax * a + perp * p;
            Vector2 r0 = P(amin - o, pc), r1 = P(amax + o, pc);
            float ridgeY = eave + rise, eaveLow = eave - rise * o / halfW;
            Color tc = new(tinC.R, tinC.G, tinC.B, 1f);
            Vector2 uv2 = new(rust, seed);
            foreach (float side in new[] { -1f, 1f })
            {
                float pe = side < 0 ? pmin - o : pmax + o;
                Vector2 e0 = P(amin - o, pe), e1 = P(amax + o, pe);
                float slopeLen = Mathf.Sqrt(halfW * halfW + rise * rise);
                Vector3 nrm = (V3(perp * side, 0) * rise / halfW + Vector3.Up).Normalized();
                int a = roofs.Add(V3(e0, eaveLow), nrm, new Vector2(0, slopeLen + o), uv2, tc);
                int bb = roofs.Add(V3(e1, eaveLow), nrm, new Vector2(amax - amin + 2 * o, slopeLen + o), uv2, tc);
                int c = roofs.Add(V3(r1, ridgeY), nrm, new Vector2(amax - amin + 2 * o, 0), uv2, tc);
                int d = roofs.Add(V3(r0, ridgeY), nrm, new Vector2(0, 0), uv2, tc);
                roofs.Quad(a, bb, c, d, nrm);
            }
            // pignons (triangles de mur)
            foreach (float aEnd in new[] { amin, amax })
            {
                Vector2 g0 = P(aEnd, pmin), g1 = P(aEnd, pmax), gr = P(aEnd, pc);
                Vector3 outN = V3(ax * Mathf.Sign(aEnd - (amin + amax) / 2), 0);
                Vector2 uv2w = new(seed, 0);
                int a = walls.Add(V3(g0, eave), outN, new Vector2(0, eave - floorY), uv2w, paint);
                int bb = walls.Add(V3(g1, eave), outN, new Vector2(pmax - pmin, eave - floorY), uv2w, paint);
                int c = walls.Add(V3(gr, ridgeY), outN, new Vector2(halfW, ridgeY - floorY), uv2w, paint);
                walls.Tri(a, bb, c, outN);
            }
        }
        else
        {
            int[] tris = Geometry2D.TriangulatePolygon(pts);
            Color rc = roof == 1 ? new Color(0.6f, 0.58f, 0.55f, 0f) : new Color(tinC.R, tinC.G, tinC.B, 1f);
            float capY(Vector2 p) => roof == 1 ? eave : TopAt(p);
            Vector3 nrm = roof == 2 ? (V3(-perp, 0) * mono / depth + Vector3.Up).Normalized() : Vector3.Up;
            var vi = new int[n];
            for (int i = 0; i < n; i++)
                vi[i] = roofs.Add(V3(pts[i], capY(pts[i])), nrm, new Vector2(pts[i].Dot(ax), pts[i].Dot(perp)), new Vector2(rust, seed), rc);
            if (tris.Length >= 3)
                for (int t = 0; t < tris.Length; t += 3) roofs.Tri(vi[tris[t]], vi[tris[t + 1]], vi[tris[t + 2]], Vector3.Up);
            else
                for (int t = 1; t < n - 1; t++) roofs.Tri(vi[0], vi[t], vi[t + 1], Vector3.Up);
        }

        // collision : enveloppe convexe si la forme est presque convexe, sinon un prisme par triangle
        float top = eave + 0.5f;
        var hull = Geometry2D.ConvexHull(pts);
        float hullArea = Area(hull), area = Area(pts);
        if (hullArea < area * 1.08f + 0.5f)
            body.AddChild(new CollisionShape3D { Shape = new ConvexPolygonShape3D { Points = Prism(pts, baseY, top) } });
        else
        {
            int[] tris = Geometry2D.TriangulatePolygon(pts);
            for (int t = 0; t + 2 < tris.Length; t += 3)
                body.AddChild(new CollisionShape3D { Shape = new ConvexPolygonShape3D { Points = Prism(new[] { pts[tris[t]], pts[tris[t + 1]], pts[tris[t + 2]] }, baseY, top) } });
        }
    }

    private static Vector3[] Prism(Vector2[] pts, float y0, float y1)
    {
        var r = new Vector3[pts.Length * 2];
        for (int i = 0; i < pts.Length; i++) { r[2 * i] = V3(pts[i], y0); r[2 * i + 1] = V3(pts[i], y1); }
        return r;
    }

    private static float Area(Vector2[] p)
    {
        float a = 0;
        for (int i = 0; i < p.Length; i++) a += p[i].X * p[(i + 1) % p.Length].Y - p[(i + 1) % p.Length].X * p[i].Y;
        return Mathf.Abs(a) / 2;
    }

    private static bool IsCcw(Vector2[] p)
    {
        // aire signée dans le repère (x, z) ; build_map.py écrit les anneaux dans le sens trigonométrique de shapely
        float a = 0;
        for (int i = 0; i < p.Length; i++) a += p[i].X * p[(i + 1) % p.Length].Y - p[(i + 1) % p.Length].X * p[i].Y;
        return a > 0;
    }

    // ------------------------------------------------------------------ arbres (positions OSM réelles)
    private void BuildTrees()
    {
        var bins = new Dictionary<Vector2I, List<(Vector3 p, float h, float r, Color c, bool palm)>>();
        var trunks = new StaticBody3D { CollisionLayer = 1, CollisionMask = 0 };
        trunks.AddToGroup("building");
        AddChild(trunks);
        int kept = 0;
        foreach (var t in Map.Trees)
        {
            if (!Map.Inside(t, 6f) || Map.RoadClearance(t) < 1.2f || InBuilding(t, 0.8f)) continue;
            float h = R(3.5f, 7f), r = R(1.8f, 3.4f);
            bool palm = _rng.NextDouble() < 0.18;
            var c = new Color(0.16f + R(-0.03f, 0.05f), 0.36f + R(-0.06f, 0.1f), 0.13f + R(-0.03f, 0.04f));
            var p = V3(t, Map.Height(t) - 0.1f);
            var k = new Vector2I(Mathf.FloorToInt((t.X + Map.Half) / Bin), Mathf.FloorToInt((t.Y + Map.Half) / Bin));
            if (!bins.TryGetValue(k, out var l)) bins[k] = l = new();
            l.Add((p, palm ? h * 1.5f : h, r, c, palm));
            trunks.AddChild(new CollisionShape3D { Shape = new CylinderShape3D { Radius = 0.28f, Height = 3f }, Position = p + Vector3.Up * 1.5f });
            kept++;
        }
        var trunkMesh = new CylinderMesh { TopRadius = 0.16f, BottomRadius = 0.3f, Height = 1f, RadialSegments = 4, Rings = 0, CapTop = false, CapBottom = false };
        var crown = new SphereMesh { Radius = 1f, Height = 1.4f, RadialSegments = 6, Rings = 2 };
        var palmCrown = new SphereMesh { Radius = 1f, Height = 0.35f, RadialSegments = 6, Rings = 1 };
        var leafMat = new StandardMaterial3D { VertexColorUseAsAlbedo = true, Roughness = 1f, AlbedoColor = Colors.White };
        foreach (var (k, l) in bins)
        {
            var mt = new MultiMesh { TransformFormat = MultiMesh.TransformFormatEnum.Transform3D, Mesh = trunkMesh, InstanceCount = l.Count };
            var mc = new MultiMesh { TransformFormat = MultiMesh.TransformFormatEnum.Transform3D, UseColors = true, Mesh = crown, InstanceCount = l.Count(x => !x.palm) };
            var mp = new MultiMesh { TransformFormat = MultiMesh.TransformFormatEnum.Transform3D, UseColors = true, Mesh = palmCrown, InstanceCount = l.Count(x => x.palm) };
            int ic = 0, ip = 0;
            for (int i = 0; i < l.Count; i++)
            {
                var (p, h, r, c, palm) = l[i];
                mt.SetInstanceTransform(i, new Transform3D(Basis.Identity.Scaled(new Vector3(palm ? 0.8f : 1f, h, palm ? 0.8f : 1f)), p + Vector3.Up * h / 2));
                if (palm) { mp.SetInstanceTransform(ip, new Transform3D(Basis.Identity.Scaled(new Vector3(r * 1.1f, r, r * 1.1f)), p + Vector3.Up * h)); mp.SetInstanceColor(ip++, c); }
                else { mc.SetInstanceTransform(ic, new Transform3D(new Basis(Vector3.Up, R(0, 3)).Scaled(new Vector3(r, r * 0.8f, r * R(0.85f, 1.15f))), p + Vector3.Up * (h + r * 0.35f))); mc.SetInstanceColor(ic++, c); }
            }
            AddChild(new MultiMeshInstance3D { Multimesh = mt, MaterialOverride = _wood, VisibilityRangeEnd = 140f });
            AddChild(new MultiMeshInstance3D { Multimesh = mc, MaterialOverride = leafMat, VisibilityRangeEnd = 280f });
            AddChild(new MultiMeshInstance3D { Multimesh = mp, MaterialOverride = leafMat, VisibilityRangeEnd = 280f });
            TriangleCount += l.Count * 8 + mc.InstanceCount * 24;
        }
        GD.Print($"[carte] arbres : {kept}/{Map.Trees.Count} gardés (hors chaussée et bâtiments)");
    }

    // ------------------------------------------------------------------ lieux du jeu (recalés sur les vrais POI)
    private void BuildLandmarks()
    {
        foreach (var (key, lm) in Map.Landmarks)
        {
            Landmarks[key] = V3(lm.Arrive, Map.Height(lm.Arrive) + 0.05f);
            LandmarkLabels[key] = lm.Label;
            float roofTop = Map.Height(lm.P) + 13f;
            Label(V3(lm.P, roofTop), lm.Label, new Color(1f, 0.82f, 0.25f), 0.03f, 96, true, 380f);
            Vector2 d = lm.Dir.LengthSquared() > 0.1f ? lm.Dir.Normalized() : Vector2.Right;
            float w = lm.Edge >= 0 ? Map.Edges[lm.Edge].Width : 8f;
            Vector2 side = Right(d) * (lm.Side >= 0 ? 1f : -1f);
            Vector2 Spot(float alongM, float outM) => lm.Arrive + d * alongM + side * (outM + 1.4f);   // outM : au-delà du bord de chaussée
            switch (key)
            {
                case "Marché Mvog-Mbi":
                    BuildMarketStalls(lm);
                    break;
                case "Station":
                {
                    // auvent rouge + deux pompes, en retrait de la chaussée
                    foreach (float a in new[] { -3f, 3f })
                    {
                        Vector2 p = Spot(a, 3.5f);
                        if (InBuilding(p, 0.5f)) continue;
                        Box(V3(p, Map.Height(p) + 0.9f), new Vector3(0.9f, 1.8f, 0.6f), Mat(new Color(0.15f, 0.15f, 0.15f)), true, "building", null, Mathf.Atan2(d.X, d.Y));
                        Box(V3(p, Map.Height(p) + 1.95f), new Vector3(0.95f, 0.3f, 0.65f), _red, false, null, null, Mathf.Atan2(d.X, d.Y));
                    }
                    Vector2 cpt = Spot(0, 3.5f);
                    Box(V3(cpt, Map.Height(cpt) + 5.2f), new Vector3(8, 0.5f, 13), _red, false, null, null, Mathf.Atan2(d.X, d.Y));
                    Label(V3(cpt, Map.Height(cpt) + 6.2f), "⛽ " + lm.Label, Colors.White, 0.02f, 72, true, 200f);
                    break;
                }
                case "Garage":
                {
                    for (int t = 0; t < 4; t++)
                    {
                        Vector2 p = Spot(-2f + t * 0.9f, 1.0f);
                        AddChild(new MeshInstance3D { Mesh = new TorusMesh { InnerRadius = 0.2f, OuterRadius = 0.38f }, MaterialOverride = Mat(new Color(0.08f, 0.08f, 0.08f)), Position = V3(p, Map.Height(p) + 0.38f), Rotation = new Vector3(Mathf.Pi / 2, Mathf.Atan2(d.X, d.Y), 0) });
                    }
                    Vector2 sp = Spot(2.5f, 1.2f);
                    Label(V3(sp, Map.Height(sp) + 3f), "🔧 Garage de Tonton", Colors.White, 0.015f, 72, true, 150f);
                    break;
                }
                case "Gare routière":
                {
                    var van = _cars.FirstOrDefault(c => c.ResourcePath.Contains("van"));
                    for (int a = 0; a < 2; a++)
                    {
                        Vector2 p = Spot(-6f + a * 7f, 1.8f);
                        if (InBuilding(p, 1.2f)) continue;
                        var m = (a == 0 ? van : _taxi)?.Instantiate<Node3D>();
                        if (m == null) continue;
                        var body = new StaticBody3D { CollisionLayer = 1 << 2, Position = V3(p, Map.Height(p)), Rotation = new Vector3(0, Mathf.Atan2(d.X, d.Y), 0) };
                        body.AddToGroup("vehicle");
                        m.Scale = new Vector3(1.2f, 1.25f, 1.55f);
                        body.AddChild(m);
                        body.AddChild(new CollisionShape3D { Shape = new BoxShape3D { Size = new Vector3(1.8f, 1.7f, 4.2f) }, Position = new Vector3(0, 0.9f, 0) });
                        AddChild(body);
                    }
                    break;
                }
            }
        }
        foreach (var k in new[] { "Station", "Garage", "Marché Mvog-Mbi", "Carrefour" })
            if (!Landmarks.ContainsKey(k)) Landmarks[k] = Vector3.Zero;   // ne devrait pas arriver avec les données livrées
    }

    private void BuildMarketStalls(MapData.Landmark lm)
    {
        var poly = lm.Poly;
        if (poly == null || poly.Length < 3)
        {
            poly = new[] { lm.P + new Vector2(-15, -15), lm.P + new Vector2(15, -15), lm.P + new Vector2(15, 15), lm.P + new Vector2(-15, 15) };
        }
        Vector2 mn = poly[0], mx = poly[0];
        foreach (var p in poly) { mn = mn.Min(p); mx = mx.Max(p); }
        int placed = 0;
        for (float x = mn.X + 3; x < mx.X - 2 && placed < 28; x += 6.5f)
            for (float z = mn.Y + 3; z < mx.Y - 2 && placed < 28; z += 6f)
            {
                var p = new Vector2(x + R(-1, 1), z + R(-1, 1));
                if (!Geometry2D.IsPointInPolygon(p, poly) || InBuilding(p, 1.5f) || Map.RoadClearance(p) < 2.5f) continue;
                float y = Map.Height(p);
                Box(V3(p, y + 0.5f), new Vector3(3f, 1f, 2f), _wood, true, "building", null, R(-0.2f, 0.2f));
                var para = (placed % 2 == 0 ? _parasolA : _parasolB)?.Instantiate<Node3D>();
                if (para != null) { para.Position = V3(p, y); para.Scale = Vector3.One * 3f; AddChild(para); }
                placed++;
            }
        // étals au bord de la route, de part et d'autre de l'entrée du marché (vente sur l'accotement)
        if (lm.Edge >= 0)
        {
            var e = Map.Edges[lm.Edge];
            float s0 = e.Project(lm.Arrive, out _, out _);
            for (float ds = -30f; ds <= 30f && placed < 40; ds += 4.5f)
                foreach (float side in new[] { -1f, 1f })
                {
                    float s = s0 + ds;
                    if (s < 6f || s > e.Length - 6f || Mathf.Abs(ds) < 4f) continue;
                    Vector2 d = e.SmoothDirAt(s);
                    Vector2 p = e.PointAt(s) + Right(d) * side * (e.Width / 2 + (e.Major && e.Paved ? 3.6f : 1.8f));
                    if (InBuilding(p, 1.3f) || Map.RoadClearance(p) < 1.0f) continue;
                    float y = Map.Height(p);
                    Box(V3(p, y + 0.45f), new Vector3(2.2f, 0.9f, 1.4f), _wood, true, "building", null, Mathf.Atan2(d.X, d.Y));
                    var para = (placed % 2 == 0 ? _parasolA : _parasolB)?.Instantiate<Node3D>();
                    if (para != null) { para.Position = V3(p, y); para.Scale = Vector3.One * 2.6f; AddChild(para); }
                    placed++;
                }
        }
        GD.Print($"[carte] marché : {placed} étals");
    }

    private void BuildPoiSigns()
    {
        var landmarkPts = Map.Landmarks.Values.Select(l => l.P).ToList();
        foreach (var poi in Map.Pois)
        {
            if (landmarkPts.Any(p => p.DistanceTo(poi.P) < 5f) || poi.Edge < 0) continue;
            var e = Map.Edges[poi.Edge];
            Vector2 d = poi.Dir.Normalized();
            Vector2 toPoi = (poi.P - poi.Arrive);
            Vector2 side = Right(d) * (toPoi.Dot(Right(d)) >= 0 ? 1f : -1f);
            Vector2 p = poi.Arrive + side * 2.4f;
            if (poi.P.DistanceTo(poi.Arrive) > 60f) continue;
            float y = Map.Height(p) + 3.4f;
            var l = Label(V3(p, y), poi.Name, new Color(1, 1, 1), 0.011f, 64, false, 70f);
            l.Rotation = new Vector3(0, Mathf.Atan2(-side.X, -side.Y), 0);   // face à la chaussée
            l.OutlineModulate = new Color(0.55f, 0.15f, 0.05f);
            l.DoubleSided = true;
        }
    }

    private void BuildBorders()
    {
        float m = Map.Half - 3f, h = 6f;
        foreach (var (c, s) in new[] { (new Vector3(0, 0, -m), new Vector3(2 * m, 1, 1)), (new Vector3(0, 0, m), new Vector3(2 * m, 1, 1)), (new Vector3(-m, 0, 0), new Vector3(1, 1, 2 * m)), (new Vector3(m, 0, 0), new Vector3(1, 1, 2 * m)) })
            Box(c + Vector3.Up * (Map.HMax - Map.HMin) / 2, new Vector3(s.X, Map.HMax - Map.HMin + 2 * h, s.Z), null, true, "building");
    }

    private void BuildNails()
    {
        var nailMat = Mat(new Color(0.8f, 0.8f, 0.82f), 0.3f);
        var cands = Map.Edges.Where(e => e.Length > 30 && e.PointAt(e.Length / 2).Length() < ActiveRadius).ToList();
        for (int n = 0, guard = 0; n < NailBoardCount && guard < 300 && cands.Count > 0; guard++)
        {
            var e = cands[RI(cands.Count)];
            float s = R(8, e.Length - 8), lat = R(-e.Width / 2 + 1, e.Width / 2 - 1);
            Vector2 p = e.PointAt(s) + Right(e.DirAt(s)) * lat;
            if (_holes.Any(h => h.P.DistanceTo(p) < 4) || SpeedBumps.Any(b => new Vector2(b.X, b.Z).DistanceTo(p) < 5)) continue;
            var area = new NailHazard { Position = V3(p, RoadY(e, p)) };
            area.AddChild(new CollisionShape3D { Shape = new BoxShape3D { Size = new Vector3(1.2f, 0.4f, 1.2f) }, Position = new Vector3(0, 0.2f, 0) });
            area.AddChild(new MeshInstance3D { Mesh = new BoxMesh { Size = new Vector3(0.9f, 0.03f, 0.25f) }, MaterialOverride = _wood, Position = new Vector3(0, 0.015f, 0) });
            for (int q = 0; q < 9; q++)
                area.AddChild(new MeshInstance3D { Mesh = new CylinderMesh { TopRadius = 0f, BottomRadius = 0.025f, Height = 0.12f, RadialSegments = 4 }, MaterialOverride = nailMat, Position = new Vector3(R(-0.5f, 0.5f), 0.06f, R(-0.5f, 0.5f)) });
            AddChild(area);
            n++;
        }
    }

    // ------------------------------------------------------------------ places des clients + départ
    private void PlanClientSpots()
    {
        // 1) sur les trottoirs des axes principaux (hauteur du trottoir connue)
        foreach (var sw in Map.Sidewalks)
        {
            float acc = 0;
            for (int i = 1; i < sw.Pts.Length; i++)
            {
                acc += sw.Pts[i].DistanceTo(sw.Pts[i - 1]);
                if (acc < 22f) continue;
                acc = 0;
                Vector2 d = (sw.Pts[i] - sw.Pts[i - 1]).Normalized();
                Vector2 p = sw.Pts[i] + Right(d) * 0.75f;
                if (p.Length() > ActiveRadius || InBuilding(p, 0.6f)) continue;
                Map.Nearest(sw.Pts[i], out int ei, out _, out _);
                float y = Map.Height(sw.Pts[i]) + (ei >= 0 ? RoadLift(Map.Edges[ei]) : 0.04f) + CurbH;
                ClientSpots.Add((new Vector3(p.X, y, p.Y), V3(-Right(d), 0)));
            }
        }
        // 2) au bord des rues sans trottoir (latérite, petites rues goudronnées)
        foreach (var e in Map.Edges)
        {
            if (e.Major && e.Paved) continue;
            if (Map.Component[e.A] != Map.MainComponent) continue;
            for (float s = 10f; s < e.Length - 10f; s += 30f)
                foreach (float side in new[] { -1f, 1f })
                {
                    Vector2 d = e.DirAt(s);
                    Vector2 p = e.PointAt(s) + Right(d) * side * (e.Width / 2 + 0.8f);
                    if (p.Length() > ActiveRadius || InBuilding(p, 0.6f) || Map.RoadClearance(p) < 0.3f) continue;
                    ClientSpots.Add((V3(p, Map.Height(p)), V3(-Right(d) * side, 0)));
                }
        }
        GD.Print($"[carte] {ClientSpots.Count} places de clients");
    }

    private void PlanStart()
    {
        // départ : sur la route du marché, 30 m avant l'arrivée, voie de droite, face au marché
        if (Map.Landmarks.TryGetValue("Marché Mvog-Mbi", out var lm) && lm.Edge >= 0)
        {
            var e = Map.Edges[lm.Edge];
            float s = e.Project(lm.Arrive, out _, out _);
            bool forward = s > 40f;
            float s0 = forward ? s - 30f : Mathf.Min(e.Length - 5f, s + 30f);
            var pose = RoadPose(e.Index, s0, Mathf.Min(2.2f, e.Width / 4), !forward);
            StartTransform = new Transform3D(new Basis(Vector3.Up, pose.yaw), pose.pos + Vector3.Up * 0.35f);
        }
        else
        {
            var e = Map.Edges.OrderBy(x => x.PointAt(x.Length / 2).Length()).First();
            var pose = RoadPose(e.Index, e.Length / 2, 1.5f);
            StartTransform = new Transform3D(new Basis(Vector3.Up, pose.yaw), pose.pos + Vector3.Up * 0.35f);
        }
    }

    // ------------------------------------------------------------------ personnages
    internal int NextCharacterIndex() => CharacterModels.Townsfolk[_characterRng.Next(CharacterModels.Townsfolk.Length)];
    internal float NextCharacterPhase() => (float)_characterRng.NextDouble();

    private void SpawnPedestrians()
    {
        // densité : plus de monde autour du marché (60 % des piétons à moins de 150 m)
        Vector3 mkt = Landmarks.TryGetValue("Marché Mvog-Mbi", out var mk) ? mk : Vector3.Zero;
        var all = ClientSpots.Where(c => c.pos.Length() < 300f).ToList();
        var nearMarket = all.Where(c => c.pos.DistanceTo(mkt) < 150f).ToList();
        var spots = all;
        for (int t = 0, guard = 0; t < PedestrianCount && guard < 400 && spots.Count > 0; guard++)
        {
            var pool = nearMarket.Count > 0 && R(0, 1) < 0.6f ? nearMarket : spots;
            var (pos, toRoad) = pool[RI(pool.Count)];
            Vector3 along = toRoad.Cross(Vector3.Up).Normalized() * (RI(2) == 0 ? 1 : -1);
            Vector3 a = pos, b = pos + along * R(10f, 18f);
            Vector2 b2 = new(b.X, b.Z);
            if (InBuilding(b2, 0.6f) || Map.RoadClearance(b2) < 0.2f) continue;
            b.Y = Mathf.Max(Map.Height(b2), a.Y);
            var ped = new Pedestrian { PointA = a, PointB = b, WalkSpeed = R(1.0f, 1.5f), Name = $"Pieton{t}" };
            ped.Position = a.Lerp(b, R(0, 1)) + Vector3.Up * 0.25f;
            AddPedestrian(ped);
            t++;
        }
        // deux groupes de trois : devant le marché et devant la station
        int g = 0;
        foreach (var key in new[] { "Marché Mvog-Mbi", "Station" })
        {
            if (!Map.Landmarks.TryGetValue(key, out var lm) || lm.Edge < 0) continue;
            var e = Map.Edges[lm.Edge];
            Vector2 d = lm.Dir.Normalized();
            Vector2 side = Right(d) * (lm.Side >= 0 ? 1f : -1f);
            Vector2 c = lm.Arrive + d * (key == "Station" ? -9f : 9f) + side * (1.4f + 1.3f);
            if (InBuilding(c, 1.5f)) c = lm.Arrive + d * (key == "Station" ? -9f : 9f) + side * 2.2f;
            float y = Mathf.Max(Map.Height(c), RoadY(e, lm.Arrive)) + (e.Major && e.Paved ? CurbH : 0f);
            SpawnSidewalkGroup(g++, new Vector3(c.X, y + 0.02f, c.Y), Mathf.Atan2(-side.X, -side.Y));
        }
    }

    private void SpawnSidewalkGroup(int group, Vector3 center, float yaw)
    {
        var models = CharacterModels.Townsfolk.ToList();
        for (int i = 0; i < 3; i++)
        {
            int choice = _characterRng.Next(models.Count);
            AddPedestrian(new Pedestrian
            {
                Name = $"Groupe{group}_{i}",
                SidewalkGroup = group,
                StandingClip = i == 2 ? HumanoidRig.Talk : HumanoidRig.Dance,
                Position = center + new Vector3((i - 1) * 0.94f, 0, i == 1 ? -0.32f : 0).Rotated(Vector3.Up, yaw),
                Rotation = new Vector3(0, yaw + (1 - i) * 0.35f, 0),
            }, models[choice]);
            models.RemoveAt(choice);
        }
    }

    private void AddPedestrian(Pedestrian ped, int modelIndex = -1)
    {
        ped.ModelIndex = modelIndex < 0 ? NextCharacterIndex() : modelIndex;
        ped.AnimationPhase = NextCharacterPhase();
        const float height = 1.39f;
        ped.AddChild(new CollisionShape3D
        {
            Shape = new CapsuleShape3D { Radius = 0.25f, Height = height },
            Position = new Vector3(0, height / 2, 0),
        });
        AddChild(ped);
    }

    private void SpawnTraffic()
    {
        int total = TaxiCount + OtherCarCount;
        var cands = Map.Edges.Where(e => TaxiAI.Drivable(e) && e.Length > 25f && Map.Component[e.A] == Map.MainComponent && e.PointAt(e.Length / 2).Length() < 320f).ToList();
        var used = new List<Vector3>();
        for (int t = 0, guard = 0; t < total && guard < 300 && cands.Count > 0; guard++)
        {
            var e = cands[RI(cands.Count)];
            float s = R(8f, e.Length - 8f);
            bool rev = e.Oneway == 0 ? RI(2) == 0 : e.Oneway < 0;
            var (pos, yaw, _) = RoadPose(e.Index, s, TaxiAI.LaneOffset(e), rev);
            if (used.Any(u => u.DistanceTo(pos) < 14f) || (StartTransform.Origin.DistanceTo(pos) < 18f)) continue;
            used.Add(pos);
            var scene = t < TaxiCount ? _taxi : _cars[RI(_cars.Length)];
            if (scene == null) continue;
            var car = new TaxiAI { Map = Map, City = this, StartEdge = e.Index, StartS = s, StartReverse = rev, CruiseSpeed = R(7f, 9.5f), Player = _player, Name = $"Voiture{t}", Seed = _rng.Next() };
            var model = scene.Instantiate<Node3D>();
            model.Scale = new Vector3(1.2f, 1.25f, 1.55f);
            car.AddChild(model);
            car.AddChild(new CollisionShape3D { Shape = new BoxShape3D { Size = new Vector3(1.8f, 1.6f, 4.2f) }, Position = new Vector3(0, 0.95f, 0) });
            car.Transform = new Transform3D(new Basis(Vector3.Up, yaw), pos);
            AddChild(car);
            t++;
        }
    }
}
