using System.Collections.Generic;
using System.Linq;
using System.Text;
using Godot;
using BananaLand.Vehicle;
using BananaLand.World;

namespace BananaLand.Core;

/// <summary>
/// Banc d'essai sans écran : `godot --headless -- --autotest`.
/// Sur la vraie carte de Mvog-Mbi : vérifie la collision du relief, puis pilote la moto (avec passager)
/// au repos, en accélération, au freinage, contre une vraie bordure de trottoir, sur un dos-d'âne,
/// et dans la côte la plus raide du quartier (montée, descente roue libre, freinage et maintien en pente).
/// Mesures dans la console et dans user://autotest.txt.
/// </summary>
public partial class AutoTest : Node
{
    private MotoController _moto;
    private CityBuilder _city;
    private MapData _map;
    private readonly StringBuilder _log = new();
    private readonly List<(string name, Vector3 start, float yaw, float targetKmh)> _cases = new();
    private int _case = -1;
    private float _t;
    private float _maxImpact, _speedBefore, _minSpeedAfter;
    private bool _impacted, _fell;
    private string _phase = "settle";
    private float _settleY0;
    private (Vector3 bottom, Vector3 top, float yawUp, float grade, string name) _hill;
    private Vector3 _mark;
    private float _peak;

    public override void _Ready()
    {
        ProcessMode = ProcessModeEnum.Always;
        _moto = GameManager.Instance.Moto;
        _city = GameManager.Instance.City;
        _map = _city.Map;
        _moto.Impact += (s, front) =>
        {
            if (_phase != "run" || _t < 0.35f || s < 2.0f) { if (_phase == "run") Log($"    petit choc {(front ? "AV" : "AR")} {s:0.00}"); return; }
            if (!_impacted) _speedBefore = _moto.SpeedKmh;
            _impacted = true;
            _maxImpact = Mathf.Max(_maxImpact, s);
            Log($"    choc {(front ? "AV" : "AR")} force={s:0.00} m/s vitesse={_moto.SpeedKmh:0.0} km/h");
        };
        _moto.Crashed += r => { _fell = true; Log("    CHUTE : " + r); };
        _moto.PassengerNode.Reaction += (txt, loss) => Log($"    passager : « {txt} » (-{loss} confort)");

        Log("=== AutoTest Banana Land (carte réelle Mvog-Mbi) ===");
        Log($"Carte : {_map.Edges.Count} tronçons de route ({_map.RoadKm:0.00} km), {_map.Buildings.Count} bâtiments, relief {_map.HMax - _map.HMin:0.0} m, pente max sur route {_map.MaxGradePct:0.0} %");

        // --- bordure : trottoir d'un axe principal, approche perpendiculaire depuis la chaussée
        var curb = TestSpots.Curb(_city);
        if (curb.ok)
            foreach (float kmh in new[] { 10f, 20f, 32f, 45f }) _cases.Add(($"Trottoir {kmh:0} km/h", curb.start, curb.yaw, kmh));
        else Log("AUCUNE bordure droite trouvée pour l'essai trottoir");
        if (_city.SpeedBumps.Count > 0)
        {
            // le dos-d'âne le plus éloigné des lieux animés (piétons, clients, marché)
            int bi = 0; float bestD = -1;
            for (int i = 0; i < _city.SpeedBumps.Count; i++)
            {
                float dmin = _city.Landmarks.Values.Min(l => Flat(l).DistanceTo(Flat(_city.SpeedBumps[i])));
                if (dmin > bestD) { bestD = dmin; bi = i; }
            }
            Vector3 b = _city.SpeedBumps[bi], d = _city.SpeedBumpDirs[bi];
            Vector3 right = new(-d.Z, 0, d.X);
            Vector3 s = b - d * 14f + right * 1.6f;
            s.Y = _map.Height(s.X, s.Z) + 0.08f;
            float yaw = Mathf.Atan2(d.X, d.Z);
            Probe(s, d, 18f);
            _cases.Add(("Dos-d'âne 15 km/h", s, yaw, 15f));
            _cases.Add(("Dos-d'âne 40 km/h", s, yaw, 40f));
        }
        _hill = TestSpots.Hill(_city, 40f);
        Log($"Côte d'essai : {_hill.name} — pente moyenne {_hill.grade * 100:0.0} % sur 40 m (bas {_hill.bottom.Y:0.0} m → haut {_hill.top.Y:0.0} m)");

        var flat = TestSpots.Flat(_city);
        Log($"Tronçon plat d'essai : pente {flat.grade * 100:0.0} %");
        Teleport(flat.pos + Vector3.Up * 0.4f, flat.yaw);
        _settleY0 = _moto.GlobalPosition.Y;
        CheckTerrainCollision();
    }

