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
    /// <summary>Enjambée de la selle : 0 = debout, 1 = jambe au plus haut au-dessus de la selle.</summary>
    internal float LegSwing;
    /// <summary>+1 : la moto est à droite du personnage (il monte par la gauche de la moto), −1 : à gauche.</summary>
    internal float SwingSide = 1f;
    /// <summary>0..1 : main posée sur la selle passager pour s'appuyer.</summary>
    internal float HandOnSeat;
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

    /// <summary>
    /// Pose de l'enjambée : la jambe côté moto se lève, genou plié, et passe par-dessus la selle ;
    /// la main du même côté s'appuie sur la selle passager. Repère du personnage : il regarde +Z, sa droite est −X.
    /// </summary>
    private void PoseBoarding()
    {
        Basis axes = _rig.From(this).Basis.Orthonormalized();
        var leg = SwingSide > 0 ? _rig.Right : _rig.Left;
        var arm = SwingSide > 0 ? _rig.Right : _rig.Left;
        float sx = -SwingSide;   // côté moto, en X du personnage
        if (LegSwing > 0.001f)
        {
            Vector3 hip = _rig.Pose(leg.Thigh).Origin;
            Vector3 foot = _rig.Pose(leg.Foot).Origin;
            float w = LegSwing;
            // pied levé jusqu'à la hauteur de la selle (~0,85 m) et déporté de l'autre côté
            Vector3 raised = hip + axes * new Vector3(sx * (0.1f + 0.45f * w), -0.75f + 0.62f * w, -0.12f * w);
            _rig.AnchorLimb(leg.Thigh, leg.Shin, leg.Foot, foot.Lerp(raised, Mathf.Min(1f, w * 1.4f)), axes * new Vector3(sx * 0.3f, 0.2f, 1f));
            // le buste se penche vers la moto
            _rig.Rotate(_rig.SpineMid, axes * Vector3.Forward, sx * -0.22f * w);
        }
        if (HandOnSeat > 0.001f)
        {
            Transform3D hand = _rig.Pose(arm.Hand);
            Vector3 seat = _rig.Pose(_rig.Hips).Origin + axes * new Vector3(sx * 0.42f, -0.05f, -0.1f);
            _rig.AnchorLimb(arm.Arm, arm.Elbow, arm.Hand, hand.Origin.Lerp(seat, HandOnSeat), axes * new Vector3(-sx, -0.5f, -1f));
        }
    }

    public override void _Process(double delta)
    {
        if (_walkTo.HasValue) StepWalk((float)delta);
        if (!CharacterModels.IsNearCamera(this)) return;
        _rig.Skeleton.ResetBonePoses();
        _rig.Anim.Advance(delta);
        _rig.GroundShoes(ModelIndex);
        if (LegSwing > 0.001f || HandOnSeat > 0.001f) { PoseBoarding(); return; }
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
