using System;
using System.Collections.Generic;
using System.Linq;
using Godot;
using BananaLand.Audio;
using BananaLand.Characters;
using BananaLand.UI;
using BananaLand.Vehicle;
using BananaLand.World;

namespace BananaLand.Core;

/// <summary>
/// Logique de jeu reprise du prototype web (prototypes/web-3d/game.js) :
/// clients et marchandage, courses et paiement (selon le confort du passager), essence, garage,
/// crevaisons, objectifs enchaînés, insultes des PNJ, journée 6h → 20h.
/// </summary>
public partial class GameManager : Node
{
    [Export] public NodePath MotoPath;
    [Export] public NodePath HudPath;
    [Export] public NodePath CityPath;
    [Export] public NodePath SunPath;
    [Export] public NodePath EnginePath;
    [Export] public int ClientCount = 4;
    [Export] public float DayLengthSeconds = 900f; // 15 min réelles pour 6h → 20h

    public static GameManager Instance { get; private set; }

    public MotoController Moto { get; private set; }
    public Hud Hud { get; private set; }
    public CityBuilder City { get; private set; }

    public int Money = 500;
    public int Earned;
    public float Hour = 6f;
    public int ObjectiveIndex;
    public RideInfo Ride;
    public readonly List<ClientNpc> Clients = new();

    public sealed class RideInfo
    {
        public string Destination;
        public int Price;
        public int FirstOffer;
        public float Time;
        public bool Boarding;      // le client est en train de monter
        public bool WantsOff;      // à bout de patience : il veut descendre au prochain arrêt
        public float WantsOffTime;
        public bool StopHint;
    }

    // compteurs pour les objectifs
    private int _refuels, _deliveries, _market, _nego, _clean, _repaired;
    private bool _dayOver;
    private Node _lock;          // client / lieu avec lequel on vient d'interagir
    private string _lockPlace;
    private DirectionalLight3D _sun;
    private EngineSound _engine;
    private float _nearMissScan;

    private static readonly string[] FirstNames = { "Mama Rose", "Tonton Paul", "Aïcha", "Brice", "Mami Ngono", "Junior", "Prisca", "Étienne", "Maman Thérèse", "Kevin", "Ndzana", "Carine" };

    private (string label, Func<bool> done)[] _objectives;

    public override void _Ready()
    {
        Instance = this;
        ProcessMode = ProcessModeEnum.Pausable;
        Moto = GetNode<MotoController>(MotoPath);
        Hud = GetNode<Hud>(HudPath);
        City = GetNode<CityBuilder>(CityPath);
        _sun = GetNodeOrNull<DirectionalLight3D>(SunPath);
        _engine = GetNodeOrNull<EngineSound>(EnginePath);

        _objectives = new (string, Func<bool>)[]
        {
            ("Fais le plein à la Station", () => _refuels > 0),
            ("Trouve ton premier client", () => Ride != null || _deliveries > 0),
            ("Gagne 1 000 FCFA", () => Earned >= 1000),
            ("Livre un client au Marché Mvog-Mbi", () => _market > 0),
            ("Négocie plus que la première offre", () => _nego > 0),
            ("Fais 3 courses sans que le passager se plaigne", () => _clean >= 3),
            ("Répare ta moto au Garage", () => _repaired > 0),
            ("Gagne 5 000 FCFA dans la journée", () => Earned >= 5000),
        };

        Moto.Crashed += OnCrash;
        Moto.Impact += OnImpact;
        Moto.HitPedestrian += OnHitPedestrian;
        Moto.HitVehicle += (_, rel) => { if (rel > 1.5f && rel <= Moto.CrashSpeedVehicle) Hud.Toast("Eh ! Tu as rayé une voiture"); };
        Moto.Horn += OnHorn;
        Moto.FuelEmpty += () => Hud.Toast("⛽ Panne d'essence ! Pousse jusqu'à la Station");
        NailHazard.MotoEntered += OnNails;
        if (Moto.PassengerNode != null) Moto.PassengerNode.Reaction += (_, _) => Hud.FlashComfort();

        // Départ : sur la vraie rue du marché de Mvog-Mbi, voie de droite, face au marché
        Moto.GlobalTransform = City.StartTransform;

        // Les clients et la ville sont prêts après la première frame
        CallDeferred(MethodName.SpawnInitialClients);
        CallDeferred(MethodName.SetupAtmosphere);
        if (OS.GetCmdlineUserArgs().Contains("--autotest"))
            CallDeferred(Node.MethodName.AddChild, new AutoTest { Name = "AutoTest" });
        else if (OS.GetCmdlineUserArgs().Contains("--screenshots"))
            CallDeferred(Node.MethodName.AddChild, new ScreenshotDirector { Name = "ScreenshotDirector" });
        else
            Hud.ShowTitle(() => Hud.Toast("Objectif : " + _objectives[0].label));
    }

