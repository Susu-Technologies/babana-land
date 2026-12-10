using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Text.Json;
using Godot;

namespace BananaLand.World;

/// <summary>
/// Carte réelle de Mvog-Mbi produite par <c>tools/map/build_map.py</c> (OpenStreetMap + Copernicus DEM) :
/// relief (heightmap 16 bits), graphe routier, trottoirs, bâtiments, POI, lieux du jeu.
/// Repère : origine au centre de la zone, x vers l'est, z vers le sud (le nord est -z), y = altitude - altitude min.
/// </summary>
public sealed class MapData
{
    public const string DefaultDir = "res://assets/map/mvog_mbi";

    public sealed class RoadEdge
    {
        public int Index, A, B, Oneway, Rank;
        public string Type, Surface, Name;
        public float Width, Length;
        public Vector2[] Pts;
        public float[] Cum;
        public bool Paved => Surface != "laterite";
        public bool Major => Type.StartsWith("trunk") || Type.StartsWith("primary") || Type.StartsWith("secondary");

        public Vector2 PointAt(float s)
        {
            s = Mathf.Clamp(s, 0f, Length);
            int i = Seg(s);
            float t = (s - Cum[i]) / Mathf.Max(Cum[i + 1] - Cum[i], 1e-4f);
            return Pts[i].Lerp(Pts[i + 1], t);
        }

        public Vector2 DirAt(float s)
        {
            int i = Seg(Mathf.Clamp(s, 0f, Length));
            return (Pts[i + 1] - Pts[i]).Normalized();
        }

        /// <summary>Direction lissée (moyenne sur ±span m), utile pour orienter un objet dans un virage.</summary>
        public Vector2 SmoothDirAt(float s, float span = 3f)
        {
            Vector2 d = PointAt(Mathf.Min(Length, s + span)) - PointAt(Mathf.Max(0, s - span));
            return d.LengthSquared() > 1e-6f ? d.Normalized() : DirAt(s);
        }

        private int Seg(float s)
        {
            int lo = 0, hi = Cum.Length - 2;
            while (lo < hi)
            {
                int mid = (lo + hi + 1) / 2;
                if (Cum[mid] <= s) lo = mid; else hi = mid - 1;
            }
            return lo;
        }

        /// <summary>Projection d'un point sur la polyligne : abscisse curviligne et distance.</summary>
        public float Project(Vector2 p, out float dist, out Vector2 q)
        {
            float best = float.MaxValue, bs = 0; q = Pts[0];
            for (int i = 0; i < Pts.Length - 1; i++)
            {
                Vector2 a = Pts[i], b = Pts[i + 1], ab = b - a;
                float L2 = Mathf.Max(ab.LengthSquared(), 1e-6f);
                float t = Mathf.Clamp((p - a).Dot(ab) / L2, 0f, 1f);
                Vector2 c = a + ab * t;
                float d = c.DistanceSquaredTo(p);
                if (d < best) { best = d; bs = Cum[i] + t * (Cum[i + 1] - Cum[i]); q = c; }
            }
            dist = Mathf.Sqrt(best);
            return bs;
        }
    }

    public sealed class Sidewalk { public float Width; public Vector2[] Pts; }   // extérieur à droite du sens de parcours
    public sealed class Poi { public string Name, Kind; public Vector2 P, Arrive, Dir; public int Edge; }
    public sealed class Landmark { public string Key, Label; public Vector2 P, Arrive, Dir; public float Side; public int Edge; public Vector2[] Poly; }
    public sealed class Area { public string Kind; public Vector2[] Pts; }
    public sealed class Building { public int Levels, Roof, Color, Kind; public Vector2[] Pts; }

