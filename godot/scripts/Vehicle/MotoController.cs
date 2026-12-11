using System;
using Godot;
using BananaLand.Characters;
using BananaLand.Core;

namespace BananaLand.Vehicle;

/// <summary>
/// Moto benskin : RigidBody3D avec suspension custom par roue (profil de pneu par 9 rayons),
/// ressort + amortisseur, propulsion roue arrière, freins avant/arrière séparés,
/// rayon de braquage qui s'élargit avec la vitesse, inclinaison visuelle en virage,
/// chocs (trottoirs, dos-d'âne, nids-de-poule) et chutes.
///
/// Repère local : +Z = avant, +Y = haut, -X = droite (convention des modèles glTF importés).
/// </summary>
public partial class MotoController : RigidBody3D
{
    // ---------- Géométrie (modèle Grab3D "motorcycle", échelle réelle)
    [ExportGroup("Géométrie")]
    [Export] public float FrontWheelZ = 0.69f;
    [Export] public float RearWheelZ = -0.73f;
    [Export] public float HubHeight = 0.32f;
    [Export] public float WheelRadius = 0.32f;
    /// <summary>Hauteur de départ du lancer de sphère au-dessus du moyeu.</summary>
    [Export] public float CastStartAboveHub = 0.30f;
    [Export] public float CastLength = 0.55f;

    // ---------- Suspension
    [ExportGroup("Suspension")]
    [Export] public float SpringK = 11000f;        // N/m par roue
    [Export] public float DamperC = 1300f;         // N·s/m par roue
    [Export] public float NaturalLength = 0.42f;   // distance de lancer où le ressort est détendu
    [Export] public float MaxCompression = 0.30f;  // au-delà : butée
    [Export] public float BumpStopK = 90000f;

    // ---------- Moteur / freins
    [ExportGroup("Moteur et freins")]
    [Export] public float EngineForce = 1150f;     // N à bas régime
    [Export] public float TopSpeed = 17f;          // m/s (~61 km/h), moto 125 cm³ chargée
    [Export] public float FrontBrakeMu = 0.80f;    // part de la charge roue avant
    [Export] public float RearBrakeMu = 0.55f;
    [Export] public float TyreGrip = 1.0f;         // coefficient d'adhérence latérale
    [Export] public float BaseMass = 195f;         // moto + pilote
    [Export] public float PassengerMass = 65f;

    // ---------- Direction
    [ExportGroup("Direction")]
    [Export] public float MaxSteerLowSpeed = 0.60f;  // rad à l'arrêt
    [Export] public float SteerSpeedFalloff = 4f;    // m/s : plus grand = braquage conservé plus longtemps
    [Export] public float MaxLean = 0.6f;

    // ---------- Chocs et chutes
    [ExportGroup("Chocs")]
    [Export] public float ImpactThreshold = 1.2f;    // vitesse de compression (m/s) pour un "choc"
        [Export] public float CrashSpeedVehicle = 4.5f;
    [Export] public float CrashSpeedWall = 6f;

    // ---------- État public
    public float ForwardSpeed { get; private set; }
    public float SpeedKmh => Mathf.Abs(ForwardSpeed) * 3.6f;
    public float SteerAngle { get; private set; }
    public float Lean { get; private set; }
    public bool IsFallen => _fallTimer > 0f;
    public bool AnyWheelGrounded => _front.Grounded || _rear.Grounded;
    public float Fuel = 50f;          // %
    public float Condition = 100f;    // %
    public bool FlatTire;
    public bool HasPassenger { get; private set; }
    /// <summary>Accélération mesurée au niveau de la selle passager, repère moto (m/s²).</summary>
    public Vector3 SeatAcceleration { get; private set; }

    // ---------- Événements (abonnés : GameManager, caméra, passager)
    public event Action<float, bool> Impact;              // force (vitesse de compression), roue avant ?
    public event Action<string> Crashed;
    public event Action<Node, float> HitPedestrian;
    public event Action<Node, float> HitVehicle;
    public event Action Horn;
    public event Action FuelEmpty;

