using System;
using System.Collections.Generic;
using Godot;
using BananaLand.Core;

namespace BananaLand.UI;

/// <summary>
/// Interface construite en code : stats, objectif, minicarte + grande carte, cible GPS,
/// messages, boîte de dialogue (marchandage, station, garage), joystick + GAZ / FREIN / KLAXON,
/// écran titre et pause. Fonctionne pendant la pause (ProcessMode = Always).
/// </summary>
public partial class Hud : CanvasLayer
{
    public enum ButtonStyle { Yes, Maybe, No }
    public readonly record struct DialogButton(string Text, ButtonStyle Style = ButtonStyle.Yes, Action OnPress = null);

    public bool DialogOpen { get; private set; }

    private Label _money, _speed, _ride, _objective, _target, _toast;
    private ProgressBar _fuel, _cond, _comfort;
    private Label _comfortLabel;
    private PanelContainer _dialog;
    private Label _dlgTitle, _dlgText;
    private HBoxContainer _dlgButtons;
    private Control _bigMapLayer, _title;
    private float _toastTime;
    private float _comfortFlash;
    private TouchButton _gas, _brake, _rear, _horn;

    private static readonly Color Panel = new(0.08f, 0.05f, 0.02f, 0.82f);
    private static readonly Color Gold = new(1f, 0.82f, 0.25f);

