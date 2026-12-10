using System;
using System.Collections.Generic;
using System.Linq;
using Godot;
using BananaLand.Characters;
using BananaLand.Core;
using static BananaLand.Core.CityLayout;

namespace BananaLand.World;

/// <summary>
/// Génère la ville test "Mvog-Mbi" au lancement :
/// - chaussées (dessus à y = 0, épaisseur 10 cm) avec de vrais nids-de-poule (trous dans la géométrie de collision),
/// - blocs surélevés de 15 cm (trottoirs + bordures) : la moto doit réellement "monter" le trottoir,
/// - dos-d'âne (cylindres de collision de 12 cm de haut),
/// - bâtiments Kenney (CC0) avec collisions, enseignes, lieux-repères,
/// - piétons et taxis physiques.
/// Tout est procédural pour garder les scènes légères et modifiables en C#.
/// </summary>
public partial class CityBuilder : Node3D
{
    [Export] public int Seed = 237;
    [Export] public int PedestrianCount = 10;
    [Export] public int TaxiCount = 6;
    [Export] public int OtherCarCount = 3;
    [Export] public int PotholeCount = 22;
    [Export] public int SpeedBumpCount = 10;
    [Export] public int NailBoardCount = 5;
    [Export] public NodePath PlayerPath;

    public static CityBuilder Instance { get; private set; }

    /// <summary>Points d'arrivée des lieux (sur la chaussée, le long du trottoir).</summary>
    public readonly Dictionary<string, Vector3> Landmarks = new();
    /// <summary>Emprises au sol des bâtiments (x0, z0, x1, z1) pour la minicarte.</summary>
    public readonly List<Rect2> Footprints = new();
    public readonly List<Vector3> Potholes = new();
    public readonly List<Vector3> SpeedBumps = new();

    private Random _rng;
    private Random _characterRng;
    private Node3D _player;
    private StandardMaterial3D _asphalt, _laterite, _concrete, _curb, _bump, _line, _grass, _white, _wood;
    private PackedScene[] _buildings;
    private PackedScene _taxi, _parasolA, _parasolB, _awning;
    private PackedScene[] _cars;

    private readonly Dictionary<string, string> _landmarkBlocks = new()
    {
        ["1,1"] = "Marché Mvog-Mbi",
        ["3,0"] = "Station",
        ["0,3"] = "Garage",
        ["4,3"] = "Gare routière",
        ["2,4"] = "Église",
    };

    private static readonly string[] Signs = { "Call-box", "Orange Money", "MTN MoMo", "Pharmacie", "Salon Bella", "Chez Mama Kolo", "Quincaillerie", "Boulangerie", "Snack-bar", "Tailleur", "Poissonnerie", "Vulcanisateur", "Cabaret Le Bon Coin", "Alimentation" };

    private struct Hole { public float S, Lat, Len, Wid; }
    private struct Bump { public float S; }
    private sealed class RoadSeg
    {
        public bool AlongX; public float Center, S0, S1;
        public readonly List<Hole> Holes = new();
        public readonly List<Bump> Bumps = new();
    }
    private readonly List<RoadSeg> _roads = new();

    public override void _Ready()
    {
        Instance = this;
        _rng = new Random(Seed);
        _characterRng = Rng.Seeded(Seed);
        _player = PlayerPath != null && !PlayerPath.IsEmpty ? GetNodeOrNull<Node3D>(PlayerPath) : null;
        LoadAssets();
        MakeMaterials();
        BuildGround();
        PlanRoads();
        foreach (var r in _roads) BuildRoad(r);
        BuildRoadMarkings();
        BuildBlocks();
        BuildRoundabout();
        BuildBorders();
        BuildNails();
        SpawnPedestrians();
        SpawnTraffic();
    }

    // ------------------------------------------------------------------ assets
    private void LoadAssets()
    {
        _buildings = "abcdefghijklmn".Select(c => GD.Load<PackedScene>($"res://assets/models/buildings/building-{c}.glb")).Where(s => s != null).ToArray();
        _taxi = GD.Load<PackedScene>("res://assets/models/vehicles/taxi.glb");
        _cars = new[] { "sedan", "van", "suv", "hatchback-sports" }.Select(n => GD.Load<PackedScene>($"res://assets/models/vehicles/{n}.glb")).Where(s => s != null).ToArray();
        _parasolA = GD.Load<PackedScene>("res://assets/models/props/detail-parasol-a.glb");
        _parasolB = GD.Load<PackedScene>("res://assets/models/props/detail-parasol-b.glb");
        _awning = GD.Load<PackedScene>("res://assets/models/props/detail-awning.glb");
    }