    private sealed class Wheel
    {
        public bool IsFront;
        public float Z;
        public float LoadFiltered;
        public Node3D Visual;
        public Transform3D VisualRest;
        public bool Grounded;
        public float Distance;
        public float Comp, PrevComp, CompVel;
        public Vector3 Point, Normal = Vector3.Up;
        public float Load;
        public float Spin;
        public float ImpactCooldown;
    }

    private readonly Wheel _front = new() { IsFront = true };
    private readonly Wheel _rear = new() { IsFront = false };
    private Node3D _leanPivot;
    private Node3D _steeringVisual;
    private Transform3D _steeringRest;
    private Vector3 _steerPivot;
    private Vector3 _steerAxis;
    private AudioStreamPlayer3D _impactPlayer;
    private AudioStream _sndCurb, _sndCurb2, _sndBump, _sndCrash;
    private Passenger _passenger;
    private SeatedCharacter _rider;

    private float _steerSmoothed;
    private float _targetYawRate;
    private float _fallTimer;
    private float _fallSide = 1f;
    private bool _resetRequested;
    private float _brakeHold;
    private Vector3 _lastVelocity;
    private Vector3 _prevSeatVel;
    private Vector3 _seatAccFiltered;
    private bool _fuelWarned;
    private static readonly Vector3 SeatLocal = new(0, 1.0f, -0.8f);

    public override void _Ready()
    {
        Mass = BaseMass;
        CenterOfMassMode = CenterOfMassModeEnum.Custom;
        CenterOfMass = new Vector3(0, 0.6f, -0.05f);
        Inertia = new Vector3(60f, 50f, 25f);
        AngularDamp = 0.8f;
        ContactMonitor = true;
        MaxContactsReported = 6;
        ContinuousCd = true;
        CanSleep = false;
        PhysicsMaterialOverride = new PhysicsMaterial { Friction = 0.7f, Bounce = 0f };
        CollisionLayer = 1 << 1;                 // moto
        CollisionMask = 1 | (1 << 2) | (1 << 3); // monde + véhicules + piétons
        BodyEntered += OnBodyEntered;

        _leanPivot = GetNode<Node3D>("LeanPivot");
        _front.Z = FrontWheelZ;
        _rear.Z = RearWheelZ;
        SetupWheel(_front, "motorcycle_wheel_front");
        SetupWheel(_rear, "motorcycle_wheel_rear");

        _steeringVisual = _leanPivot.FindChild("motorcycle_steering", true, false) as Node3D;
        if (_steeringVisual != null)
        {
            _steeringRest = _steeringVisual.Transform;
            _steerPivot = _steeringRest.Origin;
            // Axe de direction incliné (chasse) : du moyeu avant vers la colonne de direction.
            var hub = new Vector3(0, HubHeight, FrontWheelZ);
            _steerAxis = (_steerPivot - hub).Normalized();
        }

        _passenger = _leanPivot.GetNodeOrNull<Passenger>("Passenger");
        _rider = _leanPivot.GetNodeOrNull<SeatedCharacter>("Rider");
        if (_rider != null) _rider.GripFrame = _steeringVisual;
        SetPassenger(false);

        _impactPlayer = GetNodeOrNull<AudioStreamPlayer3D>("ImpactSound");
        _sndCurb = GD.Load<AudioStream>("res://assets/audio/curb_hit.ogg");
        _sndCurb2 = GD.Load<AudioStream>("res://assets/audio/curb_hit2.ogg");
        _sndBump = GD.Load<AudioStream>("res://assets/audio/bump_light.ogg");
        _sndCrash = GD.Load<AudioStream>("res://assets/audio/crash.ogg");
    }

    private void SetupWheel(Wheel w, string visualName)
    {
        w.Visual = _leanPivot.FindChild(visualName, true, false) as Node3D;
        if (w.Visual != null) w.VisualRest = w.Visual.Transform;
        w.Distance = CastStartAboveHub;
    }