    public override void _Ready()
    {
        ProcessMode = ProcessModeEnum.Always;
        Layer = 5;
        var root = new Control { MouseFilter = Control.MouseFilterEnum.Ignore };
        root.SetAnchorsPreset(Control.LayoutPreset.FullRect);
        AddChild(root);

        // ---------- stats (haut gauche)
        var stats = MakePanel(root, new Vector2(10, 10), new Vector2(330, 0));
        var v = new VBoxContainer();
        stats.AddChild(v);
        _money = MakeLabel(v, 20, Gold);
        _speed = MakeLabel(v, 16, Colors.White);
        _fuel = MakeBar(v, "⛽ Essence", new Color(0.49f, 0.85f, 0.34f));
        _cond = MakeBar(v, "🔧 Moto", new Color(0.95f, 0.77f, 0.06f));
        _ride = MakeLabel(v, 15, Colors.White);
        _comfortLabel = MakeLabel(v, 13, Colors.White);
        _comfortLabel.Text = "😌 Confort du passager";
        _comfort = MakeBarRaw(v, new Color(0.36f, 0.68f, 0.89f));

        // ---------- objectif (gauche, au-dessus du joystick)
        var obj = MakePanel(root, Vector2.Zero, new Vector2(380, 0));
        Anchor(obj, 0, 1, new Vector2(10, -200), new Vector2(380, 0));
        obj.GrowVertical = Control.GrowDirection.Begin;
        _objective = MakeLabel(obj, 15, Colors.White);
        _objective.AutowrapMode = TextServer.AutowrapMode.WordSmart;

        // ---------- minicarte (haut droite)
        var mm = new Minimap();
        Anchor(mm, 1, 0, new Vector2(-190, 10), new Vector2(180, 180));
        root.AddChild(mm);
        var tgtPanel = MakePanel(root, Vector2.Zero, new Vector2(220, 0));
        Anchor(tgtPanel, 1, 0, new Vector2(-230, 200), new Vector2(220, 0));
        tgtPanel.GrowHorizontal = Control.GrowDirection.Begin;
        _target = MakeLabel(tgtPanel, 14, Colors.White);
        _target.HorizontalAlignment = HorizontalAlignment.Right;

        // grande carte
        _bigMapLayer = new ColorRect { Color = new Color(0, 0, 0, 0.85f), Visible = false, MouseFilter = Control.MouseFilterEnum.Stop };
        _bigMapLayer.SetAnchorsPreset(Control.LayoutPreset.FullRect);
        root.AddChild(_bigMapLayer);
        var big = new Minimap { Big = true };
        big.SetAnchorsPreset(Control.LayoutPreset.FullRect);
        big.OffsetLeft = 40; big.OffsetTop = 30; big.OffsetRight = -40; big.OffsetBottom = -30;
        _bigMapLayer.AddChild(big);
        mm.Clicked += () => _bigMapLayer.Visible = true;
        big.Clicked += () => _bigMapLayer.Visible = false;

        // ---------- contrôles tactiles
        var joy = new VirtualJoystick();
        Anchor(joy, 0, 1, new Vector2(30, -180), new Vector2(150, 150));
        root.AddChild(joy);

        _gas = MakeTouch(root, "GAZ", new Color(0.18f, 0.62f, 0.27f), new Vector2(-130, -140), 115);
        _brake = MakeTouch(root, "FREIN", new Color(0.75f, 0.22f, 0.17f), new Vector2(-250, -120), 92);
        _rear = MakeTouch(root, "AR", new Color(0.55f, 0.16f, 0.12f), new Vector2(-330, -80), 62);
        _horn = MakeTouch(root, "KLAXON", new Color(0.9f, 0.6f, 0f), new Vector2(-110, -255), 80);
        _gas.Toggled += p => InputState.TouchThrottle = p;
        _brake.Toggled += p => InputState.TouchBrake = p;
        _rear.Toggled += p => InputState.TouchRearBrake = p;
        _horn.Toggled += p => { if (p) InputState.HornRequested = true; };

        // ---------- boutons pause + relever
        var pause = new Button { Text = "⏸", CustomMinimumSize = new Vector2(48, 48) };
        Anchor(pause, 1, 0, new Vector2(-250, 10), new Vector2(48, 48));
        pause.Pressed += ShowPause;
        root.AddChild(pause);
        var reset = new Button { Text = "Relever", CustomMinimumSize = new Vector2(90, 48) };
        Anchor(reset, 1, 0, new Vector2(-350, 10), new Vector2(90, 48));
        reset.Pressed += () => GameManager.Instance?.Moto.RequestReset();
        root.AddChild(reset);

        // ---------- toast
        _toast = new Label { Visible = false, HorizontalAlignment = HorizontalAlignment.Center, AutowrapMode = TextServer.AutowrapMode.WordSmart };
        Anchor(_toast, 0.5f, 0, new Vector2(-310, 120), new Vector2(620, 0));
        _toast.AddThemeFontSizeOverride("font_size", 22);
        _toast.AddThemeColorOverride("font_color", new Color(0.16f, 0.1f, 0.06f));
        var toastBg = new StyleBoxFlat { BgColor = Gold, CornerRadiusTopLeft = 12, CornerRadiusTopRight = 12, CornerRadiusBottomLeft = 12, CornerRadiusBottomRight = 12, ContentMarginLeft = 16, ContentMarginRight = 16, ContentMarginTop = 10, ContentMarginBottom = 10 };
        _toast.AddThemeStyleboxOverride("normal", toastBg);
        root.AddChild(_toast);

        // ---------- dialogue
        _dialog = new PanelContainer { Visible = false };
        Anchor(_dialog, 0.5f, 0.5f, new Vector2(-240, -120), new Vector2(480, 0));
        _dialog.CustomMinimumSize = new Vector2(480, 0);
        _dialog.GrowVertical = Control.GrowDirection.Both;
        _dialog.AddThemeStyleboxOverride("panel", new StyleBoxFlat { BgColor = new Color(1f, 0.97f, 0.9f), CornerRadiusTopLeft = 16, CornerRadiusTopRight = 16, CornerRadiusBottomLeft = 16, CornerRadiusBottomRight = 16, ContentMarginLeft = 18, ContentMarginRight = 18, ContentMarginTop = 16, ContentMarginBottom = 16 });
        var dv = new VBoxContainer();
        dv.AddThemeConstantOverride("separation", 10);
        _dialog.AddChild(dv);
        _dlgTitle = MakeLabel(dv, 22, new Color(0.71f, 0.34f, 0.18f));
        _dlgText = MakeLabel(dv, 18, new Color(0.16f, 0.1f, 0.06f));
        _dlgText.AutowrapMode = TextServer.AutowrapMode.WordSmart;
        _dlgButtons = new HBoxContainer();
        _dlgButtons.AddThemeConstantOverride("separation", 8);
        dv.AddChild(_dlgButtons);
        root.AddChild(_dialog);
    }

    // ================================================================== API
    public void SetStats(string money, string speed, float fuel, float cond, string ride, float comfort)
    {
        _money.Text = money;
        _speed.Text = speed;
        _fuel.Value = fuel;
        _fuel.Modulate = fuel < 20 ? new Color(1, 0.4f, 0.4f) : Colors.White;
        _cond.Value = cond;
        _cond.Modulate = cond < 25 ? new Color(1, 0.4f, 0.4f) : Colors.White;
        _ride.Text = ride;
        bool showComfort = comfort >= 0f;
        _comfort.Visible = _comfortLabel.Visible = showComfort;
        if (showComfort) _comfort.Value = comfort;
    }

