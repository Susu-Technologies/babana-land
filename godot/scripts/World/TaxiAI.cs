using System.Collections.Generic;
using Godot;
using MotoYaounde.Characters;
using MotoYaounde.Core;

namespace MotoYaounde.World;

/// <summary>
/// Taxi jaune (ou autre voiture) qui tourne autour d'un bloc sur la voie de droite.
/// AnimatableBody3D : déplacement cinématique qui pousse réellement la moto (RigidBody3D).
/// S'arrête devant la moto ou un piéton et insulte le benskin qui gêne.
/// </summary>
public partial class TaxiAI : AnimatableBody3D
{
    public List<Vector3> Waypoints = new();
    public float CruiseSpeed = 8.5f;
    public Node3D Player;
    public Vector3 Velocity { get; private set; }

    private int _index;
    private float _speed;
    private float _insultCd;
    private float _heading;
    private readonly List<Node3D> _wheels = new();

    private static readonly string[] Insults = { "Ndem ! Bouge de là !", "Regarde devant toi !", "Benskineur sans permis !", "Tu conduis comme un mouton !", "Eh ! Tu rayes ma voiture !" };

    public override void _Ready()
    {
        AddToGroup("vehicle");
        SyncToPhysics = true;
        CollisionLayer = 1 << 2;
        CollisionMask = 0;
        foreach (var n in new[] { "wheel-front-left", "wheel-front-right", "wheel-back-left", "wheel-back-right" })
            if (FindChild(n, true, false) is Node3D w) _wheels.Add(w);
        if (Waypoints.Count > 1)
        {
            Vector3 d = Waypoints[1] - Waypoints[0];
            _heading = Mathf.Atan2(d.X, d.Z);
            _index = 1;
        }
    }

    public override void _PhysicsProcess(double delta)
    {
        if (Waypoints.Count < 2) return;
        float dt = (float)delta;
        _insultCd -= dt;
        Vector3 pos = GlobalPosition;
        Vector3 target = Waypoints[_index];
        Vector3 to = target - pos; to.Y = 0;
        if (to.Length() < 1.2f) { _index = (_index + 1) % Waypoints.Count; target = Waypoints[_index]; to = target - pos; to.Y = 0; }

        float desiredHeading = Mathf.Atan2(to.X, to.Z);
        _heading = Mathf.LerpAngle(_heading, desiredHeading, Mathf.Min(1f, dt * 2.5f));
        Vector3 fwd = new(Mathf.Sin(_heading), 0, Mathf.Cos(_heading));

        float wanted = CruiseSpeed;
        if (Mathf.Abs(Mathf.AngleDifference(_heading, desiredHeading)) > 0.4f) wanted = 4f; // ralentit dans les virages
        if (Blocked(pos, fwd, out bool byPlayer))
        {
            wanted = 0f;
            if (byPlayer && _insultCd <= 0f)
            {
                _insultCd = 3f;
                SpeechBubble.Say(this, Rng.Pick(Insults), SpeechBubble.Angry, 2.6f);
            }
        }
        _speed = Mathf.MoveToward(_speed, wanted, dt * (wanted < _speed ? 7f : 2.5f));
        Velocity = fwd * _speed;
        GlobalTransform = new Transform3D(new Basis(Vector3.Up, _heading), pos + Velocity * dt);
        foreach (var w in _wheels) w.RotateObjectLocal(Vector3.Right, _speed * dt / 0.45f);
    }

    private bool Blocked(Vector3 pos, Vector3 fwd, out bool byPlayer)
    {
        byPlayer = false;
        if (Player != null && Ahead(pos, fwd, Player.GlobalPosition, 8f)) { byPlayer = true; return true; }
        foreach (Node n in GetTree().GetNodesInGroup("pedestrian"))
            if (n is Node3D p && Ahead(pos, fwd, p.GlobalPosition, 6f)) return true;
        foreach (Node n in GetTree().GetNodesInGroup("vehicle"))
            if (n != this && n is Node3D c && Ahead(pos, fwd, c.GlobalPosition, 7f)) return true;
        return false;
    }

    private static bool Ahead(Vector3 pos, Vector3 fwd, Vector3 other, float dist)
    {
        Vector3 d = other - pos; d.Y = 0;
        float along = d.Dot(fwd);
        if (along < 1.5f || along > dist) return false;
        float lateral = Mathf.Abs(d.Dot(new Vector3(-fwd.Z, 0, fwd.X)));
        return lateral < 1.8f;
    }
}
