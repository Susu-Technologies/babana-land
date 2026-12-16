# Blender (headless) : personnage CC0 Quaternius -> proportions chibi + vêtements streetwear -> GLB.
# Usage : blender -b --python chibify.py -- <config.json>
import bpy, bmesh, sys, json, math, os
import numpy as np
from mathutils import Vector

cfg = json.load(open(sys.argv[sys.argv.index('--') + 1], encoding='utf-8'))
ROOT = cfg['pack']
BASE = os.path.join(ROOT, 'Base Characters', 'Godot - UE')
HAIR = os.path.join(ROOT, 'Hairstyles', 'Rigged to Head Bone', 'glTF (Godot -Unreal)')
TEX = os.path.join(ROOT, 'Base Characters', 'Textures')

bpy.ops.wm.read_factory_settings(use_empty=True)

def imp(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before]

def kill(o):
    bpy.data.objects.remove(o, do_unlink=True)

# ------------------------------------------------------------------ import
body_file = 'Superhero_Female_FullBody.gltf' if cfg['sex'] == 'F' else 'Superhero_Male_FullBody.gltf'
objs = imp(os.path.join(BASE, body_file))
arm = next(o for o in objs if o.type == 'ARMATURE')
for o in objs:
    if o.type == 'MESH' and o.name.startswith('Icosphere'): kill(o)
body = next(o for o in bpy.data.objects if o.type == 'MESH' and o.name.lower().startswith('superhero'))

# peau : variante claire/foncée du pack
skin_tex = cfg.get('skin_tex')
if skin_tex:
    for n in body.active_material.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and 'BaseColor' in (n.image.name if n.image else '') or (n.type == 'TEX_IMAGE' and n.image and 'Dark' in n.image.name):
            n.image = bpy.data.images.load(os.path.join(TEX, skin_tex))
            break
# teinte de peau chaude (multiplie la texture)
tint = cfg.get('skin_tint')
if tint:
    nt = body.active_material.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    link = bsdf.inputs['Base Color'].links[0]
    src = link.from_socket
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1.0
    nt.links.new(src, mix.inputs[6]); mix.inputs[7].default_value = (*tint, 1)
    nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])

def attach(path, keep_name):
    new = imp(path)
    mesh = next(o for o in new if o.type == 'MESH' and not o.name.startswith('Icosphere'))
    junk = [o for o in new if o is not mesh]
    mw = mesh.matrix_world.copy(); mesh.parent = None; mesh.matrix_world = mw
    for o in junk: kill(o)
    for m in list(mesh.modifiers): mesh.modifiers.remove(m)
    mesh.parent = arm
    md = mesh.modifiers.new('Armature', 'ARMATURE'); md.object = arm
    if 'Head' not in mesh.vertex_groups:
        vg = mesh.vertex_groups.new(name='Head'); vg.add(range(len(mesh.data.vertices)), 1.0, 'REPLACE')
    mesh.name = keep_name
    return mesh

hair = attach(os.path.join(HAIR, cfg['hair'] + '.gltf'), 'Hair') if cfg.get('hair') else None
if cfg.get('beard'): attach(os.path.join(HAIR, 'Hair_Beard.gltf'), 'Beard')

# Cheveux longs : on étire les pointes vers le bas (jusqu'au milieu du dos).
if hair and cfg.get('hair_stretch'):
    zs = [v.co.z for v in hair.data.vertices]
    top, bot = max(zs), min(zs)
    cut = top - (top - bot) * 0.45
    k = cfg['hair_stretch']
    for v in hair.data.vertices:
        if v.co.z < cut: v.co.z = cut - (cut - v.co.z) * k

# Objets rattachés à un os (yeux, sourcils) -> skinnés au Head.
for o in list(bpy.data.objects):
    if o.type != 'MESH' or o is body: continue
    if o.parent_type == 'BONE':
        mw = o.matrix_world.copy(); o.parent = arm; o.parent_type = 'OBJECT'; o.matrix_world = mw
    if not any(m.type == 'ARMATURE' for m in o.modifiers):
        md = o.modifiers.new('Armature', 'ARMATURE'); md.object = arm
        if 'Head' not in o.vertex_groups:
            vg = o.vertex_groups.new(name='Head'); vg.add(range(len(o.data.vertices)), 1.0, 'REPLACE')

