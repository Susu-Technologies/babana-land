using System.Collections.Generic;
using System.Text;
using Godot;
using MotoYaounde.Vehicle;
using static MotoYaounde.Core.CityLayout;

namespace MotoYaounde.Core;

/// <summary>
/// Banc d'essai sans écran : `godot --headless -- --autotest`.
/// Pilote la moto (avec passager) contre une bordure de trottoir à différentes vitesses,
/// puis sur un dos-d'âne, et écrit les mesures (chocs, perte de vitesse, secousse passager,
/// confort, chute) dans la console et dans user://autotest.txt.
/// </summary>
public partial class AutoTest : Node
{
    private MotoController _moto;
    private readonly StringBuilder _log = new();
    private readonly List<(string name, Vector3 start, float yaw, float targetKmh)> _cases = new();
    private int _case = -1;
    private float _t;
    private float _maxImpact, _speedBefore, _minSpeedAfter;
    private bool _impacted, _fell;
    private string _phase = "settle";
    private float _settleY0;

    public override void _Ready()
    {
        ProcessMode = ProcessModeEnum.Always;
        _moto = GameManager.Instance.Moto;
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

        // Bordure est de la route verticale x = C (trottoir du bloc (1,2) à x = C + RoadHalf)
        Vector3 curbRun = new(C - 3f, 0.04f, 2 * C + C * 0.5f);
        float east = Mathf.Pi / 2;
        _cases.Add(("Trottoir 10 km/h", curbRun, east, 10f));
        _cases.Add(("Trottoir 20 km/h", curbRun, east, 20f));
        _cases.Add(("Trottoir 32 km/h", curbRun, east, 32f));
        _cases.Add(("Trottoir 45 km/h", curbRun, east, 45f));
        var city = GameManager.Instance.City;
        if (city.SpeedBumps.Count > 0)
        {
            Vector3 b = city.SpeedBumps[0];
            bool alongX = Mathf.IsZeroApprox(Mathf.PosMod(b.Z, C)) || Mathf.Abs(Mathf.PosMod(b.Z + 1, C) - 1) < 0.01f;
            Vector3 start = alongX ? new Vector3(b.X - 14f, 0.04f, b.Z + LaneOffset) : new Vector3(b.X - LaneOffset, 0.04f, b.Z - 14f);
            float yaw = alongX ? Mathf.Pi / 2 : 0f;
            _cases.Add(("Dos-d'âne 15 km/h", start, yaw, 15f));
            _cases.Add(("Dos-d'âne 40 km/h", start, yaw, 40f));
        }
        Log("=== AutoTest Moto Yaoundé ===");
        Teleport(new Vector3(78, 0.4f, 104 + LaneOffset), Mathf.Pi / 2);
        _settleY0 = _moto.GlobalPosition.Y;
    }

    private void Teleport(Vector3 p, float yaw)
    {
        _moto.LinearVelocity = Vector3.Zero;
        _moto.AngularVelocity = Vector3.Zero;
        _moto.GlobalTransform = new Transform3D(new Basis(Vector3.Up, yaw), p);
        PhysicsServer3D.BodySetState(_moto.GetRid(), PhysicsServer3D.BodyState.Transform, _moto.GlobalTransform);
    }

    private void Log(string s)
    {
        GD.Print(s);
        _log.AppendLine(s);
    }

    public override void _PhysicsProcess(double delta)
    {
        float dt = (float)delta;
        _t += dt;
        if (GetTree().Paused) GameManager.Instance.Hud.CloseDialog();

        if (_phase == "settle")
        {
            if (_t > 2.5f)
            {
                var b = _moto.GlobalBasis;
                Log($"Repos : hauteur={_moto.GlobalPosition.Y:0.000} m (départ {_settleY0:0.00}), tangage={Mathf.RadToDeg(Mathf.Asin(-b.Z.Y)):0.0}°, roulis={Mathf.RadToDeg(Mathf.Asin(b.X.Y)):0.0}°, vitesse={_moto.LinearVelocity.Length():0.000} m/s");
                // accélération libre sur 3 s
                _phase = "accel"; _t = 0;
            }
            return;
        }
        if (_phase == "accel")
        {
            InputState.TouchThrottle = true;
            if (_t > 4f)
            {
                InputState.TouchThrottle = false;
                Log($"Accélération : {_moto.SpeedKmh:0.0} km/h après 4 s plein gaz");
                _phase = "brake"; _t = 0;
            }
            return;
        }
        if (_phase == "brake")
        {
            InputState.TouchBrake = true;
            if (_moto.SpeedKmh < 0.5f || _t > 6f)
            {
                InputState.TouchBrake = false;
                Log($"Freinage combiné : arrêt en {_t:0.00} s, confort passager (absent)");
                NextCase();
            }
            return;
        }
        if (_phase == "run")
        {
            var c = _cases[_case];
            bool atSpeed = _moto.SpeedKmh >= c.targetKmh;
            InputState.TouchThrottle = !atSpeed;
            InputState.TouchSteer = 0;
            if (_impacted && _tSinceImpact() < 0.6f) _minSpeedAfter = Mathf.Min(_minSpeedAfter, _moto.SpeedKmh);
            if ((_impacted && _t > 1.8f && _tSinceImpact() > 1.2f) || _t > 8f)
            {
                InputState.TouchThrottle = false;
                var p = _moto.PassengerNode;
                Log($"  Résultat : choc max={_maxImpact:0.00}, vitesse {_speedBefore:0.0} → {_minSpeedAfter:0.0} km/h (0,6 s après le choc), secousse passager max={p.PeakJolt:0.0} m/s², confort={p.Comfort:0}, chute={(_fell ? "OUI" : "non")}");
                NextCase();
            }
        }
    }

    private float _impactTime = -1;
    private float _tSinceImpact()
    {
        if (_impacted && _impactTime < 0) _impactTime = _t;
        return _impacted ? _t - _impactTime : 0f;
    }

    private void NextCase()
    {
        _case++;
        if (_case >= _cases.Count)
        {
            Log("=== Fin AutoTest ===");
            using var f = FileAccess.Open("user://autotest.txt", FileAccess.ModeFlags.Write);
            f?.StoreString(_log.ToString());
            GetTree().Quit();
            return;
        }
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
}