    // ---------------------------------------------------------------- données
    public float Size, Half, Res, HMin, HMax;
    public int N;
    public string Name;
    public string[] Attribution = Array.Empty<string>();
    public float RoadKm, MaxGradePct;
    public float[] Heights;               // grille N x N (ligne = z), altitude relative (m)
    public Vector2[] Nodes;
    public readonly List<RoadEdge> Edges = new();
    public List<int>[] NodeEdges;
    public int[] Component;               // composante connexe de chaque nœud
    public int MainComponent;
    public readonly List<Sidewalk> Sidewalks = new();
    public readonly List<Poi> Pois = new();
    public readonly Dictionary<string, Landmark> Landmarks = new();
    public readonly List<Area> Areas = new();
    public readonly List<Vector2> Trees = new();
    public readonly List<Building> Buildings = new();
    public string CoverPath;

    private List<int>[] _edgeGrid;
    private const float GridCell = 40f;
    private int _gridN;

    // ---------------------------------------------------------------- chargement
    public static MapData Load(string dir = DefaultDir)
    {
        var m = new MapData();
        using var doc = JsonDocument.Parse(Godot.FileAccess.GetFileAsString($"{dir}/map.json"));
        var root = doc.RootElement;
        var meta = root.GetProperty("meta");
        m.Name = meta.GetProperty("name").GetString();
        m.Size = meta.GetProperty("size").GetSingle();
        m.Half = m.Size / 2f;
        var grid = meta.GetProperty("grid");
        m.N = grid.GetProperty("n").GetInt32();
        m.Res = grid.GetProperty("res").GetSingle();
        m.HMin = grid.GetProperty("hmin").GetSingle();
        m.HMax = grid.GetProperty("hmax").GetSingle();
        m.CoverPath = $"{dir}/{grid.GetProperty("cover").GetString()}";
        var st = meta.GetProperty("stats");
        m.RoadKm = st.GetProperty("road_km").GetSingle();
        m.MaxGradePct = st.GetProperty("max_road_grade_pct").GetSingle();
        var att = new List<string>();
        foreach (var a in meta.GetProperty("attribution").EnumerateArray()) att.Add(a.GetString());
        m.Attribution = att.ToArray();

        m.Heights = LoadHeightmap($"{dir}/{grid.GetProperty("file").GetString()}", m.N, m.HMax - m.HMin);

        var nodes = new List<Vector2>();
        foreach (var n in root.GetProperty("nodes").EnumerateArray()) nodes.Add(new Vector2(n[0].GetSingle(), n[1].GetSingle()));
        m.Nodes = nodes.ToArray();
        m.NodeEdges = new List<int>[m.Nodes.Length];
        for (int i = 0; i < m.NodeEdges.Length; i++) m.NodeEdges[i] = new List<int>();
        foreach (var e in root.GetProperty("edges").EnumerateArray())
        {
            var ed = new RoadEdge
            {
                Index = m.Edges.Count, A = e.GetProperty("a").GetInt32(), B = e.GetProperty("b").GetInt32(),
                Type = e.GetProperty("t").GetString(), Width = e.GetProperty("w").GetSingle(), Surface = e.GetProperty("s").GetString(),
                Name = e.GetProperty("n").GetString(), Oneway = e.GetProperty("o").GetInt32(), Pts = Flat(e.GetProperty("p")),
            };
            ed.Rank = ed.Type.StartsWith("trunk") ? 6 : ed.Type.StartsWith("primary") ? 5 : ed.Type.StartsWith("secondary") ? 4 : ed.Type.StartsWith("tertiary") ? 3 : ed.Type is "unclassified" ? 2 : ed.Type is "residential" or "living_street" ? 1 : 0;
            ed.Cum = new float[ed.Pts.Length];
            for (int i = 1; i < ed.Pts.Length; i++) ed.Cum[i] = ed.Cum[i - 1] + ed.Pts[i].DistanceTo(ed.Pts[i - 1]);
            ed.Length = ed.Cum[^1];
            m.Edges.Add(ed);
            m.NodeEdges[ed.A].Add(ed.Index);
            if (ed.B != ed.A) m.NodeEdges[ed.B].Add(ed.Index);
        }
        foreach (var s in root.GetProperty("sidewalks").EnumerateArray())
            m.Sidewalks.Add(new Sidewalk { Width = s.GetProperty("w").GetSingle(), Pts = Flat(s.GetProperty("p")) });
        foreach (var p in root.GetProperty("pois").EnumerateArray())
            m.Pois.Add(new Poi
            {
                Name = p.GetProperty("n").GetString(), Kind = p.GetProperty("k").GetString(), P = V(p.GetProperty("p")),
                Arrive = V(p.GetProperty("a")), Dir = V(p.GetProperty("d")), Edge = p.GetProperty("e").GetInt32(),
            });
        foreach (var kv in root.GetProperty("landmarks").EnumerateObject())
        {
            var l = kv.Value;
            m.Landmarks[kv.Name] = new Landmark
            {
                Key = kv.Name, Label = l.GetProperty("label").GetString(), P = V(l.GetProperty("p")), Arrive = V(l.GetProperty("a")),
                Dir = V(l.GetProperty("d")), Side = l.GetProperty("side").GetSingle(), Edge = l.GetProperty("e").GetInt32(),
                Poly = l.TryGetProperty("poly", out var poly) ? Pairs(poly) : null,
            };
        }
        foreach (var a in root.GetProperty("areas").EnumerateArray())
            m.Areas.Add(new Area { Kind = a.GetProperty("k").GetString(), Pts = Pairs(a.GetProperty("p")) });
        var trees = Flat(root.GetProperty("trees"));
        m.Trees.AddRange(trees);

        using (var bdoc = JsonDocument.Parse(Godot.FileAccess.GetFileAsString($"{dir}/buildings.json")))
        {
            foreach (var b in bdoc.RootElement.GetProperty("b").EnumerateArray())
            {
                int len = b.GetArrayLength();
                var pts = new Vector2[(len - 4) / 2];
                for (int i = 0; i < pts.Length; i++) pts[i] = new Vector2(b[4 + 2 * i].GetInt32() * 0.1f, b[5 + 2 * i].GetInt32() * 0.1f);
                m.Buildings.Add(new Building { Levels = b[0].GetInt32(), Roof = b[1].GetInt32(), Color = b[2].GetInt32(), Kind = b[3].GetInt32(), Pts = pts });
            }
        }
        m.BuildIndex();
        return m;
    }

