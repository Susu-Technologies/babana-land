using System;
using System.Collections.Generic;
using System.Linq;
using Godot;

namespace MotoYaounde.Characters;

/// <summary>
/// Accès simplifié au squelette d'un personnage riggé (noms de type Mixamo / Grab3D / Rigify).
/// Les rotations sont données dans le repère du nœud racine du personnage
/// (+X = gauche du personnage, +Y = haut, +Z = devant), puis converties en pose locale d'os.
/// </summary>
public sealed class HumanoidRig
{
    public readonly Skeleton3D Skeleton;
    public readonly Node3D Root;
    public readonly AnimationPlayer Anim;
    public int Hips = -1, SpineLow = -1, SpineMid = -1, Chest = -1, Neck = -1, Head = -1;
    public int LUpLeg = -1, RUpLeg = -1, LLeg = -1, RLeg = -1, LFoot = -1, RFoot = -1;
    public int LArm = -1, RArm = -1, LForeArm = -1, RForeArm = -1;

    private readonly Basis _skelFromRoot;
    private readonly float _unitScale;
    private Quaternion[] _savedRot;
    private Vector3 _savedHipsPos;

    public bool IsValid => Skeleton != null && Hips >= 0;

    public HumanoidRig(Node3D root)
    {
        Root = root;
        Skeleton = FindFirst<Skeleton3D>(root);
        Anim = FindFirst<AnimationPlayer>(root);
        if (Skeleton == null) return;

        Hips = Find("Hips", "pelvis", "hip");
        Neck = Find("neck");
        Head = Find("Head");
        LUpLeg = Find("LeftUpLeg", "UpperLeg.L", "thigh.L", "LeftThigh", "leg-left");
        RUpLeg = Find("RightUpLeg", "UpperLeg.R", "thigh.R", "RightThigh", "leg-right");
        LLeg = Find("LeftLeg", "LowerLeg.L", "shin.L", "LeftShin");
        RLeg = Find("RightLeg", "LowerLeg.R", "shin.R", "RightShin");
        LFoot = Find("LeftFoot", "Foot.L", "foot.L");
        RFoot = Find("RightFoot", "Foot.R", "foot.R");
        LArm = Find("LeftArm", "UpperArm.L", "upper_arm.L", "arm-left");
        RArm = Find("RightArm", "UpperArm.R", "upper_arm.R", "arm-right");
        LForeArm = Find("LeftForeArm", "LowerArm.L", "forearm.L");
        RForeArm = Find("RightForeArm", "LowerArm.R", "forearm.R");

        // Colonne : os contenant "spine", du plus proche du bassin au plus haut.
        var spines = Enumerable.Range(0, Skeleton.GetBoneCount())
            .Where(i => Skeleton.GetBoneName(i).ToLowerInvariant().Contains("spine") || Skeleton.GetBoneName(i).ToLowerInvariant() == "torso")
            .OrderBy(Depth).ToList();
        if (spines.Count > 0) SpineLow = spines[0];
        if (spines.Count > 1) SpineMid = spines[1];
        if (spines.Count > 2) Chest = spines[2];

        Transform3D rel = root.GlobalTransform.AffineInverse() * Skeleton.GlobalTransform;
        _unitScale = rel.Basis.Scale.X;
        _skelFromRoot = rel.Basis.Orthonormalized().Inverse();
    }

    private int Depth(int bone)
    {
        int d = 0;
        for (int p = Skeleton.GetBoneParent(bone); p >= 0; p = Skeleton.GetBoneParent(p)) d++;
        return d;
    }

    /// <summary>Trouve un os : nom exact, puis nom se terminant par le candidat (préfixes "mixamorig:").</summary>
    public int Find(params string[] candidates)
    {
        int n = Skeleton.GetBoneCount();
        foreach (var c in candidates)
            for (int i = 0; i < n; i++)
                if (string.Equals(Skeleton.GetBoneName(i), c, StringComparison.OrdinalIgnoreCase)) return i;
        foreach (var c in candidates)
            for (int i = 0; i < n; i++)
                if (Skeleton.GetBoneName(i).EndsWith(c, StringComparison.OrdinalIgnoreCase)) return i;
        return -1;
    }

    public static T FindFirst<T>(Node n) where T : Node
    {
        if (n is T t) return t;
        foreach (Node c in n.GetChildren())
        {
            var r = FindFirst<T>(c);
            if (r != null) return r;
        }
        return null;
    }

    /// <summary>Tourne un os autour d'un axe exprimé dans le repère du personnage (rotation appliquée en espace global du squelette).</summary>
    public void Rotate(int bone, Vector3 axisRoot, float angleRad)
    {
        if (bone < 0 || Mathf.IsZeroApprox(angleRad)) return;
        Vector3 axis = (_skelFromRoot * axisRoot).Normalized();
        int parent = Skeleton.GetBoneParent(bone);
        Basis parentG = parent >= 0 ? Skeleton.GetBoneGlobalPose(parent).Basis.Orthonormalized() : Basis.Identity;
        Basis curG = Skeleton.GetBoneGlobalPose(bone).Basis.Orthonormalized();
        Basis newG = new Basis(axis, angleRad) * curG;
        Basis local = parentG.Inverse() * newG;
        Skeleton.SetBonePoseRotation(bone, local.GetRotationQuaternion());
    }

    public void RotateDeg(int bone, Vector3 axisRoot, float deg) => Rotate(bone, axisRoot, Mathf.DegToRad(deg));

    /// <summary>Déplace le bassin (mètres, repère du personnage) par rapport à la pose mémorisée.</summary>
    public void OffsetHips(Vector3 offsetMeters)
    {
        if (Hips < 0) return;
        Skeleton.SetBonePosePosition(Hips, _savedHipsPos + _skelFromRoot * offsetMeters / Mathf.Max(_unitScale, 1e-5f));
    }

    public void SavePose()
    {
        int n = Skeleton.GetBoneCount();
        _savedRot = new Quaternion[n];
        for (int i = 0; i < n; i++) _savedRot[i] = Skeleton.GetBonePoseRotation(i);
        _savedHipsPos = Hips >= 0 ? Skeleton.GetBonePosePosition(Hips) : Vector3.Zero;
    }

    public void RestorePose()
    {
        if (_savedRot == null) return;
        for (int i = 0; i < _savedRot.Length; i++) Skeleton.SetBonePoseRotation(i, _savedRot[i]);
        if (Hips >= 0) Skeleton.SetBonePosePosition(Hips, _savedHipsPos);
    }

    public void StopAnimation()
    {
        if (Anim == null) return;
        Anim.Stop();
        Skeleton.ResetBonePoses();
    }

    /// <summary>Joue une animation en boucle dont le nom contient <paramref name="key"/> ("walk", "run"...).</summary>
    public bool PlayLoop(string key, float speed = 1f)
    {
        if (Anim == null) return false;
        string name = Anim.GetAnimationList().FirstOrDefault(a => a.ToLowerInvariant().Contains(key));
        if (name == null) return false;
        var a = Anim.GetAnimation(name);
        a.LoopMode = Animation.LoopModeEnum.Linear;
        Anim.Play(name, customSpeed: speed);
        Anim.Seek(Core.Rng.Range(0f, (float)a.Length), true);
        return true;
    }

    /// <summary>Bras le long du corps (les modèles sont livrés en A-pose).</summary>
    public void RelaxArms(float deg = 35f)
    {
        RotateDeg(LArm, Vector3.Back, -deg);
        RotateDeg(RArm, Vector3.Back, deg);
    }
}
