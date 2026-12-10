using System;
using System.Collections.Generic;
using Godot;
using BananaLand.Characters;
using BananaLand.Core;

namespace BananaLand.World;

/// <summary>
/// Taxi jaune (ou autre voiture) qui circule sur le vrai graphe routier de Mvog-Mbi, voie de droite,
/// en suivant le relief (hauteur et tangage). À chaque carrefour il choisit une nouvelle rue (pas de demi-tour
/// sauf impasse, sens uniques respectés).
/// AnimatableBody3D : déplacement cinématique qui pousse réellement la moto (RigidBody3D).
/// S'arrête devant la moto ou un piéton et insulte le benskin qui gêne.
/// </summary>
public partial class TaxiAI : AnimatableBody3D
{
    public MapData Map;
    public CityBuilder City;
    public int StartEdge = -1;
    public float StartS;
    public bool StartReverse;
    public int Seed;
    public float CruiseSpeed = 8.5f;
    public Node3D Player;
    public Vector3 Velocity { get; private set; }

    private readonly Queue<Vector3> _pts = new();
    private int _edge, _endNode;
    private Random _rng;
    private float _speed;
    private float _insultCd;
    private float _heading;
    private readonly List<Node3D> _wheels = new();

    private static readonly string[] Insults = { "Ndem ! Bouge de là !", "Regarde devant toi !", "Benskineur sans permis !", "Tu conduis comme un mouton !", "Eh ! Tu rayes ma voiture !" };

    /// <summary>Rues où roulent les voitures (pas les sentiers ni les allées de service trop étroites).</summary>
    public static bool Drivable(MapData.RoadEdge e) => e.Width >= 5f && e.Type != "track";
    public static float LaneOffset(MapData.RoadEdge e) => Mathf.Clamp(e.Width / 4f, 1.25f, 2.6f);

    public override void _Ready()
    {
        AddToGroup("vehicle");
        SyncToPhysics = true;
        CollisionLayer = 1 << 2;
        CollisionMask = 0;
        _rng = new Random(Seed);
        foreach (var n in new[] { "wheel-front-left", "wheel-front-right", "wheel-back-left", "wheel-back-right" })
            if (FindChild(n, true, false) is Node3D w) _wheels.Add(w);
        _heading = GlobalRotation.Y;
        if (Map != null && StartEdge >= 0)
        {
            _edge = StartEdge;
            var e = Map.Edges[_edge];
            _endNode = StartReverse ? e.A : e.B;
            Enqueue(e, StartS, StartReverse ? 0f : e.Length, StartReverse);
        }
    }

    private void Enqueue(MapData.RoadEdge e, float from, float to, bool reverse)
    {
        float lane = LaneOffset(e);
        float step = 4f;
        int n = Mathf.Max(1, Mathf.CeilToInt(Mathf.Abs(to - from) / step));
        for (int i = 1; i <= n; i++)
        {
            float s = Mathf.Lerp(from, to, i / (float)n);
            // on s'arrête à quelques mètres du nœud : le virage se fait dans le carrefour
            if (i == n && Map.NodeEdges[_endNode].Count > 1) s = reverse ? Mathf.Min(e.Length, s + 3f) : Mathf.Max(0f, s - 3f);
            var (pos, _, _) = City.RoadPose(e.Index, s, lane, reverse);
            _pts.Enqueue(pos);
        }
    }

    private void NextEdge()
    {
        var options = new List<int>();
        foreach (int ei in Map.NodeEdges[_endNode])
        {
            var e = Map.Edges[ei];
            if (ei == _edge || !Drivable(e)) continue;
            bool fromA = e.A == _endNode;
            if ((e.Oneway > 0 && !fromA) || (e.Oneway < 0 && fromA)) continue;
            options.Add(ei);
        }
        int next = options.Count > 0 ? options[_rng.Next(options.Count)] : _edge;   // impasse : demi-tour
        var ne = Map.Edges[next];
        bool startA = ne.A == _endNode;
        _edge = next;
        _endNode = startA ? ne.B : ne.A;
        Enqueue(ne, startA ? 0f : ne.Length, startA ? ne.Length : 0f, !startA);
    }

    public override void _PhysicsProcess(double delta)
    {
        if (Map == null || City == null) return;
        if (_pts.Count < 3) NextEdge();
        float dt = (float)delta;
        _insultCd -= dt;
        Vector3 pos = GlobalPosition;
        Vector3 target = _pts.Peek();
        Vector3 to = target - pos; to.Y = 0;
        while (to.Length() < 1.5f && _pts.Count > 1)
        {
            _pts.Dequeue();
            target = _pts.Peek(); to = target - pos; to.Y = 0;
        }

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
        Vector3 next = pos + fwd * _speed * dt;
        // posé sur le relief : hauteur de la route + tangage selon la pente
        float yFront = Map.Height(next.X + fwd.X * 1.6f, next.Z + fwd.Z * 1.6f);
        float yBack = Map.Height(next.X - fwd.X * 1.6f, next.Z - fwd.Z * 1.6f);
        next.Y = (yFront + yBack) / 2f + 0.05f;
        float pitch = Mathf.Atan2(yFront - yBack, 3.2f);
        Velocity = (next - pos) / Mathf.Max(dt, 1e-4f);
        GlobalTransform = new Transform3D(new Basis(Vector3.Up, _heading) * new Basis(Vector3.Right, -pitch), next);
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