    /// <summary>Profil de la chaussée (rayons tous les 25 cm) : signale toute marche de plus de 2 cm.</summary>
    private void Probe(Vector3 from, Vector3 dir, float len)
    {
        var space = _moto.GetWorld3D().DirectSpaceState;
        float prev = float.NaN; int steps = 0;
        for (float t = 0; t < len; t += 0.25f)
        {
            Vector3 p = from + dir * t;
            var hit = space.IntersectRay(PhysicsRayQueryParameters3D.Create(p + Vector3.Up * 3f, p + Vector3.Down * 3f, 1));
            if (hit.Count == 0) continue;
            float y = ((Vector3)hit["position"]).Y;
            if (!float.IsNaN(prev) && Mathf.Abs(y - prev) > 0.02f)
            {
                var col = hit["collider"].As<Node>();
                Log($"    marche {(y - prev) * 100:+0;-0} cm à {t:0.00} m ({col?.Name} {string.Join(",", col?.GetGroups() ?? new Godot.Collections.Array<StringName>())})");
                steps++;
            }
            prev = y;
        }
        Log($"  Profil d'approche du dos-d'âne : {steps} marche(s) > 2 cm sur {len} m");
    }

    private void CheckTerrainCollision()
    {
        var space = _moto.GetWorld3D().DirectSpaceState;
        float worst = 0; int n = 0;
        var rng = new RandomNumberGenerator { Seed = 7 };
        for (int i = 0; i < 60; i++)
        {
            float x = rng.RandfRange(-_map.Half + 20, _map.Half - 20), z = rng.RandfRange(-_map.Half + 20, _map.Half - 20);
            var q = PhysicsRayQueryParameters3D.Create(new Vector3(x, 200, z), new Vector3(x, -50, z), 1);
            var hit = space.IntersectRay(q);
            if (hit.Count == 0) continue;
            if (hit["collider"].As<Node>() is not StaticBody3D sb || !sb.IsInGroup("ground")) continue;
            float d = ((Vector3)hit["position"]).Y - _map.Height(x, z);
            worst = Mathf.Max(worst, Mathf.Abs(d)); n++;
        }
        Log($"Collision du relief : {n} rayons sur le sol nu, écart max avec MapData.Height = {worst * 100:0.0} cm");
    }

    private void Teleport(Vector3 p, float yaw)
    {
        _moto.LinearVelocity = Vector3.Zero;
        _moto.AngularVelocity = Vector3.Zero;
        _moto.GlobalTransform = new Transform3D(new Basis(Vector3.Up, yaw), p);
        PhysicsServer3D.BodySetState(_moto.GetRid(), PhysicsServer3D.BodyState.Transform, _moto.GlobalTransform);
        PhysicsServer3D.BodySetState(_moto.GetRid(), PhysicsServer3D.BodyState.LinearVelocity, Vector3.Zero);
        PhysicsServer3D.BodySetState(_moto.GetRid(), PhysicsServer3D.BodyState.AngularVelocity, Vector3.Zero);
    }

    private void Log(string s)
    {
        GD.Print(s);
        _log.AppendLine(s);
    }

    private static Vector3 Flat(Vector3 v) => new(v.X, 0, v.Z);

