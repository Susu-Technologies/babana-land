using System;
using System.Collections.Generic;
using System.Linq;
using Godot;

namespace BananaLand.World;

/// <summary>
/// Habillage du quartier (partie de <see cref="CityBuilder"/>) :
/// 1) DENSITÉ — OSM ne connaît qu'une partie des maisons de Mvog-Mbi : on comble les terrains vides
///    (hors routes, eau, terrains de sport) par de petites maisons en parpaings et tôles, orientées vers
///    la rue la plus proche, plus serrées près du marché et des axes, à un ou deux niveaux.
/// 2) TOPOGRAPHIE — sur les pistes taillées dans la colline (dévers > 1,6 m d'un bord à l'autre),
///    un muret de soutènement en moellons côté amont ; les maisons posées en pente gardent leurs fondations.
/// 3) OBJETS — étals du marché (table, parasol, marchandise), call-box sous parasol, vendeurs de
///    zoua-zoua (bouteilles d'essence), braiseurs de poisson (fût + braise + fumée), poteaux électriques
///    et câbles, tas d'ordures, pousse-pousse, benskins garés au carrefour, panneaux peints.
///    Placés sur les bas-côtés et trottoirs, jamais sur la chaussée, loin des carrefours (on doit pouvoir
///    tourner), des clients et des entrées de lieux. Tout est en MultiMesh (un draw call par type de pièce).
/// </summary>
public partial class CityBuilder
{
    [Export] public int InfillMax = 900;
    [Export] public float InfillRadius = 480f;

    private sealed class PieceSet
    {
        public string Type;
        public Mesh Mesh;
        public float VisEnd;
        public bool Shadow;
        public readonly List<Transform3D> Xf = new();
        public readonly List<Color> Col = new();
        public void Add(Transform3D xf, Color c) { Xf.Add(xf); Col.Add(c); }
    }

    private readonly Dictionary<string, PieceSet> _pieces = new();
    private StaticBody3D _propBody;
    private readonly List<Vector2> _propSpots = new();
    private Vector2 _marketP;

    // ================================================================== 1) densité
    private void DensifyBuildings()
    {
        // tirage aléatoire à part : la position des dangers (nids-de-poule, dos-d'âne) reste celle d'avant
        var keep = _rng; _rng = new Random(Seed * 31 + 7);
        try { DensifyBuildingsCore(); } finally { _rng = keep; }
    }

    private void DensifyBuildingsCore()
    {
        var blocked = Map.Areas.Where(a => a.Kind is "water" or "pitch" or "parking" or "market" or "forest").Select(a => a.Pts).ToList();
        Vector2 market = Map.Landmarks.Values.FirstOrDefault(l => l.Label.Contains("Marché"))?.P ?? Vector2.Zero;
        int added = 0;
        const float step = 8.5f;
        var cand = new List<Vector2>();
        for (float x = -InfillRadius; x <= InfillRadius; x += step)
        for (float z = -InfillRadius; z <= InfillRadius; z += step)
        {
            var p = new Vector2(x + R(-2.5f, 2.5f), z + R(-2.5f, 2.5f));
            if (p.Length() > InfillRadius || !Map.Inside(p, 10f)) continue;
            cand.Add(p);
        }
        // les plus proches des rues et du marché d'abord
        cand = cand.OrderBy(p => Mathf.Min(Map.RoadClearance(p), 40f) + p.DistanceTo(market) * 0.04f + R(0, 6f)).ToList();
        foreach (var p in cand)
        {
            if (added >= InfillMax) break;
            float clear = Map.RoadClearance(p);
            if (clear < 4.5f || clear > 70f) continue;
            if (blocked.Any(poly => Geometry2D.IsPointInPolygon(p, poly))) continue;
            if (InBuilding(p, 3.2f)) continue;
            // orientation : façade vers la rue la plus proche
            if (!Map.Nearest(p, out int e, out float s, out _)) continue;
            Vector2 d = Map.Edges[e].DirAt(s);
            float w = R(5f, 8.5f), dp = R(5.5f, 9f);
            // ne déborde ni sur la rue ni sur un voisin
            Vector2 ax = d, pe = new(-d.Y, d.X);
            var pts = new[] { p - ax * w / 2 - pe * dp / 2, p + ax * w / 2 - pe * dp / 2, p + ax * w / 2 + pe * dp / 2, p - ax * w / 2 + pe * dp / 2 };
            bool ok = true;
            foreach (var c in pts) if (Map.RoadClearance(c) < 1.8f || InBuilding(c, 0.9f) || !Map.Inside(c, 6f)) { ok = false; break; }
            if (!ok) continue;
            float slope = Mathf.Abs(Map.Height(pts[0]) - Map.Height(pts[2])) + Mathf.Abs(Map.Height(pts[1]) - Map.Height(pts[3]));
            if (slope > 4.5f) continue;   // trop raide : ravin
            bool nearMarket = p.DistanceTo(market) < 220f;
            var b = new MapData.Building
            {
                Levels = RI(nearMarket ? 3 : 5) == 0 ? 2 : 1,
                Roof = RI(4) == 0 ? 0 : 2,     // surtout des toits à un pan en tôle
                Color = RI(64), Kind = 0, Pts = pts,
            };
            Map.Buildings.Add(b);
            Vector2 mn = pts[0], mx = pts[0];
            foreach (var c in pts) { mn = mn.Min(c); mx = mx.Max(c); }
            _bldIndex.Add((new Rect2(mn, mx - mn), pts));
            added++;
        }
        GD.Print($"[habillage] {added} maisons ajoutées (densité), {Map.Buildings.Count} bâtiments au total");
    }