    private static Vector2 V(JsonElement e) => new(e[0].GetSingle(), e[1].GetSingle());

    private static Vector2[] Flat(JsonElement e)
    {
        int n = e.GetArrayLength() / 2;
        var r = new Vector2[n];
        for (int i = 0; i < n; i++) r[i] = new Vector2(e[2 * i].GetSingle(), e[2 * i + 1].GetSingle());
        return r;
    }

    private static Vector2[] Pairs(JsonElement e)
    {
        var r = new Vector2[e.GetArrayLength()];
        int i = 0;
        foreach (var p in e.EnumerateArray()) r[i++] = V(p);
        return r;
    }

    /// <summary>
    /// Décodeur PNG minimal (niveaux de gris 16 bits, non entrelacé) : Godot ramène les PNG 16 bits à 8 bits,
    /// on lit donc le fichier brut (importé en mode « keep »).
    /// </summary>
    private static float[] LoadHeightmap(string path, int n, float range)
    {
        byte[] bytes = Godot.FileAccess.GetFileAsBytes(path);
        if (bytes == null || bytes.Length < 8) throw new InvalidOperationException($"Heightmap introuvable : {path}");
        int pos = 8, w = 0, h = 0, depth = 0, ctype = 0;
        using var idat = new MemoryStream();
        while (pos < bytes.Length)
        {
            int len = (bytes[pos] << 24) | (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3];
            string type = System.Text.Encoding.ASCII.GetString(bytes, pos + 4, 4);
            int data = pos + 8;
            if (type == "IHDR")
            {
                w = (bytes[data] << 24) | (bytes[data + 1] << 16) | (bytes[data + 2] << 8) | bytes[data + 3];
                h = (bytes[data + 4] << 24) | (bytes[data + 5] << 16) | (bytes[data + 6] << 8) | bytes[data + 7];
                depth = bytes[data + 8]; ctype = bytes[data + 9];
                if (bytes[data + 12] != 0) throw new InvalidOperationException("PNG entrelacé non géré");
            }
            else if (type == "IDAT") idat.Write(bytes, data, len);
            else if (type == "IEND") break;
            pos = data + len + 4;
        }
        if (depth != 16 || ctype != 0 || w != n || h != n) throw new InvalidOperationException($"Heightmap inattendue {w}x{h} {depth} bits type {ctype}");
        idat.Position = 0;
        using var z = new ZLibStream(idat, CompressionMode.Decompress);
        using var raw = new MemoryStream();
        z.CopyTo(raw);
        byte[] px = raw.ToArray();
        int stride = w * 2;
        var prev = new byte[stride];
        var cur = new byte[stride];
        var outH = new float[w * h];
        for (int y = 0; y < h; y++)
        {
            int rowStart = y * (stride + 1);
            byte filter = px[rowStart];
            Buffer.BlockCopy(px, rowStart + 1, cur, 0, stride);
            for (int i = 0; i < stride; i++)
            {
                int a = i >= 2 ? cur[i - 2] : 0, b = prev[i], c = i >= 2 ? prev[i - 2] : 0;
                int v = cur[i];
                switch (filter)
                {
                    case 1: v += a; break;
                    case 2: v += b; break;
                    case 3: v += (a + b) >> 1; break;
                    case 4:
                        int p = a + b - c, pa = Math.Abs(p - a), pb = Math.Abs(p - b), pc = Math.Abs(p - c);
                        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
                        break;
                }
                cur[i] = (byte)v;
            }
            for (int x = 0; x < w; x++) outH[y * w + x] = ((cur[2 * x] << 8) | cur[2 * x + 1]) / 65535f * range;
            (prev, cur) = (cur, prev);
        }
        return outH;
    }