# ------------------------------------------------------------------ proportions chibi
P = cfg['prop']
S = {
    'Head': (P['head'],) * 3,
    'neck_01': (1.25, 0.65, 1.25),
    'pelvis': (P['hips'], 1.0, P['hips']),
    'spine_01': (P['belly'], 0.9, P['belly']),
    'spine_02': (P['belly'], 0.9, P['belly']),
    'spine_03': (P['chest'], 0.92, P['chest']),
    'thigh_l': (P['leg_w'], P['leg_l'], P['leg_w']), 'thigh_r': (P['leg_w'], P['leg_l'], P['leg_w']),
    'calf_l': (P['leg_w'], P['leg_l'], P['leg_w']), 'calf_r': (P['leg_w'], P['leg_l'], P['leg_w']),
    'foot_l': (P['foot'],) * 3, 'foot_r': (P['foot'],) * 3, 'ball_l': (P['foot'],) * 3, 'ball_r': (P['foot'],) * 3,
    'upperarm_l': (P['arm_w'], P['arm_l'], P['arm_w']), 'upperarm_r': (P['arm_w'], P['arm_l'], P['arm_w']),
    'lowerarm_l': (P['arm_w'], P['arm_l'], P['arm_w']), 'lowerarm_r': (P['arm_w'], P['arm_l'], P['arm_w']),
    'hand_l': (P['hand'],) * 3, 'hand_r': (P['hand'],) * 3,
}
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
for eb in arm.data.edit_bones: eb.inherit_scale = 'NONE'
bpy.ops.object.mode_set(mode='POSE')
for pb in arm.pose.bones:
    if pb.name in S: pb.scale = S[pb.name]
    elif any(f in pb.name for f in ('index', 'middle', 'ring', 'pinky', 'thumb')): pb.scale = (P['hand'],) * 3
bpy.ops.object.mode_set(mode='OBJECT')
bpy.context.view_layer.update()

meshes = [o for o in bpy.data.objects if o.type == 'MESH']
for o in meshes:
    bpy.context.view_layer.objects.active = o
    for m in o.modifiers:
        if m.type == 'ARMATURE': bpy.ops.object.modifier_apply(modifier=m.name)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='POSE')
bpy.ops.pose.select_all(action='SELECT')
bpy.ops.pose.armature_apply(selected=False)
bpy.ops.object.mode_set(mode='EDIT')
for eb in arm.data.edit_bones: eb.inherit_scale = 'FULL'
bpy.ops.object.mode_set(mode='OBJECT')

# pieds au sol
minz = min((o.matrix_world @ v.co).z for v in body.data.vertices for o in [body])
bpy.ops.object.mode_set(mode='EDIT')
for eb in arm.data.edit_bones:
    if eb.name != 'root': eb.head.z -= minz; eb.tail.z -= minz
bpy.ops.object.mode_set(mode='OBJECT')
for o in meshes:
    for v in o.data.vertices: v.co.z -= minz
    md = o.modifiers.new('Armature', 'ARMATURE'); md.object = arm

# ------------------------------------------------------------------ vêtements
def weight_of(o, names):
    idx = {g.index for g in o.vertex_groups if g.name in names}
    return [sum(g.weight for g in v.groups if g.group in idx) for v in o.data.vertices]

def mat(name, color=None, image=None, rough=0.8):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough
    if image is not None:
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = image
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    else:
        b.inputs['Base Color'].default_value = (*color, 1)
    return m

def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)

def tie_dye(name, a, b, seed):
    rng = np.random.default_rng(seed); N = 512
    y, x = np.mgrid[0:N, 0:N] / N
    f = np.zeros((N, N))
    for _ in range(40):
        cx, cy, r = rng.random(), rng.random(), 0.03 + rng.random() * 0.09
        dx = np.minimum(abs(x - cx), 1 - abs(x - cx)); dy = np.minimum(abs(y - cy), 1 - abs(y - cy))
        ang = np.arctan2(dy, dx)
        d = np.sqrt(dx * dx + dy * dy) / (r * (1 + 0.35 * np.sin(ang * rng.integers(3, 7) + rng.random() * 6)))
        f = np.maximum(f, np.clip(1.2 - d, 0, 1))
    f = np.clip(f * 1.4 + 0.12 * rng.standard_normal((N, N)), 0, 1)
    ca, cb = np.array(a), np.array(b)
    rgb = ca[None, None] * (1 - f[..., None]) + cb[None, None] * f[..., None]
    img = bpy.data.images.new(name, N, N)
    px = np.concatenate([rgb, np.ones((N, N, 1))], axis=2).astype(np.float32)
    img.pixels.foreach_set(px.ravel()); img.pack()
    return img