    private StandardMaterial3D Mat(Color c, float rough = 0.9f, float noiseScale = 0f)
    {
        var m = new StandardMaterial3D { AlbedoColor = c, Roughness = rough };
        if (noiseScale > 0f)
        {
            var noise = new FastNoiseLite { NoiseType = FastNoiseLite.NoiseTypeEnum.SimplexSmooth, Frequency = 0.08f, Seed = _rng.Next() };
            m.AlbedoTexture = new NoiseTexture2D { Noise = noise, Width = 256, Height = 256, Seamless = true, ColorRamp = Ramp(c) };
            m.AlbedoColor = Colors.White;
            m.Uv1Triplanar = true;
            m.Uv1Scale = Vector3.One * noiseScale;
        }
        return m;
    }

    private static Gradient Ramp(Color c)
    {
        var g = new Gradient();
        g.SetColor(0, c.Darkened(0.18f));
        g.SetColor(1, c.Lightened(0.10f));
        return g;
    }

    private void MakeMaterials()
    {
        _asphalt = Mat(new Color(0.24f, 0.235f, 0.235f), 0.95f, 0.15f);
        _laterite = Mat(new Color(0.62f, 0.33f, 0.19f), 1f, 0.08f);
        _concrete = Mat(new Color(0.66f, 0.63f, 0.58f), 0.9f, 0.3f);
        _curb = Mat(new Color(0.82f, 0.80f, 0.76f), 0.85f);
        _bump = Mat(new Color(0.93f, 0.76f, 0.12f), 0.8f);
        _line = Mat(new Color(0.92f, 0.92f, 0.88f), 0.7f);
        _grass = Mat(new Color(0.33f, 0.48f, 0.2f), 1f, 0.1f);
        _white = Mat(new Color(0.95f, 0.95f, 0.93f), 0.8f);
        _wood = Mat(new Color(0.45f, 0.28f, 0.15f), 0.9f);
    }

    // ------------------------------------------------------------------ helpers
    private float R(float a, float b) => a + (float)_rng.NextDouble() * (b - a);
    private int RI(int n) => _rng.Next(n);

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

    private static Aabb ComputeAabb(Node3D root)
    {
        Aabb box = new();
        bool first = true;
        void Walk(Node n, Transform3D t)
        {
            if (n is Node3D n3) t *= n3.Transform;
            if (n is MeshInstance3D mi && mi.Mesh != null)
            {
                Aabb a = t * mi.Mesh.GetAabb();
                box = first ? a : box.Merge(a);
                first = false;
            }
            foreach (Node c in n.GetChildren()) Walk(c, t);
        }
        Walk(root, Transform3D.Identity.AffineInverse() * root.Transform.AffineInverse());
        return box;
    }

    // ------------------------------------------------------------------ sol + routes
    private void BuildGround()
    {
        // Sol de base (terre rouge) dont le dessus est à -0,10 m : c'est le fond des nids-de-poule.
        Box(new Vector3(W / 2, -0.35f, W / 2), new Vector3(W + 160, 0.5f, W + 160), _laterite, true, "ground");
    }

