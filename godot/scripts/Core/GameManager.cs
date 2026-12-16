using System;
using System.Collections.Generic;
using System.Linq;
using Godot;
using BananaLand.Audio;
using BananaLand.Characters;
using BananaLand.UI;
using BananaLand.Vehicle;
using BananaLand.World;
using static BananaLand.Core.CityLayout;

namespace BananaLand.Core;

/// <summary>
/// Logique de jeu reprise du prototype web (prototypes/web-3d/game.js) :
/// clients et marchandage, courses et paiement (selon le confort du passager), essence, garage,
/// crevaisons, objectifs enchaînés, réactions des PNJ, journée 6h → 20h.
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
        public bool FirstFare;
    }

    // compteurs pour les objectifs
    private int _refuels, _deliveries, _market, _nego, _clean, _repaired;
    private bool _dayOver;
    private Node _lock;          // client / lieu avec lequel on vient d'interagir
    private string _lockPlace;
    private DirectionalLight3D _sun;
    private EngineSound _engine;
    private float _nearMissScan;
    private enum Intro { Off, Controls, Client, Fare }
    private Intro _intro;
    private bool _autoTest;
    private static readonly Vector3 Start = new(C * 1.5f, 0.35f, 2 * C + LaneOffset);
    private static readonly Vector3 FirstDropOff = new(2 * C - 4f, 0f, 2 * C + LaneOffset);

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

        // Départ : sur la voie de droite, face à l'est
        Moto.GlobalTransform = new Transform3D(new Basis(Vector3.Up, Mathf.Pi / 2), Start);

        // Les clients et la ville sont prêts après la première frame
        var args = OS.GetCmdlineUserArgs();
        _autoTest = args.Contains("--autotest");
        CallDeferred(MethodName.SpawnInitialClients);
        if (_autoTest)
            CallDeferred(Node.MethodName.AddChild, new AutoTest { Name = "AutoTest" });
        else if (args.Contains("--screenshots") || args.Contains("--character-metrics"))
            CallDeferred(Node.MethodName.AddChild, new ScreenshotDirector { Name = "ScreenshotDirector" });
        else
            Hud.ShowTitle(BeginOnboarding);
    }

    public override void _ExitTree()
    {
        NailHazard.MotoEntered -= OnNails;
        if (Instance == this) Instance = null;
    }

    private void SpawnInitialClients()
    {
        if (ClientCount > 0 && !_autoTest)
            AddClient(new ClientNpc
            {
                ClientName = "Aïcha", LookTarget = Moto, Position = new Vector3(Start.X + 13f, CurbHeight, 2 * C + RoadHalf + 0.7f),
                Name = "PremiereCliente", ModelIndex = 2, AnimationPhase = 0.14f, FirstFare = true,
            });
        for (int i = Clients.Count; i < ClientCount; i++) SpawnClient();
    }

    internal void BeginOnboarding() => SetIntro(Intro.Controls);
    internal void SkipOnboarding() => SetIntro(Intro.Off);

    private void SetIntro(Intro step)
    {
        _intro = step;
        switch (step)
        {
            case Intro.Controls:
                Hud.ShowGuide("Prends le guidon", "Maintiens GAZ pour démarrer. Tourne avec le joystick.", SkipOnboarding);
                break;
            case Intro.Client:
                Hud.ShowGuide("Trouve ton premier client", "Suis le repère. Freine et arrête-toi à côté.", SkipOnboarding);
                break;
            case Intro.Fare:
                Hud.ShowGuide("Dépose ton client", $"Suis le GPS vers {Ride.Destination}. Arrête-toi au repère.", SkipOnboarding);
                break;
            default:
                Hud.HideGuide();
                break;
        }
    }

    // ================================================================== boucle
    public override void _Process(double delta)
    {
        float dt = (float)delta;
        Hour += dt * 14f / DayLengthSeconds;
        if (_sun != null)
        {
            float day = Mathf.Clamp((Hour - 6f) / 14f, 0f, 1f);
            _sun.LightEnergy = 1.08f - 0.58f * Mathf.Max(0f, day - 0.75f) / 0.25f;
            _sun.RotationDegrees = new Vector3(-20f - 120f * day * 0.5f - 10f, 35f + day * 80f, 0);
        }

        if (_intro == Intro.Controls && Moto.SpeedKmh > 5f) SetIntro(Intro.Client);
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
        string ride = Ride != null ? $"Course · {Ride.Price} FCFA" : Moto.FlatTire ? "Pneu crevé" : "";
        Hud.SetStats($"{Money} FCFA · {hh}h{mm:00}", $"{Mathf.RoundToInt(Moto.SpeedKmh)} km/h",
            Moto.Fuel, Moto.Condition, ride, Ride != null ? Moto.PassengerNode?.Comfort ?? 100f : -1f);
        Hud.SetObjective(ObjectiveIndex < _objectives.Length
            ? $"Objectif {ObjectiveIndex + 1}/{_objectives.Length}\n{_objectives[ObjectiveIndex].label}"
            : "Tous les objectifs sont réussis !");
        var t = CurrentTarget();
        Hud.SetTarget(t.HasValue ? $"{t.Value.name}\n{Mathf.RoundToInt(Flat(t.Value.pos).DistanceTo(Flat(Moto.GlobalPosition)))} m" : "");
    }

    private static Vector3 Flat(Vector3 v) => new(v.X, 0, v.Z);

    // ================================================================== cible + itinéraire
    public (string name, Vector3 pos)? CurrentTarget()
    {
        if (Ride?.FirstFare == true) return (Ride.Destination, FirstDropOff);
        if (Ride != null && City.Landmarks.TryGetValue(Ride.Destination, out var d)) return (Ride.Destination, d);
        if (Hud.DialogOpen && _lock is ClientNpc speaking) return (speaking.ClientName, speaking.GlobalPosition);
        if (_intro is Intro.Controls or Intro.Client && Clients.Find(c => c.FirstFare && c != _lock) is { } first)
            return (first.ClientName, first.GlobalPosition);
        string obj = ObjectiveIndex < _objectives.Length ? _objectives[ObjectiveIndex].label : "";
        if ((_intro == Intro.Off && obj.Contains("Station")) || Moto.Fuel < 15f) return ("Station", City.Landmarks["Station"]);
        if ((_intro == Intro.Off && obj.Contains("Garage")) || Moto.FlatTire || Moto.Condition < 30f) return ("Garage", City.Landmarks["Garage"]);
        ClientNpc best = null; float bd = float.MaxValue;
        foreach (var c in Clients)
        {
            if (c == _lock) continue;
            float dd = c.GlobalPosition.DistanceTo(Moto.GlobalPosition);
            if (dd < bd) { bd = dd; best = c; }
        }
        return best != null ? ("Client : " + best.ClientName, best.GlobalPosition) : null;
    }

    /// <summary>Itinéraire simple en L sur le quadrillage (comme le prototype).</summary>
    public List<Vector2> Route(Vector3 target)
    {
        Vector3 p = Moto.GlobalPosition;
        var a = new Vector2(Snap(p.X), Snap(p.Z));
        var b = new Vector2(Snap(target.X), Snap(target.Z));
        if (Mathf.IsEqualApprox(a.Y, b.Y) && Mathf.Abs(p.Z - a.Y) <= RoadHalf && Mathf.Abs(target.Z - b.Y) <= RoadHalf + SidewalkWidth
            || Mathf.IsEqualApprox(a.X, b.X) && Mathf.Abs(p.X - a.X) <= RoadHalf && Mathf.Abs(target.X - b.X) <= RoadHalf + SidewalkWidth)
            return new List<Vector2> { new(p.X, p.Z), new(target.X, target.Z) };
        return new List<Vector2> { new(p.X, p.Z), a, new(b.X, a.Y), b, new(target.X, target.Z) };
    }

    // ================================================================== clients
    private void SpawnClient()
    {
        var occupied = Clients.Select(c => c.GlobalPosition)
            .Concat(GetTree().GetNodesInGroup("pedestrian").OfType<Pedestrian>()
                .Where(p => p.SidewalkGroup >= 0).Select(p => p.GlobalPosition)).ToArray();
        var available = new List<Vector3>();
        for (int row = 0; row < N; row++)
        {
            float middle = (row + 0.5f) * C;
            for (int block = 0; block < N; block++)
            {
                float near = block * C + RoadHalf + 0.7f;
                float far = (block + 1) * C - RoadHalf - 0.7f;
                AddIfFree(new Vector3(near, CurbHeight, middle));
                AddIfFree(new Vector3(far, CurbHeight, middle));
                AddIfFree(new Vector3(middle, CurbHeight, near));
                AddIfFree(new Vector3(middle, CurbHeight, far));
            }
        }
        if (available.Count == 0) return;

        void AddIfFree(Vector3 point)
        {
            if (!_autoTest && Flat(point - Start).LengthSquared() < 19f * 19f) return;
            if (occupied.All(p => p.DistanceSquaredTo(point) >= 1.5f * 1.5f)) available.Add(point);
        }

        AddClient(new ClientNpc
        {
            ClientName = Rng.Pick(FirstNames), LookTarget = Moto, Position = Rng.Pick(available), Name = "Client",
            ModelIndex = City.NextCharacterIndex(), AnimationPhase = City.NextCharacterPhase(),
        });
    }

    private void AddClient(ClientNpc client)
    {
        client.AddChild(CharacterModels.StreetCollision(client.ModelIndex));
        City.AddChild(client);
        Clients.Add(client);
    }

    private void UpdateClients()
    {
        foreach (var c in Clients)
        {
            float d = Flat(c.GlobalPosition).DistanceTo(Flat(Moto.GlobalPosition));
            if (_lock == c && d > 10f) _lock = null;
            float pickupSpeed = c.FirstFare ? 2.5f : 9f;
            if (Ride == null && !Hud.DialogOpen && _lock != c && d < 4.5f && Moto.SpeedKmh < pickupSpeed && !Moto.IsFallen)
            {
                _lock = c;
                Haggle(c);
                return;
            }
        }
    }

    private void Haggle(ClientNpc cl)
    {
        int offer = cl.FirstFare ? 250 : new[] { 150, 200, 250, 300 }[Rng.Int(4)];
        int first = offer;
        int patience = 1 + Rng.Int(3);
        var others = City.Landmarks.Keys.Where(k => City.Landmarks[k].DistanceTo(cl.GlobalPosition) > 40f).ToList();
        string dest = cl.FirstFare || others.Count == 0 ? "Carrefour" : Rng.Pick(others);

        void Step(string msg)
        {
            cl.Say(msg, SpeechBubble.Neutral);
            Hud.ShowDialog(cl.ClientName, $"{msg}\nOffre · {offer} FCFA", new[]
            {
                new Hud.DialogButton("Accepter", Hud.ButtonStyle.Yes, () => StartRide(cl, dest, offer, first)),
                new Hud.DialogButton($"Demander {offer + 100}", Hud.ButtonStyle.Maybe, () =>
                {
                    int ask = offer + 100;
                    float r = cl.FirstFare ? 0f : Rng.F();
                    if (patience > 0 && r < 0.45f)
                    {
                        offer = ask;
                        cl.Say("Bon, on fait comme ça !", SpeechBubble.Happy);
                        Hud.ShowDialog(cl.ClientName, $"« Bon, on fait {ask} FCFA ! »",
                            new[] { new Hud.DialogButton("En route !", Hud.ButtonStyle.Yes, () => StartRide(cl, dest, offer, first)) });
                    }
                    else if (patience > 0 && r < 0.8f)
                    {
                        patience--;
                        offer = Mathf.RoundToInt((offer + ask) / 2f / 50f) * 50;
                        Step($"« Massa, ton prix pique ! On fait {offer} ? »");
                    }
                    else
                    {
                        cl.Say("On se capte une autre fois !", SpeechBubble.Neutral);
                    }
                }),
                new Hud.DialogButton("Refuser", Hud.ButtonStyle.No),
            });
        }
        string destination = dest switch
        {
            "Station" => "À la station",
            "Église" => "À l'église",
            "Gare routière" => "À la gare routière",
            _ => $"Au {dest}",
        };
        Step($"« {destination}, tu prends combien ? »");
    }

    private void StartRide(ClientNpc cl, string dest, int price, int first)
    {
        if (price > first) _nego++;
        Clients.Remove(cl);
        cl.QueueFree();
        _lock = null;
        Ride = new RideInfo { Destination = dest, Price = price, FirstOffer = first, FirstFare = cl.FirstFare };
        Moto.SetPassenger(true, cl.ModelIndex);
        Moto.PassengerNode?.BeginRide();
        Moto.PassengerNode?.Say(cl.FirstFare ? "On y va, je suis bien calée !" : "C'est bon, on peut bouger !", SpeechBubble.Happy);
        if (_intro != Intro.Off) SetIntro(Intro.Fare);
        GetTree().CreateTimer(4.0, processAlways: false).Timeout += SpawnClient;
    }

    private void UpdateRide(float dt)
    {
        if (Ride == null) return;
        Ride.Time += dt;
        var p = Moto.PassengerNode;
        if (p != null && p.Comfort <= 0f) { DropOff(); return; }
        var d = Ride.FirstFare ? FirstDropOff : City.Landmarks[Ride.Destination];
        float arrivalSpeed = Ride.FirstFare ? 2.5f : 9f;
        float arrivalRadius = Ride.FirstFare ? 3f : 7f;
        if (Flat(d).DistanceTo(Flat(Moto.GlobalPosition)) < arrivalRadius && Moto.SpeedKmh < arrivalSpeed && !Moto.IsFallen) Arrive();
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
        Hud.ShowFare(Ride.Destination, Ride.Price, paid, tip, Mathf.RoundToInt(comfort));
        _engine?.PlayFare();
        string line = tip > 0 ? "Merci, chauffeur ! Garde la monnaie." : comfort < 50
            ? "On est arrivés, mon dos aussi !" : "C'est ici. Merci, chauffeur !";
        LeavePassengerBubble(line, SpeechBubble.Happy);
        SkipOnboarding();
        EndRide();
    }

    private void DropOff()
    {
        LeavePassengerBubble("Doucement ! Je descends ici.", SpeechBubble.Neutral);
        Hud.Toast("Le client est descendu sans payer");
        EndRide();
        if (_intro != Intro.Off) SetIntro(Intro.Client);
    }

    private void LeavePassengerBubble(string text, Color color)
    {
        var anchor = new Node3D();
        City.AddChild(anchor);
        anchor.GlobalPosition = Moto.PassengerNode?.HeadAnchor?.GlobalPosition ?? Moto.GlobalPosition + Vector3.Up * 2.5f;
        SpeechBubble.Say(anchor, text, color, height: 0f);
        GetTree().CreateTimer(2.5, processAlways: false).Timeout += anchor.QueueFree;
    }

    private void EndRide()
    {
        Ride = null;
        Moto.SetPassenger(false);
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
        if (Ride != null && Moto.PassengerNode != null) Moto.PassengerNode.ApplyComfortLoss(40f);
        GetTree().CreateTimer(2.7).Timeout += () => SayRider("Wèèè, ma moto…", SpeechBubble.Neutral);
    }

    private void OnImpact(float strength, bool front)
    {
        if (strength > 3f && Ride == null && Rng.Chance(0.3f))
            SayRider("Aïe, la bordure !", SpeechBubble.Neutral);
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
        SayRider("Pim pim !", SpeechBubble.Happy);
        foreach (Node n in GetTree().GetNodesInGroup("pedestrian"))
            if (n is Pedestrian p && p.GlobalPosition.DistanceTo(Moto.GlobalPosition) < 10f) p.OnHorn();
    }

    private void SayRider(string text, Color color) => SpeechBubble.Say(Moto.RiderNode?.HeadAnchor, text, color, height: 0f);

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
