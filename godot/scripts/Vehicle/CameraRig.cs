using Godot;
using BananaLand.Core;

namespace BananaLand.Vehicle;

/// <summary>
/// Caméra de poursuite : suit la moto avec un léger retard, s'incline un peu avec elle,
/// élargit le champ avec la vitesse et tremble sur les chocs (trottoirs, bosses, chutes).
/// </summary>
public partial class CameraRig : Camera3D
{
    [Export] public NodePath TargetPath;
    [Export] public float Distance = 5.2f;
    [Export] public float Height = 2.3f;
    [Export] public float LookAhead = 3.5f;
    [Export] public float FollowSharpness = 5f;
    private MotoController _moto;
    private float _trauma;
    private float _seat;   // petit rebond vertical de la caméra sur les chocs
    private float _seatVel;

    public override void _Ready()
    {
        _moto = GetNode<MotoController>(TargetPath);
        _moto.Impact += (s, front) => { AddTrauma(Mathf.Clamp(s * 0.09f, 0f, 0.6f)); _seatVel -= s * 0.35f; };
        _moto.Crashed += _ => AddTrauma(0.8f);
        Current = true;
        GlobalPosition = _moto.GlobalPosition - _moto.GlobalBasis.Z * Distance + Vector3.Up * Height;
    }

    public void AddTrauma(float t) => _trauma = Mathf.Min(1f, _trauma + t);

    /// <summary>Place la caméra directement derrière la moto (après une téléportation).</summary>
    public void SnapToTarget()
    {
        Vector3 fwd = _moto.GlobalBasis.Z; fwd.Y = 0; fwd = fwd.Normalized();
        GlobalPosition = _moto.GlobalPosition - fwd * Distance + Vector3.Up * Height;
        _trauma = 0f; _seat = 0f; _seatVel = 0f;
    }

    public override void _Process(double delta)
    {
        float dt = (float)delta;
        Vector3 p = _moto.GlobalPosition;
        Vector3 fwd = _moto.GlobalBasis.Z; fwd.Y = 0; fwd = fwd.Normalized();
        Vector3 wanted = p - fwd * Distance + Vector3.Up * Height;
        GlobalPosition = GlobalPosition.Lerp(wanted, Mathf.Min(1f, dt * FollowSharpness));
        // dans une descente, le sol derrière la moto est plus haut : la caméra ne doit pas passer dessous
        var map = World.CityBuilder.Instance?.Map;
        if (map != null)
        {
            float ground = map.Height(GlobalPosition.X, GlobalPosition.Z) + 1.4f;
            if (GlobalPosition.Y < ground) GlobalPosition = new Vector3(GlobalPosition.X, ground, GlobalPosition.Z);
        }

        // rebond amorti (ressort) sur les chocs
        // (sous-pas fixes : avec un grand dt — image lente, chargement — un Euler explicite
        //  sur ce ressort raide diverge et envoyait la caméra à des km de hauteur)
        for (float left = Mathf.Min(dt, 0.25f); left > 0f; left -= 1f / 120f)
        {
            float h = Mathf.Min(left, 1f / 120f);
            _seatVel += (-120f * _seat - 12f * _seatVel) * h;
            _seat += _seatVel * h;
        }
        _seat = Mathf.Clamp(_seat, -0.5f, 0.5f);

        LookAt(p + fwd * LookAhead + Vector3.Up * (1.1f + _seat * 0.5f), Vector3.Up);
        RotateObjectLocal(Vector3.Back, -_moto.Lean * 0.25f);

        if (_trauma > 0f)
        {
            float s = _trauma * _trauma;
            float t = (float)Time.GetTicksMsec() / 1000f;
            RotateObjectLocal(Vector3.Right, Mathf.Sin(t * 47f) * 0.04f * s);
            RotateObjectLocal(Vector3.Up, Mathf.Sin(t * 39f + 1.3f) * 0.03f * s);
            GlobalPosition += new Vector3(0, Mathf.Sin(t * 61f) * 0.08f * s + _seat * 0.3f, 0);
            _trauma = Mathf.Max(0f, _trauma - dt * 1.6f);
        }
        Fov = Mathf.Lerp(Fov, 62f + _moto.SpeedKmh * 0.12f, dt * 2f);
    }
}
