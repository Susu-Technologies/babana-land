using System.Threading.Tasks;
using Godot;

namespace BananaLand.Characters;

/// <summary>
/// Planche de contrôle des acteurs : tous les modèles côte à côte, de face puis de dos, en Idle et en marche.
/// <c>godot --path . res://tools/characters/CharacterSheet.tscn -- --shots-dir=/chemin</c>
/// </summary>
public partial class CharacterSheet : Node3D
{
    private string _dir = "user://screenshots";
    private readonly System.Collections.Generic.List<(HumanoidRig rig, int index)> _rigs = new();

    public override void _Ready()
    {
        foreach (var a in OS.GetCmdlineUserArgs())
            if (a.StartsWith("--shots-dir=")) _dir = a.Substring("--shots-dir=".Length);
        _dir = ProjectSettings.GlobalizePath(_dir);
        DirAccess.MakeDirRecursiveAbsolute(_dir);

        var env = new Godot.Environment
        {
            BackgroundMode = Godot.Environment.BGMode.Color,
            BackgroundColor = new Color(0.78f, 0.83f, 0.9f),
            AmbientLightSource = Godot.Environment.AmbientSource.Color,
            AmbientLightColor = new Color(0.85f, 0.85f, 0.9f),
            AmbientLightEnergy = 0.55f,
            TonemapMode = Godot.Environment.ToneMapper.Filmic,
        };
        AddChild(new WorldEnvironment { Environment = env });
        var sun = new DirectionalLight3D { LightEnergy = 1.25f, ShadowEnabled = true };
        AddChild(sun);
        sun.RotationDegrees = new Vector3(-50, 25, 0);
        var ground = new MeshInstance3D
        {
            Mesh = new PlaneMesh { Size = new Vector2(30, 30) },
            MaterialOverride = new StandardMaterial3D { AlbedoColor = new Color(0.42f, 0.33f, 0.25f) },
        };
        AddChild(ground);

        int n = CharacterModels.Count;
        for (int i = 0; i < n; i++)
        {
            var holder = new Node3D { Position = new Vector3((i - (n - 1) / 2f) * 0.95f, 0, 0) };
            AddChild(holder);
            if (!ResourceLoader.Exists(CharacterModels.PathOf(i))) continue;
            var model = CharacterModels.Instantiate(i);
            holder.AddChild(model);
            var rig = new HumanoidRig(model);
            _rigs.Add((rig, i));
        }
        _ = Run();
    }

    private void Pose(string clip, float phase)
    {
        foreach (var (rig, index) in _rigs)
        {
            rig.Skeleton.ResetBonePoses();
            rig.Play(clip, phase: phase);
            rig.Anim.Advance(0);
            rig.GroundShoes(index);
        }
    }

    private async Task Shot(Camera3D cam, string name)
    {
        cam.Current = true;
        for (int i = 0; i < 3; i++) await ToSignal(RenderingServer.Singleton, RenderingServer.SignalName.FramePostDraw);
        var img = GetViewport().GetTexture().GetImage();
        string path = $"{_dir}/{name}.png";
        GD.Print($"[sheet] {path} {img.SavePng(path)}");
    }

    private Camera3D Cam(Vector3 pos, Vector3 look, float fov)
    {
        var cam = new Camera3D { Fov = fov };
        AddChild(cam);
        cam.GlobalPosition = pos;
        cam.LookAt(look, Vector3.Up);
        return cam;
    }

    private async Task Run()
    {
        await ToSignal(GetTree(), SceneTree.SignalName.ProcessFrame);
        Pose(HumanoidRig.Idle, 0.2f);
        await Shot(Cam(new Vector3(0, 1.15f, 6.2f), new Vector3(0, 0.78f, 0), 48f), "planche_face_idle");
        await Shot(Cam(new Vector3(0, 1.15f, -6.2f), new Vector3(0, 0.78f, 0), 48f), "planche_dos_idle");
        await Shot(Cam(new Vector3(3.6f, 1.25f, 4.8f), new Vector3(-0.3f, 0.78f, 0), 50f), "planche_trois_quarts_idle");
        Pose(HumanoidRig.Walk, 0.25f);
        await Shot(Cam(new Vector3(-4.5f, 1.2f, 5.4f), new Vector3(0, 0.8f, 0), 50f), "planche_marche");
        Pose(HumanoidRig.Talk, 0.4f);
        await Shot(Cam(new Vector3(-1.45f, 1.3f, 3.0f), new Vector3(-1.45f, 1.0f, 0), 45f), "gros_plan_visages_gauche");
        await Shot(Cam(new Vector3(1.45f, 1.3f, 3.0f), new Vector3(1.45f, 1.0f, 0), 45f), "gros_plan_visages_droite");
        GetTree().Quit();
    }
}