ARMS = [g.name for g in body.vertex_groups if any(k in g.name for k in ('lowerarm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb'))]
UPPER = [g.name for g in body.vertex_groups if 'upperarm' in g.name]
HEADN = ['Head', 'neck_01']
W_ARMS, W_UP, W_HEAD = weight_of(body, ARMS), weight_of(body, UPPER), weight_of(body, HEADN)

def garment(name, keep, push, flare=None, smooth=0, cyl_uv=False, hems=None):
    s = {i for i, v in enumerate(body.data.vertices) if keep(i, v.co)}
    g = body.copy(); g.data = body.data.copy(); g.name = name
    bpy.context.collection.objects.link(g)
    bm = bmesh.new(); bm.from_mesh(g.data); bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.index not in s], context='VERTS')
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-4)  # recoud les coutures UV : plus de fentes
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * push(v.co)
        if flare: v.co = flare(v.co)
    # Ourlets nets : supprime les triangles isolés du bord, aplatit chaque bord, puis lisse.
    for _ in range(cfg.get('lone', 3)):
        lone = [f for f in bm.faces if sum(1 for e in f.edges if e.is_boundary) >= 2]
        if not lone: break
        bmesh.ops.delete(bm, geom=lone, context='FACES')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    if hems: hems(bm)
    inner = [v for v in bm.verts if not v.is_boundary]
    for _ in range(smooth):
        bmesh.ops.smooth_vert(bm, verts=inner, factor=0.6, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    # Épaisseur de l'ourlet : le bord rentre vers le corps, plus de tissu « papier ».
    bm.normal_update()
    bnd = [e for e in bm.edges if e.is_boundary]
    if bnd:
        nrm = {tuple(round(c, 6) for c in v.co): v.normal.copy() for e in bnd for v in e.verts}
        ret = bmesh.ops.extrude_edge_only(bm, edges=bnd)
        for v in [g for g in ret['geom'] if isinstance(g, bmesh.types.BMVert)]:
            n = nrm.get(tuple(round(c, 6) for c in v.co))
            if n is not None: v.co -= n * 0.01
        bm.normal_update()
    if cyl_uv:
        uv = bm.loops.layers.uv.active
        for f in bm.faces:
            us = [math.atan2(l.vert.co.x, -l.vert.co.y) / (2 * math.pi) + 0.5 for l in f.loops]
            if max(us) - min(us) > 0.5: us = [u + 1 if u < 0.5 else u for u in us]
            for l, u in zip(f.loops, us): l[uv].uv = (u * 2.0, l.vert.co.z * 1.6)
    bm.to_mesh(g.data); bm.free()
    g.data.materials.clear()
    return g

zs = [v.co.z for v in body.data.vertices]; H = max(zs)
pel = arm.data.bones['pelvis'].head_local.z
ank = arm.data.bones['foot_l'].head_local.z
sh = arm.data.bones['upperarm_l'].head_local
el = arm.data.bones['lowerarm_l'].head_local
nkz = arm.data.bones['neck_01'].head_local.z

C = cfg['colors']
# T-shirt oversize : du cou au bas des hanches, manches jusqu'au coude.
HEAD_GI = body.vertex_groups['Head'].index
def tee_keep(i, co):
    if W_ARMS[i] > 0.3 or W_HEAD[i] > 0.5 or (W_HEAD[i] > 0.35 and abs(co.x) < abs(sh.x) * 0.45): return False
    if any(g.group == HEAD_GI and g.weight > 0.3 for g in body.data.vertices[i].groups): return False
    if abs(co.x) > abs(el.x) * 0.95: return False
    top = nkz + 0.02 if abs(co.x) < abs(sh.x) * 0.55 else nkz + 0.14  # les épaules montent plus haut que la base du cou
    return pel - 0.012 < co.z < top
def tee_push(co):
    return 0.04 + max(0.0, (pel + 0.08 - co.z)) * 0.35 + 0.022 * max(0.0, min(1.0, (abs(co.x) - abs(sh.x) * 0.6) / (abs(sh.x) * 0.6)))
def flat_ring(bm, pick, axis=None, value=None):
    # Lisse le bord le long de la boucle (moyenne des voisins de bord), sans le forcer sur un plan.
    vs = [v for v in bm.verts if v.is_boundary and pick(v.co)]
    for _ in range(8):
        new = {}
        for v in vs:
            nb = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
            if len(nb) == 2: new[v] = v.co * 0.5 + (nb[0].co + nb[1].co) * 0.25
        for v, c in new.items(): v.co = c
def tee_hems(bm):
    flat_ring(bm, lambda c: c.z < pel + 0.1 and abs(c.x) < abs(sh.x), 2)       # bas du t-shirt
    flat_ring(bm, lambda c: abs(c.x) > abs(sh.x) + 0.04, 0)                       # manches
    flat_ring(bm, lambda c: c.z > nkz - 0.06 and abs(c.x) < abs(sh.x) * 0.7, 2)  # col
tee = garment('Tee', tee_keep, tee_push, smooth=cfg.get('tee_smooth', 10), cyl_uv=True, hems=tee_hems)
timg = tie_dye('TieDye', srgb(C['tee_a']), srgb(C['tee_b']), cfg.get('seed', 1)) if C.get('tee_b') else None
tee.data.materials.append(mat('M_Tee', srgb(C['tee_a']), timg, 0.9))

# Pantalon large : du bassin aux chevilles, s'évase et retombe sur les baskets.
def pant_keep(i, co):
    if W_ARMS[i] > 0.2 or W_UP[i] > 0.2: return False
    return ank - 0.01 < co.z < pel + 0.07
def pant_push(co):
    t = max(0.0, min(1.0, (pel - co.z) / max(0.01, pel - ank)))
    return 0.012 + 0.06 * t
def pant_flare(co):
    t = max(0.0, min(1.0, (ank + 0.12 - co.z) / 0.12))
    return Vector((co.x, co.y, co.z - 0.03 * t))
def pant_hems(bm):
    flat_ring(bm, lambda c: c.z < ank + 0.1, 2)            # bas de jambe
    flat_ring(bm, lambda c: c.z > pel - 0.04, 2)           # taille
pants = garment('Pants', pant_keep, pant_push, flare=pant_flare, smooth=6, hems=pant_hems)
pants.data.materials.append(mat('M_Pants', srgb(C['pants']), rough=0.95))

# Corps caché sous les vêtements : supprimé (pas de transparence, moins de triangles).
def hidden(i, co):
    if W_ARMS[i] > 0.05 or W_HEAD[i] > 0.05: return False
    if abs(co.x) > abs(el.x) * 0.8: return False
    top = nkz + 0.06 if abs(co.x) > abs(sh.x) * 0.7 else nkz - 0.04  # épaules : la peau sous la manche part aussi
    return ank + 0.04 < co.z < top
bm = bmesh.new(); bm.from_mesh(body.data); bm.verts.ensure_lookup_table()
bmesh.ops.delete(bm, geom=[v for v in bm.verts if hidden(v.index, v.co)], context='VERTS')
bm.to_mesh(body.data); bm.free()

# Baskets épaisses : enveloppe convexe de chaque pied, gonflée, semelle blanche + dessus coloré.
def sneaker(side):
    w = weight_of(body, ['foot_' + side, 'ball_' + side, 'calf_' + side])
    pts = [body.data.vertices[i].co.copy() for i, x in enumerate(w) if x > 0.2 and body.data.vertices[i].co.z < ank + 0.06]
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in pts]
    bmesh.ops.convex_hull(bm, input=vs)
    for v in [v for v in bm.verts if not v.link_faces]: bm.verts.remove(v)
    c = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
    for v in bm.verts:
        d = v.co - c
        v.co = c + Vector((d.x * 1.25, d.y * 1.15, d.z * 1.1))
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=2, use_grid_fill=True)
    bm.verts.ensure_lookup_table()
    for _ in range(4): bmesh.ops.smooth_vert(bm, verts=bm.verts[:], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    zmin = min(v.co.z for v in bm.verts)
    for v in bm.verts:  # semelle bien plate
        if v.co.z < zmin + 0.015: v.co.z = zmin
    cut = zmin + 0.035
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, cut), plane_no=(0, 0, 1))
    me = bpy.data.meshes.new('Shoe_' + side); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('Shoe_' + side, me); bpy.context.collection.objects.link(o)
    o.data.materials.append(mat('M_Sole', srgb('f2f0ea'), rough=0.7))
    o.data.materials.append(mat('M_Upper', srgb(C['shoes']), rough=0.6))
    for p in me.polygons:
        cz = sum(me.vertices[i].co.z for i in p.vertices) / len(p.vertices)
        p.material_index = 0 if cz < cut else 1
    for p in me.polygons: p.use_smooth = True
    vg = o.vertex_groups.new(name='foot_' + side); vg.add(range(len(me.vertices)), 1.0, 'REPLACE')
    o.parent = arm; md = o.modifiers.new('Armature', 'ARMATURE'); md.object = arm
