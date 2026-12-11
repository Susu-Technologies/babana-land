using System.Linq;
using Godot;

namespace BananaLand.Characters;

internal static class CharacterModels
{
    // Acteurs générés par IA (concept -> TripoSR -> Blender, voir tools/characters/AI_PIPELINE.md),
    // même squelette UE et mêmes 8 animations UAL1 que les anciens chibis de banana/.
    // Modèles fidèles à docs/da/02_personnages.jpg. L'indice 1 (benskineur) est le pilote (Moto.tscn), l'indice 2 le passager par défaut.
    private static readonly string[] Names =
        { "etudiante", "benskineur", "bayam_sellam", "fonctionnaire", "mama_bebe", "jeune_lions", "vieux_papa" };
    private static readonly PackedScene[] Scenes = new PackedScene[Names.Length];
    private static readonly Vector3[][] Soles = new Vector3[Names.Length * 2][];

    internal static int Count => Names.Length;

    /// <summary>Le benskineur (1) est réservé au pilote ; clients, passagers et piétons tirent dans les six autres.</summary>
    internal const int Pilot = 1;
    internal static readonly int[] Townsfolk = { 0, 2, 3, 4, 5, 6 };
    internal static string PathOf(int index) => $"res://assets/models/characters/ai/{Names[index]}.glb";

    internal static bool Exists(int index) => ResourceLoader.Exists(PathOf(index));

    /// <summary>Indice réellement chargeable : si le GLB d'un acteur manque (génération ratée), on retombe
    /// sur le benskineur (1) puis sur le premier modèle présent, sans NullReference.</summary>
    internal static int Resolve(int index)
    {
        index = Mathf.PosMod(index, Names.Length);
        if (Exists(index)) return index;
        if (Exists(1)) return 1;
        for (int i = 0; i < Names.Length; i++) if (Exists(i)) return i;
        return index;
    }

    internal static Node3D Instantiate(int index, bool street = false)
    {
        int wanted = index;
        index = Resolve(index);
        if (index != wanted) GD.PushWarning($"[characters] {PathOf(wanted)} absent, repli sur {Names[index]}");
        Scenes[index] ??= GD.Load<PackedScene>(PathOf(index));
        if (Scenes[index] == null)
        {
            GD.PushError($"[characters] impossible de charger {PathOf(index)}");
            return new Node3D { Name = "Model" };
        }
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

        modelIndex = Resolve(modelIndex);
        index = modelIndex * 2 + (side == "l" ? 0 : 1);
        if (Soles[index] != null) return Soles[index];
        if (model.FindChild("Shoe_" + side, owned: false) is not MeshInstance3D { Mesh: ArrayMesh mesh })
            return Soles[index] = System.Array.Empty<Vector3>();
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