    private void SetupAtmosphere()
    {
        var atm = new Atmosphere { Name = "Atmosphere" };
        GetTree().CurrentScene.AddChild(atm);
        atm.Setup(City, Moto, _sun, GetTree().CurrentScene.GetNodeOrNull<WorldEnvironment>("WorldEnvironment"));
        Moto.AddChild(new MotoFx { Name = "Fx" });
        atm.PowerChanged += on =>
        {
            Hud.Toast(Lines.Pick(on ? "toast_back" : "toast_cut"));
            ShoutNearby(on ? "ped_back" : "ped_cut");
            if (!on && Ride != null && Rng.Chance(0.6f))
                GetTree().CreateTimer(1.6).Timeout += () => { if (Ride != null) SpeechBubble.Say(Moto.PassengerNode, Lines.Pick("passenger_dark"), SpeechBubble.Neutral, 2.6f); };
        };
        atm.RainChanged += on =>
        {
            Hud.Toast(Lines.Pick(on ? "toast_rain" : "toast_dry"));
            if (!on) return;
            ShoutNearby("ped_rain");
            if (Ride != null) GetTree().CreateTimer(2.2).Timeout += () => { if (Ride != null) SpeechBubble.Say(Moto.PassengerNode, Lines.Pick("passenger_rain"), SpeechBubble.Angry, 2.6f); };
        };
    }

    /// <summary>Les deux piétons les plus proches réagissent (coupure, pluie…).</summary>
    private void ShoutNearby(string key)
    {
        var near = GetTree().GetNodesInGroup("pedestrian").OfType<Node3D>()
            .Where(p => p.GlobalPosition.DistanceTo(Moto.GlobalPosition) < 40f)
            .OrderBy(p => p.GlobalPosition.DistanceTo(Moto.GlobalPosition)).Take(2).ToList();
        float delay = 0.3f;
        foreach (var p in near)
        {
            var who = p;
            GetTree().CreateTimer(delay).Timeout += () => { if (IsInstanceValid(who)) SpeechBubble.Say(who, Lines.Pick(key), SpeechBubble.Happy, 2.4f); };
            delay += 0.9f;
        }
    }

    private void SpawnInitialClients()
    {
        for (int i = 0; i < ClientCount; i++) SpawnClient();
    }

    // ================================================================== boucle
    public override void _Process(double delta)
    {
        float dt = (float)delta;
        Hour += dt * 14f / DayLengthSeconds;
        if (Hour >= 24f) Hour -= 24f;   // après « Continuer à rouler », la nuit continue

        UpdateRoute(dt);
        UpdateRide(dt);
        UpdateClients();
        UpdatePlaces();
        ScanPedestrians(dt);
        UpdateObjectives();
        UpdateHud();

        if (Hour >= 20f && !_dayOver)
        {
            _dayOver = true;
            Hud.ShowDialog("🌙 Journée terminée !",
                $"Courses : {_deliveries} · Gagné : {Earned} FCFA · Objectifs : {ObjectiveIndex}/{_objectives.Length}",
                new[] { new Hud.DialogButton("Continuer à rouler"), new Hud.DialogButton("Nouvelle journée", Hud.ButtonStyle.No, () => GetTree().ReloadCurrentScene()) });
        }

        if (Input.IsActionJustPressed("reset_bike")) Moto.RequestReset();
    }