sneaker('l'); sneaker('r')

# Chaîne
if cfg.get('chain'):
    nk = arm.data.bones['neck_01'].head_local
    bpy.ops.mesh.primitive_torus_add(major_radius=0.13, minor_radius=0.012, location=(0, nk.y - 0.03, nk.z - 0.07), rotation=(math.radians(70), 0, 0))
    ch = bpy.context.active_object; ch.name = 'Chain'
    ch.data.materials.append(mat('M_Chain', srgb(cfg['chain']), rough=0.25))
    ch.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = 1.0
    vg = ch.vertex_groups.new(name='spine_03'); vg.add(range(len(ch.data.vertices)), 1.0, 'REPLACE')
    ch.parent = arm; md = ch.modifiers.new('Armature', 'ARMATURE'); md.object = arm

# ------------------------------------------------------------------ style Mboa : afro, foulard, boucles, lunettes
from mathutils import noise
gi = body.vertex_groups['Head'].index
hv = [v.co for v in body.data.vertices if any(g.group == gi and g.weight > 0.6 for g in v.groups)]
hx0, hx1 = min(c.x for c in hv), max(c.x for c in hv)
hy0, hy1 = min(c.y for c in hv), max(c.y for c in hv)
hz0, hz1 = min(c.z for c in hv), max(c.z for c in hv)
HC = Vector(((hx0 + hx1) / 2, (hy0 + hy1) / 2, (hz0 + hz1) / 2)); HW = (hx1 - hx0) / 2; HHt = hz1 - hz0
eyes = next((o for o in bpy.data.objects if o.name.startswith('Eyes')), None)
if eyes:
    ev = [v.co for v in eyes.data.vertices]
    EC = Vector((0, min(c.y for c in ev), sum(c.z for c in ev) / len(ev))); EW = max(abs(c.x) for c in ev)
