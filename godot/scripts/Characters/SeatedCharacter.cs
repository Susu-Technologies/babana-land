using Godot;

namespace BananaLand.Characters;

/// <summary>Animation assise, ressorts de selle et ancrage des membres sur la moto.</summary>
public partial class SeatedCharacter : Node3D
{
    public enum HandPose { Handlebar, Thighs }

    [ExportGroup("Pose")]
    [Export] public HandPose Hands = HandPose.Handlebar;
    [Export(PropertyHint.Range, "0,4,1")] public int ModelIndex;
    [Export] public float TorsoLeanDeg = 52f;
    [Export] public Vector3 PegContact = new(0.244f, -0.578f, 0.008f);

    [ExportGroup("Ressorts (réaction aux secousses)")]
    [Export] public float Gain = 1f;
    [Export] public float PitchStiffness = 60f, PitchDamping = 8f, PitchGain = 2.1f;
    [Export] public float RollStiffness = 50f, RollDamping = 7f, RollGain = 0.8f;
    [Export] public float BounceStiffness = 400f, BounceDamping = 18f, BounceGain = 0.33f;
    [Export] public float HeadStiffness = 90f, HeadDamping = 7f, HeadGain = 1.5f, HeadVerticalGain = 0.4f;

    internal Node3D GripFrame { get; set; }
    internal Node3D HeadAnchor => _rig?.HeadAnchor;

    private Node3D _model;
    private HumanoidRig _rig;
    private float _p, _pv, _r, _rv, _y, _yv, _h, _hv;
    private Vector3 _acc;

    public override void _Ready()
    {
        // Le contrôleur initialise le guidon après ses enfants.
        CallDeferred(MethodName.BuildPose);
    }

    internal void SetModel(int index)
    {
        if (ModelIndex == index) return;
        ModelIndex = index;
        if (_model != null) BuildPose();
    }

    private void BuildPose()
    {
        if (_model != null)
        {
            RemoveChild(_model);
            _model.QueueFree();
        }
        _model = CharacterModels.Instantiate(ModelIndex);
        AddChild(_model);
        _rig = new HumanoidRig(_model);
        _rig.Play(Hands == HandPose.Handlebar ? HumanoidRig.Drive : HumanoidRig.Sit, phase: 0f);
        _p = _pv = _r = _rv = _y = _yv = _h = _hv = 0f;
        ApplySeatPose();
    }

    private void ApplySeatPose()
    {
        Transform3D seat = _rig.From(this);
        Basis axes = seat.Basis.Orthonormalized();
        Vector3 x = axes.X, y = axes.Y, z = axes.Z;
        Basis leftGrip = _rig.Pose(_rig.Left.Hand).Basis;
        Basis rightGrip = _rig.Pose(_rig.Right.Hand).Basis;
        Transform3D grip = GripFrame == null ? seat : _rig.From(GripFrame);
        Basis steer = grip.Basis.Orthonormalized() * axes.Inverse();
        float turn = GripFrame != null && Hands == HandPose.Handlebar
            ? Mathf.Atan2(-z.Dot(grip.Basis.X), x.Dot(grip.Basis.X))
            : 0f;

        // Le clip garde ses rotations. La translation du bassin suit l'ancrage de la selle.
        bool driving = Hands == HandPose.Handlebar;
        float setback = driving ? (ModelIndex == 3 ? 0.04f : 0f) : (ModelIndex is 2 or 3 or 4 ? 0.07f : 0.035f);
        _rig.Move(_rig.Hips, seat.Origin - z * setback + y * Mathf.Clamp(_y, -0.018f, 0.027f));
        float lean = Mathf.DegToRad(driving && ModelIndex == 3 ? TorsoLeanDeg - 13f : TorsoLeanDeg)
            + Mathf.Abs(turn) * (ModelIndex == 3 ? 0.08f : 0.16f);
        // Le freinage reste visible sans rabattre le buste ou le foulard sur le pilote.
        float pitch = Mathf.Min(_p, driving && ModelIndex != 3 ? 0.6f : 0.22f);
        _rig.Rotate(_rig.SpineLow, x, lean * 0.75f + pitch * 0.6f);
        _rig.Rotate(_rig.SpineLow, z, _r * 0.7f);
        _rig.Rotate(_rig.SpineMid, x, lean * 0.25f + pitch * 0.4f);
        _rig.Rotate(_rig.SpineMid, z, _r * 0.3f);
        _rig.Rotate(_rig.Neck, x, _h * 0.4f - lean * 0.55f);
        _rig.Rotate(_rig.Head, x, _h * 0.6f - lean * 0.38f);
        _rig.Rotate(_rig.Head, z, _r * 0.5f);

        _rig.Rotate(_rig.Chest, y, turn * 1.15f);
        _rig.Rotate(_rig.Head, y, -turn * 0.55f);

        AnchorSide(_rig.Left, 1f, seat, grip, steer, leftGrip);
        AnchorSide(_rig.Right, -1f, seat, grip, steer, rightGrip);
        _rig.UpdateHeadAnchor();
    }

