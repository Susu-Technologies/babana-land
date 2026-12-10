using Godot;
using BananaLand.Core;

namespace BananaLand.World;

/// <summary>
/// Flèche GPS 3D flottant devant la moto. Elle suit l'itinéraire calculé sur le vrai graphe routier (A*) :
/// elle pointe vers le point de l'itinéraire situé ~15 m devant, donc vers la bonne rue au prochain carrefour.
/// </summary>
public partial class GpsArrow : Node3D
{
    private MeshInstance3D _mesh;
    private MeshInstance3D _beacon;

    public override void _Ready()
    {
        var mat = new StandardMaterial3D { AlbedoColor = new Color(0.49f, 0.85f, 0.34f), EmissionEnabled = true, Emission = new Color(0.2f, 0.6f, 0.1f), ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded };
        // cône couché pointant vers -Z (sens de LookAt)
        _mesh = new MeshInstance3D { Mesh = new CylinderMesh { TopRadius = 0f, BottomRadius = 0.4f, Height = 1.2f, RadialSegments = 12 }, MaterialOverride = mat, Rotation = new Vector3(-Mathf.Pi / 2, 0, 0) };
        AddChild(_mesh);
        var bmat = new StandardMaterial3D { AlbedoColor = new Color(0.49f, 0.95f, 0.34f, 0.3f), Transparency = BaseMaterial3D.TransparencyEnum.Alpha, ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded, CullMode = BaseMaterial3D.CullModeEnum.Disabled };
        _beacon = new MeshInstance3D { Mesh = new CylinderMesh { TopRadius = 2.5f, BottomRadius = 2.5f, Height = 40f, CapTop = false, CapBottom = false }, MaterialOverride = bmat, TopLevel = true, Visible = false };
        AddChild(_beacon);
    }

    public override void _Process(double delta)
    {
        var gm = GameManager.Instance;
        if (gm?.Moto == null) return;
        var t = gm.CurrentTarget();
        Visible = t.HasValue;
        if (!t.HasValue) return;
        Vector3 p = gm.Moto.GlobalPosition;
        Vector3 f = gm.Moto.GlobalBasis.Z; f.Y = 0; f = f.Normalized();
        float bob = Mathf.Sin(Time.GetTicksMsec() / 250f) * 0.12f;
        GlobalPosition = p + f * 3.5f + Vector3.Up * (2.6f + bob);
        Vector2 aim = new(t.Value.pos.X, t.Value.pos.Z);
        var route = gm.CurrentRoute;
        if (route != null && route.Count > 1)
        {
            // premier point de l'itinéraire à plus de 15 m (en suivant la polyligne)
            Vector2 me = new(p.X, p.Z);
            float acc = 0f;
            Vector2 prev = route[0];
            aim = route[^1];
            for (int i = 1; i < route.Count; i++)
            {
                float seg = prev.DistanceTo(route[i]);
                if (acc + seg >= 15f && route[i].DistanceTo(me) > 6f) { aim = prev.Lerp(route[i], Mathf.Clamp((15f - acc) / Mathf.Max(seg, 0.01f), 0f, 1f)); break; }
                acc += seg; prev = route[i];
            }
        }
        Vector3 target = new(aim.X, GlobalPosition.Y, aim.Y);
        if (target.DistanceSquaredTo(GlobalPosition) > 0.25f) LookAt(target, Vector3.Up);
        _beacon.Visible = gm.Ride != null;
        if (_beacon.Visible) _beacon.GlobalPosition = t.Value.pos + Vector3.Up * 20f;
    }
}