else:
    EC = Vector((0, hy0, HC.z + HHt * 0.1)); EW = HW * 0.5

def rigid(o, bone='Head'):
    vg = o.vertex_groups.new(name=bone); vg.add(range(len(o.data.vertices)), 1.0, 'REPLACE')
    o.parent = arm; md = o.modifiers.new('Armature', 'ARMATURE'); md.object = arm
    for p in o.data.polygons: p.use_smooth = True
    return o

def blob(name, center, radii, bump, freq, seed=0, sub=4):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=1, location=(0, 0, 0))
    o = bpy.context.active_object; o.name = name
    for v in o.data.vertices:
        n = v.co.normalized()
        d = 1 + bump * noise.noise(n * freq + Vector((seed, seed * 2, 0)))
        v.co = Vector((n.x * radii[0], n.y * radii[1], n.z * radii[2])) * d + center
    return o

def metal(name, hexc):
    m = mat(name, srgb(hexc), rough=0.25)
    m.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = 1.0
    return m

acc = cfg.get('acc', {})
if acc.get('afro'):
    r = HW * acc.get('afro', 1.35)
    c = HC + Vector((0, HW * 0.12, HHt * 0.22))
    a = rigid(blob('Afro', c, (r, r * 0.95, r * 0.88), 0.07, 9.0, cfg.get('seed', 1)))
    # dégage le visage : on repousse vers l'arrière les sommets devant le front
    for v in a.data.vertices:
        if v.co.y < EC.y + HW * 0.35 and v.co.z < EC.z + HHt * 0.32:
            v.co.y = max(v.co.y, EC.y + HW * 0.35 + (EC.z + HHt * 0.32 - v.co.z) * 0.6)
    a.data.materials.append(mat('M_Afro', srgb(cfg.get('hair_color', '15100e')), rough=0.95))
    if acc.get('headband'):
        bpy.ops.mesh.primitive_torus_add(major_radius=HW * 1.02, minor_radius=HW * 0.09,
            location=HC + Vector((0, HW * 0.08, HHt * 0.18)), rotation=(math.radians(-20), 0, 0))
        hb = rigid(bpy.context.active_object); hb.name = 'Headband'
        hb.data.materials.append(mat('M_Band', srgb(acc['headband']), rough=0.6))