    private void AnchorSide(HumanoidRig.Side limb, float side, Transform3D seat, Transform3D grip, Basis steer, Basis gripPose)
    {
        Basis axes = seat.Basis.Orthonormalized();
        Transform3D footRest = _rig.Rest(limb.Foot);
        Basis footBasis = axes * new Basis(Vector3.Up, side * 0.18f) * footRest.Basis.Orthonormalized();
        // Le pivot de cheville se trouve derrière et au-dessus de l'appui de la semelle.
        Vector3 sole = footRest.Basis.Inverse() * new Vector3(0, -footRest.Origin.Y, 0.092f);
        Vector3 ankle = seat * new Vector3(PegContact.X * side, PegContact.Y, PegContact.Z) - footBasis * sole;
        _rig.AnchorLimb(limb.Thigh, limb.Shin, limb.Foot, ankle, axes * new Vector3(side * 0.68f, 0, 1f));
        _rig.SetBasis(limb.Foot, footBasis);
        _rig.Skeleton.SetBonePoseRotation(limb.Ball, _rig.Skeleton.GetBoneRest(limb.Ball).Basis.GetRotationQuaternion());

        Transform3D hand = _rig.Pose(limb.Hand);
        Vector3 palmOffset = hand.AffineInverse() * _rig.Pose(limb.MiddleFinger).Origin * 0.52f;
        Vector3 palm;
        Basis handBasis;
        if (Hands == HandPose.Handlebar)
        {
            // Centre mesuré dans la surface des poignées du GLB, dans le repère de la fourche.
            var contact = GripFrame != null
                ? GripContact(side)
                : new Vector3(side * 0.355f, 0.2f, 0.49f);
            palm = grip * contact;
            // Le clip de conduite fournit la prise et la flexion des doigts.
            handBasis = steer * new Basis(axes.X, 0.57f) * gripPose;
        }
        else
        {
            palm = _rig.Pose(limb.Thigh).Origin.Lerp(_rig.Pose(limb.Shin).Origin, 0.62f)
                + axes * new Vector3(side * 0.051f, 0.085f, 0.019f);
            handBasis = hand.Basis;
        }

        Vector3 wrist = palm - handBasis * palmOffset;
        if (Hands == HandPose.Handlebar) _rig.ReachWithShoulder(limb, wrist);
        _rig.AnchorLimb(limb.Arm, limb.Elbow, limb.Hand, wrist, axes * new Vector3(side * 0.7f, -1f, -0.25f));
        _rig.SetBasis(limb.Hand, handBasis);
    }

    private static Vector3 GripContact(float side) => new(side * 0.355f, 0.194f, -0.180f);

    internal float GripGap()
    {
        Transform3D grip = _rig.From(GripFrame);
        float Gap(HumanoidRig.Side limb, float side)
        {
            Vector3 wrist = _rig.Pose(limb.Hand).Origin;
            Vector3 palm = wrist.Lerp(_rig.Pose(limb.MiddleFinger).Origin, 0.52f);
            return palm.DistanceTo(grip * GripContact(side));
        }
        return Mathf.Max(Gap(_rig.Left, 1f), Gap(_rig.Right, -1f));
    }

    /// <summary>Accélération de la selle dans le repère moto (+X gauche, +Y haut, +Z avant).</summary>
    public virtual void FeedAcceleration(Vector3 acc, float dt) => _acc = acc;

    public override void _Process(double delta)
    {
        if (_rig == null || !IsVisibleInTree()) return;
        float dt = Mathf.Min((float)delta, 1f / 30f);
        Vector3 a = _acc * Gain;

        // Ressorts amortis (Euler semi-implicite).
        _pv += (-PitchStiffness * _p - PitchDamping * _pv - a.Z * PitchGain) * dt; _p += _pv * dt;
        _rv += (-RollStiffness * _r - RollDamping * _rv + a.X * RollGain) * dt; _r += _rv * dt;
        _yv += (-BounceStiffness * _y - BounceDamping * _yv - a.Y * BounceGain) * dt; _y += _yv * dt;
        _hv += (-HeadStiffness * _h - HeadDamping * _hv - a.Z * HeadGain - _yv * HeadVerticalGain * 4f) * dt; _h += _hv * dt;
        _p = Mathf.Clamp(_p, -0.35f, 0.6f);
        _r = Mathf.Clamp(_r, -0.35f, 0.35f);
        _y = Mathf.Clamp(_y, -0.05f, 0.12f);
        _h = Mathf.Clamp(_h, -0.5f, 0.6f);

        _rig.Skeleton.ResetBonePoses();
        _rig.Anim.Advance(delta);
        ApplySeatPose();
    }

    public Vector4 SpringState => new(_p, _r, _y, _h);
}
