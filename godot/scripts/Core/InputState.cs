using Godot;

namespace BananaLand.Core;

/// <summary>
/// Point d'entrée unique des commandes : fusionne les contrôles tactiles (joystick + boutons)
/// et le clavier (actions définies dans project.godot).
/// </summary>
public static class InputState
{
    // Valeurs écrites par l'interface tactile
    public static float TouchSteer;      // -1 (gauche) .. +1 (droite)
    public static bool TouchThrottle;
    public static bool TouchBrake;       // frein combiné (avant 70 % / arrière 30 %)
    public static bool TouchRearBrake;   // frein arrière seul
    public static bool HornRequested;    // impulsion (consommée par la moto)

    // Valeurs lues par la moto
    public static float Steer { get; private set; }
    public static float Throttle { get; private set; }
    public static float FrontBrake { get; private set; }
    public static float RearBrake { get; private set; }

    /// <summary>Bloque les commandes (dialogue ouvert, pause, écran titre).</summary>
    public static bool Locked;
    /// <summary>Pendant que le passager monte / descend : le pilote garde les freins serrés.</summary>
    public static bool HoldBrake;

    public static void Poll()
    {
        if (Locked)
        {
            Steer = 0; Throttle = 0; FrontBrake = HoldBrake ? 1f : 0f; RearBrake = HoldBrake ? 1f : 0f;
            return;
        }

        float kbSteer = Input.GetActionStrength("steer_right") - Input.GetActionStrength("steer_left");
        Steer = Mathf.Clamp(Mathf.Abs(TouchSteer) > Mathf.Abs(kbSteer) ? TouchSteer : kbSteer, -1f, 1f);

        Throttle = Mathf.Max(TouchThrottle ? 1f : 0f, Input.GetActionStrength("accelerate"));

        float combined = TouchBrake ? 1f : 0f;
        FrontBrake = Mathf.Max(combined, Input.GetActionStrength("brake_front"));
        RearBrake = Mathf.Max(Mathf.Max(combined * 0.6f, TouchRearBrake ? 1f : 0f), Input.GetActionStrength("brake_rear"));

        if (Input.IsActionJustPressed("horn")) HornRequested = true;
    }

    public static bool ConsumeHorn()
    {
        bool h = HornRequested;
        HornRequested = false;
        return h && !Locked;
    }
}
