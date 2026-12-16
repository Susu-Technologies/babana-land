using Godot;
using BananaLand.Core;

namespace BananaLand.Characters;

/// <summary>
/// Piéton qui marche entre deux points ou qui reste avec un groupe sur le trottoir.
/// Corps physique (CharacterBody3D) : la moto le percute réellement.
/// </summary>
public partial class Pedestrian : CharacterBody3D
{
    public Vector3 PointA, PointB;
    public float WalkSpeed = 1.3f;
    internal int ModelIndex;
    internal float AnimationPhase;
    internal int SidewalkGroup = -1;
    internal string StandingClip = HumanoidRig.Idle;
    private Vector3 _target;
    private HumanoidRig _rig;
    private CharacterModels.StreetDetail _detail;
    private float _stun;
    private float _remarkCd;
    private float _turnPause;
    private string _clip;
    private float _gestureClock;

    private static readonly string[] Hit = { "Eh, tu m'as touché !", "Massa, regarde devant !", "Le trottoir est pour nous, hein !" };
    private static readonly string[] Close = { "Mon frère, doucement !", "Massa, on est là aussi !", "Eh, laisse un peu la route !" };

    public override void _Ready()
    {
        AddToGroup("pedestrian");
        CollisionLayer = 1 << 3;
        CollisionMask = 1; // le monde uniquement : les piétons ne bloquent pas sur la moto, c'est la moto qui les percute
        _target = PointB;
        var model = CharacterModels.Instantiate(ModelIndex);
        AddChild(model);
        _detail = new CharacterModels.StreetDetail(model);
        _rig = new HumanoidRig(model);
        _gestureClock = AnimationPhase * 11f;
        _clip = SidewalkGroup < 0 ? HumanoidRig.Walk : HumanoidRig.Talk;
        _rig.Play(_clip, _clip == HumanoidRig.Walk ? WalkSpeed / 1.3f : 1f, AnimationPhase);
        _rig.GroundShoes(ModelIndex);
        if (SidewalkGroup < 0) Face(_target - GlobalPosition, 1f);
    }

    public override void _Process(double delta)
    {
        double step = _detail.Update(delta);
        if (step <= 0) return;
        _gestureClock = Mathf.PosMod(_gestureClock + (float)step, 11f);
        string clip = _stun > 0f || _turnPause > 0f ? HumanoidRig.Idle
            : SidewalkGroup < 0 ? HumanoidRig.Walk : _gestureClock < 3.5f ? StandingClip : HumanoidRig.Talk;
        if (_clip != clip)
        {
            _clip = clip;
            _rig.Play(clip, clip == HumanoidRig.Walk ? WalkSpeed / 1.3f : 1f);
        }
        _rig.Skeleton.ResetBonePoses();
        _rig.Anim.Advance(step);
        _rig.GroundShoes(ModelIndex);
        _rig.UpdateHeadAnchor();
        float wave = _gestureClock - 6f;
        if (SidewalkGroup >= 0 && _clip == HumanoidRig.Talk && wave >= 0f && wave < ClientNpc.WaveDuration)
            _rig.Wave(wave, ClientNpc.WaveDuration);
    }

    public override void _PhysicsProcess(double delta)
    {
        float dt = (float)delta;
        _stun -= dt;
        _remarkCd -= dt;
        _turnPause -= dt;
        Vector3 vel = Velocity;
        vel.Y = IsOnFloor() ? -0.5f : vel.Y - 9.81f * dt;

        if (_stun > 0f)
        {
            vel.X = Mathf.MoveToward(vel.X, 0, dt * 6f);
            vel.Z = Mathf.MoveToward(vel.Z, 0, dt * 6f);
        }
        else if (SidewalkGroup < 0)
        {
            Vector3 to = _target - GlobalPosition; to.Y = 0;
            if (to.LengthSquared() < 0.25f * 0.25f)
            {
                TurnAround();
                to = _target - GlobalPosition;
                to.Y = 0f;
            }
            Vector3 dir = to.Normalized();
            Face(dir, Mathf.Min(1f, dt * 12f));
            float speed = _turnPause > 0f ? 0f : WalkSpeed;
            vel.X = dir.X * speed;
            vel.Z = dir.Z * speed;
        }
        else
        {
            vel.X = 0f;
            vel.Z = 0f;
        }
        Velocity = vel;
        MoveAndSlide();
    }

    private void Face(Vector3 direction, float weight)
    {
        if (direction.X * direction.X + direction.Z * direction.Z > 0.0001f)
            Rotation = new Vector3(0, Mathf.LerpAngle(Rotation.Y, Mathf.Atan2(direction.X, direction.Z), weight), 0);
    }

    /// <summary>Percuté par la moto.</summary>
    public void OnHit(Vector3 fromVelocity)
    {
        _stun = 1.8f;
        Vector3 push = fromVelocity; push.Y = 0;
        Velocity = push.Normalized() * Mathf.Min(push.Length() * 0.4f, 3f) + Vector3.Up * 1.5f;
        _remarkCd = 3f;
        SpeechBubble.Say(_rig.HeadAnchor, Rng.Pick(Hit), SpeechBubble.Angry, height: 0f);
    }

    /// <summary>La moto passe trop vite trop près.</summary>
    public void OnNearMiss()
    {
        if (_remarkCd > 0f) return;
        _remarkCd = 4f;
        SpeechBubble.Say(_rig.HeadAnchor, Rng.Pick(Close), SpeechBubble.Angry, height: 0f);
    }

    /// <summary>Coup de klaxon : il s'écarte / fait demi-tour.</summary>
    public void OnHorn()
    {
        if (_stun <= 0f && SidewalkGroup < 0) TurnAround();
    }

    private void TurnAround()
    {
        _target = _target.IsEqualApprox(PointA) ? PointB : PointA;
        _turnPause = 0.4f;
    }
}
