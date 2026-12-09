using Godot;

namespace MotoYaounde.Characters;

/// <summary>
/// Personnage riggé assis sur la moto (pilote ou passager).
/// La pose assise est construite à partir de la pose de repos du modèle, puis le haut du corps
/// est animé par des ressorts amortis (colonne, tête, rebond du bassin) pilotés par
/// l'accélération mesurée à la selle : il se penche au freinage, sursaute sur les bosses,
/// la tête "suit" avec un temps de retard.
/// </summary>
public partial class SeatedCharacter : Node3D
{
    public enum HandPose { Handlebar, Thighs }

    [ExportGroup("Pose")]
    [Export] public HandPose Hands = HandPose.Handlebar;
    [Export] public float ThighPitchDeg = -82f;
    [Export] public float ThighSpreadDeg = 12f;
    [Export] public float KneeDeg = 100f;
    [Export] public float TorsoLeanDeg = 14f;

    [ExportGroup("Ressorts (réaction aux secousses)")]
    [Export] public float Gain = 1f;          // pilote : ~0.5 (il se tient), passager : 1
    [Export] public float PitchStiffness = 60f, PitchDamping = 8f, PitchGain = 2.1f;
    [Export] public float RollStiffness = 50f, RollDamping = 7f, RollGain = 0.8f;
    [Export] public float BounceStiffness = 400f, BounceDamping = 18f, BounceGain = 0.33f;
    [Export] public float HeadStiffness = 90f, HeadDamping = 7f, HeadGain = 1.5f, HeadVerticalGain = 0.4f;

    protected HumanoidRig Rig;
    private float _p, _pv, _r, _rv, _y, _yv, _h, _hv;
    private Vector3 _acc;

    public override void _Ready()
    {
        // Attendre une frame : le squelette importé doit être dans l'arbre avec ses transformations finales.
        CallDeferred(MethodName.BuildPose);
    }

    private void BuildPose()
    {
        Rig = new HumanoidRig(this);
        if (!Rig.IsValid)
        {
            GD.PushWarning($"{Name}: squelette introuvable, pose assise ignorée.");
            return;
        }
        Rig.StopAnimation();
        var x = Vector3.Right;   // +X = gauche du personnage
        var z = Vector3.Back;    // +Z = devant

        // Jambes à califourchon
        Rig.RotateDeg(Rig.LUpLeg, z, ThighSpreadDeg);
        Rig.RotateDeg(Rig.RUpLeg, z, -ThighSpreadDeg);
        Rig.RotateDeg(Rig.LUpLeg, x, ThighPitchDeg);
        Rig.RotateDeg(Rig.RUpLeg, x, ThighPitchDeg);
        Rig.RotateDeg(Rig.LLeg, x, KneeDeg);
        Rig.RotateDeg(Rig.RLeg, x, KneeDeg);
        Rig.RotateDeg(Rig.LFoot, x, -12f);
        Rig.RotateDeg(Rig.RFoot, x, -12f);

        // Buste
        Rig.RotateDeg(Rig.SpineLow, x, TorsoLeanDeg * 0.6f);
        Rig.RotateDeg(Rig.SpineMid, x, TorsoLeanDeg * 0.4f);
        Rig.RotateDeg(Rig.Head, x, -TorsoLeanDeg * 0.6f); // regarde devant

        // Bras
        if (Hands == HandPose.Handlebar)
        {
            // mains sur les poignées (vérifié sur captures : -62° laissait les mains sur le réservoir)
            Rig.RotateDeg(Rig.LArm, z, -26f);
            Rig.RotateDeg(Rig.RArm, z, 26f);
            Rig.RotateDeg(Rig.LArm, x, -74f);
            Rig.RotateDeg(Rig.RArm, x, -74f);
            Rig.RotateDeg(Rig.LForeArm, x, -8f);
            Rig.RotateDeg(Rig.RForeArm, x, -8f);
        }
        else
        {
            Rig.RotateDeg(Rig.LArm, z, -28f);
            Rig.RotateDeg(Rig.RArm, z, 28f);
            Rig.RotateDeg(Rig.LArm, x, -22f);
            Rig.RotateDeg(Rig.RArm, x, -22f);
            Rig.RotateDeg(Rig.LForeArm, x, -55f);
            Rig.RotateDeg(Rig.RForeArm, x, -55f);
        }
        Rig.SavePose();
    }

    /// <summary>Accélération de la selle dans le repère moto (+X gauche, +Y haut, +Z avant).</summary>
    public virtual void FeedAcceleration(Vector3 acc, float dt) => _acc = acc;

    public override void _Process(double delta)
    {
        if (Rig == null || !Rig.IsValid || !Visible) return;
        float dt = Mathf.Min((float)delta, 1f / 30f);
        Vector3 a = _acc * Gain;

        // Ressorts amortis (Euler semi-implicite)
        _pv += (-PitchStiffness * _p - PitchDamping * _pv + -a.Z * PitchGain) * dt; _p += _pv * dt;
        _rv += (-RollStiffness * _r - RollDamping * _rv + a.X * RollGain) * dt; _r += _rv * dt;
        _yv += (-BounceStiffness * _y - BounceDamping * _yv - a.Y * BounceGain) * dt; _y += _yv * dt;
        _hv += (-HeadStiffness * _h - HeadDamping * _hv + -a.Z * HeadGain - _yv * HeadVerticalGain * 4f) * dt; _h += _hv * dt;
        _p = Mathf.Clamp(_p, -0.35f, 0.6f);
        _r = Mathf.Clamp(_r, -0.35f, 0.35f);
        _y = Mathf.Clamp(_y, -0.05f, 0.12f);
        _h = Mathf.Clamp(_h, -0.5f, 0.6f);

        Rig.RestorePose();
        var x = Vector3.Right; var z = Vector3.Back;
        Rig.Rotate(Rig.SpineLow, x, _p * 0.6f);
        Rig.Rotate(Rig.SpineLow, z, _r * 0.7f);
        Rig.Rotate(Rig.SpineMid, x, _p * 0.4f);
        Rig.Rotate(Rig.SpineMid, z, _r * 0.3f);
        Rig.Rotate(Rig.Neck, x, _h * 0.4f);
        Rig.Rotate(Rig.Head, x, _h * 0.6f);
        Rig.Rotate(Rig.Head, z, _r * 0.5f);
        Rig.OffsetHips(new Vector3(0, Mathf.Max(_y, -0.02f), 0));
    }

    /// <summary>Valeurs actuelles des ressorts (pour la caméra / debug).</summary>
    public Vector4 SpringState => new(_p, _r, _y, _h);
}