    public void SetBigMap(bool visible) => _bigMapLayer.Visible = visible;
    public void SetObjective(string text) => _objective.Text = text;
    public void SetTarget(string text) => _target.Text = text;

    public void Toast(string text)
    {
        _toast.Text = text;
        _toast.Visible = true;
        _toastTime = 2.8f;
    }

    public void FlashComfort() => _comfortFlash = 0.6f;

    public void ShowDialog(string title, string text, IList<DialogButton> buttons)
    {
        _dlgTitle.Text = title;
        _dlgText.Text = text;
        foreach (Node c in _dlgButtons.GetChildren()) c.QueueFree();
        foreach (var b in buttons)
        {
            var btn = new Button { Text = b.Text, SizeFlagsHorizontal = Control.SizeFlags.ExpandFill, CustomMinimumSize = new Vector2(0, 52) };
            btn.AddThemeFontSizeOverride("font_size", 17);
            var col = b.Style switch { ButtonStyle.No => new Color(0.75f, 0.22f, 0.17f), ButtonStyle.Maybe => new Color(0.9f, 0.6f, 0f), _ => new Color(0.18f, 0.62f, 0.27f) };
            btn.AddThemeStyleboxOverride("normal", new StyleBoxFlat { BgColor = col, CornerRadiusTopLeft = 10, CornerRadiusTopRight = 10, CornerRadiusBottomLeft = 10, CornerRadiusBottomRight = 10 });
            btn.AddThemeStyleboxOverride("hover", new StyleBoxFlat { BgColor = col.Lightened(0.15f), CornerRadiusTopLeft = 10, CornerRadiusTopRight = 10, CornerRadiusBottomLeft = 10, CornerRadiusBottomRight = 10 });
            btn.AddThemeStyleboxOverride("pressed", new StyleBoxFlat { BgColor = col.Darkened(0.15f), CornerRadiusTopLeft = 10, CornerRadiusTopRight = 10, CornerRadiusBottomLeft = 10, CornerRadiusBottomRight = 10 });
            var action = b.OnPress;
            btn.Pressed += () =>
            {
                CloseDialog();
                action?.Invoke();
            };
            _dlgButtons.AddChild(btn);
        }
        _dialog.Visible = true;
        DialogOpen = true;
        SetPaused(true);
    }

    public void CloseDialog()
    {
        _dialog.Visible = false;
        DialogOpen = false;
        SetPaused(false);
    }

    private void SetPaused(bool p)
    {
        InputState.Locked = p;
        GetTree().Paused = p;
        // relâche les commandes tactiles pour ne pas repartir pied au plancher
        InputState.TouchThrottle = InputState.TouchBrake = InputState.TouchRearBrake = false;
    }

    public void ShowTitle(Action onPlay)
    {
        _title = new ColorRect { Color = new Color(0.75f, 0.33f, 0.12f), MouseFilter = Control.MouseFilterEnum.Stop };
        _title.SetAnchorsPreset(Control.LayoutPreset.FullRect);
        AddChild(_title);
        var box = new VBoxContainer { Alignment = BoxContainer.AlignmentMode.Center };
        box.SetAnchorsPreset(Control.LayoutPreset.FullRect);
        box.AddThemeConstantOverride("separation", 14);
        _title.AddChild(box);
        var h1 = MakeLabel(box, 56, Gold); h1.Text = "BANANA LAND"; h1.HorizontalAlignment = HorizontalAlignment.Center;
        var h2 = MakeLabel(box, 20, Colors.White); h2.Text = "Mvog-Mbi — la vie d'un benskin"; h2.HorizontalAlignment = HorizontalAlignment.Center;
        var help = MakeLabel(box, 16, Colors.White);
        help.HorizontalAlignment = HorizontalAlignment.Center;
        help.Text = "Joystick à gauche : tourner · GAZ : accélérer · FREIN (avant+arrière) / AR (arrière seul)\n" +
                    "FREIN maintenu à l'arrêt : reculer · KLAXON : « Pim pim ! »\n" +
                    "Ralentis avant les trottoirs, dos-d'âne et nids-de-poule : ton passager le sent !\n" +
                    "Clavier : W/↑ gaz · S/↓ frein avant · Espace frein arrière · A/D direction · H klaxon · M carte · R relever";
        var play = new Button { Text = "JOUER", CustomMinimumSize = new Vector2(240, 64), SizeFlagsHorizontal = Control.SizeFlags.ShrinkCenter };
        play.AddThemeFontSizeOverride("font_size", 28);
        box.AddChild(play);
        var credits = MakeLabel(box, 12, new Color(1f, 0.92f, 0.8f));
        credits.HorizontalAlignment = HorizontalAlignment.Center;
        credits.Text = "Carte réelle de Mvog-Mbi : © contributeurs OpenStreetMap (ODbL 1.0, openstreetmap.org/copyright)\n" +
                       "Relief : Copernicus DEM GLO-30 © DLR e.V. 2010-2014 et © Airbus Defence and Space GmbH 2014-2018, programme Copernicus";
        SetPaused(true);
        play.Pressed += () =>
        {
            _title.QueueFree();
            _title = null;
            SetPaused(false);
            onPlay?.Invoke();
        };
    }

