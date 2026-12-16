using System.Collections.Generic;
using System.Linq;
using Godot;

namespace BananaLand.Characters;

internal static class CharacterModels
{
    private static readonly string[] Names = { "f1", "m1", "f2", "m2", "f3" };
    private static readonly PackedScene[] Scenes = new PackedScene[Names.Length];
    private static readonly StandardMaterial3D[] SkinMaterials = new StandardMaterial3D[Names.Length];
    private static readonly Dictionary<Mesh, Skin> FittedHoops = new();
    private static ArrayMesh _temples;
    private static readonly Vector3[][] Soles = new Vector3[Names.Length * 2][];

    internal static int Count => Names.Length;

    internal static Node3D Instantiate(int index)
    {
        Scenes[index] ??= GD.Load<PackedScene>($"res://assets/models/characters/banana/{Names[index]}.glb");
        var model = Scenes[index].Instantiate<Node3D>();
        model.Name = "Model";
        var body = (MeshInstance3D)model.FindChild(index is 1 or 3 ? "SuperHero_Male" : "Superhero_Female", owned: false);
        if (SkinMaterials[index] == null)
        {
            var skin = (StandardMaterial3D)body.Mesh.SurfaceGetMaterial(0).Duplicate();
            // Ces GLB ont un facteur uni en linéaire, sans texture de peau. Ajuster en linéaire
            // avant de rendre à Godot sa couleur d'albédo sRGB, en gardant les nuances du pack.
            if (skin.AlbedoTexture == null)
            {
                Color linear = skin.AlbedoColor.SrgbToLinear();
                skin.AlbedoColor = new Color(linear.R * 0.62f, linear.G * 0.38f, linear.B * 0.27f).LinearToSrgb();
            }
            skin.Roughness = 0.82f;
            skin.MetallicSpecular = 0.26f;
            SkinMaterials[index] = skin;
        }
        body.SetSurfaceOverrideMaterial(0, SkinMaterials[index]);
        if (index is 0 or 2 or 4) FitHoops(model);
        if (index == 2) AddGlassesTemples(model);
        // Les GLB regardent vers +Z, comme la moto et les trajectoires des piétons.
        return model;
    }

    private static void FitHoops(Node3D model)
    {
        foreach (var ring in model.FindChildren("Earring*", "MeshInstance3D", owned: false).OfType<MeshInstance3D>())
        {
            if (!FittedHoops.TryGetValue(ring.Mesh, out var fitted))
            {
                fitted = (Skin)ring.Skin.Duplicate();
                float side = Mathf.Sign(ring.Mesh.GetAabb().GetCenter().X);
                // Le haut de la créole rejoint le lobe dans la pose de repos commune aux trois modèles.
                var offset = new Transform3D(Basis.Identity, new Vector3(-side * 0.031f, 0.05f, -0.021f));
                for (int i = 0; i < fitted.GetBindCount(); i++)
                    if (fitted.GetBindName(i) == "Head")
                        fitted.SetBindPose(i, fitted.GetBindPose(i) * offset);
                FittedHoops.Add(ring.Mesh, fitted);
            }
            ring.Skin = fitted;
        }
    }

    private static void AddGlassesTemples(Node3D model)
    {
        var skeleton = (Skeleton3D)model.FindChildren("*", "Skeleton3D", owned: false)[0];
        var frame = (MeshInstance3D)model.FindChild("Glasses", owned: false);
        if (_temples == null)
        {
            // Les cercles exportés s'arrêtent devant les tempes. Les deux branches
            // rejoignent les oreilles et suivent le même os Head que la monture.
            var surface = new SurfaceTool();
            surface.Begin(Mesh.PrimitiveType.Triangles);
            foreach (float side in new[] { -1f, 1f })
            {
                Vector3 hinge = new(side * 0.110f, 1.431f, 0.151f);
                Vector3 ear = new(side * 0.144f, 1.415f, -0.025f);
                var arm = new BoxMesh { Size = new Vector3(0.008f, 0.009f, hinge.DistanceTo(ear)) };
                surface.AppendFrom(arm, 0, new Transform3D(Basis.LookingAt(ear - hinge), (hinge + ear) * 0.5f));
            }
            surface.SetMaterial(frame.Mesh.SurfaceGetMaterial(0));
            _temples = surface.Commit();
        }
        var attachment = new BoneAttachment3D { BoneName = "Head" };
        skeleton.AddChild(attachment);
        attachment.AddChild(new MeshInstance3D
        {
            Name = "GlassesTemples",
            Mesh = _temples,
            Transform = skeleton.GetBoneGlobalRest(skeleton.FindBone("Head")).AffineInverse(),
        });
    }

    internal static CollisionShape3D StreetCollision(int index)
    {
        // Le volume solide couvre le corps. Les cheveux, bijoux et foulards ne bloquent pas la moto.
        float height = index is 1 or 3 ? 1.4f : 1.36f;
        float radius = index == 3 ? 0.30f : index == 1 ? 0.27f : 0.25f;
        return new CollisionShape3D
        {
            Shape = new CapsuleShape3D { Radius = radius, Height = height },
            Position = Vector3.Up * (height / 2f),
        };
    }

    internal sealed class StreetDetail
    {
        private readonly Node3D _model;
        private readonly (MeshInstance3D Mesh, bool SmallDetail, GeometryInstance3D.ShadowCastingSetting Shadow)[] _meshes;
        private int _tier;
        private double _elapsed;

        internal StreetDetail(Node3D model)
        {
            _model = model;
            _meshes = model.FindChildren("*", "MeshInstance3D", owned: false).OfType<MeshInstance3D>()
                .Select(mesh => (mesh, IsSmallDetail(mesh.Name), mesh.CastShadow)).ToArray();
        }

        private static bool IsSmallDetail(string name) => name.StartsWith("Earring", System.StringComparison.Ordinal)
            || name.StartsWith("Glasses", System.StringComparison.Ordinal) || name is "Chain" or "Headband";

        internal double Update(double delta)
        {
            var camera = _model.GetViewport().GetCamera3D();
            if (camera == null) return 0;
            float distance = _model.GlobalPosition.DistanceSquaredTo(camera.GlobalPosition);
            int tier = distance < 16f * 16f ? 0 : distance < 32f * 32f ? 1 : distance < 48f * 48f ? 2 : 3;
            if (tier != _tier)
            {
                _tier = tier;
                _model.Visible = tier < 3;
                foreach (var (mesh, smallDetail, shadow) in _meshes)
                {
                    mesh.Visible = tier == 0 || !smallDetail;
                    mesh.CastShadow = tier == 0 ? shadow : GeometryInstance3D.ShadowCastingSetting.Off;
                }
                _elapsed = 0;
            }

            if (tier >= 2) return 0;
            _elapsed += delta;
            if (tier == 1 && _elapsed < 1.0 / 12.0) return 0;
            double step = _elapsed;
            _elapsed = 0;
            return step;
        }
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
