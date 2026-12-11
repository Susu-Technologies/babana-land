using System;
using System.Collections.Generic;
using Godot;
using BananaLand.Core;
using BananaLand.Vehicle;

namespace BananaLand.World;

/// <summary>
/// Ambiance du quartier : cycle jour / nuit (soleil, ciel, brouillard, lune), lampadaires sur les axes
/// goudronnés, fenêtres et enseignes de boutiques allumées la nuit, coupures de courant (le quartier
/// s'éteint, seuls les commerces avec groupe électrogène restent allumés et on entend les groupes),
/// pluie (gouttes, ciel gris, bruit) qui mouille la route et réduit l'adhérence, surtout sur la latérite.
///
/// Coûts maîtrisés pour le mobile : lampadaires et fenêtres en MultiMesh (2 à 4 draw calls),
/// seulement <see cref="RealLights"/> vraies lumières, recyclées vers les lampadaires proches de la caméra.
/// </summary>
public partial class Atmosphere : Node3D
{
    [Export] public int RealLights = 8;
    [Export] public float LampSpacing = 34f;
    [Export] public int MaxWindows = 420;
    [Export] public float GeneratorShare = 0.22f;   // part des commerces qui ont un groupe électrogène

    public static Atmosphere Instance { get; private set; }

    public bool PowerOn { get; private set; } = true;
    public bool Raining { get; private set; }
    public float Wetness { get; private set; }       // 0 sec .. 1 trempé
    public float Night { get; private set; }         // 0 plein jour .. 1 nuit noire
    public bool OnLaterite { get; private set; }
    /// <summary>Multiplie la densité du brouillard (vues aériennes : 0,15).</summary>
    public float FogScale = 1f;
    /// <summary>0 = courant présent, 1 = coupure complète (transition de ~1 s, avec clignotement à la coupure).</summary>
    public float Blackout { get; private set; }

    public event Action<bool> PowerChanged;           // true = retour du courant
    public event Action<bool> RainChanged;            // true = début de pluie

    private CityBuilder _city;
    private MapData _map;
    private MotoController _moto;
    private DirectionalLight3D _sun;
    private Godot.Environment _env;
    private ProceduralSkyMaterial _sky;
    private float _baseFog, _baseGrip;

    private readonly List<Vector3> _lamps = new();
    private readonly List<OmniLight3D> _lights = new();
    private ShaderMaterial _bulbMat, _gridWinMat, _genWinMat;
    private StandardMaterial3D _poolMat;
    private CpuParticles3D _rain;
    private AudioStreamPlayer _ambience;
    private AudioStreamGeneratorPlayback _playback;
    private double _phase, _noise;
    private float _rainVol, _humVol;

    private float _cutTimer = 80f, _cutLeft, _rainTimer = 45f, _rainLeft, _lightScan, _surfaceScan, _flicker;
    private float _forcedHour = -1f;
    private float _cutAge;

    // ------------------------------------------------------------------ couleurs du ciel par heure
    private readonly struct Key
    {
        public readonly float H, Sun, Amb; public readonly Color Top, Hor, SunCol;
        public Key(float h, Color top, Color hor, Color sun, float e, float amb) { H = h; Top = top; Hor = hor; SunCol = sun; Sun = e; Amb = amb; }
    }

    private static readonly Key[] Keys =
    {
        new(0f,    new(0.02f, 0.03f, 0.08f), new(0.07f, 0.08f, 0.14f), new(0.55f, 0.65f, 1f),   0.12f, 0.22f),
        new(5.4f,  new(0.02f, 0.03f, 0.08f), new(0.07f, 0.08f, 0.14f), new(0.55f, 0.65f, 1f),   0.12f, 0.22f),
        new(6.4f,  new(0.33f, 0.42f, 0.68f), new(1f, 0.64f, 0.40f),    new(1f, 0.70f, 0.45f),   0.70f, 0.60f),
        new(8.5f,  new(0.38f, 0.62f, 0.86f), new(0.80f, 0.84f, 0.86f), new(1f, 0.93f, 0.82f),   1.25f, 0.90f),
        new(16f,   new(0.38f, 0.62f, 0.86f), new(0.80f, 0.84f, 0.86f), new(1f, 0.93f, 0.82f),   1.25f, 0.90f),
        new(17.6f, new(0.34f, 0.50f, 0.80f), new(1f, 0.74f, 0.46f),    new(1f, 0.76f, 0.46f),   1.05f, 0.78f),
        new(18.4f, new(0.14f, 0.14f, 0.32f), new(0.86f, 0.42f, 0.30f), new(1f, 0.52f, 0.36f),   0.40f, 0.48f),
        new(19.3f, new(0.02f, 0.03f, 0.08f), new(0.07f, 0.08f, 0.14f), new(0.55f, 0.65f, 1f),   0.12f, 0.22f),
        new(24f,   new(0.02f, 0.03f, 0.08f), new(0.07f, 0.08f, 0.14f), new(0.55f, 0.65f, 1f),   0.12f, 0.22f),
    };