    public void SetPassenger(bool on)
    {
        HasPassenger = on;
        Mass = BaseMass + (on ? PassengerMass : 0f);
        if (_passenger != null) _passenger.Visible = on;
    }

    public Passenger PassengerNode => _passenger;

    internal void SetPassenger(bool on, int modelIndex)
    {
        if (on) _passenger?.SetModel(modelIndex);
        SetPassenger(on);
    }

    // =====================================================================
    public override void _PhysicsProcess(double delta)
    {
        float dt = (float)delta;
        InputState.Poll();
        if (InputState.ConsumeHorn()) Horn?.Invoke();

        UpdateFallState(dt);
        UpdateWheelCasts(dt);

        Basis b = GlobalBasis.Orthonormalized();
        Vector3 up = b.Y;
        Vector3 fwd = b.Z;
        Vector3 groundN = (_front.Grounded || _rear.Grounded)
            ? ((_front.Grounded ? _front.Normal : Vector3.Zero) + (_rear.Grounded ? _rear.Normal : Vector3.Zero)).Normalized()
            : up;
        Vector3 fwdG = (fwd - groundN * fwd.Dot(groundN)).Normalized();
        Vector3 right = fwdG.Cross(groundN).Normalized(); // = -X local
        ForwardSpeed = LinearVelocity.Dot(fwdG);
        float v = ForwardSpeed;

        bool control = !IsFallen;
        float throttle = control ? InputState.Throttle : 0f;
        float fBrake = control ? InputState.FrontBrake : 0f;
        float rBrake = control ? InputState.RearBrake : 0f;
        float steerIn = control ? InputState.Steer : 0f;

        // ----- Direction : lissage + angle max qui diminue avec la vitesse
        float rate = Mathf.Abs(steerIn) > Mathf.Abs(_steerSmoothed) ? 3.5f : 6f;
        _steerSmoothed += (steerIn - _steerSmoothed) * Mathf.Min(1f, dt * rate);
        float maxSteer = MaxSteerLowSpeed / (1f + Mathf.Abs(v) / SteerSpeedFalloff);
        SteerAngle = _steerSmoothed * maxSteer;
        if (FlatTire) SteerAngle += Mathf.Sin(Time.GetTicksMsec() * 0.012f) * 0.02f * Mathf.Min(1f, Mathf.Abs(v) / 5f);
        _targetYawRate = AnyWheelGrounded ? -(v * Mathf.Tan(SteerAngle) / (FrontWheelZ - RearWheelZ)) : 0f;

        // ----- Suspension
        if (!IsFallen)
        {
            ApplySuspension(_front, up);
            ApplySuspension(_rear, up);
        }

        // ----- Propulsion (roue arrière)
        float vmax = TopSpeed * (FlatTire ? 0.45f : 1f) * (Condition < 25f ? 0.6f : 1f);
        if (Fuel <= 0f) { vmax = Mathf.Min(vmax, 2.2f); throttle *= 0.15f; }
        if (_rear.Grounded && throttle > 0f)
        {
            float f = v < -0.3f
                ? EngineForce * 1.2f
                : EngineForce * Mathf.Max(0f, 1f - Mathf.Pow(Mathf.Max(v, 0f) / vmax, 2f));
            ApplyForce(fwdG * f * throttle, WheelContactOffset(_rear));
            Fuel = Mathf.Max(0f, Fuel - 0.45f * throttle * dt);
            if (Fuel <= 0f && !_fuelWarned) { _fuelWarned = true; FuelEmpty?.Invoke(); }
        }
        if (Fuel > 0f) _fuelWarned = false;

        // ----- Freins (force limitée par la charge de chaque roue => plongée de fourche au freinage avant)
        bool stopped = Mathf.Abs(v) < 0.4f;
        if (fBrake > 0.5f && throttle <= 0f && stopped) _brakeHold += dt; else if (fBrake < 0.5f) _brakeHold = 0f;
        if (InputState.Parked) _brakeHold = 0f;
        bool reversing = _brakeHold > 0.6f;
        if (reversing)
        {
            if (_rear.Grounded && v > -1.6f) ApplyForce(-fwdG * 380f, WheelContactOffset(_rear));
        }
        else
        {
            ApplyBrake(_front, fBrake * FrontBrakeMu, v, fwdG);
            ApplyBrake(_rear, rBrake * RearBrakeMu, v, fwdG);
        }

        // ----- Résistances : roulement + frein moteur + air
        if (AnyWheelGrounded && Mathf.Abs(v) > 0.05f)
        {
            float res = Mathf.Sign(v) * (40f + (throttle <= 0f ? 140f : 0f)) + 0.42f * v * Mathf.Abs(v);
            ApplyCentralForce(-fwdG * res);
        }
        // immobilisation douce, seulement sur le plat (< 6 %) : dans les côtes de Yaoundé la moto roule en roue libre
        if (AnyWheelGrounded && throttle <= 0f && fBrake <= 0f && rBrake <= 0f && Mathf.Abs(v) < 0.25f && Mathf.Abs(fwdG.Y) < 0.06f)
            ApplyCentralForce(-fwdG * v * Mass * 6f);

        // ----- Moto tenue à l'arrêt (passager qui monte / descend) : pieds au sol, freins serrés
        if (InputState.Parked && control && AnyWheelGrounded)
        {
            Vector3 vPlane = LinearVelocity - groundN * LinearVelocity.Dot(groundN);
            ApplyCentralForce(-vPlane * Mass * 12f - fwdG * fwdG.Dot(Vector3.Down * 9.81f * Mass));
            AngularVelocity = AngularVelocity.Lerp(Vector3.Zero, Mathf.Min(1f, dt * 8f));
        }

        // ----- Adhérence latérale de chaque pneu
        ApplyLateralGrip(_front, right);
        ApplyLateralGrip(_rear, right);

        // ----- Inclinaison visuelle (le corps physique reste droit, voir _IntegrateForces)
        float leanTarget = IsFallen ? 0f : Mathf.Clamp(Mathf.Atan(v * -_targetYawRate / 9.81f), -MaxLean, MaxLean);
        Lean += (leanTarget - Lean) * Mathf.Min(1f, dt * 6f);
        _leanPivot.Rotation = new Vector3(0, 0, Lean);

        UpdateVisualWheels(dt, v);
        MeasureSeatAcceleration(dt);
        _lastVelocity = LinearVelocity;
    }