    private void PlanRoads()
    {
        for (int k = 0; k <= N; k++)
            _roads.Add(new RoadSeg { AlongX = true, Center = k * C, S0 = -RoadHalf, S1 = W + RoadHalf });
        for (int k = 0; k <= N; k++)
            for (int j = 0; j < N; j++)
                _roads.Add(new RoadSeg { AlongX = false, Center = k * C, S0 = j * C + RoadHalf, S1 = (j + 1) * C - RoadHalf });

        bool Free(RoadSeg r, float s, float half)
        {
            // loin des carrefours
            float m = ((s % C) + C) % C;
            if (m < RoadHalf + 3f + half || m > C - RoadHalf - 3f - half) return false;
            if (s - half < r.S0 + 1f || s + half > r.S1 - 1f) return false;
            return r.Holes.All(h => Mathf.Abs(h.S - s) > 3.5f) && r.Bumps.All(b => Mathf.Abs(b.S - s) > 4f);
        }

        // Dos-d'âne : d'abord devant le marché et l'église, puis au hasard
        for (int n = 0, guard = 0; n < SpeedBumpCount && guard < 500; guard++)
        {
            var r = _roads[RI(_roads.Count)];
            float s = R(r.S0, r.S1);
            if (!Free(r, s, 1f)) continue;
            r.Bumps.Add(new Bump { S = s });
            SpeedBumps.Add(RoadPoint(r, s, 0));
            n++;
        }
        for (int n = 0, guard = 0; n < PotholeCount && guard < 1000; guard++)
        {
            var r = _roads[RI(_roads.Count)];
            float len = R(0.9f, 1.5f), wid = R(0.8f, 1.3f);
            float s = R(r.S0, r.S1);
            float lat = R(-RoadHalf + wid / 2 + 0.4f, RoadHalf - wid / 2 - 0.4f);
            if (!Free(r, s, len / 2)) continue;
            r.Holes.Add(new Hole { S = s, Lat = lat, Len = len, Wid = wid });
            Potholes.Add(RoadPoint(r, s, lat));
            n++;
        }
    }

    private static Vector3 RoadPoint(RoadSeg r, float s, float lat) =>
        r.AlongX ? new Vector3(s, 0, r.Center + lat) : new Vector3(r.Center + lat, 0, s);

    /// <summary>Ajoute un rectangle de chaussée (repère route : s le long, l en travers).</summary>
    private void RoadRect(RoadSeg r, float s0, float s1, float l0, float l1)
    {
        if (s1 - s0 < 0.01f || l1 - l0 < 0.01f) return;
        float sc = (s0 + s1) / 2, lc = (l0 + l1) / 2;
        Vector3 c = RoadPoint(r, sc, lc) + new Vector3(0, -0.05f, 0);
        Vector3 size = r.AlongX ? new Vector3(s1 - s0, 0.1f, l1 - l0) : new Vector3(l1 - l0, 0.1f, s1 - s0);
        Box(c, size, _asphalt, true, "road");
    }

    private void BuildRoad(RoadSeg r)
    {
        float cursor = r.S0;
        foreach (var h in r.Holes.OrderBy(h => h.S))
        {
            float a = h.S - h.Len / 2, b = h.S + h.Len / 2;
            RoadRect(r, cursor, a, -RoadHalf, RoadHalf);
            RoadRect(r, a, b, -RoadHalf, h.Lat - h.Wid / 2);   // de part et d'autre du trou
            RoadRect(r, a, b, h.Lat + h.Wid / 2, RoadHalf);
            cursor = b;
            // bord déchiqueté (visuel) : quelques éclats d'asphalte autour du trou
            for (int i = 0; i < 5; i++)
            {
                float ang = R(0, Mathf.Tau);
                Vector3 p = RoadPoint(r, h.S + Mathf.Cos(ang) * h.Len * 0.55f, h.Lat + Mathf.Sin(ang) * h.Wid * 0.55f);
                Box(p + new Vector3(0, -0.07f, 0), new Vector3(R(0.15f, 0.3f), 0.06f, R(0.15f, 0.3f)), _asphalt, false, null, null, R(0, 3));
            }
        }
        RoadRect(r, cursor, r.S1, -RoadHalf, RoadHalf);

        foreach (var bmp in r.Bumps)
        {
            // Dos-d'âne "à la camerounaise" : cylindre R = 0,9 m enterré, sommet à +12 cm => ~0,9 m de large, bosse franche.
            const float rad = 0.9f, h = 0.12f;
            var body = new StaticBody3D { CollisionLayer = 1, CollisionMask = 0 };
            body.AddToGroup("speed_bump");
            var shape = new CylinderShape3D { Radius = rad, Height = RoadHalf * 2 };
            var col = new CollisionShape3D { Shape = shape };
            var mesh = new MeshInstance3D { Mesh = new CylinderMesh { TopRadius = rad, BottomRadius = rad, Height = RoadHalf * 2, RadialSegments = 48 }, MaterialOverride = _bump };
            body.AddChild(col); body.AddChild(mesh);
            Vector3 p = RoadPoint(r, bmp.S, 0) + new Vector3(0, h - rad, 0);
            body.Position = p;
            // Axe du cylindre en travers de la route
            body.Rotation = r.AlongX ? new Vector3(Mathf.Pi / 2, 0, 0) : new Vector3(0, 0, Mathf.Pi / 2);
            AddChild(body);
            // panneaux
            Label(RoadPoint(r, bmp.S - 6f, RoadHalf + 1.2f) + Vector3.Up * 2.2f, "⚠ Dos-d'âne", new Color(1, 0.85f, 0.2f), 0.35f, 42);
        }
    }