    // ================================================================== 2) + 3) murets et objets
    private void BuildDressing()
    {
        var keep = _rng; _rng = new Random(Seed * 31 + 11);
        try { BuildDressingCore(); } finally { _rng = keep; }
    }

    private void BuildDressingCore()
    {
        _propBody = new StaticBody3D { Name = "PropsBody" };
        AddChild(_propBody);
        _marketP = Landmarks.TryGetValue("Marché Mvog-Mbi", out var mk) ? new Vector2(mk.X, mk.Z) : Vector2.Zero;
        foreach (var c in ClientSpots) _propSpots.Add(new Vector2(c.pos.X, c.pos.Z));
        _propSpots.Add(new Vector2(StartTransform.Origin.X, StartTransform.Origin.Z));
        foreach (var l in Map.Landmarks.Values) _propSpots.Add(l.Arrive);

        int walls = BuildRetainingWalls();
        int stalls = BuildMarketStalls();
        var counts = BuildRoadsideProps();
        BuildPolesAndWires();
        FlushPieces();
        GD.Print($"[habillage] murets {walls} m, étals {stalls}, " + string.Join(", ", counts.Select(kv => $"{kv.Key} {kv.Value}")));
    }

    private bool FreeSpot(Vector2 p, float r)
    {
        foreach (var q in _propSpots) if (q.DistanceSquaredTo(p) < r * r) return false;
        return true;
    }

    private Transform3D Xf(Vector2 p, float yaw, float y, Vector3 scale, float up = 0f)
    {
        var b = new Basis(Vector3.Up, yaw).Scaled(scale);
        return new Transform3D(b, new Vector3(p.X, Map.Height(p) + y + up, p.Y));
    }

    private readonly Dictionary<string, Mesh> _pieceMeshes = new();

    /// <summary>Range la pièce dans un MultiMesh par type et par case de 80 m (la distance d'affichage se juge par case).</summary>
    private void Piece(string type, Func<Mesh> make, Transform3D xf, Color c, float visEnd = 140f, bool shadow = false)
    {
        int cx = Mathf.FloorToInt(xf.Origin.X / 80f), cz = Mathf.FloorToInt(xf.Origin.Z / 80f);
        string key = $"{type}|{cx}|{cz}";
        if (!_pieceMeshes.TryGetValue(type, out var mesh)) _pieceMeshes[type] = mesh = make();
        if (!_pieces.TryGetValue(key, out var set)) _pieces[key] = set = new PieceSet { Type = type, Mesh = mesh, VisEnd = visEnd, Shadow = shadow };
        set.Add(xf, c);
    }

    /// <summary>Pièce posée dans le repère d'un objet (origine au sol, yaw).</summary>
    private void Part(string key, Func<Mesh> make, Vector2 p, float yaw, Vector3 local, Vector3 size, Color c, float visEnd = 140f, bool shadow = false, Basis? rot = null)
    {
        Vector3 off = new Basis(Vector3.Up, yaw) * local;
        Vector2 q = p + new Vector2(off.X, off.Z);
        var basis = new Basis(Vector3.Up, yaw) * (rot ?? Basis.Identity);
        var xf = new Transform3D(basis.Scaled(size), new Vector3(q.X, Map.Height(p) + off.Y, q.Y));
        Piece(key, make, xf, c, visEnd, shadow);
    }

    private void Collider(Vector2 p, float yaw, Vector3 size, float y0 = 0f)
    {
        var cs = new CollisionShape3D { Shape = new BoxShape3D { Size = size } };
        _propBody.AddChild(cs);
        cs.GlobalTransform = new Transform3D(new Basis(Vector3.Up, yaw), new Vector3(p.X, Map.Height(p) + y0 + size.Y / 2, p.Y));
    }

