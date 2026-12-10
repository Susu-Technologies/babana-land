using Godot;

namespace BananaLand.Characters;

/// <summary>Accès au squelette Unreal des cinq personnages Banana Land.</summary>
internal sealed class HumanoidRig
{
    internal const string Idle = "Idle_Loop";
    internal const string Walk = "Walk_Loop";
    internal const string Talk = "Idle_Talking_Loop";
    internal const string Dance = "Dance_Loop";
    internal const string Drive = "Driving_Loop";
    internal const string Sit = "Sitting_Idle_Loop";

    internal readonly record struct Side(int Thigh, int Shin, int Foot, int Ball,
        int Clavicle, int Arm, int Elbow, int Hand, int MiddleFinger);

    internal Skeleton3D Skeleton { get; }
    internal AnimationPlayer Anim { get; }
    internal int Hips { get; }
    internal int SpineLow { get; }
    internal int SpineMid { get; }
    internal int Chest { get; }
    internal int Neck { get; }
    internal int Head { get; }
    internal Side Left { get; }
    internal Side Right { get; }
    private readonly Node3D _model;

    internal HumanoidRig(Node3D model)
    {
        _model = model;
        Skeleton = (Skeleton3D)model.FindChildren("*", "Skeleton3D", owned: false)[0];
        Anim = (AnimationPlayer)model.FindChildren("*", "AnimationPlayer", owned: false)[0];
        Anim.CallbackModeProcess = AnimationMixer.AnimationCallbackModeProcess.Manual;
        Hips = Bone("pelvis");
        SpineLow = Bone("spine_01");
        SpineMid = Bone("spine_02");
        Chest = Bone("spine_03");
        Neck = Bone("neck_01");
        Head = Bone("Head");
        Left = FindSide("l");
        Right = FindSide("r");
    }

    private int Bone(string name) => Skeleton.FindBone(name);

    private Side FindSide(string suffix) => new(
        Bone("thigh_" + suffix), Bone("calf_" + suffix), Bone("foot_" + suffix), Bone("ball_" + suffix),
        Bone("clavicle_" + suffix), Bone("upperarm_" + suffix), Bone("lowerarm_" + suffix),
        Bone("hand_" + suffix), Bone("middle_01_" + suffix));

    internal void Play(string clip, float speed = 1f, float? phase = null)
    {
        Anim.Play(clip, customBlend: phase.HasValue ? 0 : 0.15f, customSpeed: speed);
        if (phase.HasValue)
        {
            Anim.Advance(0);
            Anim.Seek(Anim.CurrentAnimationLength * phase.Value, true);
        }
    }

    internal Transform3D From(Node3D frame) => Skeleton.GlobalTransform.AffineInverse() * frame.GlobalTransform;
    internal Transform3D Pose(int bone) => Skeleton.GetBoneGlobalPose(bone);
    internal Transform3D Rest(int bone) => Skeleton.GetBoneGlobalRest(bone);

    internal void GroundShoes(int modelIndex)
    {
        float Lowest(int foot, string side)
        {
            var points = CharacterModels.SolePoints(modelIndex, _model, side);
            Transform3D shoe = Pose(foot) * Rest(foot).AffineInverse();
            float lowest = float.PositiveInfinity;
            foreach (Vector3 point in points)
                lowest = Mathf.Min(lowest, (shoe * point).Y);
            return lowest;
        }

        // Les chaussures sont pondérées sur le pied. Les semelles donnent l'appui,
        // y compris quand un pas bascule sur la pointe.
        float floor = Mathf.Min(Lowest(Left.Foot, "l"), Lowest(Right.Foot, "r"));
        _model.Position = new Vector3(0, -floor, 0);
    }

    internal void Rotate(int bone, Vector3 axis, float angle)
    {
        if (Mathf.IsZeroApprox(angle)) return;
        SetBasis(bone, new Basis(axis, angle) * Pose(bone).Basis);
    }

    internal void Move(int bone, Vector3 position)
    {
        Transform3D parent = Pose(Skeleton.GetBoneParent(bone));
        Skeleton.SetBonePosePosition(bone, parent.AffineInverse() * position);
    }

    internal void ReachWithShoulder(Side limb, Vector3 wrist)
    {
        Vector3 shoulder = Pose(limb.Arm).Origin;
        Vector3 elbow = Pose(limb.Elbow).Origin;
        float armReach = shoulder.DistanceTo(elbow) + elbow.DistanceTo(Pose(limb.Hand).Origin) - 0.004f;
        if (shoulder.DistanceTo(wrist) <= armReach) return;

        Vector3 clavicle = Pose(limb.Clavicle).Origin;
        Vector3 toShoulder = shoulder - clavicle;
        Vector3 toWrist = wrist - clavicle;
        float a = toShoulder.Length(), b = toWrist.Length();
        float limit = Mathf.Acos(Mathf.Clamp((a * a + b * b - armReach * armReach) / (2f * a * b), -1f, 1f));
        float angle = toShoulder.AngleTo(toWrist);
        Vector3 axis = toShoulder.Cross(toWrist).Normalized();
        if (axis.LengthSquared() > 0.5f)
            Rotate(limb.Clavicle, axis, Mathf.Clamp(angle - limit, 0f, 0.72f));
    }

    // La cible et le plan de flexion sont exprimés dans le repère du squelette.
    internal void AnchorLimb(int upper, int lower, int end, Vector3 target, Vector3 bend)
    {
        Vector3 origin = Pose(upper).Origin;
        Vector3 delta = target - origin;
        float reach = delta.Length();
        if (reach < 0.0001f) return;

        float a = (Pose(lower).Origin - origin).Length();
        float b = (Pose(end).Origin - Pose(lower).Origin).Length();
        Vector3 direction = delta / reach;
        Vector3 bendAxis = bend.Slide(direction);
        if (bendAxis.LengthSquared() < 0.0001f)
            bendAxis = direction.Cross(Mathf.Abs(direction.Y) < 0.9f ? Vector3.Up : Vector3.Right);
        float distance = Mathf.Clamp(reach, Mathf.Abs(a - b) + 0.001f, a + b - 0.001f);
        float along = (a * a + distance * distance - b * b) / (2f * distance);
        Vector3 joint = origin + direction * along + bendAxis.Normalized() * Mathf.Sqrt(Mathf.Max(0f, a * a - along * along));
        AimBone(upper, lower, joint);
        AimBone(lower, end, origin + direction * distance);
    }

    private void AimBone(int bone, int child, Vector3 target)
    {
        Transform3D current = Pose(bone);
        Vector3 forward = (Pose(child).Origin - current.Origin).Normalized();
        Vector3 desired = (target - current.Origin).Normalized();
        SetBasis(bone, new Basis(new Quaternion(forward, desired)) * current.Basis);
    }

    internal void SetBasis(int bone, Basis basis)
    {
        int parent = Skeleton.GetBoneParent(bone);
        Basis parentBasis = parent < 0 ? Basis.Identity : Pose(parent).Basis.Orthonormalized();
        Skeleton.SetBonePoseRotation(bone, (parentBasis.Inverse() * basis.Orthonormalized()).GetRotationQuaternion());
    }
}