    private void UpdateHud()
    {
        int hh = (int)Hour, mm = (int)((Hour % 1f) * 60f);
        string ride = Ride != null ? $"🙋 → {Ride.Destination} · {Ride.Price} FCFA" : "🔎 Cherche un client 🙋";
        Hud.SetStats($"{Money} FCFA · 🕐 {hh}h{mm:00}", $"{Mathf.RoundToInt(Moto.SpeedKmh)} km/h{(Moto.FlatTire ? " · 🛞 crevé" : "")}",
            Moto.Fuel, Moto.Condition, ride, Ride != null ? Moto.PassengerNode?.Comfort ?? 100f : -1f);
        Hud.SetObjective(ObjectiveIndex < _objectives.Length
            ? $"🎯 Objectif {ObjectiveIndex + 1}/{_objectives.Length}\n{_objectives[ObjectiveIndex].label}"
            : "🏆 Tous les objectifs sont réussis !");
        var t = CurrentTarget();
        if (!t.HasValue) { Hud.SetTarget(""); return; }
        string label = City.LandmarkLabels.TryGetValue(t.Value.name, out var real) ? real : t.Value.name;
        float dist = Flat(t.Value.pos).DistanceTo(Flat(Moto.GlobalPosition));
        if (CurrentRoute != null && CurrentRoute.Count > 1)
        {
            dist = 0f;
            for (int i = 0; i < CurrentRoute.Count - 1; i++) dist += CurrentRoute[i].DistanceTo(CurrentRoute[i + 1]);
        }
        Hud.SetTarget($"🧭 {label}\n{Mathf.RoundToInt(dist)} m");
    }

    private static Vector3 Flat(Vector3 v) => new(v.X, 0, v.Z);

    // ================================================================== cible + itinéraire
    public (string name, Vector3 pos)? CurrentTarget()
    {
        if (Ride != null && City.Landmarks.TryGetValue(Ride.Destination, out var d)) return (Ride.Destination, d);
        string obj = ObjectiveIndex < _objectives.Length ? _objectives[ObjectiveIndex].label : "";
        if (obj.Contains("Station") || Moto.Fuel < 15f) return ("Station", City.Landmarks["Station"]);
        if (obj.Contains("Garage") || Moto.FlatTire || Moto.Condition < 30f) return ("Garage", City.Landmarks["Garage"]);
        ClientNpc best = null; float bd = float.MaxValue;
        foreach (var c in Clients)
        {
            if (c == _lock) continue;
            float dd = c.GlobalPosition.DistanceTo(Moto.GlobalPosition);
            if (dd < bd) { bd = dd; best = c; }
        }
        return best != null ? ("Client : " + best.ClientName, best.GlobalPosition) : null;
    }

    /// <summary>Itinéraire GPS courant (A* sur le vrai graphe routier), recalculé deux fois par seconde.</summary>
    public List<Vector2> CurrentRoute { get; private set; }
    private float _routeTimer;
    private Vector3 _routeTarget = new(float.NaN, 0, 0);

    private void UpdateRoute(float dt)
    {
        _routeTimer -= dt;
        var t = CurrentTarget();
        if (!t.HasValue) { CurrentRoute = null; return; }
        bool moved = !(_routeTarget.DistanceTo(t.Value.pos) < 1f);
        if (_routeTimer > 0f && !moved) return;
        _routeTimer = 0.5f;
        _routeTarget = t.Value.pos;
        CurrentRoute = Route(t.Value.pos);
    }

    /// <summary>Itinéraire de la moto vers la cible sur le graphe routier réel (A*).</summary>
    public List<Vector2> Route(Vector3 target)
    {
        Vector3 p = Moto.GlobalPosition;
        return City.Map.FindRoute(new Vector2(p.X, p.Z), new Vector2(target.X, target.Z));
    }