    private void BuildRoadMarkings()
    {
        // Ligne médiane discontinue (MultiMesh : un seul appel de rendu)
        var transforms = new List<Transform3D>();
        foreach (var r in _roads)
            for (float s = r.S0 + 2f; s < r.S1 - 2f; s += 6f)
            {
                float m = ((s % C) + C) % C;
                if (m < RoadHalf + 1f || m > C - RoadHalf - 1f) continue;
                if (r.Bumps.Any(b => Mathf.Abs(b.S - s) < 2f) || r.Holes.Any(h => Mathf.Abs(h.S - s) < 2f && Mathf.Abs(h.Lat) < 1f)) continue;
                Vector3 p = RoadPoint(r, s, 0) + new Vector3(0, 0.005f, 0);
                transforms.Add(new Transform3D(new Basis(Vector3.Up, r.AlongX ? 0 : Mathf.Pi / 2), p));
            }
        var mm = new MultiMesh { TransformFormat = MultiMesh.TransformFormatEnum.Transform3D, Mesh = new BoxMesh { Size = new Vector3(2.5f, 0.01f, 0.15f) }, InstanceCount = transforms.Count };
        for (int i = 0; i < transforms.Count; i++) mm.SetInstanceTransform(i, transforms[i]);
        AddChild(new MultiMeshInstance3D { Multimesh = mm, MaterialOverride = _line });
    }

    // ------------------------------------------------------------------ blocs
    private void BuildBlocks()
    {
        for (int i = 0; i < N; i++)
            for (int j = 0; j < N; j++)
            {
                float x0 = i * C + RoadHalf, x1 = (i + 1) * C - RoadHalf, z0 = j * C + RoadHalf, z1 = (j + 1) * C - RoadHalf;
                float cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sx = x1 - x0, sz = z1 - z0;
                // Dalle surélevée : collision unique, dessus à +0,15 m (trottoir)
                float h = CurbHeight + 0.1f;
                Box(new Vector3(cx, CurbHeight - h / 2, cz), new Vector3(sx, h, sz), _concrete, true, "sidewalk");
                // Bordures (bande claire au bord du trottoir)
                Box(new Vector3(cx, CurbHeight / 2 - 0.045f, z0 + 0.1f), new Vector3(sx, CurbHeight + 0.11f, 0.2f), _curb, false);
                Box(new Vector3(cx, CurbHeight / 2 - 0.045f, z1 - 0.1f), new Vector3(sx, CurbHeight + 0.11f, 0.2f), _curb, false);
                Box(new Vector3(x0 + 0.1f, CurbHeight / 2 - 0.045f, cz), new Vector3(0.2f, CurbHeight + 0.11f, sz), _curb, false);
                Box(new Vector3(x1 - 0.1f, CurbHeight / 2 - 0.045f, cz), new Vector3(0.2f, CurbHeight + 0.11f, sz), _curb, false);
                // Intérieur du bloc (terre / herbe), purement visuel, 1 cm au-dessus du trottoir
                float inset = SidewalkWidth;
                Box(new Vector3(cx, CurbHeight + 0.005f, cz), new Vector3(sx - 2 * inset, 0.01f, sz - 2 * inset), RI(3) == 0 ? _grass : _laterite, false);

                string key = $"{i},{j}";
                if (_landmarkBlocks.TryGetValue(key, out string name)) BuildLandmark(name, x0, z0, x1, z1, j);
                else BuildLots(x0 + inset + 0.5f, z0 + inset + 0.5f, x1 - inset - 0.5f, z1 - inset - 0.5f, cz);
            }
    }