    private static Mesh UnitBox() => new BoxMesh { Size = Vector3.One };
    private static Mesh UnitCyl() => new CylinderMesh { TopRadius = 0.5f, BottomRadius = 0.5f, Height = 1f, RadialSegments = 8, Rings = 1 };
    private static Mesh Cone() => new CylinderMesh { TopRadius = 0.02f, BottomRadius = 0.5f, Height = 1f, RadialSegments = 8, Rings = 1, CapBottom = false };

    private static readonly Color[] Parasol = { new(0.95f, 0.78f, 0.15f), new(0.1f, 0.55f, 0.3f), new(0.85f, 0.2f, 0.15f), new(0.15f, 0.4f, 0.8f), new(0.95f, 0.55f, 0.1f), new(0.9f, 0.9f, 0.85f) };
    private static readonly Color[] Goods =
    {
        new(0.95f, 0.8f, 0.2f), new(0.55f, 0.7f, 0.2f), new(0.85f, 0.15f, 0.1f), new(0.45f, 0.25f, 0.1f),
        new(0.95f, 0.5f, 0.1f), new(0.3f, 0.55f, 0.15f), new(0.8f, 0.75f, 0.6f),
    };
    private static readonly Color Wood = new(0.45f, 0.3f, 0.17f), Metal = new(0.3f, 0.31f, 0.32f), Stone = new(0.55f, 0.47f, 0.4f);

    // ------------------------------------------------------------------ murets de soutènement
    private int BuildRetainingWalls()
    {
        float total = 0f;
        foreach (var e in Map.Edges)
        {
            if (e.Pts[0].Length() > InfillRadius && e.Pts[^1].Length() > InfillRadius) continue;
            for (float s = 3f; s < e.Length - 3f; s += 4f)
            {
                Vector2 p = e.PointAt(s), d = e.DirAt(s), n = new(-d.Y, d.X);
                float off = e.Width / 2 + 1.4f;
                float hl = Map.Height(p + n * off), hr = Map.Height(p - n * off), hc = Map.Height(p);
                float diff = hl - hr;
                if (Mathf.Abs(diff) < 1.6f) continue;
                Vector2 up = diff > 0 ? n : -n;
                Vector2 q = p + up * (e.Width / 2 + 0.9f);
                if (InBuilding(q, 0.4f) || Map.RoadClearance(q) < 0.6f) continue;
                float h = Mathf.Clamp(Map.Height(q + up * 1.5f) - hc + 0.3f, 0.6f, 2.4f);
                float yaw = Mathf.Atan2(d.X, d.Y);
                var xf = new Transform3D(new Basis(Vector3.Up, yaw).Scaled(new Vector3(0.45f, h, 4.1f)), new Vector3(q.X, hc + h / 2 - 0.15f, q.Y));
                Piece("wall", UnitBox, xf, Stone.Darkened(R(0f, 0.15f)), 220f, true);
                Collider(q, yaw, new Vector3(0.45f, h, 4.1f), hc - Map.Height(q) - 0.15f);
                total += 4f;
            }
        }
        return Mathf.RoundToInt(total);
    }

    // ------------------------------------------------------------------ marché : étals serrés dans l'enceinte et autour
    private int BuildMarketStalls()
    {
        int n = 0;
        var market = Map.Areas.FirstOrDefault(a => a.Kind == "market");
        if (market != null)
        {
            Vector2 mn = market.Pts[0], mx = market.Pts[0];
            foreach (var p in market.Pts) { mn = mn.Min(p); mx = mx.Max(p); }
            for (float x = mn.X + 2f; x < mx.X; x += 3.4f)
            for (float z = mn.Y + 2f; z < mx.Y; z += 3.0f)
            {
                var p = new Vector2(x + R(-0.4f, 0.4f), z + R(-0.4f, 0.4f));
                if (!Geometry2D.IsPointInPolygon(p, market.Pts) || InBuilding(p, 0.8f) || Map.RoadClearance(p) < 1.5f || !FreeSpot(p, 2.5f)) continue;
                if (RI(5) == 0) continue;   // allées
                Stall(p, (RI(2) == 0 ? 0f : Mathf.Pi / 2) + R(-0.1f, 0.1f));
                n++;
            }
        }
        // bas-côtés à moins de 170 m du marché : de plus en plus rares en s'éloignant
        foreach (var e in Map.Edges)
            for (float s = 9f; s < e.Length - 9f; s += 4.2f)
                for (int side = -1; side <= 1; side += 2)
                {
                    Vector2 c = e.PointAt(s), d = e.DirAt(s), nn = new Vector2(-d.Y, d.X) * side;
                    Vector2 p = c + nn * (e.Width / 2 + 1.9f);
                    float dm = p.DistanceTo(_marketP);
                    if (dm > 170f || R(0, 1) > Mathf.Exp(-dm / 45f) * 0.55f) continue;
                    if (InBuilding(p, 0.7f) || Map.RoadClearance(p) < 1.2f || !FreeSpot(p, 2.6f)) continue;
                    Stall(p, Mathf.Atan2(nn.X, nn.Y) + Mathf.Pi);
                    n++;
                }
        return n;
    }