    // =====================================================================
    public override void _IntegrateForces(PhysicsDirectBodyState3D state)
    {
        Transform3D t = state.Transform;
        Basis b = t.Basis.Orthonormalized();

        if (_resetRequested)
        {
            _resetRequested = false;
            Vector3 f = b.Z; f.Y = 0;
            if (f.LengthSquared() < 0.01f) f = Vector3.Forward;
            f = f.Normalized();
            float yaw = Mathf.Atan2(f.X, f.Z);
            state.Transform = new Transform3D(new Basis(Vector3.Up, yaw), t.Origin + Vector3.Up * 0.35f);
            state.LinearVelocity = Vector3.Zero;
            state.AngularVelocity = Vector3.Zero;
            _front.ImpactCooldown = _rear.ImpactCooldown = 0.6f; // la retombée après "relever" n'est pas un choc
            return;
        }

        Vector3 wl = b.Inverse() * state.AngularVelocity;
        Vector3 upLocal = b.Inverse() * Vector3.Up;
        float roll = Mathf.Atan2(upLocal.X, upLocal.Y);

        if (!IsFallen)
        {
            if (AnyWheelGrounded) wl.Y = Mathf.Lerp(wl.Y, _targetYawRate, 0.35f);
            else wl.Y *= 0.98f;
            wl.Z = -roll * 8f; // garde la moto droite (l'inclinaison est visuelle)
        }
        else
        {
            wl.Z = -(roll - _fallSide * 1.35f) * 3f;
            wl.Y *= 0.9f;
        }
        state.AngularVelocity = b * wl;
    }