    // ---------------------------------------------------------------- relief
    public float GridH(int ix, int iz) => Heights[Mathf.Clamp(iz, 0, N - 1) * N + Mathf.Clamp(ix, 0, N - 1)];

    /// <summary>Altitude du terrain (interpolation identique aux triangles de la HeightMapShape3D).</summary>
    public float Height(float x, float z)
    {
        float gx = Mathf.Clamp((x + Half) / Res, 0f, N - 1.001f);
        float gz = Mathf.Clamp((z + Half) / Res, 0f, N - 1.001f);
        int ix = (int)gx, iz = (int)gz;
        float fx = gx - ix, fz = gz - iz;
        float h00 = GridH(ix, iz), h10 = GridH(ix + 1, iz), h01 = GridH(ix, iz + 1), h11 = GridH(ix + 1, iz + 1);
        // même découpage en triangles que HeightMapShape3D et que le maillage du terrain (diagonale 10-01)
        return fx + fz <= 1f ? h00 + (h10 - h00) * fx + (h01 - h00) * fz : h11 + (h01 - h11) * (1f - fx) + (h10 - h11) * (1f - fz);
    }

    public float Height(Vector2 p) => Height(p.X, p.Y);
    public Vector3 At(Vector2 p, float up = 0f) => new(p.X, Height(p.X, p.Y) + up, p.Y);

    public Vector3 Normal(float x, float z, float e = 1.5f)
    {
        float hx = Height(x + e, z) - Height(x - e, z);
        float hz = Height(x, z + e) - Height(x, z - e);
        return new Vector3(-hx, 2f * e, -hz).Normalized();
    }

    public bool Inside(Vector2 p, float margin = 0f) => Mathf.Abs(p.X) < Half - margin && Mathf.Abs(p.Y) < Half - margin;