    private void Stall(Vector2 p, float yaw)
    {
        _propSpots.Add(p);
        Color top = new Color(0.6f, 0.45f, 0.3f).Darkened(R(0f, 0.25f));
        Part("stall_top", UnitBox, p, yaw, new Vector3(0, 0.82f, 0), new Vector3(1.7f, 0.07f, 0.85f), top, 150f, true);
        foreach (var (lx, lz) in new[] { (-0.78f, -0.36f), (0.78f, -0.36f), (-0.78f, 0.36f), (0.78f, 0.36f) })
            Part("stall_leg", UnitBox, p, yaw, new Vector3(lx, 0.4f, lz), new Vector3(0.06f, 0.8f, 0.06f), Wood, 90f);
        // marchandise : tas de tomates, plantains, macabo, piment…
        for (int i = 0; i < 5; i++)
        {
            float sx = R(0.15f, 0.32f), sy = R(0.08f, 0.2f);
            Part("goods", UnitBox, p, yaw + R(-0.4f, 0.4f), new Vector3(-0.6f + i * 0.3f, 0.86f + sy / 2, R(-0.2f, 0.2f)), new Vector3(sx, sy, sx * R(0.7f, 1.3f)), Goods[RI(Goods.Length)], 90f);
        }
        if (RI(3) != 0)
        {
            Color pc = Parasol[RI(Parasol.Length)];
            Part("parasol_pole", UnitCyl, p, yaw, new Vector3(0.75f, 1.2f, 0.3f), new Vector3(0.04f, 2.4f, 0.04f), Metal, 140f);
            Part("parasol", Cone, p, yaw, new Vector3(0.75f, 2.35f, 0.3f), new Vector3(2.3f, 0.45f, 2.3f), pc, 200f, true);
        }
        else
        {
            // bâche tendue sur quatre perches
            Part("stall_leg", UnitBox, p, yaw, new Vector3(-0.85f, 1.05f, -0.45f), new Vector3(0.05f, 2.1f, 0.05f), Wood, 90f);
            Part("stall_leg", UnitBox, p, yaw, new Vector3(0.85f, 1.05f, -0.45f), new Vector3(0.05f, 2.1f, 0.05f), Wood, 90f);
            Part("tarp", UnitBox, p, yaw, new Vector3(0, 2.05f, 0f), new Vector3(2.0f, 0.03f, 1.4f), Parasol[RI(Parasol.Length)], 200f, true,
                new Basis(Vector3.Right, 0.18f));
        }
        Collider(p, yaw, new Vector3(1.7f, 0.9f, 0.85f));
    }

