using System;
using Godot;

namespace MotoYaounde.UI;

/// <summary>Bouton rond maintenu (GAZ, FREIN...) compatible multi-touch et souris.</summary>
public partial class TouchButton : Control
{
    [Export] public string Caption = "GAZ";
    [Export] public Color Fill = new(0.18f, 0.62f, 0.27f);
    public bool Pressed { get; private set; }
    public event Action<bool> Toggled;
    private int _finger = -1;

    public override void _Ready() => MouseFilter = MouseFilterEnum.Stop;

    public override void _GuiInput(InputEvent e)
    {
        switch (e)
        {
            case InputEventScreenTouch t when t.Pressed && _finger < 0: _finger = t.Index; Set(true); AcceptEvent(); break;
            case InputEventScreenTouch t when !t.Pressed && t.Index == _finger: _finger = -1; Set(false); AcceptEvent(); break;
            case InputEventMouseButton m when m.ButtonIndex == MouseButton.Left && !DisplayServer.IsTouchscreenAvailable():
                Set(m.Pressed); AcceptEvent(); break;
        }
    }

    public override void _Input(InputEvent e)
    {
        if (e is InputEventScreenTouch t && !t.Pressed && t.Index == _finger) { _finger = -1; Set(false); }
    }

    private void Set(bool p)
    {
        if (p == Pressed) return;
        Pressed = p;
        Toggled?.Invoke(p);
        QueueRedraw();
    }

    public override void _Draw()
    {
        Vector2 c = Size / 2f;
        float r = Mathf.Min(Size.X, Size.Y) / 2f - 3f;
        DrawCircle(c, r, Pressed ? Fill.Lightened(0.3f) : Fill);
        DrawArc(c, r, 0, Mathf.Tau, 40, new Color(1, 1, 1, 0.6f), 3f);
        var font = ThemeDB.FallbackFont;
        int size = (int)(r * 0.42f);
        Vector2 ts = font.GetStringSize(Caption, HorizontalAlignment.Center, -1, size);
        DrawString(font, c + new Vector2(-ts.X / 2f, ts.Y / 4f), Caption, HorizontalAlignment.Center, -1, size, Colors.White);
    }
}
