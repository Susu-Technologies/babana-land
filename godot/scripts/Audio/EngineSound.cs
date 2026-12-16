using Godot;
using BananaLand.Vehicle;

namespace BananaLand.Audio;

/// <summary>
/// Son moteur 125 cm³ synthétisé (dent de scie + carré filtrés) dont la fréquence suit la vitesse
/// et les gaz, klaxon deux tons et signal court de paiement.
/// </summary>
public partial class EngineSound : AudioStreamPlayer
{
    [Export] public NodePath MotoPath;
    private MotoController _moto;
    private AudioStreamGeneratorPlayback _pb;
    private float _phase1, _phase2, _lp, _freq = 40f, _gain;
    private float _hornTime, _hornPhase;
    private AudioStreamPlayer _fare;
    private const float Rate = 22050f;

    public override void _Ready()
    {
        _moto = GetNodeOrNull<MotoController>(MotoPath);
        Stream = new AudioStreamGenerator { MixRate = Rate, BufferLength = 0.12f };
        VolumeDb = -6f;
        Play();
        _pb = GetStreamPlayback() as AudioStreamGeneratorPlayback;
        _fare = new AudioStreamPlayer
        {
            Stream = GD.Load<AudioStream>("res://assets/audio/bump_light.ogg"),
            VolumeDb = -9f,
            ProcessMode = ProcessModeEnum.Always,
        };
        AddChild(_fare);
    }

    public void Horn() => _hornTime = 0.35f;

    public override void _ExitTree()
    {
        Stop();
        _pb?.Dispose();
        _pb = null;
    }

    public void PlayFare()
    {
        _fare.PitchScale = 1.8f;
        _fare.Play();
        GetTree().CreateTimer(0.10).Timeout += () =>
        {
            if (!IsInstanceValid(_fare)) return;
            _fare.PitchScale = 2.4f;
            _fare.Play();
        };
    }

    public override void _Process(double delta)
    {
        if (_pb == null || _moto == null) return;
        bool paused = GetTree().Paused;
        float throttle = Core.InputState.Throttle;
        float speed = _moto.SpeedKmh / 60f;
        // boîte simulée : le régime retombe à chaque "rapport"
        float gear = Mathf.PosMod(speed * 3.2f, 1f);
        float targetFreq = 38f + (gear * 0.6f + speed * 0.4f) * 95f + throttle * 14f;
        float targetGain = paused || _moto.IsFallen ? 0f : 0.10f + throttle * 0.12f;
        int frames = _pb.GetFramesAvailable();
        for (int i = 0; i < frames; i++)
        {
            _freq += (targetFreq - _freq) * 0.0008f;
            _gain += (targetGain - _gain) * 0.0005f;
            _phase1 = Mathf.PosMod(_phase1 + _freq / Rate, 1f);
            _phase2 = Mathf.PosMod(_phase2 + _freq * 0.5f / Rate, 1f);
            float raw = (_phase1 * 2f - 1f) * 0.6f + (_phase2 < 0.5f ? 0.4f : -0.4f);
            _lp += (raw - _lp) * 0.12f;           // passe-bas simple
            float s = _lp * _gain;
            if (_hornTime > 0f)
            {
                float hf = _hornTime > 0.18f ? 440f : 370f;
                _hornPhase = Mathf.PosMod(_hornPhase + hf / Rate, 1f);
                s += (_hornPhase < 0.5f ? 0.18f : -0.18f);
                _hornTime -= 1f / Rate;
            }
            _pb.PushFrame(new Vector2(s, s));
        }
    }
}