    private void ShowPause()
    {
        if (DialogOpen) return;
        ShowDialog("Pause", "Banana Land — Mvog-Mbi", new[]
        {
            new DialogButton("Reprendre"),
            new DialogButton("Recommencer", ButtonStyle.No, () => GetTree().ReloadCurrentScene()),
        });
    }

    public override void _Process(double delta)
    {
        float dt = (float)delta;
        if (_toastTime > 0f) { _toastTime -= dt; if (_toastTime <= 0f) _toast.Visible = false; }
        if (_comfortFlash > 0f) { _comfortFlash -= dt; _comfort.Modulate = _comfortFlash > 0 ? new Color(1, 0.4f, 0.4f) : Colors.White; }
        if (Input.IsActionJustPressed("toggle_map")) _bigMapLayer.Visible = !_bigMapLayer.Visible;
    }

    // ================================================================== fabrique
    /// <summary>Place un contrôle par ancre (0..1) + décalage en pixels depuis ce point d'ancrage.</summary>
    private static void Anchor(Control c, float ax, float ay, Vector2 offset, Vector2 size)
    {
        c.AnchorLeft = c.AnchorRight = ax;
        c.AnchorTop = c.AnchorBottom = ay;
        c.OffsetLeft = offset.X; c.OffsetTop = offset.Y;
        c.OffsetRight = offset.X + size.X; c.OffsetBottom = offset.Y + size.Y;
    }

    private static PanelContainer MakePanel(Control parent, Vector2 pos, Vector2 minSize)
    {
        var p = new PanelContainer { Position = pos, CustomMinimumSize = minSize, MouseFilter = Control.MouseFilterEnum.Ignore };
        p.AddThemeStyleboxOverride("panel", new StyleBoxFlat { BgColor = Panel, CornerRadiusTopLeft = 12, CornerRadiusTopRight = 12, CornerRadiusBottomLeft = 12, CornerRadiusBottomRight = 12, ContentMarginLeft = 10, ContentMarginRight = 10, ContentMarginTop = 8, ContentMarginBottom = 8 });
        parent.AddChild(p);
        return p;
    }

    private static Label MakeLabel(Control parent, int size, Color color)
    {
        var l = new Label { MouseFilter = Control.MouseFilterEnum.Ignore };
        l.AddThemeFontSizeOverride("font_size", size);
        l.AddThemeColorOverride("font_color", color);
        parent.AddChild(l);
        return l;
    }

    private static ProgressBar MakeBar(Control parent, string caption, Color fill)
    {
        var l = MakeLabel(parent, 13, Colors.White);
        l.Text = caption;
        return MakeBarRaw(parent, fill);
    }

    private static ProgressBar MakeBarRaw(Control parent, Color fill)
    {
        var bar = new ProgressBar { MinValue = 0, MaxValue = 100, ShowPercentage = false, CustomMinimumSize = new Vector2(0, 8), MouseFilter = Control.MouseFilterEnum.Ignore };
        bar.AddThemeStyleboxOverride("background", new StyleBoxFlat { BgColor = new Color(0.33f, 0.33f, 0.2f), CornerRadiusTopLeft = 4, CornerRadiusTopRight = 4, CornerRadiusBottomLeft = 4, CornerRadiusBottomRight = 4 });
        bar.AddThemeStyleboxOverride("fill", new StyleBoxFlat { BgColor = fill, CornerRadiusTopLeft = 4, CornerRadiusTopRight = 4, CornerRadiusBottomLeft = 4, CornerRadiusBottomRight = 4 });
        parent.AddChild(bar);
        return bar;
    }

    private static TouchButton MakeTouch(Control parent, string caption, Color fill, Vector2 offsetFromBottomRight, float size)
    {
        var b = new TouchButton { Caption = caption, Fill = fill };
        Anchor(b, 1, 1, offsetFromBottomRight, new Vector2(size, size));
        parent.AddChild(b);
        return b;
    }
}