    // ------------------------------------------------------------------ bas-côtés : call-box, zoua-zoua, braiseurs, ordures, pousse-pousse
    private Dictionary<string, int> BuildRoadsideProps()
    {
        var counts = new Dictionary<string, int> { ["call-box"] = 0, ["zoua-zoua"] = 0, ["braiseurs"] = 0, ["ordures"] = 0, ["pousse-pousse"] = 0, ["benskins garés"] = 0, ["panneaux"] = 0 };
        string[] signs = { "CRÉDIT • TRANSFERT", "COIFFURE DAME", "VULCANISATEUR", "CALL-BOX", "SOYA ICI", "ATELIER COUTURE", "BEIGNETS HARICOTS", "PHOTOCOPIE" };
        int smokes = 0;
        foreach (var e in Map.Edges)
        {
            if (e.Pts[0].Length() > ActiveRadius && e.Pts[^1].Length() > ActiveRadius) continue;
            for (float s = 10f; s < e.Length - 10f; s += 7f)
                for (int side = -1; side <= 1; side += 2)
                {
                    Vector2 c = e.PointAt(s), d = e.DirAt(s), nn = new Vector2(-d.Y, d.X) * side;
                    Vector2 p = c + nn * (e.Width / 2 + R(1.5f, 2.3f));
                    if (p.Length() > ActiveRadius) continue;
                    float busy = e.Major ? 1f : e.Paved ? 0.55f : 0.3f;
                    busy *= 0.5f + Mathf.Exp(-p.DistanceTo(_marketP) / 200f);
                    if (R(0, 1) > 0.32f * busy) continue;
                    if (InBuilding(p, 0.8f) || Map.RoadClearance(p) < 1.1f || !FreeSpot(p, 3f)) continue;
                    float yaw = Mathf.Atan2(nn.X, nn.Y) + Mathf.Pi;   // face à la route
                    _propSpots.Add(p);
                    int kind = RI(100);
                    if (kind < 26) { CallBox(p, yaw); counts["call-box"]++; }
                    else if (kind < 46) { ZouaZoua(p, yaw); counts["zoua-zoua"]++; }
                    else if (kind < 60) { Braiseur(p, yaw, smokes++ < 8); counts["braiseurs"]++; }
                    else if (kind < 72) { Trash(p); counts["ordures"]++; }
                    else if (kind < 82) { Cart(p, yaw + Mathf.Pi / 2); counts["pousse-pousse"]++; }
                    else if (kind < 90 && e.Major) { Billboard(p + nn * 0.6f, yaw, signs[RI(signs.Length)]); counts["panneaux"]++; }
                    else { ParkedMoto(p, yaw + Mathf.Pi / 2 + R(-0.3f, 0.3f)); counts["benskins garés"]++; }
                }
        }
        // stationnement de benskins au carrefour de Mvog-Mbi : une file de motos en épi
        if (Landmarks.TryGetValue("Carrefour", out var cr) || Landmarks.Keys.FirstOrDefault(k => k.Contains("Carrefour")) is string ck && Landmarks.TryGetValue(ck, out cr))
        {
            Vector2 c = new(cr.X, cr.Z);
            if (Map.Nearest(c, out int ei, out float si, out _))
            {
                var e = Map.Edges[ei];
                Vector2 d = e.DirAt(si), nn = new(-d.Y, d.X);
                for (int i = 0; i < 7; i++)
                {
                    Vector2 p = c + nn * (e.Width / 2 + 1.6f) + d * (6f + i * 1.0f);
                    if (InBuilding(p, 0.5f) || Map.RoadClearance(p) < 0.9f) continue;
                    ParkedMoto(p, Mathf.Atan2(nn.X, nn.Y) + 0.5f);
                    counts["benskins garés"]++;
                }
            }
        }
        return counts;
    }

    private void CallBox(Vector2 p, float yaw)
    {
        Part("stall_top", UnitBox, p, yaw, new Vector3(0, 0.75f, 0), new Vector3(0.8f, 0.05f, 0.55f), new Color(0.9f, 0.85f, 0.75f), 150f, true);
        Part("stall_leg", UnitBox, p, yaw, new Vector3(0, 0.37f, 0), new Vector3(0.7f, 0.74f, 0.45f), new Color(0.2f, 0.45f, 0.7f), 120f);
        Part("goods", UnitBox, p, yaw, new Vector3(-0.15f, 0.82f, 0), new Vector3(0.12f, 0.08f, 0.22f), new Color(0.1f, 0.1f, 0.1f), 60f);   // téléphones
        Part("goods", UnitBox, p, yaw, new Vector3(0.18f, 0.82f, 0), new Vector3(0.14f, 0.08f, 0.24f), new Color(0.95f, 0.8f, 0.1f), 60f);  // cartes de recharge
        Part("chair", UnitBox, p, yaw, new Vector3(0, 0.23f, -0.6f), new Vector3(0.42f, 0.46f, 0.42f), Parasol[RI(Parasol.Length)], 90f);
        Part("parasol_pole", UnitCyl, p, yaw, new Vector3(0.3f, 1.1f, -0.2f), new Vector3(0.04f, 2.2f, 0.04f), Metal, 140f);
        Part("parasol", Cone, p, yaw, new Vector3(0.3f, 2.2f, -0.2f), new Vector3(2.0f, 0.4f, 2.0f), Parasol[RI(4)], 200f, true);
        Collider(p, yaw, new Vector3(0.8f, 0.8f, 0.6f));
    }