    private void BuildLots(float x0, float z0, float x1, float z1, float cz)
    {
        const int n = 2;
        float qx = (x1 - x0) / n, qz = (z1 - z0) / n;
        for (int a = 0; a < n; a++)
            for (int b = 0; b < n; b++)
            {
                float lx = x0 + a * qx + qx / 2, lz = z0 + b * qz + qz / 2;
                if (_rng.NextDouble() < 0.15) { Tree(new Vector3(lx + R(-3, 3), CurbHeight, lz + R(-3, 3))); continue; }
                bool facesNorth = lz < cz; // façade vers la route la plus proche (en z)
                PlaceBuilding(_buildings[RI(_buildings.Length)], new Vector3(lx, CurbHeight, lz), qx - 3f, qz - 3f, facesNorth ? Mathf.Pi : 0f);
                if (_rng.NextDouble() < 0.5) Tree(new Vector3(lx + R(-qx / 2 + 1, qx / 2 - 1), CurbHeight, facesNorth ? lz - qz / 2 + 0.8f : lz + qz / 2 - 0.8f));
            }
    }

    private void PlaceBuilding(PackedScene scene, Vector3 pos, float maxW, float maxD, float rotY)
    {
        var inst = scene.Instantiate<Node3D>();
        Aabb a = ComputeAabb(inst);
        float s = Mathf.Min(maxW / Mathf.Max(a.Size.X, 0.01f), maxD / Mathf.Max(a.Size.Z, 0.01f));
        s = Mathf.Min(s, 15f / Mathf.Max(a.Size.Y, 0.01f)); // pas plus de 15 m de haut
        s *= R(0.8f, 1f);
        var body = new StaticBody3D { CollisionLayer = 1, CollisionMask = 0, Position = pos, Rotation = new Vector3(0, rotY, 0) };
        body.AddToGroup("building");
        inst.Scale = Vector3.One * s;
        body.AddChild(inst);
        Vector3 size = a.Size * s;
        body.AddChild(new CollisionShape3D { Shape = new BoxShape3D { Size = size }, Position = a.GetCenter() * s });
        AddChild(body);

        // Emprise pour la minicarte (approx. sans rotation : rotations de 0 ou 180°)
        Footprints.Add(new Rect2(pos.X - size.X / 2, pos.Z - size.Z / 2, size.X, size.Z));

        // Enseigne de boutique au rez-de-chaussée
        if (_rng.NextDouble() < 0.55)
        {
            float front = (a.End.Z * s) + 0.15f;
            Vector3 local = new(0, 3.2f, front);
            Vector3 world = pos + new Basis(Vector3.Up, rotY) * local;
            var lbl = Label(world, Signs[RI(Signs.Length)], new Color(1, 1, 1), 0.012f, 64, false);
            lbl.Rotation = new Vector3(0, rotY, 0);
            lbl.OutlineModulate = new Color(0.55f, 0.15f, 0.05f);
        }
    }

    private void Tree(Vector3 p)
    {
        var body = new StaticBody3D { CollisionLayer = 1, CollisionMask = 0, Position = p };
        body.AddToGroup("building");
        float h = R(4f, 6.5f);
        body.AddChild(new CollisionShape3D { Shape = new CylinderShape3D { Radius = 0.3f, Height = h }, Position = new Vector3(0, h / 2, 0) });
        body.AddChild(new MeshInstance3D { Mesh = new CylinderMesh { TopRadius = 0.2f, BottomRadius = 0.32f, Height = h }, MaterialOverride = _wood, Position = new Vector3(0, h / 2, 0) });
        var leaves = new StandardMaterial3D { AlbedoColor = new Color(0.17f, 0.42f + R(-0.05f, 0.08f), 0.16f), Roughness = 1f };
        body.AddChild(new MeshInstance3D { Mesh = new SphereMesh { Radius = R(2f, 3f), Height = R(3f, 4f) }, MaterialOverride = leaves, Position = new Vector3(0, h + 0.8f, 0) });
        AddChild(body);
    }

    public Label3D Label(Vector3 pos, string text, Color color, float pixelSize = 0.02f, int fontSize = 96, bool billboard = true)
    {
        var l = new Label3D
        {
            Text = text, Position = pos, PixelSize = pixelSize, FontSize = fontSize, OutlineSize = 18,
            Modulate = color, OutlineModulate = new Color(0.16f, 0.1f, 0.06f),
            Billboard = billboard ? BaseMaterial3D.BillboardModeEnum.Enabled : BaseMaterial3D.BillboardModeEnum.Disabled,
        };
        AddChild(l);
        return l;
    }

