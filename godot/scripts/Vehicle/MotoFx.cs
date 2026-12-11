using Godot;
using BananaLand.Core;
using BananaLand.World;

namespace BananaLand.Vehicle;

/// <summary>
/// Effets de la moto : phare (allumé la nuit, sous la pluie et pendant les coupures), feu arrière,
/// poussière rouge de latérite derrière la roue arrière (route sèche seulement),
/// fumée d'échappement plus dense quand on accélère.
/// </summary>
public partial class MotoFx : Node3D
{
    private MotoController _moto;
    private SpotLight3D _head;
    private StandardMaterial3D _lensMat, _tailMat;
    private CpuParticles3D _dust, _smoke;

    public override void _Ready()
    {
        _moto = GetParent<MotoController>();
        var pivot = _moto.GetNode<Node3D>("LeanPivot");

        // la moto regarde vers +Z : le projecteur (qui éclaire vers -Z) est retourné et penché vers la route
        _head = new SpotLight3D
        {
            LightColor = new Color(1f, 0.95f, 0.82f), LightEnergy = 0f, SpotRange = 32f, SpotAngle = 26f,
            SpotAttenuation = 0.8f, ShadowEnabled = false, Position = new Vector3(0f, 0.98f, 0.86f),
            RotationDegrees = new Vector3(-7f, 180f, 0f),
        };
        pivot.AddChild(_head);

        _lensMat = new StandardMaterial3D { AlbedoColor = new Color(1f, 0.97f, 0.85f), EmissionEnabled = true, Emission = new Color(1f, 0.95f, 0.8f) };
        pivot.AddChild(new MeshInstance3D { Mesh = new SphereMesh { Radius = 0.07f, Height = 0.1f, RadialSegments = 8, Rings = 4, Material = _lensMat }, Position = new Vector3(0f, 0.98f, 0.84f) });
        _tailMat = new StandardMaterial3D { AlbedoColor = new Color(0.6f, 0.05f, 0.05f), EmissionEnabled = true, Emission = new Color(1f, 0.1f, 0.08f) };
        pivot.AddChild(new MeshInstance3D { Mesh = new BoxMesh { Size = new Vector3(0.12f, 0.05f, 0.03f), Material = _tailMat }, Position = new Vector3(0f, 0.86f, -0.98f) });

        _dust = Puffs("Dust", 36, 1.3f, new Color(0.74f, 0.40f, 0.22f, 0.42f), 0.22f, 2.6f);
        _dust.Position = new Vector3(0f, 0.12f, -0.8f);
        _dust.Direction = new Vector3(0f, 0.6f, -1f);
        _dust.InitialVelocityMin = 1.2f; _dust.InitialVelocityMax = 2.6f;
        _dust.Gravity = new Vector3(0f, 0.25f, 0f);
        AddChild(_dust);

        _smoke = Puffs("Smoke", 18, 0.9f, new Color(0.55f, 0.55f, 0.55f, 0.3f), 0.07f, 3.2f);
        _smoke.Position = new Vector3(0.2f, 0.33f, -0.82f);
        _smoke.Direction = new Vector3(0f, 0.3f, -1f);
        _smoke.InitialVelocityMin = 0.4f; _smoke.InitialVelocityMax = 0.9f;
        _smoke.Gravity = new Vector3(0f, 0.6f, 0f);
        _smoke.Emitting = true;
        AddChild(_smoke);
    }

    private static GradientTexture2D _puff;
    /// <summary>Disque flou (bouffée de poussière / fumée) au lieu d'un carré.</summary>
    private static GradientTexture2D SoftPuff()
    {
        if (_puff != null) return _puff;
        var g = new Gradient();
        g.SetColor(0, new Color(1f, 1f, 1f, 1f));
        g.SetColor(1, new Color(1f, 1f, 1f, 0f));
        g.AddPoint(0.45f, new Color(1f, 1f, 1f, 0.7f));
        return _puff = new GradientTexture2D { Width = 64, Height = 64, Fill = GradientTexture2D.FillEnum.Radial, FillFrom = new Vector2(0.5f, 0.5f), FillTo = new Vector2(1f, 0.5f), Gradient = g };
    }

    private static CpuParticles3D Puffs(string name, int amount, float life, Color col, float size, float grow)
    {
        var mat = new StandardMaterial3D
        {
            ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded, Transparency = BaseMaterial3D.TransparencyEnum.Alpha,
            VertexColorUseAsAlbedo = true, BillboardMode = BaseMaterial3D.BillboardModeEnum.Particles,
            AlbedoTexture = SoftPuff(), DepthDrawMode = BaseMaterial3D.DepthDrawModeEnum.Disabled,
        };
        var p = new CpuParticles3D
        {
            Name = name, Amount = amount, Lifetime = life, LocalCoords = false, Emitting = false,
            Mesh = new QuadMesh { Size = new Vector2(size, size) * 2f, Material = mat },
            Spread = 25f, AngleMin = -180f, AngleMax = 180f, CastShadow = GeometryInstance3D.ShadowCastingSetting.Off,
            ScaleAmountCurve = new Curve(),
        };
        p.ScaleAmountCurve.AddPoint(new Vector2(0f, 1f));
        p.ScaleAmountCurve.AddPoint(new Vector2(1f, grow));
        p.ScaleAmountCurve.MaxValue = grow;
        var g = new Gradient();
        g.SetColor(0, col);
        g.SetColor(1, new Color(col.R, col.G, col.B, 0f));
        p.ColorRamp = g;
        return p;
    }

    public override void _Process(double delta)
    {
        var atm = Atmosphere.Instance;
        float night = atm?.Night ?? 0f;
        bool on = night > 0.35f || (atm?.Raining ?? false) || (atm != null && !atm.PowerOn && night > 0.2f);
        _head.LightEnergy = Mathf.MoveToward(_head.LightEnergy, on ? 3.2f : 0f, (float)delta * 8f);
        _lensMat.EmissionEnergyMultiplier = on ? 4f : 0.3f;
        bool braking = InputState.FrontBrake > 0.1f || InputState.RearBrake > 0.1f;
        _tailMat.EmissionEnergyMultiplier = braking ? 5f : on ? 1.6f : 0.2f;

        float v = _moto.SpeedKmh;
        bool dry = atm == null || atm.Wetness < 0.25f;
        _dust.Emitting = _moto.AnyWheelGrounded && !_moto.IsFallen && v > 12f && dry && (atm?.OnLaterite ?? false);
        _dust.SpeedScale = Mathf.Clamp(v / 30f, 0.6f, 1.6f);

        bool throttle = InputState.Throttle > 0.2f;
        _smoke.Emitting = !_moto.IsFallen && _moto.Fuel > 0f;
        _smoke.SpeedScale = throttle && v < 25f ? 2.2f : 1f;
    }
}