    private const string GlowShader = @"
shader_type spatial;
render_mode unshaded, cull_disabled;
uniform float energy = 1.0;
uniform vec4 tint : source_color = vec4(1.0);
void fragment() { ALBEDO = COLOR.rgb * tint.rgb * energy; }
";

    // ------------------------------------------------------------------ construction
    public void Setup(CityBuilder city, MotoController moto, DirectionalLight3D sun, WorldEnvironment world)
    {
        Instance = this;
        ProcessMode = ProcessModeEnum.Always;
        _city = city; _map = city.Map; _moto = moto; _sun = sun;
        _env = world?.Environment;
        _sky = (_env?.Sky?.SkyMaterial) as ProceduralSkyMaterial;
        _baseFog = _env?.FogDensity ?? 0.004f;
        _baseGrip = moto.TyreGrip;
        if (_env != null) { _env.GlowEnabled = true; _env.GlowHdrThreshold = 1.1f; _env.GlowIntensity = 0.7f; _env.GlowBloom = 0.05f; }

        var shader = new Shader { Code = GlowShader };
        _bulbMat = new ShaderMaterial { Shader = shader };
        _gridWinMat = new ShaderMaterial { Shader = shader };
        _genWinMat = new ShaderMaterial { Shader = shader };

        BuildLamps();
        BuildWindows();
        BuildRain();
        BuildAudio();
    }

