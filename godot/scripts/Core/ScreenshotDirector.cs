using System;
using System.Linq;
using System.Threading.Tasks;
using Godot;
using BananaLand.Characters;
using BananaLand.Vehicle;
using BananaLand.World;
using static BananaLand.Core.CityLayout;

namespace BananaLand.Core;

/// <summary>
/// Mode captures d'écran : `godot --path . -- --screenshots [--shots-dir=/chemin]`.
/// Pilote la moto automatiquement (avec passagère) et enregistre des PNG du rendu réel
/// (il faut un affichage : écran, ou Xvfb + `--rendering-driver opengl3`).
/// N'est jamais actif en jeu normal.
/// </summary>
public partial class ScreenshotDirector : Node
{
    private MotoController _moto;
    private GameManager _gm;
    private CameraRig _rig;
    private string _dir = "user://screenshots";
    private float _throttleTargetKmh = -1f;   // régulateur de vitesse (-1 = off)
    private float _steer;
    private bool _closeDialogs = true;

    public override void _Ready()
    {
        ProcessMode = ProcessModeEnum.Always;
        _gm = GameManager.Instance;
        _moto = _gm.Moto;
        _rig = GetViewport().GetCamera3D() as CameraRig;
        var args = OS.GetCmdlineUserArgs();
        if (args.Contains("--character-metrics"))
        {
            _ = Run(MeasureCharacters);
            return;
        }
        foreach (var a in args)
            if (a.StartsWith("--shots-dir=")) _dir = a.Substring("--shots-dir=".Length);
        _dir = ProjectSettings.GlobalizePath(_dir);
        Error directoryError = DirAccess.MakeDirRecursiveAbsolute(_dir);
        if (directoryError != Error.Ok)
        {
            GD.PushError($"[screenshots] {_dir} ({directoryError})");
            GetTree().Quit(1);
            return;
        }
        // Rendu logiciel lent : laisser la physique rattraper le temps réel entre deux images.
        Engine.MaxPhysicsStepsPerFrame = 64;
        _ = Run(Capture);
    }

    public override void _PhysicsProcess(double delta)
    {
        if (_closeDialogs && _gm.Hud.DialogOpen) _gm.Hud.CloseDialog();
        InputState.TouchSteer = _steer;
        InputState.TouchThrottle = _throttleTargetKmh > 0f && _moto.SpeedKmh < _throttleTargetKmh;
    }

    // ------------------------------------------------------------------ outils
    private async Task Physics(float seconds)
    {
        int n = Mathf.Max(1, Mathf.RoundToInt(seconds * Engine.PhysicsTicksPerSecond));
        for (int i = 0; i < n; i++) await ToSignal(GetTree(), SceneTree.SignalName.PhysicsFrame);
    }

    private async Task Frames(int n)
    {
        for (int i = 0; i < n; i++) await ToSignal(RenderingServer.Singleton, RenderingServer.SignalName.FramePostDraw);
    }

    private async Task Shot(string name)
    {
        // Après un lot de pas physiques, laisser le HUD et les os finir une frame de jeu.
        if (!GetTree().Paused) await Frames(1);
        // image figée : on suspend la simulation le temps du rendu (sinon, à 1 image/s en rendu
        // logiciel, la physique avance de plusieurs dixièmes de seconde avant la capture)
        bool wasPaused = GetTree().Paused;
        GetTree().Paused = true;
        await Frames(2);
        using var img = GetViewport().GetTexture().GetImage();
        GetTree().Paused = wasPaused;
        string path = $"{_dir}/{name}.png";
        var err = img.SavePng(path);
        if (err != Error.Ok) throw new InvalidOperationException($"Écriture de {path} impossible ({err})");
        GD.Print($"[screenshots] fps={Engine.GetFramesPerSecond()} t={Time.GetTicksMsec()/1000f:0.0}s");
        GD.Print($"[screenshots] {path} ({img.GetWidth()}x{img.GetHeight()}) {err} | vitesse={_moto.SpeedKmh:0.0} km/h lean={Mathf.RadToDeg(_moto.Lean):0.0}° pos={_moto.GlobalPosition} rotMoto={_moto.GlobalRotationDegrees} cam={GetViewport().GetCamera3D()?.Name} camPos={GetViewport().GetCamera3D()?.GlobalPosition} camRot={GetViewport().GetCamera3D()?.GlobalRotationDegrees}");
    }

