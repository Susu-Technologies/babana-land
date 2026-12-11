# Blender (headless, Cycles CPU) : planche de contrôle des GLB exportés, côte à côte, pose Idle.
# Usage : blender -b --python ai_preview.py -- <sortie.png> <angle_deg> <anim> <frame> a.glb b.glb ...
import bpy, sys, math
from mathutils import Vector

a = sys.argv[sys.argv.index('--') + 1:]
out, ang, anim, frame, files = a[0], float(a[1]), a[2], int(a[3]), a[4:]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
gap = 1.0
for i, f in enumerate(files):
    before = set(bpy.data.objects); acts0 = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=f)
    new = [o for o in bpy.data.objects if o not in before]
    arm = next(o for o in new if o.type == 'ARMATURE')
    for o in new:
        if o.type == 'MESH' and o.name.startswith('Icosphere'): bpy.data.objects.remove(o, do_unlink=True)
    arm.location.x = (i - (len(files) - 1) / 2) * gap
    ad = arm.animation_data or arm.animation_data_create()
    for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
    pick = [x for x in bpy.data.actions if x not in acts0 and x.name.startswith(anim)]
    ad.action = pick[0] if pick else None
sc.frame_set(frame)
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 16; sc.cycles.use_denoising = False
W = len(files) * gap + 0.4
sc.render.resolution_x = int(260 * len(files)); sc.render.resolution_y = 520
w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.8, 0.84, 0.9, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
bpy.ops.object.light_add(type='SUN', rotation=(math.radians(50), math.radians(10), math.radians(-30 + ang))); bpy.context.object.data.energy = 3.0
bpy.ops.mesh.primitive_plane_add(size=40)
r = 14.0
cam_dir = Vector((math.sin(math.radians(ang)), -math.cos(math.radians(ang)), 0.0))
bpy.ops.object.camera_add(location=Vector((0, 0, 0.85)) + cam_dir * r + Vector((0, 0, 1.0)))
cam = bpy.context.object; sc.camera = cam
cam.rotation_euler = (Vector((0, 0, 0.8)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.data.type = 'ORTHO'; cam.data.ortho_scale = W
sc.render.filepath = out
bpy.ops.render.render(write_still=True)
print('SAVED', out)