    // ------------------------------------------------------------------ lieux
    private void BuildLandmark(string name, float x0, float z0, float x1, float z1, int j)
    {
        float cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        // point d'arrivée : sur la chaussée nord, le long du trottoir, face au lieu
        Landmarks[name] = new Vector3(cx, 0, j * C + RoadHalf - 1.6f);
        Label(new Vector3(cx, 12f, z0 + 5f), name, new Color(1f, 0.82f, 0.25f), 0.03f, 96);
        float y = CurbHeight;

        switch (name)
        {
            case "Marché Mvog-Mbi":
                for (int a = 0; a < 4; a++)
                    for (int b = 0; b < 3; b++)
                    {
                        var p = new Vector3(x0 + 7 + a * 9.5f, y, z0 + 8 + b * 11);
                        Box(p + new Vector3(0, 0.5f, 0), new Vector3(3.5f, 1f, 2.2f), _wood, true, "building");
                        var para = ((a + b) % 2 == 0 ? _parasolA : _parasolB)?.Instantiate<Node3D>();
                        if (para != null) { para.Position = p; para.Scale = Vector3.One * 3.2f; AddChild(para); }
                        Footprints.Add(new Rect2(p.X - 1.75f, p.Z - 1.1f, 3.5f, 2.2f));
                    }
                break;
            case "Station":
                Box(new Vector3(cx, y + 2.5f, cz + 8), new Vector3(20, 5, 12), _white, true, "building");
                Footprints.Add(new Rect2(cx - 10, cz + 2, 20, 12));
                Box(new Vector3(cx, y + 5.2f, z0 + 7), new Vector3(18, 0.5f, 9), Mat(new Color(0.8f, 0.12f, 0.1f)), false);
                foreach (float dx in new[] { -7f, 7f })
                    foreach (float dz in new[] { 3.5f, 10.5f })
                        Box(new Vector3(cx + dx, y + 2.5f, z0 + dz), new Vector3(0.4f, 5, 0.4f), _white, true, "building");
                foreach (float dx in new[] { -3f, 3f })
                    Box(new Vector3(cx + dx, y + 0.9f, z0 + 7), new Vector3(0.9f, 1.8f, 0.6f), Mat(new Color(0.15f, 0.15f, 0.15f)), true, "building");
                break;
            case "Garage":
                Box(new Vector3(cx, y + 3, cz + 6), new Vector3(24, 6, 14), Mat(new Color(0.36f, 0.43f, 0.5f)), true, "building");
                Footprints.Add(new Rect2(cx - 12, cz - 1, 24, 14));
                Label(new Vector3(cx, y + 6.6f, cz - 1.2f), "🔧 Garage de Tonton", Colors.White, 0.015f, 72, false);
                for (int t = 0; t < 4; t++)
                    AddChild(new MeshInstance3D { Mesh = new TorusMesh { InnerRadius = 0.2f, OuterRadius = 0.38f }, MaterialOverride = Mat(new Color(0.08f, 0.08f, 0.08f)), Position = new Vector3(cx - 9 + t * 0.9f, y + 0.38f, z0 + 3), Rotation = new Vector3(Mathf.Pi / 2, 0, 0) });
                break;
            case "Gare routière":
                Box(new Vector3(cx, y + 2, cz + 9), new Vector3(30, 4, 9), Mat(new Color(0.83f, 0.67f, 0.05f)), true, "building");
                Footprints.Add(new Rect2(cx - 15, cz + 4.5f, 30, 9));
                for (int a = 0; a < 3; a++)
                {
                    var bus = (a == 1 ? _cars.FirstOrDefault(c => c.ResourcePath.Contains("van")) : _taxi)?.Instantiate<Node3D>();
                    if (bus == null) continue;
                    var body = new StaticBody3D { CollisionLayer = 1 << 2, Position = new Vector3(x0 + 9 + a * 10, y, z0 + 7) };
                    body.AddToGroup("vehicle");
                    bus.Scale = new Vector3(1.2f, 1.25f, 1.55f);
                    body.AddChild(bus);
                    body.AddChild(new CollisionShape3D { Shape = new BoxShape3D { Size = new Vector3(1.8f, 1.7f, 4.2f) }, Position = new Vector3(0, 0.9f, 0) });
                    AddChild(body);
                }
                break;
            case "Église":
                Box(new Vector3(cx, y + 5, cz + 2), new Vector3(14, 10, 22), _white, true, "building");
                Box(new Vector3(cx, y + 13, cz - 6), new Vector3(4, 8, 4), _white, true, "building");
                Box(new Vector3(cx, y + 18.5f, cz - 6), new Vector3(0.4f, 3, 0.4f), Mat(new Color(0.35f, 0.17f, 0.43f)), false);
                Box(new Vector3(cx, y + 19.2f, cz - 6), new Vector3(1.6f, 0.4f, 0.4f), Mat(new Color(0.35f, 0.17f, 0.43f)), false);
                Footprints.Add(new Rect2(cx - 7, cz - 9, 14, 22));
                break;
        }
    }