    private void ZouaZoua(Vector2 p, float yaw)
    {
        Part("stall_top", UnitBox, p, yaw, new Vector3(0, 0.6f, 0), new Vector3(0.9f, 0.05f, 0.5f), Wood, 150f, true);
        Part("stall_leg", UnitBox, p, yaw, new Vector3(0, 0.29f, 0), new Vector3(0.8f, 0.58f, 0.06f), Wood, 90f);
        for (int i = 0; i < 8; i++)   // bouteilles d'essence de contrebande, couleur ambre
            Part("bottle", UnitCyl, p, yaw, new Vector3(-0.35f + (i % 4) * 0.23f, 0.79f, i < 4 ? -0.1f : 0.12f), new Vector3(0.11f, 0.34f, 0.11f),
                new Color(0.95f, 0.62f, 0.12f), 70f);
        Part("bidon", UnitBox, p, yaw, new Vector3(0.65f, 0.22f, 0.1f), new Vector3(0.28f, 0.44f, 0.2f), new Color(0.9f, 0.75f, 0.1f), 90f);
        Part("funnel", Cone, p, yaw, new Vector3(0.65f, 0.52f, 0.1f), new Vector3(0.18f, 0.16f, 0.18f), new Color(0.85f, 0.85f, 0.85f), 50f, false, new Basis(Vector3.Right, Mathf.Pi));
        Collider(p, yaw, new Vector3(0.9f, 0.7f, 0.5f));
    }

    private void Braiseur(Vector2 p, float yaw, bool smoke)
    {
        Part("drum", UnitCyl, p, yaw, new Vector3(0, 0.62f, 0), new Vector3(0.6f, 0.45f, 0.6f), new Color(0.18f, 0.18f, 0.18f), 150f, true);
        Part("stall_leg", UnitBox, p, yaw, new Vector3(0, 0.2f, 0), new Vector3(0.5f, 0.4f, 0.5f), Metal, 90f);
        Part("embers", UnitBox, p, yaw, new Vector3(0, 0.86f, 0), new Vector3(0.5f, 0.03f, 0.5f), new Color(1f, 0.35f, 0.08f), 120f);
        Part("goods", UnitBox, p, yaw, new Vector3(-0.1f, 0.9f, 0.05f), new Vector3(0.38f, 0.05f, 0.12f), new Color(0.55f, 0.4f, 0.25f), 60f);   // poisson
        Part("goods", UnitBox, p, yaw, new Vector3(0.12f, 0.9f, -0.1f), new Vector3(0.36f, 0.05f, 0.12f), new Color(0.5f, 0.35f, 0.2f), 60f);
        Part("chair", UnitBox, p, yaw, new Vector3(0, 0.2f, -0.75f), new Vector3(0.4f, 0.4f, 0.4f), Parasol[RI(Parasol.Length)], 90f);
        Collider(p, yaw, new Vector3(0.65f, 0.9f, 0.65f));
        if (!smoke) return;
        var mat = new StandardMaterial3D
        {
            ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded, Transparency = BaseMaterial3D.TransparencyEnum.Alpha,
            VertexColorUseAsAlbedo = true, BillboardMode = BaseMaterial3D.BillboardModeEnum.Particles,
            AlbedoTexture = new GradientTexture2D { Width = 32, Height = 32, Fill = GradientTexture2D.FillEnum.Radial, FillFrom = new Vector2(0.5f, 0.5f), FillTo = new Vector2(1f, 0.5f),
                Gradient = new Gradient { Colors = new[] { new Color(1, 1, 1, 1), new Color(1, 1, 1, 0) }, Offsets = new[] { 0f, 1f } } },
        };
        var ramp = new Gradient { Colors = new[] { new Color(0.75f, 0.75f, 0.75f, 0.45f), new Color(0.6f, 0.6f, 0.6f, 0f) }, Offsets = new[] { 0f, 1f } };
        var fx = new CpuParticles3D
        {
            Amount = 14, Lifetime = 3.2f, Mesh = new QuadMesh { Size = new Vector2(0.7f, 0.7f), Material = mat },
            Direction = Vector3.Up, Spread = 12f, InitialVelocityMin = 0.4f, InitialVelocityMax = 0.8f, Gravity = new Vector3(0.25f, 0.15f, 0.1f),
            ColorRamp = ramp, ScaleAmountMin = 0.6f, ScaleAmountMax = 1.4f, VisibilityRangeEnd = 90f,
            CastShadow = GeometryInstance3D.ShadowCastingSetting.Off,
            Position = new Vector3(p.X, Map.Height(p) + 1.0f, p.Y),
        };
        AddChild(fx);
    }

    private void Trash(Vector2 p)
    {
        for (int i = 0; i < 6; i++)
            Piece("trash", UnitBox, Xf(p + new Vector2(R(-0.8f, 0.8f), R(-0.8f, 0.8f)), R(0, 6.3f), 0.05f, new Vector3(R(0.3f, 0.7f), R(0.1f, 0.35f), R(0.3f, 0.7f))),
                new[] { new Color(0.25f, 0.22f, 0.2f), new Color(0.15f, 0.3f, 0.6f), new Color(0.8f, 0.8f, 0.78f), new Color(0.4f, 0.32f, 0.2f), new Color(0.2f, 0.45f, 0.2f) }[RI(5)], 110f);
    }

