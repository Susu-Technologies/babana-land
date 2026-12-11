using System;
using System.Threading.Tasks;
using Godot;
using BananaLand.Core;
using BananaLand.Vehicle;

namespace BananaLand.Characters;

/// <summary>
/// Montée et descente du passager, en vrai :
/// MONTÉE — la moto s'immobilise ; le client fait le tour par l'arrière jusqu'au flanc le plus proche,
///   se tourne dans le sens de la moto, pose la main sur la selle, lève la jambe (IK), l'enjambe et s'assoit ;
///   la suspension arrière s'affaisse sous son poids. Moto tenue (<see cref="InputState.Parked"/>) pendant ce temps.
/// DESCENTE — à l'arrêt, le passager se lève, enjambe vers la gauche, pose le pied, paie (bulle),
///   puis s'éloigne à pied vers sa destination et disparaît plus loin.
/// Le personnage debout est un modèle de rue (même apparence que le passager assis).
/// </summary>
public static class Boarding
{
    public static bool Trace;
    private static void T(string m) { if (Trace) GD.Print("[boarding] " + m); }
    public const float MountSeconds = 1.1f, DismountSeconds = 0.9f;

    /// <summary>Point au sol à côté de la moto, côté gauche, au niveau de la selle passager.</summary>
    public static Vector3 SidePoint(MotoController moto, float side = -1f)
    {
        var xf = moto.GlobalTransform;
        Vector3 right = -xf.Basis.X;                 // la moto regarde vers +Z : sa droite est -X local
        Vector3 p = xf.Origin + right * side * 0.62f + xf.Basis.Z * -0.62f;
        p.Y = CityHeight(p);
        return p;
    }

    private static float CityHeight(Vector3 p) => World.CityBuilder.Instance?.Map.Height(p.X, p.Z) ?? p.Y;

    /// <summary>Côté de la moto où se trouve un point : −1 gauche, +1 droite.</summary>
    public static float SideOf(MotoController moto, Vector3 p)
    {
        Vector3 right = -moto.GlobalBasis.X;
        return (p - moto.GlobalPosition).Dot(right) >= 0f ? 1f : -1f;
    }

    private static async Task Frame(Node host) => await host.ToSignal(host.GetTree(), SceneTree.SignalName.ProcessFrame);
    private static float Smooth(float k) { k = Mathf.Clamp(k, 0f, 1f); return k * k * (3f - 2f * k); }