    // =====================================================================
    /// <summary>
    /// Profil de pneu : 9 rayons verticaux répartis sous la roue (de -0,94 r à +0,94 r).
    /// Pour chaque rayon qui touche le sol à la distance t, le centre de roue ne peut pas descendre
    /// plus bas que t - sqrt(r² - dx²) : on garde la contrainte la plus haute. Résultat : la roue
    /// "voit" l'arête d'un trottoir avant d'arriver dessus et monte en suivant un arc de cercle,
    /// comme un vrai pneu, avec des distances exactes (pas de quantification).
    /// </summary>
    private static readonly float[] ProfileOffsets = { -0.94f, -0.7f, -0.47f, -0.23f, 0f, 0.23f, 0.47f, 0.7f, 0.94f };

    private void UpdateWheelCasts(float dt)
    {
        var space = GetWorld3D().DirectSpaceState;
        Transform3D xf = GlobalTransform;
        Vector3 up = xf.Basis.Y.Normalized();
        var exclude = new Godot.Collections.Array<Rid> { GetRid() };
        float r = WheelRadius;

        foreach (var w in new[] { _front, _rear })
        {
            w.ImpactCooldown -= dt;
            w.PrevComp = w.Comp;
            float best = float.MaxValue, bestDx = 0f;
            Vector3 bestPoint = Vector3.Zero, bestSurfN = Vector3.Up;
            foreach (float k in ProfileOffsets)
            {
                float dx = k * r;
                Vector3 from = xf * new Vector3(0, HubHeight + CastStartAboveHub, w.Z + dx);
                Vector3 to = from - up * (CastLength + r);
                var q = PhysicsRayQueryParameters3D.Create(from, to, 1, exclude);
                var hit = space.IntersectRay(q);
                if (hit.Count == 0) continue;
                Vector3 pos = (Vector3)hit["position"];
                float t = (from - pos).Dot(up);
                float dc = t - Mathf.Sqrt(Mathf.Max(r * r - dx * dx, 0f));
                if (dc < best) { best = dc; bestDx = dx; bestPoint = pos; bestSurfN = (Vector3)hit["normal"]; }
            }

            if (best < CastLength)
            {
                w.Distance = Mathf.Max(best, 0f);
                w.Point = bestPoint;
                // normale de contact : du point touché vers le centre de roue (arête => pousse vers l'arrière)
                Vector3 geomLocal = new Vector3(0, Mathf.Sqrt(Mathf.Max(r * r - bestDx * bestDx, 0f)), -bestDx) / r;
                Vector3 geom = (xf.Basis.Orthonormalized() * geomLocal).Normalized();
                w.Normal = (geom * 0.7f + bestSurfN * 0.3f).Normalized();
                w.Comp = Mathf.Max(0f, NaturalLength - w.Distance);
                w.Grounded = w.Comp > 0f;
            }
            else
            {
                w.Distance = Mathf.Min(CastLength, w.Distance + dt * 2f); // la roue retombe (détente)
                w.Comp = 0f;
                w.Grounded = false;
            }
            w.CompVel = (w.Comp - w.PrevComp) / Mathf.Max(dt, 1e-4f);
            // Un saut de compression brutal = choc (bordure, dos-d'âne, bord de nid-de-poule, atterrissage)
            if (w.Grounded && w.CompVel > ImpactThreshold && w.ImpactCooldown <= 0f && !IsFallen)
            {
                w.ImpactCooldown = 0.25f;
                OnWheelImpact(w, w.CompVel);
            }
        }
    }

    private void ApplySuspension(Wheel w, Vector3 up)
    {
        if (!w.Grounded) { w.Load = 0f; return; }
        float f = SpringK * w.Comp + DamperC * w.CompVel;
        if (w.Comp > MaxCompression) f += BumpStopK * (w.Comp - MaxCompression);
        f = Mathf.Max(0f, f);
        w.Load = f;
        w.LoadFiltered += (f - w.LoadFiltered) * 0.1f;
        // Force selon la normale de contact : sur une arête de trottoir elle pointe vers l'arrière
        // et freine naturellement la moto.
        ApplyForce(w.Normal * f, WheelCenterOffset(w));
    }