    private void Cart(Vector2 p, float yaw)
    {
        Part("cart", UnitBox, p, yaw, new Vector3(0, 0.62f, 0), new Vector3(0.95f, 0.08f, 1.9f), Wood.Lightened(0.1f), 140f, true);
        Part("cart", UnitBox, p, yaw, new Vector3(0, 0.62f, -1.4f), new Vector3(0.06f, 0.06f, 1.0f), Wood, 140f);   // brancard
        Part("wheel", UnitCyl, p, yaw, new Vector3(-0.52f, 0.33f, 0.2f), new Vector3(0.62f, 0.08f, 0.62f), new Color(0.12f, 0.12f, 0.12f), 120f, false, new Basis(Vector3.Forward, Mathf.Pi / 2));
        Part("wheel", UnitCyl, p, yaw, new Vector3(0.52f, 0.33f, 0.2f), new Vector3(0.62f, 0.08f, 0.62f), new Color(0.12f, 0.12f, 0.12f), 120f, false, new Basis(Vector3.Forward, Mathf.Pi / 2));
        for (int i = 0; i < 4; i++)   // sacs de riz / régimes
            Part("goods", UnitBox, p, yaw + R(-0.3f, 0.3f), new Vector3(R(-0.25f, 0.25f), 0.8f, -0.6f + i * 0.4f), new Vector3(0.45f, 0.28f, 0.35f), RI(2) == 0 ? new Color(0.85f, 0.82f, 0.7f) : Goods[RI(Goods.Length)], 90f);
        Collider(p, yaw, new Vector3(1.0f, 1.0f, 1.9f));
    }

    private void ParkedMoto(Vector2 p, float yaw)
    {
        Color body = new[] { new Color(0.75f, 0.1f, 0.1f), new Color(0.1f, 0.1f, 0.12f), new Color(0.15f, 0.3f, 0.7f), new Color(0.9f, 0.9f, 0.9f) }[RI(4)];
        var wheelRot = new Basis(Vector3.Forward, Mathf.Pi / 2);
        Part("wheel", UnitCyl, p, yaw, new Vector3(0, 0.3f, 0.65f), new Vector3(0.58f, 0.1f, 0.58f), new Color(0.1f, 0.1f, 0.1f), 120f, false, wheelRot);
        Part("wheel", UnitCyl, p, yaw, new Vector3(0, 0.3f, -0.65f), new Vector3(0.58f, 0.1f, 0.58f), new Color(0.1f, 0.1f, 0.1f), 120f, false, wheelRot);
        Part("moto_body", UnitBox, p, yaw, new Vector3(0, 0.6f, 0.05f), new Vector3(0.28f, 0.32f, 1.0f), body, 140f, true);
        Part("moto_seat", UnitBox, p, yaw, new Vector3(0, 0.82f, -0.25f), new Vector3(0.3f, 0.1f, 0.85f), new Color(0.08f, 0.08f, 0.08f), 140f);
        Part("moto_bar", UnitBox, p, yaw, new Vector3(0, 1.0f, 0.55f), new Vector3(0.7f, 0.04f, 0.04f), Metal, 90f);
        Collider(p, yaw, new Vector3(0.4f, 1.0f, 1.8f));
    }

    private void Billboard(Vector2 p, float yaw, string text)
    {
        if (InBuilding(p, 0.3f)) return;
        Part("post", UnitBox, p, yaw, new Vector3(-1.1f, 1.6f, 0), new Vector3(0.1f, 3.2f, 0.1f), Metal, 200f, true);
        Part("post", UnitBox, p, yaw, new Vector3(1.1f, 1.6f, 0), new Vector3(0.1f, 3.2f, 0.1f), Metal, 200f, true);
        Color bg = Parasol[RI(Parasol.Length)];
        Part("board", UnitBox, p, yaw, new Vector3(0, 3.0f, 0), new Vector3(2.8f, 1.0f, 0.06f), bg, 220f, true);
        Vector3 off = new Basis(Vector3.Up, yaw) * new Vector3(0, 3.0f, 0.05f);
        var lbl = new Label3D
        {
            Text = text, FontSize = 64, PixelSize = 0.006f, OutlineSize = 0, Modulate = bg.Luminance > 0.55f ? new Color(0.1f, 0.1f, 0.1f) : Colors.White,
            Position = new Vector3(p.X + off.X, Map.Height(p) + off.Y, p.Y + off.Z), Rotation = new Vector3(0, yaw, 0),
            VisibilityRangeEnd = 70f, Width = 420f, AutowrapMode = TextServer.AutowrapMode.WordSmart,
        };
        AddChild(lbl);
        Collider(p + new Vector2(Mathf.Cos(yaw), -Mathf.Sin(yaw)) * 1.1f, yaw, new Vector3(0.15f, 2f, 0.15f));
        Collider(p - new Vector2(Mathf.Cos(yaw), -Mathf.Sin(yaw)) * 1.1f, yaw, new Vector3(0.15f, 2f, 0.15f));
    }