if acc.get('wrap'):
    # foulard en pagne : volume haut et arrière, motif wax
    c = HC + Vector((0, HW * 0.25, HHt * 0.5))
    w = rigid(blob('Wrap', c, (HW * 1.25, HW * 1.2, HW * 1.28), 0.14, 3.0, cfg.get('seed', 1) + 7, sub=4))
    for v in w.data.vertices:
        if v.co.y < EC.y + HW * 0.4 and v.co.z < EC.z + HHt * 0.35:
            v.co.y = max(v.co.y, EC.y + HW * 0.4 + (EC.z + HHt * 0.35 - v.co.z) * 0.7)
        if v.co.z < EC.z + HHt * 0.12 and v.co.y < HC.y: v.co.z = EC.z + HHt * 0.12
    k = rigid(blob('WrapKnot', HC + Vector((HW * 0.3, HW * 0.05, HHt * 1.15)), (HW * 0.6, HW * 0.45, HW * 0.45), 0.2, 4.0, 3, sub=3))
    img = tie_dye('Wax', srgb(acc['wrap'][0]), srgb(acc['wrap'][1]), cfg.get('seed', 1) + 11)
    m = mat('M_Wrap', srgb(acc['wrap'][0]), img, 0.8)
    for o in (w, k):
        o.data.materials.append(m)
        bm = bmesh.new(); bm.from_mesh(o.data); uv = bm.loops.layers.uv.verify()
        for f in bm.faces:
            for l in f.loops: l[uv].uv = (l.vert.co.x * 5 + 0.5, l.vert.co.z * 5)
        bm.to_mesh(o.data); bm.free()
if acc.get('hoops'):
    for sx in (-1, 1):
        bpy.ops.mesh.primitive_torus_add(major_radius=HW * 0.2, minor_radius=HW * 0.028,
            location=(HC.x + sx * HW * 0.98, HC.y + HW * 0.05, EC.z - HHt * 0.38), rotation=(0, math.radians(90), 0))
        e = rigid(bpy.context.active_object); e.name = 'Earring'
        e.data.materials.append(metal('M_Gold', acc['hoops']))
if acc.get('glasses'):
    gm = mat('M_Glasses', srgb(acc['glasses']), rough=0.3)
    for sx in (-1, 1):
        bpy.ops.mesh.primitive_torus_add(major_radius=EW * 0.55, minor_radius=EW * 0.07,
            location=(sx * EW * 0.62, EC.y - EW * 0.12, EC.z), rotation=(math.radians(90), 0, 0))
        g = rigid(bpy.context.active_object); g.name = 'Glasses'; g.data.materials.append(gm)
    bpy.ops.mesh.primitive_cylinder_add(radius=EW * 0.05, depth=EW * 0.25, location=(0, EC.y - EW * 0.14, EC.z + EW * 0.08), rotation=(0, math.radians(90), 0))
    g = rigid(bpy.context.active_object); g.name = 'Glasses'; g.data.materials.append(gm)

# Cheveux : couleur
if cfg.get('hair_color'):
  for ob in [o for o in bpy.data.objects if o.type == 'MESH' and o.name.split('.')[0] in ('Hair', 'Eyebrows', 'Beard')]:
    for s in ob.material_slots:
      b = s.material.node_tree.nodes.get('Principled BSDF')
      if b:
          for l in list(b.inputs['Base Color'].links): s.material.node_tree.links.remove(l)
          b.inputs['Base Color'].default_value = (*srgb(cfg['hair_color']), 1)
          b.inputs['Roughness'].default_value = 0.35 if ob.name.startswith('Hair') else 0.85