    /// <summary>
    /// Montée : la moto s'immobilise, le client fait le tour jusqu'au flanc le plus proche (derrière le pilote),
    /// pose la main sur la selle, lève la jambe, l'enjambe et s'assoit. Appelle <paramref name="seated"/> une fois assis.
    /// </summary>
    public static async Task Mount(Node host, ClientNpc client, MotoController moto, Action seated)
    {
        InputState.Parked = true;
        try
        {
            client.CollisionLayer = 0;
            client.LookTarget = null;
            foreach (var c in client.GetChildren()) if (c is Label3D l) l.Visible = false;   // le « ! »

            // la moto finit de s'arrêter avant que le client approche (≤ 1,5 s)
            for (float w = 0; w < 1.5f && moto.LinearVelocity.Length() > 0.3f; w += (float)host.GetProcessDeltaTime()) await Frame(host);
            if (!GodotObject.IsInstanceValid(client)) return;

            float side = SideOf(moto, client.GlobalPosition);
            // s'il est devant la moto, il passe par l'arrière plutôt que de couper devant la roue
            Vector3 rel = moto.GlobalBasis.Inverse() * (client.GlobalPosition - moto.GlobalPosition);
            if (rel.Z > -0.3f)
            {
                Vector3 behind = moto.GlobalPosition + moto.GlobalBasis.Z * -1.6f + (-moto.GlobalBasis.X) * side * 0.9f;
                behind.Y = CityHeight(behind);
                if (rel.Z > 1.2f)   // devant : contourne en restant sur son côté
                {
                    Vector3 abeam = moto.GlobalPosition + (-moto.GlobalBasis.X) * side * 1.1f;
                    abeam.Y = CityHeight(abeam);
                    await client.WalkTo(abeam, 1.5f, timeout: 3f);
                }
                else await client.WalkTo(behind, 1.5f, timeout: 3f);
            }
            Vector3 sidePt = SidePoint(moto, side);
            T($"côté={side} rel={rel} vers {sidePt}");
            await client.WalkTo(sidePt, 1.4f, timeout: 4f);
            T($"arrivé à {client.GlobalPosition}");
            if (!GodotObject.IsInstanceValid(client)) return;

            Vector3 fwd = moto.GlobalBasis.Z; fwd.Y = 0; fwd = fwd.Normalized();
            float yaw = Mathf.Atan2(fwd.X, fwd.Z);
            client.PlayIdle();
            // 1) se tourne dans le sens de la moto et pose la main sur la selle
            float y0 = client.Rotation.Y;
            for (float t = 0; t < 0.35f; t += (float)host.GetProcessDeltaTime())
            {
                await Frame(host); if (!GodotObject.IsInstanceValid(client)) return;
                float k = Smooth(t / 0.35f);
                client.Rotation = new Vector3(0, Mathf.LerpAngle(y0, yaw, k), 0);
                client.HandOnSeat = k;
            }
            client.SwingSide = -side;   // moto à droite du client quand il est à gauche de la moto
            // 2) lève la jambe, l'enjambe en se hissant, puis 3) se pose sur la selle
            Vector3 start = client.GlobalPosition;
            Vector3 seat = moto.PassengerNode != null ? moto.PassengerNode.GlobalPosition : moto.GlobalPosition + Vector3.Up;
            Vector3 end = new(seat.X, seat.Y - 0.55f, seat.Z);
            for (float t = 0; t < MountSeconds; t += (float)host.GetProcessDeltaTime())
            {
                await Frame(host); if (!GodotObject.IsInstanceValid(client)) return;
                float k = Mathf.Clamp(t / MountSeconds, 0f, 1f);
                client.LegSwing = Mathf.Sin(Mathf.Clamp(k * 1.25f, 0f, 1f) * Mathf.Pi);   // jambe haute au milieu de l'enjambée
                float shift = Smooth((k - 0.25f) / 0.75f);                                    // le corps glisse vers la selle après le lever de jambe
                client.GlobalPosition = start.Lerp(end, shift) + Vector3.Up * Mathf.Sin(shift * Mathf.Pi) * 0.12f;
                client.Rotation = new Vector3(0, yaw, side * 0.12f * Mathf.Sin(k * Mathf.Pi));
            }
            T("assis");
            if (GodotObject.IsInstanceValid(client)) client.QueueFree();
            seated?.Invoke();   // le poids du passager (masse) affaisse la suspension arrière
            await host.ToSignal(host.GetTree().CreateTimer(0.3), SceneTreeTimer.SignalName.Timeout);
        }
        finally { InputState.Parked = false; }
    }