    // ================================================================== clients
    private void SpawnClient()
    {
        var occupied = Clients.Select(c => c.GlobalPosition)
            .Concat(GetTree().GetNodesInGroup("pedestrian").OfType<Pedestrian>()
                .Where(p => p.SidewalkGroup >= 0).Select(p => p.GlobalPosition)).ToArray();
        // places réelles au bord des rues (trottoirs des axes, accotements des rues en latérite),
        // de préférence ni trop près ni trop loin de la moto
        Vector3 me = Moto.GlobalPosition;
        var free = City.ClientSpots.Where(sp => occupied.All(o => o.DistanceSquaredTo(sp.pos) >= 1.5f * 1.5f)).ToList();
        var near = free.Where(sp => { float d = Flat(sp.pos).DistanceTo(Flat(me)); return d > 35f && d < 230f; }).ToList();
        var pool = near.Count > 0 ? near : free;
        if (pool.Count == 0) return;
        var spot = Rng.Pick(pool);
        var available = new List<Vector3> { spot.pos };

        var client = new ClientNpc
        {
            ClientName = Rng.Pick(FirstNames), LookTarget = Moto, Position = available[0], Name = "Client",
            Rotation = new Vector3(0, Mathf.Atan2(spot.toRoad.X, spot.toRoad.Z), 0),
            ModelIndex = City.NextCharacterIndex(), AnimationPhase = City.NextCharacterPhase(),
        };
        client.AddChild(new CollisionShape3D { Shape = new CapsuleShape3D { Radius = 0.25f, Height = 1.39f }, Position = new Vector3(0, 0.695f, 0) });
        var mark = new Label3D
        {
            Text = "!", FontSize = 160, PixelSize = 0.004f, OutlineSize = 24,
            Modulate = new Color(1f, 0.82f, 0.25f), Billboard = BaseMaterial3D.BillboardModeEnum.Enabled,
            Position = new Vector3(0, 2.05f, 0), NoDepthTest = true,
        };
        client.AddChild(mark);
        City.AddChild(client);
        Clients.Add(client);
    }

    private void UpdateClients()
    {
        foreach (var c in Clients.ToList())
        {
            float d = Flat(c.GlobalPosition).DistanceTo(Flat(Moto.GlobalPosition));
            if (_lock == c && d > 10f) _lock = null;
            if (Ride == null && !Hud.DialogOpen && _lock != c && d < 4.5f && Moto.SpeedKmh < 9f && !Moto.IsFallen)
            {
                _lock = c;
                Haggle(c);
                return;
            }
        }
    }

    private void Haggle(ClientNpc cl)
    {
        int offer = new[] { 150, 200, 250, 300 }[Rng.Int(4)];
        int first = offer;
        int patience = 1 + Rng.Int(3);
        var others = City.Landmarks.Keys.Where(k => City.Landmarks[k].DistanceTo(cl.GlobalPosition) > 40f).ToList();
        string dest = others.Count > 0 ? Rng.Pick(others) : "Carrefour";

        void Step(string msg)
        {
            Hud.ShowDialog("🙋 " + cl.ClientName, $"{msg} (offre : {offer} FCFA)", new[]
            {
                new Hud.DialogButton("Accepter", Hud.ButtonStyle.Yes, () => StartRide(cl, dest, offer, first)),
                new Hud.DialogButton($"Demander {offer + 100}", Hud.ButtonStyle.Maybe, () =>
                {
                    int ask = offer + 100;
                    float r = Rng.F();
                    if (patience > 0 && r < 0.45f)
                    {
                        offer = ask;
                        Hud.ShowDialog("🙋 " + cl.ClientName, $"« {Lines.Say("haggle_accept", ask: ask)} »",
                            new[] { new Hud.DialogButton("En route !", Hud.ButtonStyle.Yes, () => StartRide(cl, dest, offer, first)) });
                    }
                    else if (patience > 0 && r < 0.8f)
                    {
                        patience--;
                        offer = Mathf.RoundToInt((offer + ask) / 2f / 50f) * 50;
                        Step($"« {Lines.Say("haggle_counter", offer: offer)} »");
                    }
                    else
                    {
                        SpeechBubble.Say(cl, Lines.Pick("haggle_refuse"), SpeechBubble.Angry, 2.2f);
                    }
                }),
                new Hud.DialogButton("Refuser", Hud.ButtonStyle.No),
            });
        }
        Step($"« {Lines.Say("haggle_open", dest)} »");
    }

