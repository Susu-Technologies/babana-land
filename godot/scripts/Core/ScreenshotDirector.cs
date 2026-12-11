using System;
using System.Linq;
using System.Threading.Tasks;
using Godot;
using BananaLand.Characters;
using BananaLand.Vehicle;
using BananaLand.World;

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

    public override void _Ready()
    {
        ProcessMode = ProcessModeEnum.Always;
        _gm = GameManager.Instance;
        _moto = _gm.Moto;
        _rig = GetViewport().GetCamera3D() as CameraRig;
        foreach (var a in OS.GetCmdlineUserArgs())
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
        _ = Run();
    }

    public override void _PhysicsProcess(double delta)
    {
        if (_gm.Hud.DialogOpen) _gm.Hud.CloseDialog();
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
        bool headless = DisplayServer.GetName() == "headless";
        for (int i = 0; i < n; i++)
            if (headless) await ToSignal(GetTree(), SceneTree.SignalName.ProcessFrame);
            else await ToSignal(RenderingServer.Singleton, RenderingServer.SignalName.FramePostDraw);
    }

    private async Task Shot(string name)
    {
        if (DisplayServer.GetName() == "headless")
        {
            GD.Print($"[shot] {name} moto={_moto.GlobalPosition} v={_moto.LinearVelocity.Length():0.00} parked={InputState.Parked} fallen={_moto.IsFallen} passager={_moto.HasPassenger}");
            foreach (Node n in _gm.City.GetChildren())
                if (n is ClientNpc c) GD.Print($"    {c.Name} pos={c.GlobalPosition} swing={c.LegSwing:0.00} main={c.HandOnSeat:0.00} dist moto={c.GlobalPosition.DistanceTo(_moto.GlobalPosition):0.00}");
            return;
        }
        // image figée : on suspend la simulation le temps du rendu (sinon, à 1 image/s en rendu
        // logiciel, la physique avance de plusieurs dixièmes de seconde avant la capture)
        bool wasPaused = GetTree().Paused;
        GetTree().Paused = true;
        await Frames(2);
        var img = GetViewport().GetTexture().GetImage();
        GetTree().Paused = wasPaused;
        string path = $"{_dir}/{name}.png";
        var err = img.SavePng(path);
        if (err != Error.Ok) throw new InvalidOperationException($"Écriture de {path} impossible ({err})");
        GD.Print($"[screenshots] fps={Engine.GetFramesPerSecond()} t={Time.GetTicksMsec()/1000f:0.0}s triangles={RenderingServer.GetRenderingInfo(RenderingServer.RenderingInfo.TotalPrimitivesInFrame)} drawcalls={RenderingServer.GetRenderingInfo(RenderingServer.RenderingInfo.TotalDrawCallsInFrame)} objets={RenderingServer.GetRenderingInfo(RenderingServer.RenderingInfo.TotalObjectsInFrame)}");
        GD.Print($"[screenshots] {path} ({img.GetWidth()}x{img.GetHeight()}) {err} | vitesse={_moto.SpeedKmh:0.0} km/h lean={Mathf.RadToDeg(_moto.Lean):0.0}° pos={_moto.GlobalPosition} rotMoto={_moto.GlobalRotationDegrees} cam={GetViewport().GetCamera3D()?.Name} camPos={GetViewport().GetCamera3D()?.GlobalPosition} camRot={GetViewport().GetCamera3D()?.GlobalRotationDegrees}");
    }

    private void Teleport(Vector3 p, float yaw, float kmh)
    {
        // jamais sous le relief (sinon la moto passe à travers la HeightMapShape3D)
        var map = _gm.City.Map;
        p.Y = Mathf.Max(p.Y, map.Height(p.X, p.Z) + 0.3f);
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

    /// <summary>Budget de rendu : triangles de la vue de jeu, total puis sans chaque catégorie (ombres comprises).</summary>
    private async Task TriangleReport()
    {
        GetTree().Paused = true;
        async Task<long> Count() { await Frames(3); return (long)RenderingServer.GetRenderingInfo(RenderingServer.RenderingInfo.TotalPrimitivesInFrame); }
        long total = await Count();
        var sun = GetTree().CurrentScene.GetNodeOrNull<DirectionalLight3D>("Sun");
        if (sun != null) { sun.ShadowEnabled = false; GD.Print($"[budget] total {total}, sans ombres {await Count()}"); sun.ShadowEnabled = true; }
        var groups = new System.Collections.Generic.Dictionary<string, System.Collections.Generic.List<Node3D>>();
        foreach (Node n in _gm.City.GetChildren())
        {
            string k = n switch
            {
                Pedestrian or ClientNpc => "personnages",
                TaxiAI => "voitures",
                MultiMeshInstance3D => "arbres+marquages",
                Label3D => "textes",
                MeshInstance3D mi when mi.Mesh is ArrayMesh am && am.GetSurfaceCount() == 2 && am.SurfaceGetMaterial(0) is ShaderMaterial => "bâtiments ou routes",
                MeshInstance3D => "terrain+autres maillages",
                _ => "autres",
            };
            if (n is Node3D n3) { if (!groups.TryGetValue(k, out var l)) groups[k] = l = new(); l.Add(n3); }
        }
        foreach (var (k, l) in groups)
        {
            foreach (var n in l) n.Visible = false;
            GD.Print($"[budget] {k} : {total - await Count()} triangles ({l.Count} nœuds)");
            foreach (var n in l) n.Visible = true;
        }
        _moto.Visible = false;
        GD.Print($"[budget] moto + pilote + passager : {total - await Count()}");
        _moto.Visible = true;
        GetTree().Paused = false;
    }

    // ------------------------------------------------------------------ scénario
    private async Task Run()
    {
        if (OS.GetCmdlineUserArgs().Contains("--fx")) { await RunFx(); return; }
        if (OS.GetCmdlineUserArgs().Contains("--world")) { await RunWorld(); return; }
        try
        {
            await Physics(1.0f);
            StartRide();
            var city = _gm.City;
            var map = city.Map;
            Transform3D startXf = city.StartTransform;
            float startYaw = Mathf.Atan2(startXf.Basis.Z.X, startXf.Basis.Z.Z);

            // 1) Départ : caméra de jeu + HUD, sur la vraie rue du marché
            Teleport(startXf.Origin, startYaw, 0f);
            await Physics(1.2f);
            UseGameCamera();
            await Physics(0.3f);
            await Shot("01_depart_hud");
            await TriangleReport();

            // 2) Rue en pente : la côte la plus raide du quartier, en descente à 22 km/h
            var hill = TestSpots.Hill(city, 40f, pavedOnly: true);
            GD.Print($"[screenshots] côte : {hill.name} {hill.grade * 100:0.0} %");
            Vector3 down = (hill.bottom - hill.top); down.Y = 0; down = down.Normalized();
            Vector3 hs = hill.top + down * 3f; hs.Y = map.Height(hs.X, hs.Z) + 0.35f;
            Teleport(hs, Mathf.Atan2(down.X, down.Z), 18f);
            UseGameCamera();
            _throttleTargetKmh = 22f;
            await Physics(1.4f);
            _rig.SnapToTarget();
            await Physics(0.5f);
            await Shot("02_rue_en_pente");
            // même instant, vue haute derrière la moto : la rue plonge devant elle
            Vector3 mp = _moto.GlobalPosition;
            var cam = WorldCamera(mp - down * 12f + Vector3.Up * 6.5f, mp + down * 30f + Vector3.Down * 4f, 55f);
            await Frames(1);
            await Shot("02b_rue_en_pente_haut");
            cam.QueueFree();
            _throttleTargetKmh = -1f;
            InputState.TouchBrake = true; await Physics(1.5f); InputState.TouchBrake = false;

            // 3) Vue aérienne du quartier (sans HUD, brouillard allégé, tout visible)
            _gm.Hud.Visible = false;
            var env = GetTree().CurrentScene.GetNodeOrNull<WorldEnvironment>("WorldEnvironment")?.Environment;
            float fog = env?.FogDensity ?? 0f;
            if (env != null) env.FogDensity = 0.0007f;
            if (Atmosphere.Instance != null) Atmosphere.Instance.FogScale = 0.15f;
            city.SetOverview(true);
            float hc = map.Height(0, 0);
            cam = WorldCamera(new Vector3(-70f, hc + 700f, 170f), new Vector3(0f, hc, -10f), 48f);
            cam.Far = 3000f;
            await Physics(0.2f);
            await Shot("03_vue_aerienne");
            cam.QueueFree();
            // aérienne rapprochée du carrefour et du marché
            Vector3 mk = _gm.City.Landmarks.TryGetValue("Marché Mvog-Mbi", out var mkt) ? mkt : Vector3.Zero;
            cam = WorldCamera(mk + new Vector3(-90f, 110f, 130f), mk + new Vector3(10f, 0, -10f), 50f);
            cam.Far = 3000f;
            await Physics(0.1f);
            await Shot("03b_vue_aerienne_marche");
            cam.QueueFree();
            city.SetOverview(false);
            if (env != null) env.FogDensity = fog;
            if (Atmosphere.Instance != null) Atmosphere.Instance.FogScale = 1f;
            _gm.Hud.Visible = true;

            // 4) Montée sur trottoir (vraie bordure d'un axe principal), 14 km/h
            bool impacted = false;
            void OnImpact(float s, bool front) { if (front && s > 1.5f) impacted = true; }
            var curb = TestSpots.Curb(city);
            if (curb.ok)
            {
                _moto.Impact += OnImpact;
                Teleport(curb.start + Vector3.Up * 0.3f, curb.yaw, 0f);
                await Physics(0.6f);
                Teleport(_moto.GlobalPosition, curb.yaw, 14f);
                impacted = false;
                UseGameCamera();
                _throttleTargetKmh = 14f;
                for (int i = 0; i < 400 && !impacted; i++) await Physics(1f / 120f);
                _throttleTargetKmh = -1f;
                await Physics(0.04f);
                await Shot("04_montee_trottoir");
                cam = TempCamera(new Vector3(-3.2f, 0.7f, 0.3f), new Vector3(0, 0.45f, 0.4f), 45f);
                await Frames(1);
                await Shot("04b_montee_trottoir_cote");
                cam.QueueFree();
                _moto.Impact -= OnImpact;
                GD.Print($"[screenshots] choc trottoir détecté : {impacted}");
            }

            // 5) Dos-d'âne à 40 km/h avec bulle du passager
            string reaction = null;
            void OnReact(string t, float l) { reaction ??= t; }
            _moto.PassengerNode.Reaction += OnReact;
            StartRide();
            if (city.SpeedBumps.Count > 0)
            {
                Vector3 b = city.SpeedBumps[0], bd = city.SpeedBumpDirs[0];
                Vector3 bs = b - bd * 16f + new Vector3(-bd.Z, 0, bd.X) * 1.6f + Vector3.Up * 0.35f;
                Teleport(bs, Mathf.Atan2(bd.X, bd.Z), 40f);
                UseGameCamera();
                _throttleTargetKmh = 40f;
                for (int i = 0; i < 360 && reaction == null; i++) await Physics(1f / 120f);
                _throttleTargetKmh = -1f;
                await Physics(0.25f);
                await Shot("05_dos_dane_bulle");
            }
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
                Vector3 p = best.GlobalPosition - d * 11f; p.Y = map.Height(p.X, p.Z) + 0.4f;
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

            // 7) Grande carte (vraies routes OSM, noms de lieux, itinéraire A*) (la minicarte est visible sur toutes les autres captures)
            Teleport(startXf.Origin, startYaw, 0f);
            if (_gm.Ride != null && _gm.City.Landmarks.ContainsKey("Gare routière")) _gm.Ride.Destination = "Gare routière";
            await Physics(0.6f);
            _gm.Hud.SetBigMap(true);
            await Physics(0.6f);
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
                cam = WorldCamera(focus + walker.GlobalBasis * new Vector3(1.5f, 1.1f, 2.7f),
                    focus + Vector3.Up * 0.78f, 35f);
                await Physics(0.14f);
                await Shot("09_pieton_en_marche");
                cam.QueueFree();
            }

            var client = _gm.Clients.FirstOrDefault();
            if (client != null)
            {
                Vector3 focus = client.GlobalPosition;
                Vector3 toRoad = client.GlobalBasis.Z; toRoad.Y = 0;
                var spot = _gm.City.ClientSpots.OrderBy(sp => sp.pos.DistanceSquaredTo(focus)).FirstOrDefault();
                if (spot.toRoad.LengthSquared() > 0.1f) toRoad = spot.toRoad;
                toRoad = toRoad.Normalized();
                Vector3 cameraPosition = focus + toRoad * 3.7f + Vector3.Up * 1.36f;
                Vector3 bikeAt = focus + toRoad * 7f;
                bikeAt.Y = _gm.City.Map.Height(bikeAt.X, bikeAt.Z) + 0.35f;
                Teleport(bikeAt, 0f, 0f);
                cam = WorldCamera(cameraPosition, focus + Vector3.Up * 0.96f, 37f);
                await Physics(0.85f);
                await Shot("10_client_sur_le_trottoir");
                cam.QueueFree();
            }
        }
        catch (Exception e)
        {
            GD.PushError("[screenshots] " + e);
            GetTree().Quit(1);
            return;
        }
        GD.Print("[screenshots] terminé");
        GetTree().Quit();
    }

    // ------------------------------------------------------------------ effets : nuit, coupure, pluie, poussière
    private async Task RunFx()
    {
        try
        {
            await Physics(1.0f);
            StartRide();
            var atm = Atmosphere.Instance;
            var city = _gm.City;
            Transform3D startXf = city.StartTransform;
            float startYaw = Mathf.Atan2(startXf.Basis.Z.X, startXf.Basis.Z.Z);

            // 1) nuit, courant présent
            atm.ForceHour(20.4f); atm.ForcePower(true); atm.ForceRain(false, 0f);
            Teleport(startXf.Origin, startYaw, 0f);
            await Physics(1.0f);
            UseGameCamera();
            _throttleTargetKmh = 18f; await Physics(2.5f); _throttleTargetKmh = -1f;
            await Shot("11_nuit");
            GD.Print($"[fx] nuit={atm.Night:0.00} coupure={atm.Blackout:0.00}");
            // 2) coupure de courant, même endroit
            atm.ForcePower(false);
            await Physics(0.6f);
            await Shot("12_coupure");
            atm.ForcePower(true);

            // 3) pluie l'après-midi
            atm.ForceHour(15.5f); atm.ForceRain(true, 1f);
            Teleport(startXf.Origin, startYaw, 0f);
            await Physics(1.0f);
            UseGameCamera();
            _throttleTargetKmh = 18f; await Physics(2.5f); _throttleTargetKmh = -1f;
            await Shot("13_pluie");
            atm.ForceRain(false, 0f);

            // 4) poussière de latérite, route sèche, vue de côté
            atm.ForceHour(16.5f);
            var hill = TestSpots.Hill(city, 40f, pavedOnly: false);
            Teleport(hill.bottom, hill.yawUp, 22f);
            UseGameCamera();
            _throttleTargetKmh = 30f; await Physics(2.2f);
            var cam = TempCamera(new Vector3(3.2f, 1.4f, -2.5f), new Vector3(0f, 0.6f, -1.2f), 50f);
            await Physics(0.3f);
            await Shot("14_poussiere");
            cam.QueueFree();
            _throttleTargetKmh = -1f;

            // 5) vue aérienne du quartier la nuit
            atm.ForceHour(21f);
            atm.FogScale = 0.15f;
            city.SetOverview(true);
            _gm.Hud.Visible = false;
            Vector3 mk = city.Landmarks.TryGetValue("Marché Mvog-Mbi", out var mkt) ? mkt : Vector3.Zero;
            cam = WorldCamera(mk + new Vector3(-90f, 110f, 130f), mk + new Vector3(10f, 0, -10f), 50f);
            cam.Far = 3000f;
            await Physics(0.3f);
            {
                var e = GetTree().CurrentScene.GetNodeOrNull<WorldEnvironment>("WorldEnvironment")?.Environment;
                var sn = GetTree().CurrentScene.GetNodeOrNull<DirectionalLight3D>("Sun");
                GD.Print($"[fx] aérien nuit={atm.Night:0.00} fog={e?.FogDensity} fogcol={e?.FogLightColor} amb={e?.AmbientLightEnergy} sun={sn?.LightEnergy} rot={sn?.RotationDegrees} glow={e?.GlowEnabled} camenv={cam.Environment} worlds={GetViewport().World3D.Environment == e}");
            }
            await Shot("15_quartier_nuit");
            atm.ForcePower(false);
            await Physics(0.3f);
            await Shot("16_quartier_coupure");
            cam.QueueFree();
        }
        catch (Exception e)
        {
            GD.PushError("[screenshots] " + e);
            GetTree().Quit(1);
            return;
        }
        GD.Print("[screenshots] terminé");
        GetTree().Quit();
    }

    // ------------------------------------------------------------------ monde : objets, densité, montée / descente
    private async Task RunWorld()
    {
        Boarding.Trace = true;
        try
        {
            await Physics(1.0f);
            var atm = Atmosphere.Instance;
            atm?.ForceHour(16.8f); atm?.ForceRain(false, 0f); atm?.ForcePower(true);
            var city = _gm.City;
            Transform3D startXf = city.StartTransform;
            float startYaw = Mathf.Atan2(startXf.Basis.Z.X, startXf.Basis.Z.Z);
            _moto.Fuel = 80f;

            // 1) rue du marché, caméra de jeu : étals, parasols, piétons
            Teleport(startXf.Origin, startYaw, 0f);
            await Physics(1.0f);
            UseGameCamera();
            _throttleTargetKmh = 14f; await Physics(3.0f); _throttleTargetKmh = -1f;
            await Shot("17_rue_du_marche");
            InputState.TouchBrake = true; await Physics(1.5f); InputState.TouchBrake = false;

            // 2) montée d'un client : il approche de l'avant-gauche, contourne, pose la main, enjambe
            _moto.LinearVelocity = Vector3.Zero;
            await Physics(0.5f);
            Vector3 m0 = _moto.GlobalPosition;
            Vector3 left = _moto.GlobalBasis.X;   // gauche de la moto
            Vector3 from = m0 + left * 2.6f + _moto.GlobalBasis.Z * 1.5f;
            from.Y = city.Map.Height(from.X, from.Z);
            var client = new ClientNpc { ClientName = "Test", ModelIndex = 2, Name = "ClientTest" };
            city.AddChild(client);
            client.GlobalPosition = from;
            await Physics(0.2f);
            _gm.Ride = new GameManager.RideInfo { Destination = "Marché Mvog-Mbi", Price = 300, FirstOffer = 250, Boarding = true };
            bool seated = false;
            Engine.TimeScale = 0.08;   // ralenti : en rendu logiciel (~1 image/s) l'enjambée tiendrait en 2 images
            var mount = Boarding.Mount(this, client, _moto, () => { _moto.SetPassenger(true, 2); _moto.PassengerNode?.BeginRide(); seated = true; });
            var cam = WorldCamera(m0 + left * 3.4f + Vector3.Up * 1.6f + _moto.GlobalBasis.Z * 1.0f, m0 + Vector3.Up * 0.8f - _moto.GlobalBasis.Z * 0.4f, 55f);
            await Physics(0.9f);
            await Shot("18_client_contourne");
            GD.Print("[world] ralenti x0.08 pendant la montée / descente");
            for (int i = 0; i < 3000 && IsInstanceValid(client) && client.LegSwing < 0.05f; i++) await Frames(1);
            await Shot("18b_main_sur_la_selle");
            for (int i = 0; i < 3000 && IsInstanceValid(client) && client.LegSwing < 0.92f; i++) await Frames(1);
            await Shot("19_montee_enjambe");
            await mount;
            await Physics(0.4f);
            await Shot("20_passager_assis");
            GD.Print($"[world] assis={seated} passager={_moto.HasPassenger} dérive moto pendant la montée={_moto.GlobalPosition.DistanceTo(m0):0.00} m");

            // 3) descente côté trottoir : il se lève, enjambe, pose le pied, paie et s'éloigne
            Vector3 m1 = _moto.GlobalPosition;
            Vector3 target = m1 + left * 3f + _moto.GlobalBasis.Z * 6f;
            target.Y = city.Map.Height(target.X, target.Z);
            _gm.Ride = null;
            var dis = Boarding.Dismount(this, _moto, 2, target, w => SpeechBubble.Say(w, "Tiens ton ndo.", SpeechBubble.Neutral, 2.6f), -1f);
            ClientNpc walker = null;
            for (int i = 0; i < 3000; i++)
            {
                walker ??= city.GetNodeOrNull<ClientNpc>("PassagerDescendu");
                if (walker != null && walker.LegSwing > 0.92f) break;
                await Frames(1);
            }
            await Shot("21_descente");
            await Physics(Boarding.DismountSeconds * 0.5f);
            GD.Print($"[world] fin de descente : dérive={_moto.GlobalPosition.DistanceTo(m1):0.00} m parked={InputState.Parked}");
            await Physics(1.0f);
            await Shot("22_paye_et_repart");
            Engine.TimeScale = 1.0;
            GD.Print($"[world] dérive moto pendant la descente={_moto.GlobalPosition.DistanceTo(m1):0.00} m");
            cam.QueueFree();

            // 4) carrefour : benskins garés, call-box, poteaux et câbles
            Vector3 cr = city.Landmarks.Where(kv => kv.Key.Contains("Carrefour")).Select(kv => kv.Value).FirstOrDefault();
            _gm.Hud.Visible = false;
            if (atm != null) atm.FogScale = 0.4f;
            cam = WorldCamera(cr + new Vector3(-22f, 14f, 18f), cr + new Vector3(4f, 0f, -2f), 55f);
            await Physics(0.3f);
            await Shot("23_carrefour");
            cam.QueueFree();

            // 5) densité : vue aérienne rapprochée du marché, maisons ajoutées comprises
            city.SetOverview(true);
            if (atm != null) atm.FogScale = 0.15f;
            Vector3 mk = city.Landmarks.TryGetValue("Marché Mvog-Mbi", out var mkt) ? mkt : Vector3.Zero;
            cam = WorldCamera(mk + new Vector3(-60f, 70f, 85f), mk + new Vector3(10f, 0, -10f), 50f);
            cam.Far = 3000f;
            await Physics(0.3f);
            await Shot("24_densite_marche");
            cam.QueueFree();
            city.SetOverview(false);
        }
        catch (Exception e)
        {
            GD.PushError("[screenshots] " + e);
            GetTree().Quit(1);
            return;
        }
        GD.Print("[screenshots] terminé");
        GetTree().Quit();
    }
}