    private void BuildRoundabout()
    {
        var p = new Vector3(2 * C, 0, 2 * C);
        Landmarks["Carrefour"] = p + new Vector3(0, 0, -RoadHalf + 0.5f);
        var body = new StaticBody3D { CollisionLayer = 1, Position = p };
        body.AddToGroup("sidewalk");
        body.AddChild(new CollisionShape3D { Shape = new CylinderShape3D { Radius = 2f, Height = CurbHeight + 0.1f }, Position = new Vector3(0, CurbHeight / 2 - 0.05f, 0) });
        body.AddChild(new MeshInstance3D { Mesh = new CylinderMesh { TopRadius = 2f, BottomRadius = 2f, Height = CurbHeight + 0.1f }, MaterialOverride = _curb, Position = new Vector3(0, CurbHeight / 2 - 0.05f, 0) });
        body.AddChild(new MeshInstance3D { Mesh = new CylinderMesh { TopRadius = 1.8f, BottomRadius = 1.8f, Height = 0.02f }, MaterialOverride = _grass, Position = new Vector3(0, CurbHeight + 0.01f, 0) });
        AddChild(body);
        Label(p + Vector3.Up * 11f, "Carrefour", new Color(1f, 0.82f, 0.25f), 0.03f, 96);
    }

    private void BuildBorders()
    {
        float m = 12f, h = 3f;
        Box(new Vector3(W / 2, h / 2, -m), new Vector3(W + 2 * m, h, 1), null, true, "building");
        Box(new Vector3(W / 2, h / 2, W + m), new Vector3(W + 2 * m, h, 1), null, true, "building");
        Box(new Vector3(-m, h / 2, W / 2), new Vector3(1, h, W + 2 * m), null, true, "building");
        Box(new Vector3(W + m, h / 2, W / 2), new Vector3(1, h, W + 2 * m), null, true, "building");
        for (int t = 0; t < 40; t++)
        {
            float a = R(0, 1);
            Vector3 p = (t % 4) switch
            {
                0 => new Vector3(a * W, -0.1f, -m + 4),
                1 => new Vector3(a * W, -0.1f, W + m - 4),
                2 => new Vector3(-m + 4, -0.1f, a * W),
                _ => new Vector3(W + m - 4, -0.1f, a * W),
            };
            Tree(p);
        }
    }

    private void BuildNails()
    {
        var nailMat = Mat(new Color(0.8f, 0.8f, 0.82f), 0.3f);
        for (int n = 0, guard = 0; n < NailBoardCount && guard < 200; guard++)
        {
            var r = _roads[RI(_roads.Count)];
            float s = R(r.S0 + 4, r.S1 - 4), lat = R(-RoadHalf + 1, RoadHalf - 1);
            if (r.Holes.Any(h => Mathf.Abs(h.S - s) < 4) || r.Bumps.Any(b => Mathf.Abs(b.S - s) < 4)) continue;
            Vector3 p = RoadPoint(r, s, lat);
            var area = new NailHazard { Position = p };
            area.AddChild(new CollisionShape3D { Shape = new BoxShape3D { Size = new Vector3(1.2f, 0.4f, 1.2f) }, Position = new Vector3(0, 0.2f, 0) });
            area.AddChild(new MeshInstance3D { Mesh = new BoxMesh { Size = new Vector3(0.9f, 0.03f, 0.25f) }, MaterialOverride = _wood, Position = new Vector3(0, 0.015f, 0) });
            for (int q = 0; q < 9; q++)
                area.AddChild(new MeshInstance3D { Mesh = new CylinderMesh { TopRadius = 0f, BottomRadius = 0.025f, Height = 0.12f, RadialSegments = 4 }, MaterialOverride = nailMat, Position = new Vector3(R(-0.5f, 0.5f), 0.06f, R(-0.5f, 0.5f)) });
            AddChild(area);
            n++;
        }
    }