    private void StartRide(ClientNpc cl, string dest, int price, int first)
    {
        if (price > first) _nego++;
        Clients.Remove(cl);
        _lock = null;
        Ride = new RideInfo { Destination = dest, Price = price, FirstOffer = first, Boarding = true };
        SpeechBubble.Say(Moto, Lines.Pick("rider_mount"), SpeechBubble.Neutral, 2.2f);
        int model = cl.ModelIndex;
        _ = Boarding.Mount(this, cl, Moto, () =>
        {
            if (Ride == null) return;
            Ride.Boarding = false;
            Moto.SetPassenger(true, model);
            Moto.PassengerNode?.BeginRide();
            SpeechBubble.Say(Moto, Lines.Pick("rider_go"), SpeechBubble.Neutral, 2.6f);
        });
        GetTree().CreateTimer(4.0).Timeout += SpawnClient;
    }

    private void UpdateRide(float dt)
    {
        if (Ride == null) return;
        if (Ride.Boarding || InputState.Parked) return;
        Ride.Time += dt;
        var p = Moto.PassengerNode;
        bool stopped = Moto.SpeedKmh < 3f && !Moto.IsFallen;
        // à bout : il demande à descendre ; il ne saute pas d'une moto qui roule
        if (p != null && p.Comfort <= 0f && !Ride.WantsOff)
        {
            Ride.WantsOff = true;
            SpeechBubble.Say(Moto.PassengerNode, Lines.Pick("passenger_wants_off"), SpeechBubble.Angry, 2.6f);
            Hud.Toast("Le client veut descendre : arrête-toi");
        }
        if (Ride.WantsOff)
        {
            Ride.WantsOffTime += dt;
            if (Ride.WantsOffTime > 6f && Ride.WantsOffTime - dt <= 6f)
                SpeechBubble.Say(Moto.PassengerNode, Lines.Pick("passenger_wants_off"), SpeechBubble.Angry, 2.6f);
            if (stopped) DropOff();
            return;
        }
        var d = City.Landmarks[Ride.Destination];
        float dist = Flat(d).DistanceTo(Flat(Moto.GlobalPosition));
        if (dist < 7f && stopped) { Arrive(); return; }
        if (dist < 12f && !Ride.StopHint && Moto.SpeedKmh >= 3f)
        {
            Ride.StopHint = true;
            SpeechBubble.Say(Moto.PassengerNode, Lines.Pick("passenger_here"), SpeechBubble.Neutral, 2.4f);
        }
    }

    private void Arrive()
    {
        var p = Moto.PassengerNode;
        float comfort = p?.Comfort ?? 100f;
        // Le confort fait baisser le prix : 60 % du prix minimum, 100 % si le trajet était doux
        int paid = Mathf.RoundToInt(Ride.Price * (0.6f + 0.4f * comfort / 100f) / 25f) * 25;
        int tip = comfort > 75f ? Mathf.RoundToInt(Ride.Price * 0.3f * (comfort - 75f) / 25f / 25f) * 25 : 0;
        Pay(paid + tip);
        _deliveries++;
        if (Ride.Destination == "Marché Mvog-Mbi") _market++;
        if (p == null || !p.Complained) _clean++;
        string detail = paid < Ride.Price ? $" (au lieu de {Ride.Price} : confort {Mathf.RoundToInt(comfort)} %)" : "";
        string line = Lines.Pick(tip > 0 ? "pay_tip" : comfort < 50 ? "pay_bad" : "pay_ok");
        string toast = $"Course payée : {paid} FCFA{detail}{(tip > 0 ? $" + {tip} de pourboire" : "")}";
        EndRide(walker =>
        {
            Hud.Toast(toast);
            SpeechBubble.Say(walker, line, SpeechBubble.Neutral, 2.6f);
        });
    }

