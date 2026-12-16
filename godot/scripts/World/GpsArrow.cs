using Godot;
using BananaLand.Core;

namespace BananaLand.World;

/// <summary>Flèche GPS 3D flottant devant la moto, orientée vers la cible (client, lieu, destination).</summary>
public partial class GpsArrow : Node3D
{
    private MeshInstance3D _mesh;
    private MeshInstance3D _beacon;

    public override void _Ready()
    {
        var surface = new SurfaceTool();
        surface.Begin(Mesh.PrimitiveType.Triangles);
        // Silhouette plane lisible depuis l'arrière de la moto, même alignée avec la cible.
        Vector3 tip = new(0, 0, -0.78f);
        Vector3 left = new(-0.43f, 0, -0.13f), right = new(0.43f, 0, -0.13f);
        Vector3 tailLeft = new(-0.19f, 0, 0.55f), tailRight = new(0.19f, 0, 0.55f);
        Vector3 neckLeft = new(-0.19f, 0, -0.13f), neckRight = new(0.19f, 0, -0.13f);
        foreach (var vertex in new[] { tip, left, right, neckLeft, tailLeft, tailRight, neckLeft, tailRight, neckRight })
            surface.AddVertex(vertex);
        var shape = surface.Commit();
        var mat = new StandardMaterial3D
        {
            AlbedoColor = new Color(0.63f, 1f, 0.34f),
            ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded,
            CullMode = BaseMaterial3D.CullModeEnum.Disabled,
        };
        var border = (StandardMaterial3D)mat.Duplicate();
        border.AlbedoColor = new Color(0.10f, 0.20f, 0.10f);
        AddChild(new MeshInstance3D
        {
            Mesh = shape, MaterialOverride = border, Scale = new Vector3(1.12f, 1f, 1.1f),
            Position = Vector3.Down * 0.014f, CastShadow = GeometryInstance3D.ShadowCastingSetting.Off,
        });
        _mesh = new MeshInstance3D { Mesh = shape, MaterialOverride = mat, CastShadow = GeometryInstance3D.ShadowCastingSetting.Off };
        AddChild(_mesh);
        var bmat = new StandardMaterial3D { AlbedoColor = new Color(0.49f, 0.95f, 0.34f, 0.23f), Transparency = BaseMaterial3D.TransparencyEnum.Alpha, ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded, CullMode = BaseMaterial3D.CullModeEnum.Disabled };
        _beacon = new MeshInstance3D { Mesh = new CylinderMesh { TopRadius = 1.2f, BottomRadius = 1.2f, Height = 5f, CapTop = false, CapBottom = false }, MaterialOverride = bmat, TopLevel = true, Visible = false, CastShadow = GeometryInstance3D.ShadowCastingSetting.Off };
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
        float bob = Mathf.Sin(Time.GetTicksMsec() / 250f) * 0.06f;
        GlobalPosition = p + f * 5f + Vector3.Up * (0.70f + bob);
        Vector3 target = new(t.Value.pos.X, GlobalPosition.Y, t.Value.pos.Z);
        if (target.DistanceSquaredTo(GlobalPosition) > 0.25f) LookAt(target, Vector3.Up);
        _beacon.Visible = gm.Ride != null;
        if (_beacon.Visible) _beacon.GlobalPosition = t.Value.pos + Vector3.Up * 2.5f;
    }
}