    // ------------------------------------------------------------------ poteaux ENEO et câbles
    private void BuildPolesAndWires()
    {
        foreach (var e in Map.Edges)
        {
            if (!e.Major && !(e.Paved && e.Width >= 5f)) continue;
            if (e.Pts[0].Length() > ActiveRadius + 80f && e.Pts[^1].Length() > ActiveRadius + 80f) continue;
            Vector3? prev = null;
            for (float s = 6f; s < e.Length - 4f; s += 38f)
            {
                Vector2 c = e.PointAt(s), d = e.DirAt(s), nn = new(-d.Y, d.X);
                Vector2 p = c - nn * (e.Width / 2 + 1.1f);   // côté opposé aux lampadaires pairs
                if (InBuilding(p, 0.3f) || Map.RoadClearance(p) < 0.5f) { prev = null; continue; }
                float yaw = Mathf.Atan2(d.X, d.Y);
                Piece("pole", UnitCyl, Xf(p, 0, 4.25f, new Vector3(0.24f, 8.5f, 0.24f)), new Color(0.35f, 0.25f, 0.15f), 260f, true);
                Piece("crossarm", UnitBox, Xf(p, yaw + Mathf.Pi / 2, 8.1f, new Vector3(1.4f, 0.1f, 0.1f)), Metal, 200f);
                Collider(p, 0, new Vector3(0.28f, 3f, 0.28f));
                Vector3 top = new(p.X, Map.Height(p) + 8.05f, p.Y);
                if (prev.HasValue)
                {
                    // deux câbles légèrement détendus (trois segments chacun)
                    foreach (float lat in new[] { -0.55f, 0.55f })
                    {
                        Vector3 sh = new Vector3(nn.X, 0, nn.Y) * lat;
                        Vector3 a = prev.Value + sh, b = top + sh;
                        Vector3 m1 = a.Lerp(b, 0.33f) + Vector3.Down * 0.45f, m2 = a.Lerp(b, 0.66f) + Vector3.Down * 0.45f;
                        Wire(a, m1); Wire(m1, m2); Wire(m2, b);
                    }
                }
                prev = top;
            }
        }
    }

    private void Wire(Vector3 a, Vector3 b)
    {
        Vector3 d = b - a;
        float len = d.Length();
        if (len < 0.1f) return;
        var basis = Basis.LookingAt(d / len, Vector3.Up).Scaled(new Vector3(0.025f, 0.025f, len));
        Piece("wire", UnitBox, new Transform3D(basis, (a + b) / 2), new Color(0.06f, 0.06f, 0.06f), 160f);
    }

    // ------------------------------------------------------------------ MultiMesh
    private void FlushPieces()
    {
        var node = new Node3D { Name = "Dressing" };
        AddChild(node);
        foreach (var (type, mesh) in _pieceMeshes)
        {
            var mat = new StandardMaterial3D { VertexColorUseAsAlbedo = true, Roughness = 0.85f };
            if (type == "embers") mat.ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded;
            if (type is "parasol" or "tarp") mat.CullMode = BaseMaterial3D.CullModeEnum.Disabled;
            mesh.SurfaceSetMaterial(0, mat);
        }
        foreach (var (key, set) in _pieces)
        {
            var mm = new MultiMesh { TransformFormat = MultiMesh.TransformFormatEnum.Transform3D, UseColors = true, Mesh = set.Mesh, InstanceCount = set.Xf.Count };
            for (int i = 0; i < set.Xf.Count; i++) { mm.SetInstanceTransform(i, set.Xf[i]); mm.SetInstanceColor(i, set.Col[i]); }
            node.AddChild(new MultiMeshInstance3D
            {
                Name = key.Replace("|", "_"), Multimesh = mm, VisibilityRangeEnd = set.VisEnd,
                CastShadow = set.Shadow ? GeometryInstance3D.ShadowCastingSetting.On : GeometryInstance3D.ShadowCastingSetting.Off,
            });
            TriangleCount += set.Xf.Count * (set.Type is "pole" or "parasol_pole" or "drum" or "bottle" or "wheel" or "parasol" or "funnel" ? 32 : 12);
        }
    }
}
