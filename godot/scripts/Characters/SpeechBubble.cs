using Godot;

namespace BananaLand.Characters;

/// <summary>Bulle de parole 3D (Label3D en panneau) qui disparaît après quelques secondes.</summary>
public static class SpeechBubble
{
    public static readonly Color Neutral = new(1f, 1f, 1f);
    public static readonly Color Angry = new(1f, 0.35f, 0.3f);
    public static readonly Color Happy = new(1f, 0.85f, 0.25f);

    public static Label3D Say(Node3D parent, string text, Color color, float height = 2.1f, float life = 2.4f)
    {
        if (parent == null || !parent.IsInsideTree() || DisplayServer.GetName() == "headless") return null;
        foreach (Node c in parent.GetChildren())
            if (c is Label3D old && old.HasMeta("bubble"))
            {
                old.Hide();
                old.QueueFree();
            }

        var l = new Label3D
        {
            Text = text,
            Billboard = BaseMaterial3D.BillboardModeEnum.Enabled,
            NoDepthTest = true,
            FixedSize = false,
            PixelSize = 0.004f,
            FontSize = 58,
            OutlineSize = 17,
            AutowrapMode = TextServer.AutowrapMode.WordSmart,
            Width = 710,
            Modulate = color,
            OutlineModulate = new Color(0.1f, 0.06f, 0.03f),
            Position = new Vector3(0, height, 0),
            RenderPriority = 10,
            OutlineRenderPriority = 9,
        };
        l.SetMeta("bubble", true);
        parent.AddChild(l);
        var tw = l.CreateTween();
        tw.TweenProperty(l, "position:y", height + 0.12f, life).SetTrans(Tween.TransitionType.Sine);
        tw.Parallel().TweenProperty(l, "modulate:a", 0f, 0.5f).SetDelay(life - 0.5f);
        tw.TweenCallback(Callable.From(l.QueueFree));
        return l;
    }
}