    // ------------------------------------------------------------------ personnages
    internal int NextCharacterIndex() => _characterRng.Next(CharacterModels.Count);
    internal float NextCharacterPhase() => (float)_characterRng.NextDouble();

    private void SpawnPedestrians()
    {
        for (int t = 0; t < PedestrianCount; t++)
        {
            int i = RI(N), j = RI(N);
            float x0 = i * C + RoadHalf, x1 = (i + 1) * C - RoadHalf, z0 = j * C + RoadHalf, z1 = (j + 1) * C - RoadHalf;
            float off = SidewalkWidth * 0.5f;
            Vector3 a, b;
            switch (RI(4))
            {
                case 0: a = new Vector3(x0 + 1, CurbHeight, z0 + off); b = new Vector3(x1 - 1, CurbHeight, z0 + off); break;
                case 1: a = new Vector3(x0 + 1, CurbHeight, z1 - off); b = new Vector3(x1 - 1, CurbHeight, z1 - off); break;
                case 2: a = new Vector3(x0 + off, CurbHeight, z0 + 1); b = new Vector3(x0 + off, CurbHeight, z1 - 1); break;
                default: a = new Vector3(x1 - off, CurbHeight, z0 + 1); b = new Vector3(x1 - off, CurbHeight, z1 - 1); break;
            }
            var ped = new Pedestrian { PointA = a, PointB = b, WalkSpeed = R(1.0f, 1.5f), Name = $"Pieton{t}" };
            ped.Position = a.Lerp(b, R(0, 1)) + Vector3.Up * 0.05f;
            AddPedestrian(ped);
        }

        // Deux groupes le long du marché et de la station, à l'intérieur des bordures.
        SpawnSidewalkGroup(0, new Vector3(1.5f * C, CurbHeight, 2 * C - RoadHalf - 1.3f), 0f);
        SpawnSidewalkGroup(1, new Vector3(3.5f * C, CurbHeight, RoadHalf + 1.3f), Mathf.Pi);
    }

    private void SpawnSidewalkGroup(int group, Vector3 center, float yaw)
    {
        var models = Enumerable.Range(0, CharacterModels.Count).ToList();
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
        for (int t = 0; t < total; t++)
        {
            int i = RI(N), j = RI(N);
            var corners = new List<Vector3>
            {
                new(i * C, 0, j * C), new((i + 1) * C, 0, j * C), new((i + 1) * C, 0, (j + 1) * C), new(i * C, 0, (j + 1) * C),
            };
            if (_rng.NextDouble() < 0.5) corners.Reverse();
            var pts = new List<Vector3>();
            for (int k = 0; k < 4; k++)
            {
                Vector3 prev = corners[(k + 3) % 4], cur = corners[k], next = corners[(k + 1) % 4];
                Vector3 d1 = (cur - prev).Normalized(), d2 = (next - cur).Normalized();
                Vector3 r1 = new(-d1.Z, 0, d1.X), r2 = new(-d2.Z, 0, d2.X); // droite de la direction
                pts.Add(cur + (r1 + r2) * LaneOffset);
            }
            // départ au milieu d'un côté pour ne pas apparaître dans un carrefour
            int startSide = RI(4);
            Vector3 start = pts[startSide].Lerp(pts[(startSide + 1) % 4], R(0.3f, 0.7f));
            var ordered = new List<Vector3>();
            for (int k = 1; k <= 4; k++) ordered.Add(pts[(startSide + k) % 4]);

            var scene = t < TaxiCount ? _taxi : _cars[RI(_cars.Length)];
            if (scene == null) continue;
            var car = new TaxiAI { Waypoints = new List<Vector3> { start }.Concat(ordered).ToList(), CruiseSpeed = R(7f, 9.5f), Player = _player, Name = $"Voiture{t}" };
            car.Waypoints.RemoveAt(0);
            car.Waypoints.Insert(0, start);
            var model = scene.Instantiate<Node3D>();
            model.Scale = new Vector3(1.2f, 1.25f, 1.55f);
            car.AddChild(model);
            car.AddChild(new CollisionShape3D { Shape = new BoxShape3D { Size = new Vector3(1.8f, 1.6f, 4.2f) }, Position = new Vector3(0, 0.95f, 0) });
            Vector3 dir = (ordered[0] - start).Normalized();
            car.Transform = new Transform3D(new Basis(Vector3.Up, Mathf.Atan2(dir.X, dir.Z)), start);
            AddChild(car);
        }
    }
}