    private void Teleport(Vector3 p, float yaw, float kmh)
    {
        _moto.CancelFall();
        var xf = new Transform3D(new Basis(Vector3.Up, yaw), p);
        _moto.GlobalTransform = xf;
        Vector3 v = xf.Basis.Z * (kmh / 3.6f);
        _moto.LinearVelocity = v;
        _moto.AngularVelocity = Vector3.Zero;
        PhysicsServer3D.BodySetState(_moto.GetRid(), PhysicsServer3D.BodyState.Transform, xf);
        PhysicsServer3D.BodySetState(_moto.GetRid(), PhysicsServer3D.BodyState.LinearVelocity, v);
        PhysicsServer3D.BodySetState(_moto.GetRid(), PhysicsServer3D.BodyState.AngularVelocity, Vector3.Zero);
    }

    private void UseGameCamera()
    {
        _rig.Current = true;
        _rig.SnapToTarget();
    }

    private Camera3D TempCamera(Vector3 localOffset, Vector3 localLookAt, float fov = 40f)
    {
        Transform3D xf = _moto.GlobalTransform;
        return WorldCamera(xf * localOffset, xf * localLookAt, fov);
    }

    private Camera3D WorldCamera(Vector3 position, Vector3 lookAt, float fov)
    {
        var cam = new Camera3D { Fov = fov, Far = 400f };
        GetTree().CurrentScene.AddChild(cam);
        cam.GlobalPosition = position;
        cam.LookAt(lookAt, Vector3.Up);
        cam.Current = true;
        return cam;
    }

    private void StartRide()
    {
        _gm.Ride = new GameManager.RideInfo { Destination = "Marché Mvog-Mbi", Price = 300, FirstOffer = 250 };
        _moto.SetPassenger(true, modelIndex: 2);
        _moto.PassengerNode?.BeginRide();
        _moto.Fuel = 80f;
    }

    private async Task FirstFare()
    {
        var client = _gm.Clients.First(c => c.FirstFare);
        client.LookTarget = null;
        await Physics(0.75f);
        UseGameCamera();
        _gm.BeginOnboarding();
        await Physics(0.1f);
        await Shot("00a_initiation_commandes");

        Vector3 focus = client.GlobalPosition;
        var camera = WorldCamera(focus + new Vector3(-3.5f, 1.41f, -2.9f), focus + Vector3.Up * 1.17f, 39f);
        client.LookTarget = _moto;
        _gm.Hud.Hide();
        await Physics(0.66f);
        await Shot("00b_cliente_salue_et_parle");
        camera.QueueFree();
        _gm.Hud.Show();
        UseGameCamera();

        _closeDialogs = false;
        _throttleTargetKmh = 12f;
        for (int i = 0; i < 900 && _moto.GlobalPosition.X < focus.X - 2.9f; i++) await Physics(1f / 120f);
        _throttleTargetKmh = -1f;
        InputState.TouchBrake = true;
        for (int i = 0; i < 240 && !_gm.Hud.DialogOpen; i++) await Physics(1f / 120f);
        InputState.TouchBrake = false;
        if (!_gm.Hud.DialogOpen) throw new InvalidOperationException("La première cliente ne propose pas de course.");
        await Shot("00c_marchandage");
        var accept = _gm.Hud.FindChildren("*", "Button", owned: false).OfType<Button>().Single(b => b.Text == "Accepter");
        Vector2 buttonCenter = accept.GetGlobalRect().GetCenter();
        using (var down = new InputEventScreenTouch { Position = buttonCenter, Index = 0, Pressed = true })
        using (var up = new InputEventScreenTouch { Position = buttonCenter, Index = 0, Pressed = false })
        {
            GetViewport().PushInput(down, true);
            GetViewport().PushInput(up, true);
        }
        if (_gm.Ride?.Destination != "Carrefour") throw new InvalidOperationException("La première course ne démarre pas.");
        await Physics(0.28f);
        await Shot("00d_initiation_premiere_course");

        int moneyBefore = _gm.Money;
        _throttleTargetKmh = 12f;
        var arrival = _gm.CurrentTarget().Value.pos;
        for (int i = 0; i < 1200 && _moto.GlobalPosition.X < arrival.X - 0.65f; i++) await Physics(1f / 120f);
        _throttleTargetKmh = -1f;
        InputState.TouchBrake = true;
        for (int i = 0; i < 240 && _gm.Ride != null; i++) await Physics(1f / 120f);
        InputState.TouchBrake = false;
        if (_gm.Ride != null || _gm.Money <= moneyBefore) throw new InvalidOperationException("La première course n'est pas payée.");
        await Physics(0.24f);
        await Shot("00e_arrivee_recu_et_pourboire");
        _closeDialogs = true;
        await Physics(6.2f);
    }