    private void BuildLamps()
    {
        float radius = _city.ActiveRadius + 60f;
        foreach (var e in _map.Edges)
        {
            if (!e.Paved) continue;   // toutes les rues goudronnées (les pistes en latérite restent sans éclairage)
            for (float s = LampSpacing * 0.5f; s < e.Length; s += LampSpacing)
            {
                Vector2 p = e.PointAt(s);
                if (p.Length() > radius) continue;
                Vector2 d = e.DirAt(s);
                float side = ((int)(s / LampSpacing) % 2 == 0) ? 1f : -1f;
                Vector2 q = p + new Vector2(-d.Y, d.X) * side * (e.Width * 0.5f + 0.9f);
                if (_city.InBuilding(q, 0.3f)) continue;
                _lamps.Add(_map.At(q));
            }
        }

        var pole = new CylinderMesh { TopRadius = 0.06f, BottomRadius = 0.09f, Height = 6f, RadialSegments = 5, Rings = 1 };
        pole.Material = new StandardMaterial3D { AlbedoColor = new Color(0.32f, 0.34f, 0.33f), Roughness = 0.8f };
        var poles = new MultiMesh { TransformFormat = MultiMesh.TransformFormatEnum.Transform3D, Mesh = pole, InstanceCount = _lamps.Count };
        var head = new BoxMesh { Size = new Vector3(0.6f, 0.16f, 0.32f) };
        head.Material = _bulbMat;
        var heads = new MultiMesh { TransformFormat = MultiMesh.TransformFormatEnum.Transform3D, UseColors = true, Mesh = head, InstanceCount = _lamps.Count };
        for (int i = 0; i < _lamps.Count; i++)
        {
            poles.SetInstanceTransform(i, new Transform3D(Basis.Identity, _lamps[i] + Vector3.Up * 3f));
            heads.SetInstanceTransform(i, new Transform3D(Basis.Identity, _lamps[i] + Vector3.Up * 6.02f));
            heads.SetInstanceColor(i, new Color(1f, 0.78f, 0.45f));
        }
        AddChild(new MultiMeshInstance3D { Multimesh = poles, Name = "LampPoles", VisibilityRangeEnd = 260f });

        // halo au sol sous chaque lampadaire : disque additif (visible même loin des 8 vraies lumières)
        var poolTex = new GradientTexture2D { Width = 64, Height = 64, Fill = GradientTexture2D.FillEnum.Radial, FillFrom = new Vector2(0.5f, 0.5f), FillTo = new Vector2(1f, 0.5f), Gradient = new Gradient() };
        poolTex.Gradient.SetColor(0, new Color(1f, 1f, 1f, 1f));
        poolTex.Gradient.SetColor(1, new Color(1f, 1f, 1f, 0f));
        _poolMat = new StandardMaterial3D
        {
            ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded, Transparency = BaseMaterial3D.TransparencyEnum.Alpha,
            BlendMode = BaseMaterial3D.BlendModeEnum.Add, AlbedoTexture = poolTex, AlbedoColor = new Color(1f, 0.7f, 0.38f, 0f),
            DepthDrawMode = BaseMaterial3D.DepthDrawModeEnum.Disabled,
        };
        var pool = new PlaneMesh { Size = new Vector2(11f, 11f), Material = _poolMat };
        var pools = new MultiMesh { TransformFormat = MultiMesh.TransformFormatEnum.Transform3D, Mesh = pool, InstanceCount = _lamps.Count };
        for (int i = 0; i < _lamps.Count; i++)
        {
            Vector3 n = _map.Normal(_lamps[i].X, _lamps[i].Z);
            var b = new Basis(new Quaternion(Vector3.Up, n.Normalized()));
            pools.SetInstanceTransform(i, new Transform3D(b, _lamps[i] + Vector3.Up * 0.12f));
        }
        AddChild(new MultiMeshInstance3D { Multimesh = pools, Name = "LampPools", CastShadow = GeometryInstance3D.ShadowCastingSetting.Off, VisibilityRangeEnd = 200f });
        AddChild(new MultiMeshInstance3D { Multimesh = heads, Name = "LampHeads", CastShadow = GeometryInstance3D.ShadowCastingSetting.Off });

        for (int i = 0; i < RealLights; i++)
        {
            var l = new OmniLight3D { OmniRange = 15f, LightEnergy = 0f, LightColor = new Color(1f, 0.76f, 0.45f), ShadowEnabled = false, OmniAttenuation = 1.2f };
            AddChild(l);
            _lights.Add(l);
        }
        GD.Print($"[ambiance] {_lamps.Count} lampadaires");
    }

    private void BuildWindows()
    {
        var grid = new List<(Transform3D, Color)>();
        var gen = new List<(Transform3D, Color)>();
        var rnd = Rng.Seeded(2370);
        Color[] warm = { new(1f, 0.82f, 0.5f), new(1f, 0.92f, 0.75f), new(0.75f, 1f, 0.8f), new(1f, 0.6f, 0.35f), new(0.85f, 0.9f, 1f) };
        float radius = _city.ActiveRadius;
        foreach (var b in _map.Buildings)
        {
            if (grid.Count + gen.Count >= MaxWindows) break;
            if (b.Pts == null || b.Pts.Length < 3) continue;
            Vector2 c = Vector2.Zero;
            foreach (var p in b.Pts) c += p;
            c /= b.Pts.Length;
            if (c.Length() > radius || _map.RoadClearance(c) > 22f) continue;
            // façade la plus proche de la rue
            int best = -1; float bestD = float.MaxValue;
            for (int i = 0; i < b.Pts.Length; i++)
            {
                Vector2 a = b.Pts[i], z = b.Pts[(i + 1) % b.Pts.Length];
                if (a.DistanceTo(z) < 2.2f) continue;
                float d = _map.RoadClearance((a + z) * 0.5f);
                if (d < bestD) { bestD = d; best = i; }
            }
            if (best < 0 || bestD > 12f) continue;
            Vector2 A = b.Pts[best], B = b.Pts[(best + 1) % b.Pts.Length], mid = (A + B) * 0.5f;
            Vector2 n = (mid - c).Normalized();
            Vector2 t = (B - A).Normalized();
            Vector2 at = mid + n * 0.06f;
            float y = _map.Height(at) + 1.45f;
            var basis = new Basis(new Vector3(t.X, 0, t.Y), Vector3.Up, new Vector3(n.X, 0, n.Y));
            float w = Mathf.Min(A.DistanceTo(B) * 0.55f, 2.6f);
            var xf = new Transform3D(basis.Scaled(new Vector3(w, 1f, 1f)), new Vector3(at.X, y, at.Y));
            var col = warm[rnd.Next(warm.Length)];
            if (rnd.NextDouble() < GeneratorShare) gen.Add((xf, col)); else grid.Add((xf, col));
        }
        AddChild(MakeWindows(grid, _gridWinMat, "WindowsGrid"));
        AddChild(MakeWindows(gen, _genWinMat, "WindowsGenerator"));
        GD.Print($"[ambiance] {grid.Count + gen.Count} boutiques éclairées, dont {gen.Count} avec groupe électrogène");
    }