    public override void _PhysicsProcess(double delta)
    {
        float dt = (float)delta;
        _t += dt;
        if (GetTree().Paused) GameManager.Instance.Hud.CloseDialog();

        switch (_phase)
        {
            case "settle":
                if (_t > 2.5f)
                {
                    var b = _moto.GlobalBasis;
                    Log($"Repos : hauteur={_moto.GlobalPosition.Y:0.000} m (départ {_settleY0:0.00}, sol {_map.Height(_moto.GlobalPosition.X, _moto.GlobalPosition.Z):0.00}), tangage={Mathf.RadToDeg(Mathf.Asin(-b.Z.Y)):0.0}°, roulis={Mathf.RadToDeg(Mathf.Asin(b.X.Y)):0.0}°, vitesse={_moto.LinearVelocity.Length():0.000} m/s");
                    _phase = "accel"; _t = 0;
                }
                return;
            case "accel":
                InputState.TouchThrottle = true;
                if (_t > 4f)
                {
                    InputState.TouchThrottle = false;
                    Log($"Accélération : {_moto.SpeedKmh:0.0} km/h après 4 s plein gaz");
                    _phase = "brake"; _t = 0;
                }
                return;
            case "brake":
                InputState.TouchBrake = true;
                if (_moto.SpeedKmh < 0.5f || _t > 6f)
                {
                    InputState.TouchBrake = false;
                    Log($"Freinage combiné : arrêt en {_t:0.00} s");
                    NextCase();
                }
                return;
            case "run":
            {
                var c = _cases[_case];
                InputState.TouchThrottle = _moto.SpeedKmh < c.targetKmh;
                InputState.TouchSteer = 0;
                if (_impacted && SinceImpact() < 0.6f) _minSpeedAfter = Mathf.Min(_minSpeedAfter, _moto.SpeedKmh);
                if ((_impacted && _t > 1.8f && SinceImpact() > 1.2f) || _t > 8f)
                {
                    InputState.TouchThrottle = false;
                    var p = _moto.PassengerNode;
                    Log($"  Résultat : choc max={_maxImpact:0.00}, vitesse {_speedBefore:0.0} → {_minSpeedAfter:0.0} km/h (0,6 s après le choc), secousse passager max={p.PeakJolt:0.0} m/s², confort={p.Comfort:0}, chute={(_fell ? "OUI" : "non")}");
                    NextCase();
                }
                return;
            }
            // ---------------- côte : montée plein gaz avec passager
            case "climb":
            {
                InputState.TouchThrottle = true;
                float dist = Flat(_moto.GlobalPosition).DistanceTo(Flat(_mark));
                _peak = Mathf.Max(_peak, _moto.SpeedKmh);
                if (dist > 38f || _t > 10f || _fell)
                {
                    InputState.TouchThrottle = false;
                    float climbed = _moto.GlobalPosition.Y - _mark.Y;
                    Log($"  Montée plein gaz (avec passager) : {dist:0.0} m parcourus en {_t:0.0} s, +{climbed:0.0} m de dénivelé, vitesse finale {_moto.SpeedKmh:0.0} km/h (max {_peak:0.0}), chute={(_fell ? "OUI" : "non")}");
                    StartDescent();
                }
                return;
            }
            case "descent":
            {
                InputState.TouchThrottle = false; InputState.TouchBrake = false;
                if (Mathf.PosMod(_t, 0.5f) < dt) { var bb = _moto.GlobalBasis; Log($"    t={_t:0.0} v={_moto.SpeedKmh:0.0} km/h pos={_moto.GlobalPosition} tangage={Mathf.RadToDeg(Mathf.Asin(-bb.Z.Y)):0.0}° sol={_map.Height(_moto.GlobalPosition.X, _moto.GlobalPosition.Z):0.00}"); }
                if (_t > 4f || Flat(_moto.GlobalPosition).DistanceTo(Flat(_mark)) > 36f)
                {
                    Log($"  Descente roue libre : {_moto.SpeedKmh:0.0} km/h après {_t:0.0} s ({Flat(_moto.GlobalPosition).DistanceTo(Flat(_mark)):0.0} m, -{_mark.Y - _moto.GlobalPosition.Y:0.0} m)");
                    _phase = "downbrake"; _t = 0; _peak = _moto.SpeedKmh;
                }
                return;
            }
            case "downbrake":
            {
                InputState.TouchBrake = true;
                if (_moto.SpeedKmh < 0.5f || _t > 6f)
                {
                    Log($"  Freinage en descente : {_peak:0.0} km/h → arrêt en {_t:0.00} s");
                    _phase = "hold"; _t = 0; _mark = _moto.GlobalPosition;
                }
                return;
            }
            case "hold":
            {
                InputState.TouchBrake = true;
                if (_t > 2f)
                {
                    Log($"  Maintien au frein dans la pente (2 s) : glissement {Flat(_moto.GlobalPosition).DistanceTo(Flat(_mark)) * 100:0} cm");
                    InputState.TouchBrake = false;
                    _phase = "release"; _t = 0; _mark = _moto.GlobalPosition;
                }
                return;
            }
            case "release":
            {
                if (_t > 3f)
                {
                    Log($"  Sans frein ni gaz (3 s) : la moto roule de {Flat(_moto.GlobalPosition).DistanceTo(Flat(_mark)):0.00} m, vitesse {_moto.SpeedKmh:0.0} km/h, chute={(_fell ? "OUI" : "non")}");
                    Finish();
                }
                return;
            }
        }
    }