    // ---------------------------------------------------------------- index spatial + graphe
    private void BuildIndex()
    {
        _gridN = Mathf.CeilToInt(Size / GridCell) + 1;
        _edgeGrid = new List<int>[_gridN * _gridN];
        foreach (var e in Edges)
        {
            float pad = e.Width / 2 + 2f;
            var seen = new HashSet<int>();
            for (int i = 0; i < e.Pts.Length - 1; i++)
            {
                Vector2 a = e.Pts[i], b = e.Pts[i + 1];
                int steps = Mathf.Max(1, Mathf.CeilToInt(a.DistanceTo(b) / (GridCell * 0.5f)));
                for (int k = 0; k <= steps; k++)
                {
                    Vector2 p = a.Lerp(b, k / (float)steps);
                    for (int dx = -1; dx <= 1; dx++)
                        for (int dz = -1; dz <= 1; dz++)
                        {
                            int c = Cell(p + new Vector2(dx, dz) * pad);
                            if (c >= 0 && seen.Add(c)) (_edgeGrid[c] ??= new List<int>()).Add(e.Index);
                        }
                }
            }
        }
        Component = new int[Nodes.Length];
        Array.Fill(Component, -1);
        var sizes = new List<int>();
        for (int s = 0; s < Nodes.Length; s++)
        {
            if (Component[s] >= 0) continue;
            int id = sizes.Count, count = 0;
            var stack = new Stack<int>();
            stack.Push(s); Component[s] = id;
            while (stack.Count > 0)
            {
                int u = stack.Pop(); count++;
                foreach (int ei in NodeEdges[u])
                {
                    int v = Other(Edges[ei], u);
                    if (Component[v] < 0) { Component[v] = id; stack.Push(v); }
                }
            }
            sizes.Add(count);
        }
        MainComponent = sizes.IndexOf(sizes.Count > 0 ? System.Linq.Enumerable.Max(sizes) : 0);
    }

    private int Cell(Vector2 p)
    {
        int cx = (int)((p.X + Half) / GridCell), cz = (int)((p.Y + Half) / GridCell);
        if (cx < 0 || cz < 0 || cx >= _gridN || cz >= _gridN) return -1;
        return cz * _gridN + cx;
    }

    public static int Other(RoadEdge e, int node) => e.A == node ? e.B : e.A;

    /// <summary>Point de route le plus proche (recherche locale, puis globale si rien autour).</summary>
    public bool Nearest(Vector2 p, out int edge, out float s, out float dist, Func<RoadEdge, bool> filter = null)
    {
        edge = -1; s = 0; dist = float.MaxValue;
        var cands = new HashSet<int>();
        int c = Cell(p);
        int cx = c >= 0 ? c % _gridN : -1, cz = c >= 0 ? c / _gridN : -1;
        if (c >= 0)
            for (int dx = -1; dx <= 1; dx++)
                for (int dz = -1; dz <= 1; dz++)
                {
                    int x = cx + dx, z = cz + dz;
                    if (x < 0 || z < 0 || x >= _gridN || z >= _gridN) continue;
                    var l = _edgeGrid[z * _gridN + x];
                    if (l != null) foreach (int i in l) cands.Add(i);
                }
        if (cands.Count == 0) for (int i = 0; i < Edges.Count; i++) cands.Add(i);
        foreach (int i in cands)
        {
            var e = Edges[i];
            if (filter != null && !filter(e)) continue;
            float ss = e.Project(p, out float d, out _);
            if (d < dist) { dist = d; edge = i; s = ss; }
        }
        if (edge < 0 && filter != null && cands.Count < Edges.Count)
        {
            for (int i = 0; i < Edges.Count; i++)
            {
                var e = Edges[i];
                if (!filter(e)) continue;
                float ss = e.Project(p, out float d, out _);
                if (d < dist) { dist = d; edge = i; s = ss; }
            }
        }
        return edge >= 0;
    }

    /// <summary>Distance au bord de chaussée le plus proche (négatif = sur la chaussée).</summary>
    public float RoadClearance(Vector2 p)
    {
        if (!Nearest(p, out int e, out _, out float d)) return float.MaxValue;
        float best = d - Edges[e].Width / 2;
        int c = Cell(p);
        if (c >= 0 && _edgeGrid[c] != null)
            foreach (int i in _edgeGrid[c])
            {
                Edges[i].Project(p, out float dd, out _);
                best = Mathf.Min(best, dd - Edges[i].Width / 2);
            }
        return best;
    }