    private static MultiMeshInstance3D MakeWindows(List<(Transform3D xf, Color c)> items, Material mat, string name)
    {
        var quad = new QuadMesh { Size = new Vector2(1f, 1.4f), Material = mat };
        var mm = new MultiMesh { TransformFormat = MultiMesh.TransformFormatEnum.Transform3D, UseColors = true, Mesh = quad, InstanceCount = items.Count };
        for (int i = 0; i < items.Count; i++) { mm.SetInstanceTransform(i, items[i].xf); mm.SetInstanceColor(i, items[i].c); }
        return new MultiMeshInstance3D { Multimesh = mm, Name = name, CastShadow = GeometryInstance3D.ShadowCastingSetting.Off, VisibilityRangeEnd = 220f };
    }

    private void BuildRain()
    {
        var drop = new BoxMesh { Size = new Vector3(0.012f, 0.5f, 0.012f) };
        drop.Material = new StandardMaterial3D
        {
            ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded,
            Transparency = BaseMaterial3D.TransparencyEnum.Alpha,
            AlbedoColor = new Color(0.82f, 0.88f, 1f, 0.45f),
        };
        _rain = new CpuParticles3D
        {
            Name = "Rain", Amount = 900, Lifetime = 0.8f, Emitting = false, LocalCoords = false, Mesh = drop,
            EmissionShape = CpuParticles3D.EmissionShapeEnum.Box, EmissionBoxExtents = new Vector3(16f, 0.5f, 16f),
            Direction = new Vector3(0.08f, -1f, 0.04f), Spread = 3f, Gravity = Vector3.Zero,
            InitialVelocityMin = 17f, InitialVelocityMax = 21f,
            CastShadow = GeometryInstance3D.ShadowCastingSetting.Off,
        };
        _rain.SetParticleFlag(CpuParticles3D.ParticleFlags.AlignYToVelocity, true);
        AddChild(_rain);
    }

    private void BuildAudio()
    {
        var gen = new AudioStreamGenerator { MixRate = 22050, BufferLength = 0.25f };
        _ambience = new AudioStreamPlayer { Stream = gen, VolumeDb = -6f, Name = "Ambience" };
        AddChild(_ambience);
        _ambience.Play();
        _playback = _ambience.GetStreamPlayback() as AudioStreamGeneratorPlayback;
    }

    // ------------------------------------------------------------------ commandes (tests, captures)
    public void ForceHour(float h) => _forcedHour = h;
    public void ForcePower(bool on) { if (on != PowerOn) SetPower(on); if (!on) _cutAge = 1f; else Blackout = 0f; _cutLeft = on ? 0f : 9999f; _cutTimer = on ? 9999f : _cutTimer; }
    public void ForceRain(bool on, float wetness = -1f) { if (on != Raining) SetRain(on); _rainLeft = on ? 9999f : 0f; _rainTimer = 9999f; if (wetness >= 0f) Wetness = wetness; }

    // ------------------------------------------------------------------ boucle
    public override void _Process(double delta)
    {
        float dt = (float)delta;
        // toujours rafraîchi (y compris en pause) pour que le ciel suive l'heure ; les minuteries, elles, s'arrêtent
        bool paused = GetTree().Paused;
        if (paused) dt = 0f;
        float hour = _forcedHour >= 0f ? _forcedHour : (GameManager.Instance?.Hour ?? 12f) % 24f;
        UpdateEvents(dt);
        UpdateSky(hour);
        UpdateLights(dt);
        UpdateRain(dt);
        UpdateGrip(dt);
        FillAudio();
    }

