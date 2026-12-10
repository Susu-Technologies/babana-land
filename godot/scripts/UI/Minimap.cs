using System.Collections.Generic;
using System.Linq;
using Godot;
using BananaLand.Core;
using BananaLand.World;

namespace BananaLand.UI;

/// <summary>
/// Minicarte ronde qui tourne avec la moto ; en mode "Big", carte entière fixe avec les noms des lieux.
/// Fond : texture dessinée une fois depuis les vraies routes / bâtiments OSM et le relief (<see cref="MapTexture"/>).
/// Par-dessus : itinéraire GPS (A* sur le graphe routier), clients, lieux, moto.
/// </summary>
public partial class Minimap : Control
{
    [Export] public bool Big;
    [Export] public float ViewMeters = 140f;
    public event System.Action Clicked;

    private static readonly Color Green = new(0.18f, 0.85f, 0.35f);
    private static readonly Color Gold = new(1f, 0.82f, 0.25f);

    public override void _Ready()
    {
        MouseFilter = MouseFilterEnum.Stop;
        MapTexture.Ensure(this);
    }

    public override void _GuiInput(InputEvent e)
    {
        if ((e is InputEventScreenTouch t && t.Pressed) ||
            (e is InputEventMouseButton m && m.Pressed && m.ButtonIndex == MouseButton.Left && !DisplayServer.IsTouchscreenAvailable()))
        {
            Clicked?.Invoke();
            AcceptEvent();
        }
    }

    public override void _Process(double delta) { if (IsVisibleInTree()) QueueRedraw(); }