    /// <summary>
    /// Descente (moto arrêtée) : le passager se lève, enjambe vers le côté trottoir, pose le pied,
    /// déclenche <paramref name="onGround"/> (paiement…) puis s'éloigne à pied vers <paramref name="walkTarget"/>.
    /// </summary>
    public static async Task Dismount(Node host, MotoController moto, int modelIndex, Vector3 walkTarget, Action<Node3D> onGround, float side = -1f)
    {
        ClientNpc walker = null;
        InputState.Parked = true;
        try
        {
            Vector3 seat = moto.PassengerNode != null ? moto.PassengerNode.GlobalPosition : moto.GlobalPosition + Vector3.Up;
            Vector3 fwd = moto.GlobalBasis.Z; fwd.Y = 0; fwd = fwd.Normalized();
            float yaw = Mathf.Atan2(fwd.X, fwd.Z);
            walker = new ClientNpc { ClientName = "Passager", ModelIndex = modelIndex, Name = "PassagerDescendu", Walker = true, Rotation = new Vector3(0, yaw, 0) };
            World.CityBuilder.Instance.AddChild(walker);
            // en fin de descente la moto est du côté opposé à la marche : c'est la jambe côté moto
            // (celle qui était de l'autre côté de la selle) qui repasse, l'autre pied est déjà au sol
            walker.SwingSide = -side;
            Vector3 start = new(seat.X, seat.Y - 0.55f, seat.Z);
            Vector3 end = SidePoint(moto, side);
            walker.GlobalPosition = start;
            walker.HandOnSeat = 1f;
            moto.SetPassenger(false);
            for (float t = 0; t < DismountSeconds; t += (float)host.GetProcessDeltaTime())
            {
                await Frame(host); if (!GodotObject.IsInstanceValid(walker)) return;
                float k = Mathf.Clamp(t / DismountSeconds, 0f, 1f);
                float shift = Smooth(k / 0.7f);                                   // glisse d'abord sur le côté…
                walker.LegSwing = Mathf.Sin(Mathf.Clamp((k - 0.1f) / 0.9f, 0f, 1f) * Mathf.Pi);   // …puis la jambe repasse au-dessus de la selle
                walker.HandOnSeat = 1f - Smooth((k - 0.6f) / 0.4f);
                walker.GlobalPosition = start.Lerp(end, shift) + Vector3.Up * Mathf.Sin(shift * Mathf.Pi) * 0.1f;
                walker.Rotation = new Vector3(0, yaw, -side * 0.12f * Mathf.Sin(k * Mathf.Pi));
            }
            walker.LegSwing = 0f; walker.HandOnSeat = 0f;
            walker.Rotation = new Vector3(0, yaw, 0);
        }
        finally { InputState.Parked = false; }
        if (!GodotObject.IsInstanceValid(walker)) return;
        onGround?.Invoke(walker);   // paiement : la bulle sort du piéton, plus de la moto
        await host.ToSignal(host.GetTree().CreateTimer(1.4), SceneTreeTimer.SignalName.Timeout);
        if (!GodotObject.IsInstanceValid(walker)) return;
        await walker.WalkTo(walkTarget, 1.25f, timeout: 9f);
        if (GodotObject.IsInstanceValid(walker)) walker.QueueFree();
    }

    /// <summary>Après une chute : le passager se relève à côté de la moto et s'en va.</summary>
    public static async Task ThrownOff(Node host, MotoController moto, int modelIndex, Action<Node3D> onGround)
    {
        float side = -1f;
        Vector3 p = SidePoint(moto, side) + (-moto.GlobalBasis.X) * side * 0.8f;
        p.Y = CityHeight(p);
        var walker = new ClientNpc { ClientName = "Passager", ModelIndex = modelIndex, Name = "PassagerTombe", Walker = true };
        World.CityBuilder.Instance.AddChild(walker);
        walker.GlobalPosition = p;
        walker.LookAt(new Vector3(moto.GlobalPosition.X, p.Y, moto.GlobalPosition.Z), Vector3.Up, true);
        moto.SetPassenger(false);
        onGround?.Invoke(walker);
        await host.ToSignal(host.GetTree().CreateTimer(2.0), SceneTreeTimer.SignalName.Timeout);
        if (!GodotObject.IsInstanceValid(walker)) return;
        Vector3 away = p + (p - moto.GlobalPosition).Normalized() * 3f + moto.GlobalBasis.Z * -8f;
        away.Y = CityHeight(away);
        await walker.WalkTo(away, 1.4f, timeout: 9f);
        if (GodotObject.IsInstanceValid(walker)) walker.QueueFree();
    }
}