    private void UpdateEvents(float dt)
    {
        // coupures : seulement visibles la nuit, alors on ne les déclenche que le soir et la nuit
        if (PowerOn)
        {
            if (Night > 0.5f) { _cutTimer -= dt; if (_cutTimer <= 0f) { SetPower(false); _cutLeft = Rng.Range(25f, 60f); } }
        }
        else
        {
            _cutLeft -= dt;
            if (_cutLeft <= 0f) { SetPower(true); _cutTimer = Rng.Range(70f, 160f); }
        }

        if (!Raining) { _rainTimer -= dt; if (_rainTimer <= 0f) { if (Rng.Chance(0.25f)) { SetRain(true); _rainLeft = Rng.Range(60f, 150f); } _rainTimer = 60f; } }
        else { _rainLeft -= dt; if (_rainLeft <= 0f) { SetRain(false); _rainTimer = Rng.Range(120f, 240f); } }
    }

    private void SetPower(bool on) { PowerOn = on; PowerChanged?.Invoke(on); }
    private void SetRain(bool on) { Raining = on; _rain.Emitting = on; RainChanged?.Invoke(on); }

    private void UpdateSky(float hour)
    {
        int i = 0;
        while (i < Keys.Length - 2 && hour >= Keys[i + 1].H) i++;
        Key a = Keys[i], b = Keys[i + 1];
        float t = Mathf.Clamp((hour - a.H) / Mathf.Max(0.01f, b.H - a.H), 0f, 1f);
        t = t * t * (3f - 2f * t);
        Color top = a.Top.Lerp(b.Top, t), hor = a.Hor.Lerp(b.Hor, t), sunCol = a.SunCol.Lerp(b.SunCol, t);
        float sunE = Mathf.Lerp(a.Sun, b.Sun, t), amb = Mathf.Lerp(a.Amb, b.Amb, t);

        bool day = hour >= 6f && hour <= 18.6f;
        Night = Mathf.Clamp(1f - (sunE - 0.12f) / 0.6f, 0f, 1f);

        // pluie : ciel gris, lumière plus faible, brouillard plus dense
        float r = Raining ? 1f : Wetness * 0.3f;
        Color grey = new(0.42f, 0.45f, 0.48f);
        top = top.Lerp(grey * (0.3f + 0.7f * (1f - Night)), 0.65f * r);
        hor = hor.Lerp(grey * (0.35f + 0.65f * (1f - Night)), 0.65f * r);
        sunE *= 1f - 0.5f * r;

        if (_sky != null)
        {
            _sky.SkyTopColor = top; _sky.SkyHorizonColor = hor; _sky.GroundHorizonColor = hor;
            _sky.GroundBottomColor = new Color(0.35f, 0.25f, 0.17f) * (0.25f + 0.75f * (1f - Night));
        }
        if (_env != null)
        {
            // coupure la nuit : plus de halo orangé de la ville, le quartier tombe dans le noir
            float bo = Blackout * Night;
            _env.AmbientLightEnergy = amb * (1f - 0.25f * r) * (1f - 0.55f * bo);
            Color cityGlow = new Color(0.30f, 0.20f, 0.12f) * Night * (1f - Blackout);
            _env.FogLightColor = (hor.Lerp(new Color(0.6f, 0.62f, 0.66f), 0.4f) * (0.3f + 0.7f * (1f - Night)) + cityGlow) * (1f - 0.5f * bo);
            _env.FogDensity = _baseFog * FogScale * (1f + 3.5f * r) * (1f + 0.6f * Night);
        }
        if (_sun != null)
        {
            _sun.LightColor = sunCol;
            _sun.LightEnergy = sunE;
            float elev, az;
            if (day) { float k = (hour - 6f) / 12.6f; elev = Mathf.Max(12f, Mathf.Sin(k * Mathf.Pi) * 72f); az = 90f - 180f * k; }
            else { elev = 45f; az = 200f; }   // la lune
            _sun.RotationDegrees = new Vector3(-elev, az, 0f);
            _sun.ShadowEnabled = Night < 0.85f;
        }
    }

