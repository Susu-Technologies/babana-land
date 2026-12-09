using Godot;
using MotoYaounde.Core;

namespace MotoYaounde.UI;

/// <summary>
/// Joystick virtuel de direction (multi-touch : chaque doigt est suivi par son index).
/// Zone morte + courbe progressive comme le prototype v3.1. Fonctionne aussi à la souris sur PC.
/// </summary>
public partial class VirtualJoystick : Control
{
    [Export] public float Radius = 75f;
    [Export] public float DeadZone = 0.12f;
    [Export] public float Curve = 1.4f;
    private int _finger = -1;
    private Vector2 _knob;

    public override void _Ready()
    {
        CustomMinimumSize = new Vector2(Radius * 2, Radius * 2);
        MouseFilter = MouseFilterEnum.Stop;
    }

    public override void _GuiInput(InputEvent e)
    {
        switch (e)
        {
            case InputEventScreenTouch t when t.Pressed && _finger < 0:
                _finger = t.Index; Move(t.Position); AcceptEvent(); break;
            case InputEventScreenTouch t when !t.Pressed && t.Index == _finger:
                Release(); AcceptEvent(); break;
            case InputEventScreenDrag d when d.Index == _finger:
                Move(d.Position); AcceptEvent(); break;
            case InputEventMouseButton m when m.ButtonIndex == MouseButton.Left && !DisplayServer.IsTouchscreenAvailable():
                if (m.Pressed) { _finger = 99; Move(m.Position); } else Release();
                AcceptEvent(); break;
            case InputEventMouseMotion mm when _finger == 99:
                Move(mm.Position); AcceptEvent(); break;
        }
    }

    // Un doigt qui glisse hors du contrôle doit continuer à piloter : écoute globale du relâchement.
    public override void _Input(InputEvent e)
    {
        if (e is InputEventScreenTouch t && !t.Pressed && t.Index == _finger) Release();
        if (e is InputEventScreenDrag d && d.Index == _finger) Move(d.Position - GlobalPosition);
    }

    private void Move(Vector2 local)
    {
        Vector2 c = Size / 2f;
        _knob = (local - c).LimitLength(Radius);
        float x = _knob.X / Radius;
        float a = Mathf.Abs(x);
        InputState.TouchSteer = a < DeadZone ? 0f : Mathf.Sign(x) * Mathf.Pow((a - DeadZone) / (1f - DeadZone), Curve);
        QueueRedraw();
    }

    private void Release()
    {
        _finger = -1;
        _knob = Vector2.Zero;
        InputState.TouchSteer = 0f;
        QueueRedraw();
    }

    public override void _Draw()
    {
        Vector2 c = Size / 2f;
        DrawCircle(c, Radius, new Color(1, 1, 1, 0.12f));
        DrawArc(c, Radius, 0, Mathf.Tau, 48, new Color(1, 1, 1, 0.4f), 3f);
        DrawCircle(c + _knob, Radius * 0.38f, new Color(1f, 0.82f, 0.25f, 0.85f));
    }
}
