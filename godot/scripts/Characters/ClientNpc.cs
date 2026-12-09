using Godot;

namespace MotoYaounde.Characters;

/// <summary>Client qui attend au bord de la route et fait signe de la main.</summary>
public partial class ClientNpc : StaticBody3D
{
    public string ClientName = "Client";
    public Node3D LookTarget;
    private HumanoidRig _rig;
    private float _t;

    public override void _Ready()
    {
        AddToGroup("client");
        CollisionLayer = 1 << 3;
        CollisionMask = 0;
        CallDeferred(MethodName.InitRig);
    }

    private void InitRig()
    {
        var model = GetNodeOrNull<Node3D>("Model");
        if (model == null) return;
        _rig = new HumanoidRig(model);
        if (!_rig.IsValid) return;
        _rig.StopAnimation();
        _rig.RelaxArms(40f);
        _rig.SavePose();
    }

    public override void _Process(double delta)
    {
        _t += (float)delta;
        if (LookTarget != null && IsInstanceValid(LookTarget))
        {
            Vector3 d = LookTarget.GlobalPosition - GlobalPosition;
            if (d.LengthSquared() > 1f)
                Rotation = new Vector3(0, Mathf.LerpAngle(Rotation.Y, Mathf.Atan2(d.X, d.Z), (float)delta * 3f), 0);
        }
        if (_rig == null || !_rig.IsValid) return;
        // Bras droit levé qui fait signe
        _rig.RestorePose();
        _rig.RotateDeg(_rig.RArm, Vector3.Back, -150f);
        _rig.Rotate(_rig.RForeArm, Vector3.Back, Mathf.Sin(_t * 7f) * 0.45f);
    }
}