    private void DropOff()
    {
        SpeechBubble.Say(Moto, Lines.Pick("drop_angry"), SpeechBubble.Angry, 2.6f);
        EndRide(_ => Hud.Toast("Le client est descendu sans payer 😤"));
    }

    /// <summary>Fin de course : le passager descend (animation), puis <paramref name="onGround"/> (paiement…).</summary>
    private void EndRide(Action<Node3D> onGround = null)
    {
        Ride = null;
        int model = Moto.PassengerNode?.ModelIndex ?? 0;
        if (Moto.PassengerNode == null || !Moto.HasPassenger) { Moto.SetPassenger(false); onGround?.Invoke(Moto); return; }
        if (Moto.IsFallen) { _ = Boarding.ThrownOff(this, Moto, model, onGround); return; }
        // il descend du côté où il y a le moins de chaussée (trottoir / bas-côté), puis repart à pied
        float side = CurbSide();
        Vector3 sidePt = Boarding.SidePoint(Moto, side);
        Vector3 away = sidePt + (sidePt - Moto.GlobalPosition).Normalized() * 2.5f + Moto.GlobalBasis.Z * Rng.Range(-8f, 8f);
        away.Y = City.Map.Height(away.X, away.Z);
        _ = Boarding.Dismount(this, Moto, model, away, onGround, side);
    }

    /// <summary>Côté de la moto le plus proche du bord de la route (−1 gauche, +1 droite).</summary>
    private float CurbSide()
    {
        Vector3 right = -Moto.GlobalBasis.X; right.Y = 0; right = right.Normalized();
        Vector3 m = Moto.GlobalPosition;
        float cl = City.Map.RoadClearance(new Vector2(m.X - right.X * 2f, m.Z - right.Z * 2f));
        float cr = City.Map.RoadClearance(new Vector2(m.X + right.X * 2f, m.Z + right.Z * 2f));
        return cr > cl ? 1f : -1f;
    }

    private void Pay(int amount)
    {
        Money += amount;
        if (amount > 0) Earned += amount;
    }

    // ================================================================== lieux
    private void UpdatePlaces()
    {
        foreach (var name in new[] { "Station", "Garage" })
        {
            float d = Flat(City.Landmarks[name]).DistanceTo(Flat(Moto.GlobalPosition));
            if (_lockPlace == name && d > 12f) _lockPlace = null;
            if (_lockPlace != name && d < 7f && Moto.SpeedKmh < 9f && !Hud.DialogOpen)
            {
                _lockPlace = name;
                if (name == "Station") Station(); else Garage();
                return;
            }
        }
    }

    private void Station()
    {
        int need = Mathf.CeilToInt((100f - Moto.Fuel) / 10f), cost = need * 100;
        Hud.ShowDialog("⛽ Station", "Le pompiste : « On met combien ? » (100 FCFA les 10 %)", new[]
        {
            new Hud.DialogButton($"Le plein ({cost} FCFA)", Hud.ButtonStyle.Yes, () =>
            {
                int k = Math.Min(need, Money / 100);
                if (k <= 0) { Hud.Toast("Pas assez d'argent !"); return; }
                Money -= k * 100;
                Moto.Fuel = Mathf.Min(100f, Moto.Fuel + k * 10f);
                _refuels++;
                Hud.Toast($"Réservoir : {Mathf.RoundToInt(Moto.Fuel)} %");
            }),
            new Hud.DialogButton("Partir", Hud.ButtonStyle.No),
        });
    }

    private void Garage()
    {
        int cost = (Moto.FlatTire ? 300 : 0) + Mathf.RoundToInt((100f - Moto.Condition) * 8f / 50f) * 50;
        if (cost == 0)
        {
            Hud.ShowDialog("🔧 Garage de Tonton", "« Ta moto est en forme, va travailler ! »", new[] { new Hud.DialogButton("OK") });
            return;
        }
        Hud.ShowDialog("🔧 Garage de Tonton", $"« Mon frère, ta moto souffre. Je te fais ça à {cost} FCFA. »", new[]
        {
            new Hud.DialogButton($"Réparer ({cost})", Hud.ButtonStyle.Yes, () =>
            {
                if (Money < cost) { Hud.Toast("Pas assez d'argent !"); return; }
                Money -= cost; Moto.FlatTire = false; Moto.Condition = 100f; _repaired++;
                Hud.Toast("Moto réparée 🔧");
            }),
            new Hud.DialogButton("Plus tard", Hud.ButtonStyle.No),
        });
    }

