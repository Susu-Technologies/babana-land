using System;
using System.Threading.Tasks;
using Godot;
using BananaLand.Core;
using BananaLand.Vehicle;

namespace BananaLand.Characters;

/// <summary>
/// Montée et descente du passager, en vrai :
/// MONTÉE — le client marche jusqu'au flanc gauche de la moto (côté trottoir, derrière le pilote),
///   pose la main sur le porte-bagages, enjambe la selle (arc : il monte, passe la jambe et pivote
///   face à la route), s'assoit ; la suspension arrière s'écrase sous son poids. Commandes bloquées pendant ce temps.
/// DESCENTE — à l'arrêt, le passager se lève, enjambe vers la gauche, pose le pied, paie (bulle),
///   puis s'éloigne à pied vers sa destination et disparaît plus loin.
/// Le personnage debout est un modèle de rue (même apparence que le passager assis).
/// </summary>
public static class Boarding
{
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

    /// <summary>Le client marche jusqu'à la moto puis monte. Appelle <paramref name="seated"/> une fois assis.</summary>
    public static async Task Mount(Node host, ClientNpc client, MotoController moto, Action seated)
    {
        InputState.Locked = true; InputState.HoldBrake = true;
        moto.LinearVelocity = new Vector3(0, moto.LinearVelocity.Y, 0);
        client.CollisionLayer = 0;
        client.LookTarget = null;
        foreach (var c in client.GetChildren()) if (c is Label3D l) l.Visible = false;   // le « ! »

        Vector3 side = SidePoint(moto);
        await client.WalkTo(side, 1.6f, timeout: 5f);
        if (!GodotObject.IsInstanceValid(client)) { InputState.Locked = false; InputState.HoldBrake = false; return; }

        // tourné vers l'avant de la moto, puis enjambée en arc jusqu'à la selle
        var tree = host.GetTree();
        Vector3 fwd = moto.GlobalBasis.Z; fwd.Y = 0; fwd = fwd.Normalized();
        float yaw = Mathf.Atan2(fwd.X, fwd.Z);
        Vector3 seat = moto.PassengerNode != null ? moto.PassengerNode.GlobalPosition : moto.GlobalPosition + Vector3.Up;
        Vector3 start = client.GlobalPosition;
        // le modèle debout a son origine aux pieds ; assis, les hanches sont à ~0,5 m au-dessus de l'origine
        Vector3 end = new(seat.X, seat.Y - 0.55f, seat.Z);
        client.PlayIdle();
        float t = 0f;
        float y0 = client.Rotation.Y;
        while (t < MountSeconds)
        {
            await host.ToSignal(tree, SceneTree.SignalName.ProcessFrame);
            if (!GodotObject.IsInstanceValid(client)) break;
            t += (float)host.GetProcessDeltaTime();
            float k = Mathf.Clamp(t / MountSeconds, 0f, 1f);
            float e = k * k * (3f - 2f * k);
            Vector3 p = start.Lerp(end, e) + Vector3.Up * Mathf.Sin(k * Mathf.Pi) * 0.35f;   // la jambe passe au-dessus de la selle
            client.GlobalPosition = p;
            client.Rotation = new Vector3(0, Mathf.LerpAngle(y0, yaw, Mathf.Min(1f, k * 1.6f)), Mathf.Sin(k * Mathf.Pi) * 0.18f);
        }
        if (GodotObject.IsInstanceValid(client)) client.QueueFree();
        // poids du passager : la suspension arrière s'enfonce
        moto.ApplyImpulse(Vector3.Down * 140f, moto.GlobalBasis * new Vector3(0, 0.8f, -0.7f));
        seated?.Invoke();
        await host.ToSignal(tree.CreateTimer(0.25), SceneTreeTimer.SignalName.Timeout);
        InputState.Locked = false; InputState.HoldBrake = false;
    }

    /// <summary>Le passager descend côté gauche puis part à pied vers <paramref name="walkTarget"/>.</summary>
    public static async Task Dismount(Node host, MotoController moto, int modelIndex, Vector3 walkTarget, Action<Node3D> onGround)
    {
        InputState.Locked = true; InputState.HoldBrake = true;
        moto.LinearVelocity = new Vector3(0, moto.LinearVelocity.Y, 0);
        var tree = host.GetTree();
        Vector3 seat = moto.PassengerNode != null ? moto.PassengerNode.GlobalPosition : moto.GlobalPosition + Vector3.Up;
        Vector3 fwd = moto.GlobalBasis.Z; fwd.Y = 0; fwd = fwd.Normalized();
        float yaw = Mathf.Atan2(fwd.X, fwd.Z);

        var walker = new ClientNpc
        {
            ClientName = "Passager", ModelIndex = modelIndex, Name = "PassagerDescendu", Walker = true,
            Rotation = new Vector3(0, yaw, 0),
        };
        World.CityBuilder.Instance.AddChild(walker);
        Vector3 start = new(seat.X, seat.Y - 0.55f, seat.Z);
        Vector3 end = SidePoint(moto);
        walker.GlobalPosition = start;
        moto.SetPassenger(false);
        moto.ApplyImpulse(Vector3.Up * 90f, moto.GlobalBasis * new Vector3(0, 0.8f, -0.7f));

        float t = 0f;
        while (t < DismountSeconds)
        {
            await host.ToSignal(tree, SceneTree.SignalName.ProcessFrame);
            if (!GodotObject.IsInstanceValid(walker)) break;
            t += (float)host.GetProcessDeltaTime();
            float k = Mathf.Clamp(t / DismountSeconds, 0f, 1f);
            float e = k * k * (3f - 2f * k);
            walker.GlobalPosition = start.Lerp(end, e) + Vector3.Up * Mathf.Sin(k * Mathf.Pi) * 0.3f;
            walker.Rotation = new Vector3(0, yaw - Mathf.Sin(k * Mathf.Pi * 0.5f) * 1.2f, -Mathf.Sin(k * Mathf.Pi) * 0.16f);
        }
        InputState.Locked = false; InputState.HoldBrake = false;
        if (!GodotObject.IsInstanceValid(walker)) return;
        walker.Rotation = new Vector3(0, walker.Rotation.Y, 0);
        onGround?.Invoke(walker);   // paiement : la bulle sort du piéton, plus de la moto
        await host.ToSignal(tree.CreateTimer(1.4), SceneTreeTimer.SignalName.Timeout);
        if (!GodotObject.IsInstanceValid(walker)) return;
        await walker.WalkTo(walkTarget, 1.25f, timeout: 9f);
        if (GodotObject.IsInstanceValid(walker)) walker.QueueFree();
    }
}
