using System.Threading.Tasks;
using Godot;

namespace BananaLand.Characters;

/// <summary>Client qui attend au bord de la route et fait signe de la main.</summary>
public partial class ClientNpc : StaticBody3D
{
    public string ClientName = "Client";
    public Node3D LookTarget;
    internal int ModelIndex;
    internal float AnimationPhase;
    /// <summary>Simple marcheur (passager qui vient de descendre) : ni client, ni collision.</summary>
    internal bool Walker;
    private Vector3? _walkTo;
    private float _walkSpeed = 1.3f, _walkTimeout;
    private TaskCompletionSource<bool> _walkDone;
    private HumanoidRig _rig;
    private float _t;

    public override void _Ready()
    {
        if (!Walker) AddToGroup("client");
        CollisionLayer = Walker ? 0u : 1u << 3;
        CollisionMask = 0;
        var model = CharacterModels.Instantiate(ModelIndex, street: true);
        AddChild(model);
        _rig = new HumanoidRig(model);
        _rig.Play(Walker ? HumanoidRig.Idle : HumanoidRig.Talk, phase: AnimationPhase);
        _rig.GroundShoes(ModelIndex);
        _t = AnimationPhase * 5f;
    }

    /// <summary>Marche jusqu'à <paramref name="target"/> (au sol), en suivant le relief.</summary>
    internal Task WalkTo(Vector3 target, float speed, float timeout)
    {
        _walkDone?.TrySetResult(false);
        _walkTo = target; _walkSpeed = speed; _walkTimeout = timeout;
        _walkDone = new TaskCompletionSource<bool>();
        _rig?.Play(HumanoidRig.Walk, speed: speed / 1.3f);
        return _walkDone.Task;
    }

    internal void PlayIdle() => _rig?.Play(HumanoidRig.Idle);

    private void StepWalk(float dt)
    {
        Vector3 to = _walkTo.Value - GlobalPosition; to.Y = 0;
        _walkTimeout -= dt;
        if (to.Length() < 0.12f || _walkTimeout <= 0f)
        {
            _walkTo = null;
            _rig?.Play(HumanoidRig.Idle);
            _walkDone?.TrySetResult(true);
            return;
        }
        Vector3 step = to.Normalized() * Mathf.Min(to.Length(), _walkSpeed * dt);
        Vector3 p = GlobalPosition + step;
        p.Y = World.CityBuilder.Instance?.Map.Height(p.X, p.Z) ?? p.Y;
        GlobalPosition = p;
        Rotation = new Vector3(0, Mathf.LerpAngle(Rotation.Y, Mathf.Atan2(to.X, to.Z), Mathf.Min(1f, dt * 8f)), 0);
    }

    public override void _Process(double delta)
    {
        if (_walkTo.HasValue) StepWalk((float)delta);
        if (!CharacterModels.IsNearCamera(this)) return;
        _rig.Skeleton.ResetBonePoses();
        _rig.Anim.Advance(delta);
        _rig.GroundShoes(ModelIndex);
        if (!IsInstanceValid(LookTarget)) return;

        Vector3 toMoto = LookTarget.GlobalPosition - GlobalPosition;
        toMoto.Y = 0f;
        if (toMoto.LengthSquared() > 1f)
            Rotation = new Vector3(0, Mathf.LerpAngle(Rotation.Y, Mathf.Atan2(toMoto.X, toMoto.Z),
                Mathf.Min(1f, (float)delta * 3f)), 0);
        if (toMoto.LengthSquared() > 14f * 14f) return;

        // Un salut bref entre deux passages de l'animation de conversation.
        _t += (float)delta;
        float waveTime = Mathf.PosMod(_t, 5f);
        if (waveTime > 1.3f) return;
        float weight = Mathf.Sin(Mathf.Pi * waveTime / 1.3f);
        Basis axes = _rig.From(this).Basis.Orthonormalized();
        var arm = _rig.Right;
        float wave = Mathf.Sin(waveTime * 16f);
        Transform3D hand = _rig.Pose(arm.Hand);
        Vector3 raised = _rig.Pose(arm.Arm).Origin + axes * new Vector3(-0.235f + 0.044f * wave, 0.19f, 0.14f);
        _rig.AnchorLimb(arm.Arm, arm.Elbow, arm.Hand, hand.Origin.Lerp(raised, weight), axes * new Vector3(-1, -1, 0.2f));
        Basis palm = axes * new Basis(Vector3.Up, Mathf.Pi / 2f) * new Basis(Vector3.Back, -Mathf.Pi / 2f + 0.25f * wave)
            * _rig.Rest(arm.Hand).Basis;
        _rig.SetBasis(arm.Hand, hand.Basis.Orthonormalized().Slerp(palm.Orthonormalized(), weight));
    }
}
