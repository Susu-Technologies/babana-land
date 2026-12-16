using Godot;

namespace BananaLand.Characters;

/// <summary>Client qui attend au bord de la route et fait signe de la main.</summary>
public partial class ClientNpc : StaticBody3D
{
    internal const float WaveDuration = 1.35f;
    public string ClientName = "Client";
    public Node3D LookTarget;
    internal int ModelIndex;
    internal float AnimationPhase;
    internal bool FirstFare;
    private HumanoidRig _rig;
    private CharacterModels.StreetDetail _detail;
    private Label3D _marker, _speech;
    private float _timeNearby = -1f;

    public override void _Ready()
    {
        AddToGroup("client");
        CollisionLayer = 1 << 3;
        CollisionMask = 0;
        var model = CharacterModels.Instantiate(ModelIndex);
        AddChild(model);
        _detail = new CharacterModels.StreetDetail(model);
        _rig = new HumanoidRig(model);
        _rig.Play(HumanoidRig.Talk, phase: AnimationPhase);
        _rig.GroundShoes(ModelIndex);
        _marker = new Label3D
        {
            Text = "!", FontSize = 100, PixelSize = 0.004f, OutlineSize = 20,
            Modulate = new Color(1f, 0.82f, 0.25f), Billboard = BaseMaterial3D.BillboardModeEnum.Enabled,
        };
        _rig.HeadAnchor.AddChild(_marker);
    }

    public override void _Process(double delta)
    {
        double step = _detail.Update(delta);
        if (step <= 0) return;
        _rig.Skeleton.ResetBonePoses();
        _rig.Anim.Advance(step);
        _rig.GroundShoes(ModelIndex);
        _rig.UpdateHeadAnchor();
        _marker.Visible = !IsInstanceValid(_speech);
        if (!IsInstanceValid(LookTarget)) return;

        Vector3 toMoto = LookTarget.GlobalPosition - GlobalPosition;
        toMoto.Y = 0f;
        float distance = toMoto.LengthSquared();
        if (distance > 17f * 17f) _timeNearby = -1f;
        if (distance > 14f * 14f) return;
        if (toMoto.LengthSquared() > 1f)
            Rotation = new Vector3(0, Mathf.LerpAngle(Rotation.Y, Mathf.Atan2(toMoto.X, toMoto.Z),
                Mathf.Min(1f, (float)step * 5f)), 0);
        if (_timeNearby < 0f)
        {
            if (!IsInstanceValid(_speech)) Say(FirstFare ? "Benskin ! On dit quoi ?" : "On dit quoi, chauffeur ?", SpeechBubble.Happy);
            _timeNearby = 0f;
        }
        _timeNearby += (float)step;
        float waveTime = Mathf.PosMod(_timeNearby, 6f);
        if (waveTime < WaveDuration) _rig.Wave(waveTime, WaveDuration);
    }

    internal void Say(string text, Color color)
    {
        _marker.Hide();
        _speech = SpeechBubble.Say(_rig.HeadAnchor, text, color, height: 0f, life: 2.7f);
    }
}
