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
    private PanelContainer _stats, _objectivePanel, _guide, _fare;
    private Label _guideTitle, _guideText, _fareDestination, _fareTotal, _fareDetails, _cashPopup;
    private Action _skipGuide;
    private Tween _cashTween;
    private float _fareTime;
    private PanelContainer _dialog;
    private Label _dlgTitle, _dlgText;
    private HBoxContainer _dlgButtons;
    private Control _bigMapLayer, _title;
    private float _toastTime;
    private float _comfortFlash;
    private TouchButton _gas, _brake, _rear, _horn;

    private static readonly Color Panel = new(0.10f, 0.075f, 0.055f, 0.93f);
    private static readonly Color Gold = new(1f, 0.82f, 0.25f);
    private static readonly Color Secondary = new(0.96f, 0.9f, 0.81f);

    public override void _Ready()
    {
        ProcessMode = ProcessModeEnum.Always;
        Layer = 5;
        var root = new Control { MouseFilter = Control.MouseFilterEnum.Ignore };
        root.SetAnchorsPreset(Control.LayoutPreset.FullRect);
        AddChild(root);

        // ---------- stats (haut gauche)
        _stats = MakePanel(root, new Vector2(16, 16), new Vector2(254, 0));
        var v = new VBoxContainer();
        v.AddThemeConstantOverride("separation", 4);
        _stats.AddChild(v);
        _money = MakeLabel(v, 23, Gold);
        _speed = MakeLabel(v, 36, Colors.White);
        _fuel = MakeBar(v, "Essence", new Color(0.49f, 0.85f, 0.34f));
        _cond = MakeBar(v, "État de la moto", new Color(0.95f, 0.77f, 0.06f));
        _ride = MakeLabel(v, 19, Colors.White);
        _comfortLabel = MakeLabel(v, 17, Secondary);
        _comfortLabel.Text = "Confort du passager";
        _comfort = MakeBarRaw(v, new Color(0.36f, 0.68f, 0.89f));

        // ---------- objectif (gauche, au-dessus du joystick)
        _objectivePanel = MakePanel(root, Vector2.Zero, new Vector2(304, 0));
        Anchor(_objectivePanel, 0, 1, new Vector2(16, -218), new Vector2(304, 0));
        _objectivePanel.GrowVertical = Control.GrowDirection.Begin;
        _objective = MakeLabel(_objectivePanel, 18, Colors.White);
        _objective.AutowrapMode = TextServer.AutowrapMode.WordSmart;

        // ---------- minicarte (haut droite)
        var mm = new Minimap();
        Anchor(mm, 1, 0, new Vector2(-186, 16), new Vector2(170, 170));
        root.AddChild(mm);
        var tgtPanel = MakePanel(root, Vector2.Zero, new Vector2(220, 0));
        Anchor(tgtPanel, 1, 0, new Vector2(-242, 194), new Vector2(226, 0));
        tgtPanel.GrowHorizontal = Control.GrowDirection.Begin;
        _target = MakeLabel(tgtPanel, 20, Colors.White);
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
        var joy = new VirtualJoystick { Radius = 88 };
        Anchor(joy, 0, 1, new Vector2(24, -200), new Vector2(176, 176));
        root.AddChild(joy);

        _gas = MakeTouch(root, "GAZ", new Color(0.13f, 0.44f, 0.25f), new Vector2(-152, -151), 128);
        _brake = MakeTouch(root, "FREIN", new Color(0.57f, 0.18f, 0.14f), new Vector2(-272, -128), 106);
        _rear = MakeTouch(root, "AR", new Color(0.48f, 0.16f, 0.12f), new Vector2(-360, -100), 76);
        _horn = MakeTouch(root, "KLAXON", new Color(0.42f, 0.29f, 0.07f), new Vector2(-122, -258), 98);
        _gas.Toggled += p => InputState.TouchThrottle = p;
        _brake.Toggled += p => InputState.TouchBrake = p;
        _rear.Toggled += p => InputState.TouchRearBrake = p;
        _horn.Toggled += p => { if (p) InputState.HornRequested = true; };

        // ---------- boutons pause + relever
        var pause = new Button { Text = "Pause", CustomMinimumSize = new Vector2(80, 56) };
        Anchor(pause, 1, 0, new Vector2(-278, 16), new Vector2(80, 56));
        BindButton(pause, ShowPause);
        root.AddChild(pause);
        var reset = new Button { Text = "Relever", CustomMinimumSize = new Vector2(80, 56) };
        Anchor(reset, 1, 0, new Vector2(-278, 79), new Vector2(80, 56));
        BindButton(reset, () => GameManager.Instance?.Moto.RequestReset());
        root.AddChild(reset);

        // ---------- toast
        _toast = new Label { Visible = false, HorizontalAlignment = HorizontalAlignment.Center, AutowrapMode = TextServer.AutowrapMode.WordSmart, MouseFilter = Control.MouseFilterEnum.Ignore };
        Anchor(_toast, 0.5f, 1, new Vector2(-264, -110), new Vector2(528, 0));
        _toast.GrowVertical = Control.GrowDirection.Begin;
        _toast.AddThemeFontSizeOverride("font_size", 22);
        _toast.AddThemeColorOverride("font_color", new Color(0.16f, 0.1f, 0.06f));
        var toastBg = new StyleBoxFlat { BgColor = Gold, CornerRadiusTopLeft = 12, CornerRadiusTopRight = 12, CornerRadiusBottomLeft = 12, CornerRadiusBottomRight = 12, ContentMarginLeft = 16, ContentMarginRight = 16, ContentMarginTop = 10, ContentMarginBottom = 10 };
        _toast.AddThemeStyleboxOverride("normal", toastBg);
        root.AddChild(_toast);

        // ---------- initiation et reçu
        _guide = TopCard(root);
        var guideRow = new HBoxContainer { MouseFilter = Control.MouseFilterEnum.Ignore };
        guideRow.AddThemeConstantOverride("separation", 12);
        _guide.AddChild(guideRow);
        var guideCopy = new VBoxContainer { SizeFlagsHorizontal = Control.SizeFlags.ExpandFill, MouseFilter = Control.MouseFilterEnum.Ignore };
        guideRow.AddChild(guideCopy);
        _guideTitle = MakeLabel(guideCopy, 25, Gold);
        _guideText = MakeLabel(guideCopy, 20, Colors.White);
        _guideText.AutowrapMode = TextServer.AutowrapMode.WordSmart;
        var skip = new Button { Text = "Passer", CustomMinimumSize = new Vector2(82, 56), SizeFlagsVertical = Control.SizeFlags.ShrinkCenter };
        BindButton(skip, () => _skipGuide?.Invoke());
        guideRow.AddChild(skip);

        _fare = TopCard(root);
        var fareCopy = new VBoxContainer { MouseFilter = Control.MouseFilterEnum.Ignore };
        fareCopy.AddThemeConstantOverride("separation", 3);
        _fare.AddChild(fareCopy);
        _fareDestination = MakeLabel(fareCopy, 23, Colors.White);
        _fareTotal = MakeLabel(fareCopy, 36, Gold);
        _fareDetails = MakeLabel(fareCopy, 19, Secondary);
        _fareDetails.AutowrapMode = TextServer.AutowrapMode.WordSmart;
        _cashPopup = MakeLabel(root, 30, Gold);
        _cashPopup.AddThemeColorOverride("font_outline_color", Panel);
        _cashPopup.AddThemeConstantOverride("outline_size", 7);
        _cashPopup.Hide();

        root.MoveChild(_bigMapLayer, -1);

        // ---------- dialogue
        _dialog = new PanelContainer { Visible = false };
        Anchor(_dialog, 0.5f, 0.5f, new Vector2(-288, -62), new Vector2(576, 0));
        _dialog.CustomMinimumSize = new Vector2(576, 0);
        _dialog.GrowVertical = Control.GrowDirection.Both;
        _dialog.AddThemeStyleboxOverride("panel", new StyleBoxFlat { BgColor = new Color(1f, 0.97f, 0.9f), CornerRadiusTopLeft = 16, CornerRadiusTopRight = 16, CornerRadiusBottomLeft = 16, CornerRadiusBottomRight = 16, ContentMarginLeft = 18, ContentMarginRight = 18, ContentMarginTop = 16, ContentMarginBottom = 16 });
        var dv = new VBoxContainer();
        dv.AddThemeConstantOverride("separation", 10);
        _dialog.AddChild(dv);
        _dlgTitle = MakeLabel(dv, 28, new Color(0.57f, 0.25f, 0.12f));
        _dlgText = MakeLabel(dv, 23, new Color(0.16f, 0.1f, 0.06f));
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
        _ride.Visible = ride.Length > 0;
        bool showComfort = comfort >= 0f;
        _comfort.Visible = _comfortLabel.Visible = showComfort;
        if (showComfort) _comfort.Value = comfort;
    }

    public void SetBigMap(bool visible) => _bigMapLayer.Visible = visible;
    public void SetObjective(string text) => _objective.Text = text;
    public void SetTarget(string text)
    {
        _target.Text = text;
        _target.GetParent<Control>().Visible = text.Length > 0;
    }

    public void ShowGuide(string title, string text, Action skip)
    {
        _guideTitle.Text = title;
        _guideText.Text = text;
        _skipGuide = skip;
        _guide.Show();
        _objectivePanel.Hide();
    }

    public void HideGuide()
    {
        _guide.Hide();
        _objectivePanel.Show();
    }

    public void ShowFare(string destination, int agreed, int paid, int tip, int comfort)
    {
        _fareDestination.Text = $"Course terminée · {destination}";
        _fareTotal.Text = $"+{paid + tip} FCFA";
        string fare = paid == agreed ? $"Course {paid} FCFA" : $"Course {paid} / {agreed} FCFA";
        _fareDetails.Text = $"{fare} · Pourboire {tip} FCFA\nConfort {comfort} %";
        _fareTime = 6f;
        _fare.Show();

        _cashTween?.Kill();
        _cashPopup.Text = _fareTotal.Text;
        float walletBottom = _stats.Position.Y + _stats.Size.Y;
        _cashPopup.Position = new Vector2(28, walletBottom + 35f);
        _cashPopup.Modulate = Colors.White;
        _cashPopup.Show();
        _cashTween = CreateTween();
        _cashTween.TweenProperty(_cashPopup, "position:y", walletBottom + 7f, 0.92f).SetTrans(Tween.TransitionType.Cubic)
            .SetEase(Tween.EaseType.Out);
        _cashTween.Parallel().TweenProperty(_cashPopup, "modulate:a", 0f, 0.40f).SetDelay(0.52f);
        _cashTween.TweenCallback(Callable.From(_cashPopup.Hide));
    }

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
        foreach (Node c in _dlgButtons.GetChildren())
        {
            _dlgButtons.RemoveChild(c);
            c.QueueFree();
        }
        foreach (var b in buttons)
        {
            var btn = new Button { Text = b.Text, SizeFlagsHorizontal = Control.SizeFlags.ExpandFill, CustomMinimumSize = new Vector2(0, 60) };
            btn.AddThemeFontSizeOverride("font_size", 20);
            var col = b.Style switch { ButtonStyle.No => new Color(0.58f, 0.24f, 0.18f), ButtonStyle.Maybe => new Color(0.47f, 0.30f, 0.06f), _ => new Color(0.15f, 0.43f, 0.24f) };
            btn.AddThemeStyleboxOverride("normal", new StyleBoxFlat { BgColor = col, CornerRadiusTopLeft = 10, CornerRadiusTopRight = 10, CornerRadiusBottomLeft = 10, CornerRadiusBottomRight = 10 });
            btn.AddThemeStyleboxOverride("hover", new StyleBoxFlat { BgColor = col.Lightened(0.15f), CornerRadiusTopLeft = 10, CornerRadiusTopRight = 10, CornerRadiusBottomLeft = 10, CornerRadiusBottomRight = 10 });
            btn.AddThemeStyleboxOverride("pressed", new StyleBoxFlat { BgColor = col.Darkened(0.15f), CornerRadiusTopLeft = 10, CornerRadiusTopRight = 10, CornerRadiusBottomLeft = 10, CornerRadiusBottomRight = 10 });
            var action = b.OnPress;
            BindButton(btn, () =>
            {
                CloseDialog();
                action?.Invoke();
            });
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
        InputState.TouchSteer = 0f;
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
        var play = new Button { Text = "JOUER", CustomMinimumSize = new Vector2(240, 64), SizeFlagsHorizontal = Control.SizeFlags.ShrinkCenter };
        play.AddThemeFontSizeOverride("font_size", 28);
        box.AddChild(play);
        SetPaused(true);
        BindButton(play, () =>
        {
            _title.QueueFree();
            _title = null;
            SetPaused(false);
            onPlay?.Invoke();
        });
    }

    private void ShowPause()
    {
        if (DialogOpen) return;
        ShowDialog("Pause", "GAZ pour avancer, FREIN pour ralentir. Maintiens FREIN à l’arrêt pour reculer.\nClavier · W/↑, S/↓, A/D, espace, H, M et R.", new[]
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
        if (_fareTime > 0f && (_fareTime -= dt) <= 0f) _fare.Hide();
        if (_title == null && !DialogOpen && Input.IsActionJustPressed("toggle_map")) _bigMapLayer.Visible = !_bigMapLayer.Visible;
    }

    // ================================================================== fabrique
    private static void BindButton(Button button, Action pressed)
    {
        button.Pressed += pressed;
        // L'émulation souris est désactivée pour laisser le joystick et les gaz en multitouch.
        int finger = -1;
        button.GuiInput += input =>
        {
            if (input is not InputEventScreenTouch touch) return;
            if (touch.Pressed)
            {
                finger = touch.Index;
                button.AcceptEvent();
            }
            else if (finger == touch.Index)
            {
                finger = -1;
                button.AcceptEvent();
                if (new Rect2(Vector2.Zero, button.Size).HasPoint(touch.Position)) pressed();
            }
        };
    }

    private static PanelContainer TopCard(Control root)
    {
        var panel = MakePanel(root, Vector2.Zero, new Vector2(530, 0));
        Anchor(panel, 0.5f, 0f, new Vector2(-265, 16), new Vector2(530, 0));
        panel.Hide();
        return panel;
    }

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
        var l = MakeLabel(parent, 17, Secondary);
        l.Text = caption;
        return MakeBarRaw(parent, fill);
    }

    private static ProgressBar MakeBarRaw(Control parent, Color fill)
    {
        var bar = new ProgressBar { MinValue = 0, MaxValue = 100, ShowPercentage = false, CustomMinimumSize = new Vector2(0, 10), MouseFilter = Control.MouseFilterEnum.Ignore };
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