    private async Task MeasureCharacters()
    {
        var viewport = GetViewport();
        const uint characterLayer = 1u << 19;
        var camera = new Camera3D { Fov = 62f, CullMask = characterLayer };
        AddChild(camera);
        camera.Current = true;
        foreach (int index in Enumerable.Range(0, CharacterModels.Count))
        {
            var model = CharacterModels.Instantiate(index);
            AddChild(model);
            foreach (var mesh in model.FindChildren("*", "MeshInstance3D", owned: false).OfType<MeshInstance3D>())
                mesh.Layers = characterLayer;
            var rig = new HumanoidRig(model);
            rig.Play(HumanoidRig.Idle, phase: 0f);
            rig.GroundShoes(index);
            model.Position += Vector3.Up * 50f;
            var detail = new CharacterModels.StreetDetail(model);
            foreach (var (distance, optimize) in new[] { (5f, true), (22f, false), (22f, true), (52f, false), (52f, true) })
            {
                camera.Position = model.Position + new Vector3(0f, 0.9f, distance);
                if (optimize) detail.Update(0.1);
                else
                {
                    model.Show();
                    foreach (var mesh in model.FindChildren("*", "MeshInstance3D", owned: false).OfType<MeshInstance3D>())
                        mesh.Show();
                }
                await Frames(3);
                GD.Print($"[persos] {index} | {distance} m, détail en rue={optimize} | triangles={viewport.GetRenderInfo(Viewport.RenderInfoType.Visible, Viewport.RenderInfo.PrimitivesInFrame)} appels={viewport.GetRenderInfo(Viewport.RenderInfoType.Visible, Viewport.RenderInfo.DrawCallsInFrame)}");
            }
            await ToSignal(GetTree(), SceneTree.SignalName.ProcessFrame);
            model.QueueFree();
        }
        camera.QueueFree();
        await Frames(3);
    }

    // ------------------------------------------------------------------ scénario
    private async Task Run(Func<Task> scenario)
    {
        try
        {
            await scenario();
        }
        catch (Exception e)
        {
            GD.PushError("[screenshots] " + e);
            GetTree().CallDeferred(SceneTree.MethodName.Quit, 1);
            return;
        }
        GD.Print("[screenshots] terminé");
        foreach (var player in GetTree().CurrentScene.FindChildren("*", "AudioStreamPlayer", owned: false).OfType<AudioStreamPlayer>())
            player.Stop();
        foreach (var player in GetTree().CurrentScene.FindChildren("*", "AudioStreamPlayer3D", owned: false).OfType<AudioStreamPlayer3D>())
            player.Stop();
        GetTree().CreateTimer(0.25).Timeout += () => GetTree().Quit();
    }