    private void ApplyBrake(Wheel w, float mu, float v, Vector3 fwdG)
    {
        if (!w.Grounded || mu <= 0f) return;
        // charge filtrée (les pics d'amortisseur ne doivent pas créer de freinage instantané)
        float maxF = mu * Mathf.Clamp(w.LoadFiltered, Mass * 9.81f * 0.25f, Mass * 9.81f * 0.75f);
        Vector3 off = WheelContactOffset(w);
        if (Mathf.Abs(v) > 0.4f) ApplyForce(-fwdG * Mathf.Sign(v) * maxF, off);
        else ApplyForce(-fwdG * Mathf.Clamp(v * Mass * 30f, -maxF, maxF), off);   // frein « serré » à l'arrêt : tient aussi en pente
    }

    private void ApplyLateralGrip(Wheel w, Vector3 right)
    {
        if (!w.Grounded) return;
        Vector3 off = WheelContactOffset(w);
        Vector3 pointVel = LinearVelocity + AngularVelocity.Cross(off - (GlobalBasis * CenterOfMass));
        float vLat = pointVel.Dot(right);
        float f = -vLat * Mass * 0.5f * 10f;
        float limit = TyreGrip * Mathf.Max(w.Load, 200f);
        ApplyForce(right * Mathf.Clamp(f, -limit, limit), off);
    }

    private Vector3 WheelCenterOffset(Wheel w)
    {
        Vector3 local = new(0, HubHeight + CastStartAboveHub - w.Distance, w.Z);
        return GlobalBasis * local;
    }

    private Vector3 WheelContactOffset(Wheel w) => w.Grounded ? w.Point - GlobalPosition : WheelCenterOffset(w);

    // =====================================================================
    private void OnWheelImpact(Wheel w, float strength)
    {
        // Perte de vitesse : une partie de l'énergie part dans la bordure / la bosse.
        Vector3 fwd = GlobalBasis.Z; fwd.Y = 0; fwd = fwd.Normalized();
        float loss = Mathf.Min(0.15f * strength, 2f) * (w.IsFront ? 1f : 0.5f);
        if (Mathf.Abs(ForwardSpeed) > 0.5f)
            ApplyCentralImpulse(-fwd * Mathf.Sign(ForwardSpeed) * Mass * Mathf.Min(loss, Mathf.Abs(ForwardSpeed) * 0.5f));

        Condition = Mathf.Max(0f, Condition - Mathf.Max(0f, strength - 2f) * 1.5f);
        PlayImpactSound(strength);
        Impact?.Invoke(strength, w.IsFront);

        // Risque de chute : choc sur la roue avant à vitesse élevée (plus on va vite, plus on braque, plus c'est risqué).
        float kmh = SpeedKmh;
        if (w.IsFront && kmh > 22f && strength > 2.8f)
        {
            float p = Mathf.Clamp((kmh - 22f) / 25f * (strength / 4f) + (Mathf.Abs(_steerSmoothed) > 0.5f ? 0.2f : 0f), 0f, 0.85f);
            if (Rng.Chance(p)) Fall("💥 Choc trop violent (bosse, trou ou bordure) : tu es tombé !");
        }
    }

    private void PlayImpactSound(float strength)
    {
        if (_impactPlayer == null) return;
        _impactPlayer.Stream = strength > 2.5f ? (Rng.Chance(0.5f) ? _sndCurb : _sndCurb2) : _sndBump;
        _impactPlayer.VolumeDb = Mathf.LinearToDb(Mathf.Clamp(strength / 5f, 0.15f, 1f));
        _impactPlayer.PitchScale = Rng.Range(0.9f, 1.1f);
        _impactPlayer.Play();
    }