    /// <summary>
    /// Itinéraire A* sur le vrai graphe routier, de la route la plus proche de <paramref name="from"/>
    /// à celle de <paramref name="to"/>. Renvoie une polyligne (x, z) ; ligne droite si les deux points
    /// ne sont pas sur le même réseau.
    /// </summary>
    public List<Vector2> FindRoute(Vector2 from, Vector2 to)
    {
        var route = new List<Vector2> { from };
        if (!Nearest(from, out int e0, out float s0, out _) || !Nearest(to, out int e1, out float s1, out _))
        {
            route.Add(to); return route;
        }
        var E0 = Edges[e0]; var E1 = Edges[e1];
        if (e0 == e1)
        {
            AppendAlong(route, E0, s0, s1);
            route.Add(to);
            return route;
        }
        if (Component[E0.A] != Component[E1.A]) { route.Add(to); return route; }

        // A* : nœuds réels + départ virtuel (-1) relié aux deux extrémités de l'arête de départ
        int n = Nodes.Length;
        var g = new float[n]; Array.Fill(g, float.MaxValue);
        var cameFrom = new int[n]; Array.Fill(cameFrom, -2);
        var viaEdge = new int[n];
        var open = new PriorityQueue<int, float>();
        Vector2 goal = E1.PointAt(s1);
        void Seed(int node, float cost)
        {
            if (cost < g[node]) { g[node] = cost; cameFrom[node] = -1; viaEdge[node] = e0; open.Enqueue(node, cost + Nodes[node].DistanceTo(goal)); }
        }
        Seed(E0.A, s0);
        Seed(E0.B, E0.Length - s0);
        var closed = new bool[n];
        int reached = -1; float bestTotal = float.MaxValue;
        while (open.Count > 0)
        {
            int u = open.Dequeue();
            if (closed[u]) continue;
            closed[u] = true;
            if (g[u] >= bestTotal) break;
            if (u == E1.A || u == E1.B)
            {
                float total = g[u] + (u == E1.A ? s1 : E1.Length - s1);
                if (total < bestTotal) { bestTotal = total; reached = u; }
            }
            foreach (int ei in NodeEdges[u])
            {
                var e = Edges[ei];
                int v = Other(e, u);
                float ng = g[u] + e.Length;
                if (ng < g[v]) { g[v] = ng; cameFrom[v] = u; viaEdge[v] = ei; open.Enqueue(v, ng + Nodes[v].DistanceTo(goal)); }
            }
        }
        if (reached < 0) { route.Add(to); return route; }
        var chain = new List<int>();
        for (int v = reached; v >= 0; v = cameFrom[v]) chain.Add(v);
        chain.Reverse();
        // arête de départ jusqu'au premier nœud
        int first = chain[0];
        AppendAlong(route, E0, s0, first == E0.A ? 0 : E0.Length);
        for (int i = 1; i < chain.Count; i++)
        {
            var e = Edges[viaEdge[chain[i]]];
            AppendAlong(route, e, chain[i - 1] == e.A ? 0 : e.Length, chain[i] == e.A ? 0 : e.Length);
        }
        AppendAlong(route, E1, reached == E1.A ? 0 : E1.Length, s1);
        route.Add(to);
        return route;
    }

    private static void AppendAlong(List<Vector2> r, RoadEdge e, float sa, float sb)
    {
        r.Add(e.PointAt(sa));
        if (sb >= sa) { for (int i = 0; i < e.Pts.Length; i++) if (e.Cum[i] > sa && e.Cum[i] < sb) r.Add(e.Pts[i]); }
        else { for (int i = e.Pts.Length - 1; i >= 0; i--) if (e.Cum[i] < sa && e.Cum[i] > sb) r.Add(e.Pts[i]); }
        r.Add(e.PointAt(sb));
    }
}
