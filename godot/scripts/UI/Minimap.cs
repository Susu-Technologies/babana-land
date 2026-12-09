using Godot;
using MotoYaounde.Core;
using static MotoYaounde.Core.CityLayout;

namespace MotoYaounde.UI;

/// <summary>
/// Minicarte ronde qui tourne avec la moto (comme le prototype) ; en mode "Big", carte entière fixe.
/// Routes, bâtiments, lieux, clients, itinéraire en pointillés vers la cible.
/// </summary>
public partial class Minimap : Control
{
    [Export] public bool Big;
    [Export] public float ViewMeters = 110f;
    public event System.Action Clicked;

    public override void _Ready() => MouseFilter = MouseFilterEnum.Stop;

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
        if (gm?.Moto == null || gm.City == null) return;
        float s = Mathf.Min(Size.X, Size.Y);
        Vector2 center = Size / 2f;
        Vector3 p = gm.Moto.GlobalPosition;
        Vector3 f = gm.Moto.GlobalBasis.Z;
        float heading = Mathf.Atan2(f.X, f.Z);

        if (Big) DrawRect(new Rect2(Vector2.Zero, Size), new Color(0.31f, 0.42f, 0.17f));
        else DrawCircle(center, s / 2f, new Color(0.31f, 0.42f, 0.17f));

        float k = Big ? s / (W + 20f) : s / ViewMeters;
        Transform2D xf;
        if (Big) xf = new Transform2D(0, new Vector2(k, k), 0, new Vector2(10f * k, 10f * k) + (Size - new Vector2(s, s)) / 2f);
        else
        {
            // carte qui tourne : l'avant de la moto pointe vers le haut de l'écran
            xf = Transform2D.Identity.Translated(new Vector2(-p.X, -p.Z)).Scaled(new Vector2(k, k)).Rotated(Mathf.Pi + heading).Translated(center);
        }
        DrawSetTransformMatrix(xf);

        var road = new Color(0.25f, 0.24f, 0.24f);
        for (int i = 0; i <= N; i++)
        {
            DrawLine(new Vector2(i * C, 0), new Vector2(i * C, W), road, RoadHalf * 2);
            DrawLine(new Vector2(0, i * C), new Vector2(W, i * C), road, RoadHalf * 2);
        }
        foreach (var r in gm.City.Footprints) DrawRect(r, new Color(0.55f, 0.48f, 0.41f));
        float dot = (Big ? 7f : 5f) / k;

        var target = gm.CurrentTarget();
        if (target.HasValue)
        {
            var route = gm.Route(target.Value.pos);
            for (int i = 0; i < route.Count - 1; i++) DrawDashedLine(route[i], route[i + 1], new Color(0.22f, 1f, 0.42f), 4f / k, 10f / k);
        }
        foreach (var c in gm.Clients) DrawCircle(new Vector2(c.GlobalPosition.X, c.GlobalPosition.Z), dot * 1.2f, new Color(1f, 0.82f, 0.25f));
        foreach (var kv in gm.City.Landmarks) DrawCircle(new Vector2(kv.Value.X, kv.Value.Z), dot, Colors.White);
        if (target.HasValue) DrawCircle(new Vector2(target.Value.pos.X, target.Value.pos.Z), dot * 1.7f, new Color(0.22f, 1f, 0.42f));

        if (Big)
        {
            var font = ThemeDB.FallbackFont;
            foreach (var kv in gm.City.Landmarks)
                DrawString(font, new Vector2(kv.Value.X + 4, kv.Value.Z - 4), kv.Key, HorizontalAlignment.Left, -1, (int)(18 / k), Colors.White);
            // flèche joueur
            var tri = new[] { new Vector2(0, 14), new Vector2(-9, -9), new Vector2(9, -9) };
            var m = Transform2D.Identity.Scaled(new Vector2(1 / k, 1 / k)).Rotated(-heading).Translated(new Vector2(p.X, p.Z));
            for (int i = 0; i < 3; i++) tri[i] = m * tri[i];
            DrawColoredPolygon(tri, new Color(0.9f, 0.3f, 0.24f));
        }
        DrawSetTransformMatrix(Transform2D.Identity);
        if (!Big)
        {
            var tri = new[] { center + new Vector2(0, -14), center + new Vector2(-10, 11), center + new Vector2(10, 11) };
            DrawColoredPolygon(tri, new Color(0.9f, 0.3f, 0.24f));
            DrawArc(center, s / 2f - 1f, 0, Mathf.Tau, 64, new Color(1f, 0.82f, 0.25f), 3f);
        }
    }
}