# ------------------------------------------------------------------ animations (Universal Animation Library, CC0, même squelette)
KEEP = cfg.get('anims', ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Driving_Loop', 'Sitting_Idle_Loop', 'Idle_Talking_Loop', 'Dance_Loop', 'Hit_Chest'])
if cfg.get('ual'):
    before_act = set(bpy.data.actions)
    new = imp(cfg['ual'])
    for o in new: kill(o)
    leg_ratio = P['leg_l']
    arm.animation_data_create()
    for act in list(bpy.data.actions):
        if act in before_act: continue
        if act.name.split('.')[0] not in KEEP:
            bpy.data.actions.remove(act); continue
        act.name = act.name.split('.')[0]
        # Les déplacements du bassin sont réduits à la nouvelle longueur de jambe ; les autres os ne gardent que les rotations.
        def curves(a):
            try:
                return [fc for l in a.layers for st in l.strips for cb in st.channelbags for fc in cb.fcurves]
            except AttributeError:
                return list(a.fcurves)
        for fc in curves(act):
            if fc.data_path.endswith('.location'):
                if 'pelvis' in fc.data_path:
                    for k in fc.keyframe_points:
                        k.co.y *= leg_ratio; k.handle_left.y *= leg_ratio; k.handle_right.y *= leg_ratio
            if fc.data_path.endswith('.scale'):
                for k in fc.keyframe_points:
                    k.co.y = 1.0; k.handle_left.y = 1.0; k.handle_right.y = 1.0
        tr = arm.animation_data.nla_tracks.new(); tr.name = act.name
        st = tr.strips.new(act.name, int(act.frame_range[0]), act)
        try:
            if act.slots: st.action_slot = act.slots[0]
        except AttributeError: pass
        act.use_fake_user = True
    print('ANIMS', [t.name for t in arm.animation_data.nla_tracks])

# ------------------------------------------------------------------ export + aperçu
# Textures introuvables dans le pack (ex. normale des yeux) : on retire le nœud, sinon le GLB pointe vers une image vide.
for m in bpy.data.materials:
    if not m.use_nodes: continue
    for n in list(m.node_tree.nodes):
        if n.type == 'TEX_IMAGE' and (n.image is None or not n.image.has_data):
            try: n.image and n.image.reload()
            except Exception: pass
            if n.image is None or not n.image.has_data: m.node_tree.nodes.remove(n)
for im in bpy.data.images:
    if im.size[0] > 1024:
        im.scale(1024, 1024); im.pack()
out = cfg['out']
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_apply=False,
                          export_animations=True, export_animation_mode='NLA_TRACKS')
print('EXPORTED', out, 'height', round(H - minz, 3))

# Variante web légère : textures 512 px en WebP.
if cfg.get('web_out'):
    for im in bpy.data.images:
        if im.size[0] > 512:
            im.scale(512, 512); im.pack()
    bpy.ops.export_scene.gltf(filepath=cfg['web_out'], export_format='GLB', use_selection=True, export_apply=False,
                              export_animations=True, export_animation_mode='NLA_TRACKS', export_image_format='WEBP')
    print('EXPORTED_WEB', cfg['web_out'])

if cfg.get('preview'):
    sc = bpy.context.scene
    for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
        try: sc.render.engine = eng; break
        except Exception: pass
    sc.render.resolution_x, sc.render.resolution_y = 720, 900
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.82, 0.9, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
    bpy.ops.object.light_add(type='SUN', rotation=(math.radians(50), math.radians(10), math.radians(-30))); bpy.context.active_object.data.energy = 3.5
    hh = H - minz
    bpy.ops.object.camera_add(location=(cfg.get('cam_x', 0.9), -3.4, hh * 0.55), rotation=(math.radians(88), 0, math.radians(cfg.get('cam_rot', 15))))
    cam = bpy.context.active_object; cam.data.lens = 50; sc.camera = cam
    bpy.ops.object.mode_set(mode='OBJECT')
    # pose bras le long du corps pour l'aperçu
    if arm.animation_data and arm.animation_data.nla_tracks:
        for t in arm.animation_data.nla_tracks: t.mute = t.name != cfg.get('preview_anim', 'Idle_Loop')
        sc.frame_set(cfg.get('preview_frame', 10))
    sc.render.filepath = cfg['preview']
    bpy.ops.render.render(write_still=True)
    print('PREVIEW', cfg['preview'])