    public override void _Draw()
    {
        var gm = GameManager.Instance;
        var map = gm?.City?.Map;
        if (gm?.Moto == null || map == null) return;
        float s = Mathf.Min(Size.X, Size.Y);
        Vector2 center = Size / 2f;
        Vector3 p = gm.Moto.GlobalPosition;
        Vector3 f = gm.Moto.GlobalBasis.Z;
        float heading = Mathf.Atan2(f.X, f.Z);
        var font = ThemeDB.FallbackFont;

        Transform2D xf;   // monde (x, z) -> écran
        float k;
        if (Big)
        {
            k = s / map.Size;
            Vector2 origin = (Size - new Vector2(s, s)) / 2f;
            xf = new Transform2D(0, new Vector2(k, k), 0, origin + new Vector2(map.Half, map.Half) * k);
        }
        else
        {
            k = s / ViewMeters;
            xf = Transform2D.Identity.Translated(new Vector2(-p.X, -p.Z)).Scaled(new Vector2(k, k)).Rotated(Mathf.Pi + heading).Translated(center);
        }
        var inv = xf.AffineInverse();
        float radius = s / 2f - 2f;
        bool Visible2(Vector2 q) => Big || q.DistanceTo(center) < radius;
        Vector2 UV(Vector2 screen) { Vector2 w = inv * screen; return (w + new Vector2(map.Half, map.Half)) / map.Size; }

        // ---- fond
        var tex = MapTexture.Texture;
        if (Big)
        {
            Vector2 o = xf * new Vector2(-map.Half, -map.Half);
            if (tex != null) DrawTextureRect(tex, new Rect2(o, new Vector2(s, s)), false);
            else DrawRect(new Rect2(o, new Vector2(s, s)), new Color(0.8f, 0.74f, 0.6f));
        }
        else
        {
            const int segs = 48;
            var pts = new Vector2[segs]; var uvs = new Vector2[segs]; var cols = new Color[segs];
            for (int i = 0; i < segs; i++)
            {
                float a = i * Mathf.Tau / segs;
                pts[i] = center + new Vector2(Mathf.Cos(a), Mathf.Sin(a)) * radius;
                uvs[i] = UV(pts[i]);
                cols[i] = Colors.White;
            }
            if (tex != null) DrawPolygon(pts, cols, uvs, tex);
            else DrawColoredPolygon(pts, new Color(0.8f, 0.74f, 0.6f));
        }
        if (tex == null)
        {
            // repli (texture pas encore prête ou mode sans écran) : routes en traits
            foreach (var e in map.Edges)
                for (int i = 0; i < e.Pts.Length - 1; i++)
                {
                    Vector2 a = xf * e.Pts[i], b = xf * e.Pts[i + 1];
                    if (Visible2(a) && Visible2(b)) DrawLine(a, b, e.Paved ? Colors.White : new Color(0.86f, 0.5f, 0.28f), Mathf.Max(1.5f, e.Width * k));
                }
        }

        // ---- itinéraire GPS
        var route = gm.CurrentRoute;
        if (route != null && route.Count > 1)
        {
            float dash = Big ? 6f : 7f;
            for (int i = 0; i < route.Count - 1; i++)
            {
                Vector2 a = xf * route[i], b = xf * route[i + 1];
                float L = a.DistanceTo(b);
                int nseg = Mathf.Max(1, Mathf.CeilToInt(L / dash));
                for (int j = 0; j < nseg; j += 2)
                {
                    Vector2 q0 = a.Lerp(b, j / (float)nseg), q1 = a.Lerp(b, Mathf.Min(1f, (j + 1) / (float)nseg));
                    if (Visible2(q0) && Visible2(q1)) DrawLine(q0, q1, Green, Big ? 4f : 4.5f, true);
                }
            }
        }

        // ---- marqueurs
        float dot = Big ? 6f : 5f;
        foreach (var c in gm.Clients)
        {
            Vector2 q = xf * new Vector2(c.GlobalPosition.X, c.GlobalPosition.Z);
            if (Visible2(q)) { DrawCircle(q, dot * 1.25f, new Color(0.2f, 0.1f, 0.05f)); DrawCircle(q, dot, Gold); }
        }
        foreach (var kv in gm.City.Landmarks)
        {
            Vector2 q = xf * new Vector2(kv.Value.X, kv.Value.Z);
            if (Visible2(q)) { DrawCircle(q, dot * 1.2f, new Color(0.15f, 0.12f, 0.1f)); DrawCircle(q, dot * 0.85f, Colors.White); }
        }
        var target = gm.CurrentTarget();
        if (target.HasValue)
        {
            Vector2 q = xf * new Vector2(target.Value.pos.X, target.Value.pos.Z);
            if (Visible2(q)) { DrawCircle(q, dot * 1.9f, new Color(0.05f, 0.25f, 0.08f)); DrawCircle(q, dot * 1.5f, Green); }
            else if (!Big)
            {
                // cible hors champ : pastille sur le bord
                Vector2 dir = (q - center).Normalized();
                DrawCircle(center + dir * (radius - 7f), 6f, Green);
            }
        }

        if (Big)
        {
            // noms : rues principales, POI (petits), lieux du jeu (gros)
            var placed = new List<Rect2>();
            void Text(Vector2 at, string txt, int size, Color col, bool center2 = true)
            {
                Vector2 sz = font.GetStringSize(txt, HorizontalAlignment.Left, -1, size);
                Vector2 pos = center2 ? at + new Vector2(-sz.X / 2, size * 0.35f) : at + new Vector2(8, size * 0.35f);
                var r = new Rect2(pos - new Vector2(2, size), sz + new Vector2(4, 4));
                if (placed.Any(o => o.Intersects(r))) return;
                placed.Add(r);
                DrawStringOutline(font, pos, txt, HorizontalAlignment.Left, -1, size, 5, new Color(0.1f, 0.07f, 0.05f, 0.9f));
                DrawString(font, pos, txt, HorizontalAlignment.Left, -1, size, col);
            }
            foreach (var kv in gm.City.Landmarks)
            {
                string label = gm.City.LandmarkLabels.TryGetValue(kv.Key, out var l) ? l : kv.Key;
                Text(xf * new Vector2(kv.Value.X, kv.Value.Z), label, 17, Colors.White, false);
            }
            if (target.HasValue) Text(xf * new Vector2(target.Value.pos.X, target.Value.pos.Z) + new Vector2(0, -18), "► " + target.Value.name, 16, Green);
            var named = map.Edges.Where(e => e.Rank >= 3 && !string.IsNullOrEmpty(e.Name) && e.Length > 80f)
                .GroupBy(e => e.Name).Select(g => g.OrderByDescending(e => e.Length).First());
            foreach (var e in named)
                Text(xf * e.PointAt(e.Length / 2), e.Name, 13, new Color(1f, 0.95f, 0.8f));
            foreach (var poi in map.Pois.Where(x => x.Kind is "pharmacy" or "school" or "place_of_worship" or "fuel" or "hospital" or "marketplace" or "bus_station" or "police" or "bank"))
                Text(xf * poi.P, Icon(poi.Kind) + poi.Name, 12, new Color(0.95f, 0.92f, 0.85f));

            // moto
            var tri = new[] { new Vector2(0, 14), new Vector2(-9, -9), new Vector2(9, -9) };
            var m = Transform2D.Identity.Rotated(-heading).Translated(xf * new Vector2(p.X, p.Z));
            for (int i = 0; i < 3; i++) tri[i] = m * tri[i];
            DrawColoredPolygon(tri, new Color(0.9f, 0.3f, 0.24f));
            DrawPolyline(new[] { tri[0], tri[1], tri[2], tri[0] }, Colors.White, 2f, true);

            // attribution (ODbL : obligatoire là où la carte est affichée)
            string att = "© contributeurs OpenStreetMap (ODbL) · relief Copernicus DEM GLO-30 · Mvog-Mbi, Yaoundé";
            Vector2 o = xf * new Vector2(-map.Half, map.Half);
            DrawRect(new Rect2(o + new Vector2(0, -22), new Vector2(s, 22)), new Color(0, 0, 0, 0.55f));
            DrawString(font, o + new Vector2(6, -6), att, HorizontalAlignment.Left, s - 12, 12, Colors.White);
        }
        else
        {
            var tri = new[] { center + new Vector2(0, -14), center + new Vector2(-10, 11), center + new Vector2(10, 11) };
            DrawColoredPolygon(tri, new Color(0.9f, 0.3f, 0.24f));
            DrawArc(center, radius + 1f, 0, Mathf.Tau, 64, Gold, 3f);
            DrawString(font, center + new Vector2(-radius * 0.5f, radius - 4f), "© OSM", HorizontalAlignment.Center, radius, 9, new Color(0.15f, 0.1f, 0.05f, 0.8f));
        }
    }

    private static string Icon(string kind) => kind switch
    {
        "pharmacy" => "+ ", "fuel" => "Station ", "bus_station" => "Gare ", _ => "",
    };
}
