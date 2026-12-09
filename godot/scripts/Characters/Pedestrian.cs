using Godot;
using MotoYaounde.Core;

namespace MotoYaounde.Characters;

/// <summary>
/// Piéton qui marche sur le trottoir entre deux points (animation "walk" du modèle).
/// Corps physique (CharacterBody3D) : la moto le percute réellement.
/// </summary>
public partial class Pedestrian : CharacterBody3D
{
    public Vector3 PointA, PointB;
    public float WalkSpeed = 1.3f;
    private Vector3 _target;
    private HumanoidRig _rig;
    private float _stun;
    private float _remarkCd;
    private bool _animOk;

    private static readonly string[] Hit = { "Ndem ! Tu m'as cogné !", "Regarde devant toi !", "Benskineur sans permis !", "Tu es aveugle ou quoi ?" };
    private static readonly string[] Close = { "Doucement !", "Tu es fou ou quoi ?", "Ndem !", "Eh ! Tu vas tuer quelqu'un !" };

    public override void _Ready()
    {
        AddToGroup("pedestrian");
        CollisionLayer = 1 << 3;
        CollisionMask = 1; // le monde uniquement : les piétons ne bloquent pas sur la moto, c'est la moto qui les percute
        _target = PointB;
        CallDeferred(MethodName.InitRig);
    }

    private void InitRig()
    {
        var model = GetNodeOrNull<Node3D>("Model");
        if (model == null) return;
        _rig = new HumanoidRig(model);
        _animOk = _rig.PlayLoop("walk", WalkSpeed / 1.3f);
    }

    public override void _PhysicsProcess(double delta)
    {
        float dt = (float)delta;
        _stun -= dt;
        _remarkCd -= dt;
        Vector3 vel = Velocity;
        vel.Y = IsOnFloor() ? -0.5f : vel.Y - 9.81f * dt;

        if (_stun > 0f)
        {
            vel.X = Mathf.MoveToward(vel.X, 0, dt * 6f);
            vel.Z = Mathf.MoveToward(vel.Z, 0, dt * 6f);
            if (_animOk && _rig.Anim.IsPlaying()) _rig.Anim.Pause();
        }
        else
        {
            if (_animOk && !_rig.Anim.IsPlaying()) _rig.Anim.Play();
            Vector3 to = _target - GlobalPosition; to.Y = 0;
            if (to.Length() < 0.6f) _target = _target.IsEqualApprox(PointA) ? PointB : PointA;
            Vector3 dir = to.Normalized();
            vel.X = dir.X * WalkSpeed;
            vel.Z = dir.Z * WalkSpeed;
            if (dir.LengthSquared() > 0.01f)
                Rotation = new Vector3(0, Mathf.LerpAngle(Rotation.Y, Mathf.Atan2(dir.X, dir.Z), dt * 6f), 0);
        }
        Velocity = vel;
        MoveAndSlide();
    }

    /// <summary>Percuté par la moto.</summary>
    public void OnHit(Vector3 fromVelocity)
    {
        _stun = 1.8f;
        Vector3 push = fromVelocity; push.Y = 0;
        Velocity = push.Normalized() * Mathf.Min(push.Length() * 0.4f, 3f) + Vector3.Up * 1.5f;
        _remarkCd = 3f;
        SpeechBubble.Say(this, Rng.Pick(Hit), SpeechBubble.Angry, 2.2f);
    }

    /// <summary>La moto passe trop vite trop près.</summary>
    public void OnNearMiss()
    {
        if (_remarkCd > 0f) return;
        _remarkCd = 4f;
        SpeechBubble.Say(this, Rng.Pick(Close), SpeechBubble.Angry, 2.2f);
    }

    /// <summary>Coup de klaxon : il s'écarte / fait demi-tour.</summary>
    public void OnHorn()
    {
        if (_stun > 0f) return;
        _target = _target.IsEqualApprox(PointA) ? PointB : PointA;
    }
}
