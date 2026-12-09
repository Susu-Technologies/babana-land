using System;
using Godot;

namespace MotoYaounde.World;

/// <summary>Planche à clous sur la chaussée : risque de crevaison quand la moto passe dessus.</summary>
public partial class NailHazard : Area3D
{
    public static event Action<NailHazard> MotoEntered;
    private float _cooldown;

    public override void _Ready()
    {
        CollisionLayer = 1 << 4;
        CollisionMask = 1 << 1; // moto
        Monitoring = true;
        BodyEntered += b =>
        {
            if (_cooldown > 0f || b is not Vehicle.MotoController) return;
            _cooldown = 6f;
            MotoEntered?.Invoke(this);
        };
    }

    public override void _Process(double delta) => _cooldown -= (float)delta;
}