    private async Task Capture()
    {
        await FirstFare();
        StartRide();
        var start = new Vector3(C * 1.5f, 0.35f, 2 * C + LaneOffset);

        // 1) Départ : caméra de jeu + HUD
        Teleport(start, Mathf.Pi / 2, 0f);
        await Physics(1.2f);
        UseGameCamera();
        await Physics(0.3f);
        await Shot("01_depart_hud");

        // 2) Virage incliné : longue rue est-ouest (z = 3C), départ côté ouest
        Teleport(new Vector3(10f, 0.35f, 3 * C + LaneOffset), Mathf.Pi / 2, 30f);
        UseGameCamera();
        _throttleTargetKmh = 30f;
        await Physics(1.0f);
        _rig.SnapToTarget();
        _steer = -0.55f; // vers la gauche (voie opposée) : plus de place avant le trottoir
        for (int i = 0; i < 120 && Mathf.Abs(_moto.Lean) < 0.32f; i++) await Physics(1f / 120f);
        await Physics(0.08f);
        await Shot("02_virage_incline");
        _steer = 0f; _throttleTargetKmh = -1f;

        // 3) Gros plan latéral, moto arrêtée sur une rue calme
        _gm.Hour = 10f;
        Teleport(start, Mathf.Pi / 2, 0f);
        await Physics(1.5f);
        _gm.Hud.Visible = false;
        // côté gauche du pilote (+X local), à hauteur de selle
        var cam = TempCamera(new Vector3(4.45f, 1.17f, -0.15f), new Vector3(0, 1.07f, -0.15f), 35f);
        await Physics(0.2f);
        await Shot("03_gros_plan_lateral");
        // angle 3/4 avant (contrôle des mains et des jambes)
        cam.QueueFree();
        cam = TempCamera(new Vector3(-2.55f, 1.45f, 3.2f), new Vector3(0, 1.06f, -0.22f), 37f);
        await Physics(0.1f);
        await Shot("03b_trois_quarts_avant");
        cam.QueueFree();
        cam = TempCamera(new Vector3(-2.3f, 1.52f, -3.45f), new Vector3(0, 1.12f, -0.4f), 40f);
        await Physics(0.1f);
        await Shot("03c_trois_quarts_arriere");
        cam.QueueFree();

        _moto.RiderNode.SetModel(3);
        _moto.SetPassenger(true, modelIndex: 4);
        cam = TempCamera(new Vector3(4.2f, 1.58f, 1.3f), new Vector3(0, 1.04f, -0.18f), 36f);
        await Physics(0.20f);
        await Shot("03d_m2_pilote_et_passagere_afro");
        GD.Print($"[guidon] m2 droit : écart max {_moto.RiderNode.GripGap() * 100f:0.0} cm");
        _steer = 0.9f;
        await Physics(0.42f);
        await Shot("03g_m2_guidon_braque");
        GD.Print($"[guidon] m2 braqué : écart max {_moto.RiderNode.GripGap() * 100f:0.0} cm");
        _steer = 0f;
        cam.QueueFree();
        _moto.RiderNode.SetModel(4);
        _moto.SetPassenger(true, modelIndex: 3);
        cam = TempCamera(new Vector3(4.4f, 1.26f, 0.15f), new Vector3(0, 1.0f, -0.18f), 36f);
        await Physics(0.2f);
        await Shot("03e_pilote_afro_et_passager_m2");
        cam.QueueFree();
        _gm.Hud.Visible = true;
        _moto.SetPassenger(true, modelIndex: 2);
        UseGameCamera();
        await Physics(0.14f);
        await Shot("03f_vue_jeu_afro_et_foulard");
        _moto.RiderNode.SetModel(1);

        // 4) Montée sur trottoir (bordure est de la route x = C), 14 km/h
        bool impacted = false;
        void OnImpact(float s, bool front) { if (front && s > 1.5f && _moto.GlobalPosition.X > C + RoadHalf - 2f) impacted = true; }
        _moto.Impact += OnImpact;
        Teleport(new Vector3(C - 3f, 0.35f, 2 * C + C * 0.5f), Mathf.Pi / 2, 0f);
        await Physics(0.6f);
        Teleport(_moto.GlobalPosition, Mathf.Pi / 2, 14f);
        impacted = false;
        UseGameCamera();
        _throttleTargetKmh = 14f;
        for (int i = 0; i < 400 && !impacted; i++) await Physics(1f / 120f);
        _throttleTargetKmh = -1f;
        await Physics(0.04f);
        // caméra latérale temporaire (même instant), la caméra de jeu reste pour la 04
        await Shot("04_montee_trottoir");
        cam = TempCamera(new Vector3(-4.05f, 1.14f, 0.3f), new Vector3(0, 1.03f, 0.4f), 40f);
        await Frames(1);
        await Shot("04b_montee_trottoir_cote");
        cam.QueueFree();
        _moto.Impact -= OnImpact;
        GD.Print($"[screenshots] choc trottoir détecté : {impacted}");

        // 5) Dos-d'âne à 40 km/h avec bulle du passager
        string reaction = null;
        void OnReact(string t, float l) { reaction ??= t; }
        _moto.PassengerNode.Reaction += OnReact;
        StartRide();
        var b = _gm.City.SpeedBumps.FirstOrDefault();
        bool alongX = Mathf.Abs(Mathf.PosMod(b.Z + 1f, C) - 1f) < 0.01f;
        Vector3 bs = alongX ? new Vector3(b.X - 16f, 0.35f, b.Z + LaneOffset) : new Vector3(b.X - LaneOffset, 0.35f, b.Z - 16f);
        float yaw = alongX ? Mathf.Pi / 2 : 0f;
        Teleport(bs, yaw, 40f);
        UseGameCamera();
        _throttleTargetKmh = 40f;
        for (int i = 0; i < 360 && reaction == null; i++) await Physics(1f / 120f);
        _throttleTargetKmh = -1f;
        await Physics(0.25f);
        await Shot("05_dos_dane_bulle");
        _moto.PassengerNode.Reaction -= OnReact;
        GD.Print($"[screenshots] réaction passager : {reaction ?? "AUCUNE"}");
        InputState.TouchBrake = true; await Physics(1.0f); InputState.TouchBrake = false;

        // 6) Rue avec piétons et taxi : derrière le taxi qui a le plus de piétons devant lui
        var taxis = GetTree().GetNodesInGroup("vehicle").OfType<TaxiAI>().ToList();
        var peds = _gm.City.GetChildren().OfType<Pedestrian>().ToList();
        TaxiAI best = null; int bestN = -1;
        foreach (var t in taxis)
        {
            Vector3 d = t.Velocity.LengthSquared() > 0.1f ? t.Velocity.Normalized() : t.GlobalBasis.Z;
            int n = peds.Count(p => { Vector3 rel = p.GlobalPosition - t.GlobalPosition; return rel.Dot(d) > -5f && rel.Length() < 40f; });
            if (n > bestN) { bestN = n; best = t; }
        }
        if (best != null)
        {
            Vector3 d = best.Velocity.LengthSquared() > 0.1f ? best.Velocity.Normalized() : best.GlobalBasis.Z; d.Y = 0; d = d.Normalized();
            Vector3 p = best.GlobalPosition - d * 11f; p.Y = 0.35f;
            float kmh = best.Velocity.Length() * 3.6f;
            Teleport(p, Mathf.Atan2(d.X, d.Z), kmh);
            UseGameCamera();
            _throttleTargetKmh = Mathf.Max(5f, kmh);
            await Physics(0.25f);
            _rig.SnapToTarget();
            await Physics(0.1f);
            await Shot("06_rue_pietons_taxi");
            _throttleTargetKmh = -1f;
            GD.Print($"[screenshots] taxi {best.Name} à {kmh:0} km/h, piétons proches : {bestN}");
        }

        // 7) Grande carte (la minicarte est visible sur toutes les autres captures)
        _gm.Hud.SetBigMap(true);
        await Physics(0.1f);
        await Shot("07_carte");
        _gm.Hud.SetBigMap(false);

        // Personnages vus de près en lumière de rue, sans le HUD.
        _gm.Hud.Visible = false;
        var gps = GetTree().CurrentScene.GetNodeOrNull<GpsArrow>("Gps");
        gps?.SetProcess(false);
        gps?.Hide();
        var group = peds.Where(p => p.SidewalkGroup == 0).ToArray();
        if (group.Length > 0)
        {
            Vector3 center = group.Aggregate(Vector3.Zero, (sum, p) => sum + p.GlobalPosition) / group.Length;
            cam = WorldCamera(center + new Vector3(-0.92f, 1.16f, 3.9f), center + Vector3.Up * 0.77f, 32f);
            await Physics(0.3f);
            await Shot("08_gros_plan_groupe_pietons");
            cam.QueueFree();
        }

        var walker = peds.FirstOrDefault(p => p.SidewalkGroup < 0 && p.Velocity.LengthSquared() > 0.8f);
        if (walker != null)
        {
            Vector3 focus = walker.GlobalPosition + walker.GlobalBasis.Z * 0.18f;
            cam = WorldCamera(focus + walker.GlobalBasis * new Vector3(1.5f, 1.23f, 3.05f),
                focus + Vector3.Up * 1.02f, 38f);
            await Physics(0.14f);
            await Shot("09_pieton_en_marche");
            cam.QueueFree();
        }

        var client = _gm.Clients.FirstOrDefault();
        if (client != null)
        {
            Vector3 focus = client.GlobalPosition;
            Vector3 toRoad = new(Snap(focus.X) - focus.X, 0, Snap(focus.Z) - focus.Z);
            if (Mathf.Abs(toRoad.X) < Mathf.Abs(toRoad.Z)) toRoad.Z = 0;
            else toRoad.X = 0;
            toRoad = toRoad.Normalized();
            Vector3 cameraPosition = focus + toRoad * 3.7f + Vector3.Up * 1.36f;
            Teleport(focus + toRoad * 7f + Vector3.Up * 0.2f, 0f, 0f);
            cam = WorldCamera(cameraPosition, focus + Vector3.Up * 1.10f, 39f);
            await Physics(0.85f);
            await Shot("10_client_sur_le_trottoir");
            cam.QueueFree();
        }
    }
}