    private float _impactTime = -1;
    private float SinceImpact()
    {
        if (_impacted && _impactTime < 0) _impactTime = _t;
        return _impacted ? _t - _impactTime : 0f;
    }

    private void NextCase()
    {
        _case++;
        if (_case >= _cases.Count) { StartClimb(); return; }
        var c = _cases[_case];
        _moto.CancelFall();
        Teleport(c.start, c.yaw);
        Vector3 v0 = new Basis(Vector3.Up, c.yaw).Z * (c.targetKmh / 3.6f);
        _moto.LinearVelocity = v0;
        PhysicsServer3D.BodySetState(_moto.GetRid(), PhysicsServer3D.BodyState.LinearVelocity, v0);
        _moto.SetPassenger(true);
        _moto.PassengerNode.BeginRide();
        _impacted = false; _fell = false; _maxImpact = 0; _speedBefore = 0; _minSpeedAfter = 999; _impactTime = -1; _t = 0;
        _phase = "run";
        Log($"--- {c.name} (départ {c.start.X:0.0},{c.start.Z:0.0})");
    }

    private void StartClimb()
    {
        Log($"--- Côte {_hill.grade * 100:0.0} % : {_hill.name}");
        _moto.CancelFall();
        _fell = false;
        _moto.SetPassenger(true);
        _moto.PassengerNode.BeginRide();
        Teleport(_hill.bottom + Vector3.Up * 0.3f, _hill.yawUp);
        _mark = _hill.bottom;
        _peak = 0; _t = 0;
        _phase = "climb";
    }

    private void StartDescent()
    {
        _moto.CancelFall();
        _fell = false;
        Vector3 down = _hill.bottom - _hill.top; down.Y = 0; down = down.Normalized();
        Vector3 start = _hill.top + down * 4f;
        start.Y = _map.Height(start.X, start.Z) + 0.35f;
        Teleport(start, _hill.yawUp + Mathf.Pi);
        _mark = start;
        _t = 0;
        _phase = "descent";
    }

    private void Finish()
    {
        _phase = "done";
        InputState.TouchThrottle = InputState.TouchBrake = false;
        Log("=== Fin AutoTest ===");
        using var f = FileAccess.Open("user://autotest.txt", FileAccess.ModeFlags.Write);
        f?.StoreString(_log.ToString());
        GetTree().Quit();
    }
}