    private void UpdateLights(float dt)
    {
        _flicker += dt;
        float lit = Mathf.SmoothStep(0.25f, 0.7f, Night);
        // à la coupure : deux clignotements puis le noir ; au retour : les ampoules remontent doucement
        if (!PowerOn) _cutAge += dt; else _cutAge = 0f;
        float target = PowerOn ? 0f : (_cutAge < 0.15f || (_cutAge > 0.3f && _cutAge < 0.42f)) ? 1f : (_cutAge < 0.3f ? 0.3f : 1f);
        Blackout = PowerOn ? Mathf.MoveToward(Blackout, 0f, dt * 0.8f) : target;
        float grid = lit * (1f - Blackout);
        // les groupes électrogènes vacillent un peu
        float genFlick = PowerOn ? 1f : 0.85f + 0.15f * Mathf.Sin(_flicker * 23f) * Mathf.Sin(_flicker * 7.3f);

        _bulbMat.SetShaderParameter("energy", 0.15f + 4.5f * grid);
        _gridWinMat.SetShaderParameter("energy", 0.06f + 2.6f * grid);
        _genWinMat.SetShaderParameter("energy", 0.06f + 2.6f * lit * genFlick);
        _poolMat.AlbedoColor = new Color(1f, 0.7f, 0.38f, 0.55f * grid);

        _lightScan -= dt;
        if (_lightScan <= 0f && _lamps.Count > 0)
        {
            _lightScan = 0.4f;
            var cam = GetViewport().GetCamera3D();
            Vector3 c = cam != null ? cam.GlobalPosition : _moto.GlobalPosition;
            var order = new List<(float d, int i)>(_lamps.Count);
            for (int i = 0; i < _lamps.Count; i++) order.Add((_lamps[i].DistanceSquaredTo(c), i));
            order.Sort((x, y) => x.d.CompareTo(y.d));
            for (int k = 0; k < _lights.Count; k++)
                if (k < order.Count) _lights[k].GlobalPosition = _lamps[order[k].i] + Vector3.Up * 5.8f;
        }
        foreach (var l in _lights) { l.LightEnergy = 2.6f * grid; l.OmniRange = 18f; }
    }

    private void UpdateRain(float dt)
    {
        Wetness = Raining ? Mathf.Min(1f, Wetness + dt * 0.08f) : Mathf.Max(0f, Wetness - dt * 0.012f);
        var cam = GetViewport().GetCamera3D();
        if (cam != null)
        {
            Vector3 fwd = -cam.GlobalBasis.Z; fwd.Y = 0f;
            _rain.GlobalPosition = cam.GlobalPosition + fwd.Normalized() * 7f + Vector3.Up * 11f;
        }
    }

    private void UpdateGrip(float dt)
    {
        _surfaceScan -= dt;
        if (_surfaceScan <= 0f)
        {
            _surfaceScan = 0.25f;
            Vector3 p = _moto.GlobalPosition;
            OnLaterite = _map.Nearest(new Vector2(p.X, p.Z), out int e, out _, out float dist) && dist < _map.Edges[e].Width * 0.5f + 1f && !_map.Edges[e].Paved;
        }
        // latérite mouillée : boue glissante ; goudron mouillé : un peu moins d'adhérence
        float loss = OnLaterite ? 0.42f : 0.2f;
        _moto.TyreGrip = _baseGrip * (1f - loss * Wetness);
    }

    // ------------------------------------------------------------------ son d'ambiance (pluie + groupes électrogènes)
    private void FillAudio()
    {
        if (_playback == null) return;
        _rainVol = Mathf.Lerp(_rainVol, Raining ? 0.22f : 0f, 0.02f);
        _humVol = Mathf.Lerp(_humVol, !PowerOn ? 0.09f : 0f, 0.03f);
        int frames = _playback.GetFramesAvailable();
        var rnd = new Random();
        for (int i = 0; i < frames; i++)
        {
            _phase += 1.0 / 22050.0;
            double white = rnd.NextDouble() * 2.0 - 1.0;
            _noise = _noise * 0.55 + white * 0.45;                        // pluie : bruit adouci
            double hum = Math.Sin(_phase * 2 * Math.PI * 50) * 0.6 + Math.Sin(_phase * 2 * Math.PI * 100) * 0.3
                       + Math.Sign(Math.Sin(_phase * 2 * Math.PI * 25)) * 0.15;   // moteur de groupe à 1 500 tr/min
            float s = (float)(_noise * _rainVol + hum * _humVol);
            _playback.PushFrame(new Vector2(s, s));
        }
    }
}