    // ================================================================== événements moto
    private void OnCrash(string reason)
    {
        Hud.Toast(reason);
        // avec un passager : il tombe aussi, se relève et part sans payer
        if (Ride != null && !Ride.Boarding)
        {
            string line = Lines.Pick("passenger_crash");
            EndRide(w =>
            {
                SpeechBubble.Say(w, line, SpeechBubble.Angry, 2.8f);
                Hud.Toast("Ton client est parti après la chute, sans payer 😤");
            });
        }
        GetTree().CreateTimer(2.7).Timeout += () => SpeechBubble.Say(Moto, Lines.Pick("rider_crash"), SpeechBubble.Angry, 2.6f);
    }

    private void OnImpact(float strength, bool front)
    {
        if (strength > 3f && Ride == null && Rng.Chance(0.3f))
            SpeechBubble.Say(Moto, Lines.Pick("rider_bump"), SpeechBubble.Neutral, 2.6f);
        if (Moto.Condition < 25f && Rng.Chance(0.2f)) Hud.Toast("⚙️ La moto souffre… passe au Garage");
    }

    private void OnHitPedestrian(Node body, float speed)
    {
        if (body is not Pedestrian ped) return;
        if (speed > 3f)
        {
            ped.OnHit(Moto.LinearVelocity);
            Moto.Condition = Mathf.Max(0f, Moto.Condition - 8f);
            Pay(-100);
            Hud.Toast("Tu as bousculé un passant (-100 FCFA)");
            if (Ride != null) Moto.PassengerNode?.ApplyComfortLoss(15f);
        }
    }

    private void OnHorn()
    {
        _engine?.Horn();
        SpeechBubble.Say(Moto, Lines.Pick("rider_horn"), SpeechBubble.Happy, 2.6f);
        foreach (Node n in GetTree().GetNodesInGroup("pedestrian"))
            if (n is Pedestrian p && p.GlobalPosition.DistanceTo(Moto.GlobalPosition) < 10f) p.OnHorn();
    }

    private void OnNails(NailHazard h)
    {
        if (Moto.FlatTire || !Rng.Chance(0.6f)) return;
        Moto.FlatTire = true;
        Hud.ShowDialog("💥 Crevaison !", "Tu as roulé sur des clous. Un vulcanisateur au bord de la route propose de réparer.", new[]
        {
            new Hud.DialogButton("Réparer ici (500)", Hud.ButtonStyle.Yes, () =>
            {
                if (Money < 500) { Hud.Toast("Pas assez d'argent !"); return; }
                Money -= 500; Moto.FlatTire = false; Hud.Toast("Pneu réparé");
            }),
            new Hud.DialogButton("Continuer doucement", Hud.ButtonStyle.No),
        });
    }

    private void ScanPedestrians(float dt)
    {
        _nearMissScan -= dt;
        if (_nearMissScan > 0f) return;
        _nearMissScan = 0.25f;
        if (Moto.SpeedKmh < 40f) return;
        foreach (Node n in GetTree().GetNodesInGroup("pedestrian"))
            if (n is Pedestrian p && p.GlobalPosition.DistanceTo(Moto.GlobalPosition) < 3.2f) p.OnNearMiss();
    }

    private void UpdateObjectives()
    {
        if (ObjectiveIndex >= _objectives.Length || !_objectives[ObjectiveIndex].done()) return;
        Pay(200);
        ObjectiveIndex++;
        Hud.Toast(ObjectiveIndex < _objectives.Length
            ? $"✅ Objectif réussi (+200 FCFA)\nSuivant : {_objectives[ObjectiveIndex].label}"
            : "🏆 Tous les objectifs sont réussis !");
    }
}