    public void Fall(string reason)
    {
        if (IsFallen) return;
        _fallTimer = 2.6f;
        _fallSide = Lean >= 0 ? 1f : -1f;
        if (Mathf.Abs(Lean) < 0.05f) _fallSide = Rng.Chance(0.5f) ? 1f : -1f;
        Condition = Mathf.Max(0f, Condition - 15f);
        if (_impactPlayer != null) { _impactPlayer.Stream = _sndCrash; _impactPlayer.VolumeDb = 0; _impactPlayer.Play(); }
        Crashed?.Invoke(reason);
    }

    /// <summary>Relève la moto (touche R / bouton "Relever").</summary>
    public void RequestReset()
    {
        _fallTimer = 0f;
        _resetRequested = true;
    }

    /// <summary>Annule une chute en cours sans téléporter (banc d'essai).</summary>
    public void CancelFall()
    {
        _fallTimer = 0f;
        _resetRequested = false;
    }

    private void UpdateFallState(float dt)
    {
        if (_fallTimer <= 0f) return;
        _fallTimer -= dt;
        if (_fallTimer <= 0f) _resetRequested = true;
    }

    private void OnBodyEntered(Node body)
    {
        if (IsFallen) return;
        float speed = _lastVelocity.Length();
        if (body.IsInGroup("pedestrian"))
        {
            HitPedestrian?.Invoke(body, speed);
            if (speed > 3f) LinearVelocity *= 0.45f;
        }
        else if (body.IsInGroup("vehicle"))
        {
            Vector3 other = body is World.TaxiAI taxi ? taxi.Velocity : Vector3.Zero;
            float rel = (_lastVelocity - other).Length();
            HitVehicle?.Invoke(body, rel);
            if (rel > CrashSpeedVehicle) Fall("💥 Accident avec un taxi !");
        }
        else if (body.IsInGroup("building") && speed > CrashSpeedWall)
        {
            Fall("💥 Aïe ! Tu as tapé un mur");
        }
    }

    // =====================================================================
    private void UpdateVisualWheels(float dt, float v)
    {
        foreach (var w in new[] { _front, _rear })
        {
            if (w.Visual == null) continue;
            w.Spin += v * dt / WheelRadius;
            float travel = CastStartAboveHub - w.Distance; // >0 : roue remontée (compression)
            Transform3D rest = w.VisualRest;
            Basis spin = new(Vector3.Right, w.Spin);
            Transform3D tr = new(rest.Basis * spin, rest.Origin + new Vector3(0, travel, 0));
            if (w.IsFront && _steeringVisual != null)
            {
                Basis steer = new(_steerAxis, -SteerAngle);
                Vector3 o = _steerPivot + steer * (tr.Origin - _steerPivot);
                tr = new Transform3D(steer * tr.Basis, o);
            }
            w.Visual.Transform = tr;
        }
        if (_steeringVisual != null)
        {
            Basis steer = new(_steerAxis, -SteerAngle);
            float fTravel = CastStartAboveHub - _front.Distance;
            _steeringVisual.Transform = new Transform3D(steer * _steeringRest.Basis,
                _steeringRest.Origin + new Vector3(0, fTravel * 0.5f, 0));
        }
    }

    private void MeasureSeatAcceleration(float dt)
    {
        Vector3 seatOff = GlobalBasis * SeatLocal;
        Vector3 comOff = GlobalBasis * CenterOfMass;
        Vector3 seatVel = LinearVelocity + AngularVelocity.Cross(seatOff - comOff);
        Vector3 acc = (seatVel - _prevSeatVel) / Mathf.Max(dt, 1e-4f);
        _prevSeatVel = seatVel;
        _seatAccFiltered = _seatAccFiltered.Lerp(acc, 0.35f);
        SeatAcceleration = GlobalBasis.Orthonormalized().Inverse() * _seatAccFiltered;
        if (_passenger != null && HasPassenger) _passenger.FeedAcceleration(SeatAcceleration, dt);
        _rider?.FeedAcceleration(SeatAcceleration, dt);
    }
}
