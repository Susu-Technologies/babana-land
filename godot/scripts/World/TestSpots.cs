using System.Linq;
using Godot;

namespace BananaLand.World;

/// <summary>Lieux d'essai trouvés sur la vraie carte (banc d'essai et captures) : tronçon plat, côte, bordure.</summary>
public static class TestSpots
{
    public static (Vector3 pos, float yaw, float grade) Flat(CityBuilder city)
    {
        var map = city.Map;
        float best = float.MaxValue; (Vector3, float, float) res = default;
        foreach (var e in map.Edges.Where(e => e.Paved && e.Width >= 7f && e.Length > 90f && e.PointAt(e.Length / 2).Length() < 400f))
            for (float s = 10f; s + 70f < e.Length; s += 10f)
            {
                Vector2 a = e.PointAt(s), b = e.PointAt(s + 70f);
                if (a.DistanceTo(b) < 69f) continue;
                float g = Mathf.Abs(map.Height(b) - map.Height(a)) / 70f;
                if (g < best) { best = g; var pose = city.RoadPose(e.Index, s, 1.8f); res = (pose.pos, pose.yaw, g); }
            }
        return res;
    }

    /// <summary>Tronçon droit le plus raide (pente moyenne sur <paramref name="len"/> m).</summary>
    public static (Vector3 bottom, Vector3 top, float yawUp, float grade, string name) Hill(CityBuilder city, float len = 40f, bool pavedOnly = false)
    {
        var map = city.Map;
        float best = 0; (Vector3, Vector3, float, float, string) res = default;
        foreach (var e in map.Edges.Where(e => e.Length > len + 6f && e.Width >= 5f && (!pavedOnly || e.Paved) && e.PointAt(e.Length / 2).Length() < 450f))
            for (float s = 3f; s + len < e.Length - 3f; s += 2f)
            {
                Vector2 a = e.PointAt(s), b = e.PointAt(s + len);
                if (a.DistanceTo(b) < len * 0.985f) continue;
                float g = (map.Height(b) - map.Height(a)) / len;
                if (Mathf.Abs(g) <= best) continue;
                best = Mathf.Abs(g);
                bool up = g > 0;
                var lo = city.RoadPose(e.Index, up ? s : s + len, 1.2f, !up);
                var hi = city.RoadPose(e.Index, up ? s + len : s, -1.2f, !up);
                res = (lo.pos, hi.pos, lo.yaw, best, string.IsNullOrEmpty(e.Name) ? $"rue sans nom ({e.Type}, {e.Surface})" : $"{e.Name} ({e.Type}, {e.Surface})");
            }
        return res;
    }

    /// <summary>Point de départ sur la chaussée, 5,5 m avant une bordure droite, cap perpendiculaire à la bordure.</summary>
    public static (Vector3 start, float yaw, bool ok) Curb(CityBuilder city)
    {
        var map = city.Map;
        foreach (var sw in map.Sidewalks.Where(s => s.Pts.Length > 0 && s.Pts[s.Pts.Length / 2].Length() < 350f).OrderByDescending(s => s.Pts.Length))
            for (int i = 2; i < sw.Pts.Length - 2; i++)
            {
                Vector2 d1 = (sw.Pts[i] - sw.Pts[i - 2]).Normalized(), d2 = (sw.Pts[i + 2] - sw.Pts[i]).Normalized();
                if (d1.Dot(d2) < 0.995f) continue;
                Vector2 outward = new(-d1.Y, d1.X);
                Vector2 start = sw.Pts[i] - outward * 5.5f;
                if (!map.Nearest(start, out int ei, out _, out float dist) || dist > map.Edges[ei].Width / 2 - 0.8f) continue;
                if (city.InBuilding(sw.Pts[i] + outward * 4f, 1f)) continue;
                return (new Vector3(start.X, city.RoadY(map.Edges[ei], start) + 0.04f, start.Y), Mathf.Atan2(outward.X, outward.Y), true);
            }
        return (Vector3.Zero, 0, false);
    }
}
