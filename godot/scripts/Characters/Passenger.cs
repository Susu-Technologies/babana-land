using System;
using Godot;
using BananaLand.Vehicle;

namespace BananaLand.Characters;

/// <summary>
/// Passager assis derrière le pilote. Mesure ce qu'il subit (secousses verticales,
/// freinages, virages, vitesse) et réagit en bulles. Sa jauge de confort fait baisser
/// le prix payé à l'arrivée (voir GameManager).
/// </summary>
public partial class Passenger : SeatedCharacter
{
    [ExportGroup("Seuils de réaction (m/s²)")]
    [Export] public float JoltSoft = 25f;      // secousse verticale (atterrissage, trou) : « Doucement ! »
    [Export] public float JoltHard = 45f;      // « Aïe, mon dos ! »
    [Export] public float ImpactSoft = 1.8f;   // choc de roue (m/s de compression) : trottoir, dos-d'âne
    [Export] public float ImpactHard = 3.8f;
    [Export] public float BrakeLimit = 6.5f;
    [Export] public float LateralLimit = 6f;
    [Export] public float SpeedLimitKmh = 55f;

    public float Comfort { get; private set; } = 100f;
    public bool Complained { get; private set; }
    public float PeakJolt { get; private set; }

    /// <summary>(texte, perte de confort)</summary>
    public event Action<string, float> Reaction;

    private MotoController _moto;
    private float _cooldown;
    private float _speedingTime;
    private float _joltWindow;

    private static readonly string[] Soft = { "Massa, doucement !", "Eh, le dos-d'âne !", "Mon frère, doucement !" };
    private static readonly string[] Hard = { "Wèèè, mon dos !", "Eh Jésus, mon dos !", "Tu veux me tuer ?", "Ma colonne !" };
    private static readonly string[] Brake = { "Eh, j'ai failli glisser !", "Massa, préviens quand tu freines !" };
    private static readonly string[] Lateral = { "Eh, on penche fort !", "Tu nous fais le Grand Prix ?" };
    private static readonly string[] Fast = { "On n'est pas pressés, hein !", "Ralentis, le quartier est petit !" };

    public override void _Ready()
    {
        base._Ready();
        Hands = HandPose.Thighs;
        for (Node n = GetParent(); n != null; n = n.GetParent())
            if (n is MotoController m) { _moto = m; break; }
        if (_moto != null) _moto.Impact += OnMotoImpact;
    }

    private float _sinceImpact = 10f;

    /// <summary>Choc mesuré à la roue (bordure, dos-d'âne, bord de trou) : réaction immédiate.</summary>
    private void OnMotoImpact(float strength, bool front)
    {
        if (!Visible || (_moto?.IsFallen ?? false)) return;
        _sinceImpact = 0f;
        // la roue arrière est juste sous le passager : il la sent davantage ; à basse vitesse
        // le pneu et la fourche absorbent une bonne partie du choc.
        float speedFactor = Mathf.Clamp((_moto?.SpeedKmh ?? 20f) / 18f, 0.55f, 1.4f);
        float felt = strength * (front ? 0.6f : 1.0f) * speedFactor;
        if (felt > ImpactHard && _cooldown < 0.8f) React(Core.Rng.Pick(Hard), 15f);
        else if (felt > ImpactSoft && _cooldown <= 0f) React(Core.Rng.Pick(Soft), 6f);
    }

    public void BeginRide()
    {
        Comfort = 100f;
        Complained = false;
        _cooldown = 1.5f;
        _speedingTime = 0f;
        _joltWindow = 0f;
        _sinceImpact = 10f;
        PeakJolt = 0f;
    }

    public void ApplyComfortLoss(float amount, bool complain = true)
    {
        Comfort = Mathf.Clamp(Comfort - amount, 0f, 100f);
        if (complain) Complained = true;
    }

    public override void FeedAcceleration(Vector3 acc, float dt)
    {
        base.FeedAcceleration(acc, dt);
        if (!Visible) return;
        _cooldown -= dt;
        _joltWindow = Mathf.Max(_joltWindow - dt * 60f, Mathf.Abs(acc.Y));
        PeakJolt = Mathf.Max(PeakJolt, Mathf.Abs(acc.Y));

        float speedKmh = _moto?.SpeedKmh ?? 0f;
        _speedingTime = speedKmh > SpeedLimitKmh ? _speedingTime + dt : 0f;
        Comfort = Mathf.Min(100f, Comfort + 0.25f * dt); // il se détend quand c'est calme

        _sinceImpact += dt;
        if (_cooldown > 0f || (_moto?.IsFallen ?? false)) return;
        if (_joltWindow > JoltHard) React(Core.Rng.Pick(Hard), 15f);
        else if (_joltWindow > JoltSoft) React(Core.Rng.Pick(Soft), 6f);
        else if (-acc.Z > BrakeLimit && _sinceImpact > 0.6f) React(Core.Rng.Pick(Brake), 8f);
        else if (Mathf.Abs(acc.X) > LateralLimit) React(Core.Rng.Pick(Lateral), 6f);
        else if (_speedingTime > 2f) { React(Core.Rng.Pick(Fast), 5f); _speedingTime = 0f; }
    }

    private void React(string text, float loss)
    {
        _cooldown = 1.6f;
        _joltWindow = 0f;
        ApplyComfortLoss(loss);
        Say(text, loss >= 10f ? SpeechBubble.Angry : SpeechBubble.Neutral);
        Reaction?.Invoke(text, loss);
    }

    internal void Say(string text, Color color) => SpeechBubble.Say(HeadAnchor, text, color, height: 0f, life: 2.7f);
}
