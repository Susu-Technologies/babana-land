using System.Linq;
using Godot;

namespace BananaLand.Characters;

internal static class CharacterModels
{
    private static readonly string[] Names = { "f1", "m1", "f2", "m2", "f3" };
    private static readonly PackedScene[] Scenes = new PackedScene[Names.Length];
    private static readonly Vector3[][] Soles = new Vector3[Names.Length * 2][];

    internal static int Count => Names.Length;

    internal static Node3D Instantiate(int index, bool street = false)
    {
        Scenes[index] ??= GD.Load<PackedScene>($"res://assets/models/characters/banana/{Names[index]}.glb");
        var model = Scenes[index].Instantiate<Node3D>();
        model.Name = "Model";
        // Les GLB regardent vers +Z, comme la moto et les trajectoires des piétons.
        if (street)
            foreach (var child in model.FindChildren("*", "MeshInstance3D", owned: false))
            {
                var mesh = (MeshInstance3D)child;
                mesh.VisibilityRangeEnd = 55f;
                mesh.VisibilityRangeEndMargin = 4f;
            }
        return model;
    }

    internal static bool IsNearCamera(Node3D npc)
    {
        const float animationDistance = 35f;
        var camera = npc.GetViewport().GetCamera3D();
        return camera != null && npc.GlobalPosition.DistanceSquaredTo(camera.GlobalPosition) < animationDistance * animationDistance;
    }

    internal static Vector3[] SolePoints(int modelIndex, Node3D model, string side)
    {
        int index = modelIndex * 2 + (side == "l" ? 0 : 1);
        if (Soles[index] != null) return Soles[index];

        var shoe = (MeshInstance3D)model.FindChild("Shoe_" + side, owned: false);
        var mesh = (ArrayMesh)shoe.Mesh;
        Aabb bounds = mesh.GetAabb();
        var points = new Vector3?[8];
        for (int surface = 0; surface < mesh.GetSurfaceCount(); surface++)
        {
            foreach (Vector3 point in mesh.SurfaceGetArrays(surface)[(int)Mesh.ArrayType.Vertex].AsVector3Array())
            {
                int row = Mathf.Clamp((int)((point.Z - bounds.Position.Z) / bounds.Size.Z * 4f), 0, 3);
                int column = point.X > bounds.GetCenter().X ? 1 : 0;
                int sample = row * 2 + column;
                if (points[sample] == null || point.Y < points[sample].Value.Y) points[sample] = point;
            }
        }
        return Soles[index] = points.Where(p => p.HasValue).Select(p => p.Value).ToArray();
    }
}
