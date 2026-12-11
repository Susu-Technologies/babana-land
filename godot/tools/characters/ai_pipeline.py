# Blender (headless) : mesh généré par IA (TripoSR / TRELLIS / Hunyuan3D…) -> acteur chibi riggé Banana Land.
# Usage : blender -b --python ai_pipeline.py -- <perso.json>
#
# Étapes : import du gabarit (squelette UE Quaternius + 8 animations UAL1, issu de banana/m1|f1.glb) ;
# import du mesh IA, orientation, échelle à la taille du gabarit ; nettoyage (doublons, îlots, normales) ;
# décimation ; dépliage UV + cuisson d'une texture ≤ 1024² (couleurs du mesh IA + projection de face du concept) ;
# bras/jambes du squelette posés comme le mesh (pose A), poids automatiques (chaleur des os) calculés sur une copie
# du squelette dont la pose A est la pose de repos ; skinning inverse vers la pose T d'origine ;
# séparation Shoe_l / Shoe_r (semelles lues par le jeu) ; export GLB avec les mêmes noms d'os et les 8 animations.
import bpy, bmesh, sys, json, math, os
import numpy as np
from mathutils import Vector, Matrix, Quaternion
from mathutils.kdtree import KDTree

CFG_PATH = os.path.abspath(sys.argv[sys.argv.index('--') + 1])
cfg = json.load(open(CFG_PATH, encoding='utf-8'))
HERE = os.path.dirname(CFG_PATH)
def P(p): return p if os.path.isabs(p) else os.path.normpath(os.path.join(HERE, p))

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def imp(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before]

def activate(o, *others):
    bpy.ops.object.mode_set(mode='OBJECT') if bpy.context.object and bpy.context.object.mode != 'OBJECT' else None
    bpy.ops.object.select_all(action='DESELECT')
    for x in others: x.select_set(True)
    o.select_set(True); bpy.context.view_layer.objects.active = o

# ------------------------------------------------------------------ gabarit : squelette + animations
tobjs = imp(P(cfg['template']))
arm = next(o for o in tobjs if o.type == 'ARMATURE')
tbody = next(o for o in tobjs if o.type == 'MESH' and o.name.lower().startswith('superhero'))
tz = [ (tbody.matrix_world @ v.co).z for v in tbody.data.vertices ]
H_TEMPLATE = max(tz) - min(tz)
DEFORM = {g.name for g in tbody.vertex_groups}
used = set()
for v in tbody.data.vertices:
    for g in v.groups:
        if g.weight > 0.01: used.add(tbody.vertex_groups[g.group].name)
DEFORM &= used
for o in tobjs:
    if o.type == 'MESH': bpy.data.objects.remove(o, do_unlink=True)
assert arm.matrix_world == Matrix.Identity(4) or True

ad = arm.animation_data or arm.animation_data_create()
ad.action = None
for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
for act in list(bpy.data.actions):
    act.name = act.name.replace('_Armature', '')
    tr = ad.nla_tracks.new(); tr.name = act.name
    st = tr.strips.new(act.name, int(act.frame_range[0]), act)
    try:
        if act.slots: st.action_slot = act.slots[0]
    except AttributeError: pass
    act.use_fake_user = True
    tr.mute = True
for pb in arm.pose.bones: pb.matrix_basis = Matrix.Identity(4)
bpy.context.view_layer.update()
B = arm.data.bones
AW = arm.matrix_world
def bhead(n): return AW @ B[n].head_local

# ------------------------------------------------------------------ mesh IA : import, orientation, échelle
sobjs = imp(P(cfg['src']))
meshes = [o for o in sobjs if o.type == 'MESH']
for o in sobjs:
    if o.type != 'MESH': o.select_set(False)
activate(meshes[0], *meshes[1:])
for o in meshes:
    mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
if len(meshes) > 1: bpy.ops.object.join()
hi = bpy.context.object; hi.name = 'AI_hi'
for o in sobjs:
    if o.type != 'MESH' and o.name in bpy.data.objects: bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# ------------------------------------------------------------------ nettoyage
bm = bmesh.new(); bm.from_mesh(hi.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
bm.verts.ensure_lookup_table()
# îlots < 2 % des sommets (bruit, faces internes isolées)
seen = set(); islands = []
for v in bm.verts:
    if v in seen: continue
    stack = [v]; isl = []; seen.add(v)
    while stack:
        x = stack.pop(); isl.append(x)
        for e in x.link_edges:
            y = e.other_vert(x)
            if y not in seen: seen.add(y); stack.append(y)
    islands.append(isl)
big = max(len(i) for i in islands)
junk = [v for i in islands if len(i) < 0.02 * big for v in i]
bmesh.ops.delete(bm, geom=junk, context='VERTS')
bmesh.ops.holes_fill(bm, edges=bm.edges, sides=24)
bmesh.ops.triangulate(bm, faces=bm.faces)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(hi.data); bm.free()
print('CLEAN islands', len(islands), 'removed verts', len(junk), 'faces', len(hi.data.polygons))

up = cfg.get('up', '+Z')
rot = {'+Z': Matrix.Identity(4), '+X': Matrix.Rotation(math.radians(-90), 4, 'Y'),
       '-X': Matrix.Rotation(math.radians(90), 4, 'Y'), '+Y': Matrix.Rotation(math.radians(90), 4, 'X'),
       '-Y': Matrix.Rotation(math.radians(-90), 4, 'X')}[up]
rot = Matrix.Rotation(math.radians(cfg.get('yaw', 0)), 4, 'Z') @ rot
hi.data.transform(rot)

co = np.array([v.co[:] for v in hi.data.vertices])
H = cfg.get('height', H_TEMPLATE)
s = H / (co[:, 2].max() - co[:, 2].min())
co *= s
co[:, 2] -= co[:, 2].min() + cfg.get('sole', 0.0)
band = (co[:, 2] > 0.35 * H) & (co[:, 2] < 0.55 * H)
co[:, 0] -= 0.5 * (co[:, 0].min() + co[:, 0].max())
co[:, 1] += bhead('pelvis').y - np.median(co[band, 1])
hi.data.vertices.foreach_set('co', co.ravel())
hi.data.update()

# ------------------------------------------------------------------ décimation (copie basse définition)
lo = hi.copy(); lo.data = hi.data.copy(); lo.name = 'Body'; sc.collection.objects.link(lo)
target = cfg.get('tris', 10000)
if len(lo.data.polygons) > target:
    md = lo.modifiers.new('dec', 'DECIMATE'); md.ratio = target / len(lo.data.polygons); md.use_collapse_triangulate = True
    activate(lo); bpy.ops.object.modifier_apply(modifier=md.name)
activate(lo); bpy.ops.object.shade_smooth()
print('TRIS', len(lo.data.polygons))

# ------------------------------------------------------------------ texture : UV + cuisson
TEX = cfg.get('tex', 1024)
orig_uv = lo.data.uv_layers[0].name if lo.data.uv_layers else None
bl = lo.data.uv_layers.new(name='bake'); lo.data.uv_layers.active = bl; bl.active_render = True
activate(lo); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004)
bpy.ops.object.mode_set(mode='OBJECT')
img = bpy.data.images.new(cfg['name'] + '_albedo', TEX, TEX)

# matériau source (mesh haute définition) : couleurs IA (+ projection de face du concept)
src_mat = bpy.data.materials.new('src'); src_mat.use_nodes = True
nt = src_mat.node_tree; nt.nodes.clear()
outn = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission')
nt.links.new(em.outputs[0], outn.inputs[0])
has_tex = bool(hi.data.materials) and any(n.type == 'TEX_IMAGE' for m in hi.data.materials if m and m.use_nodes for n in m.node_tree.nodes)
if has_tex:
    # mesh IA texturé (TRELLIS/Hunyuan) : on cuit sa couleur de base telle quelle
    base_img = next(n.image for m in hi.data.materials if m and m.use_nodes for n in m.node_tree.nodes if n.type == 'TEX_IMAGE')
    ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = base_img
    uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = orig_uv
    nt.links.new(uvn.outputs[0], ti.inputs[0]); base = ti.outputs[0]
else:
    vc = nt.nodes.new('ShaderNodeVertexColor')
    if lo.data.color_attributes: vc.layer_name = lo.data.color_attributes[0].name   # couleurs TripoSR
    gm = nt.nodes.new('ShaderNodeGamma'); gm.inputs[1].default_value = 2.2   # couleurs TripoSR en sRGB brut
    nt.links.new(vc.outputs[0], gm.inputs[0]); base = gm.outputs[0]
concept = cfg.get('concept')
hco = np.array([v.co[:] for v in lo.data.vertices])
li = np.zeros(len(lo.data.loops), dtype=np.int64); lo.data.loops.foreach_get('vertex_index', li)
pc = hco[li]
mx0, mx1 = hco[:, 0].min(), hco[:, 0].max(); mz0, mz1 = hco[:, 2].min(), hco[:, 2].max()

def projection(path, uvname, mirror):
    """Projection orthographique d'une vue (face ou dos) du concept, recalée sur la silhouette."""
    cim = bpy.data.images.load(P(path))
    W_, H_ = cim.size
    raw = np.array(cim.pixels[:]).reshape(H_, W_, 4)
    ys, xs = np.where(raw[::-1][..., 3] > 0.04)                     # ligne 0 = haut
    # dilate les couleurs de la silhouette vers l'extérieur : les flancs et les mains légèrement décalées
    # prennent la couleur du bord au lieu des couleurs délavées du mesh IA
    m = raw[..., 3] > 0.5
    for _ in range(cfg.get('erode', 7)):                            # retire le halo clair laissé par le détourage
        m = m & np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1)
    col = raw[..., :3] * m[..., None]
    for _ in range(cfg.get('dilate', 80)):
        acc = np.zeros_like(col); cnt = np.zeros(m.shape)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            acc += np.roll(np.roll(col * m[..., None], dy, 0), dx, 1); cnt += np.roll(np.roll(m, dy, 0), dx, 1)
        grow = (~m) & (cnt > 0)
        col[grow] = acc[grow] / cnt[grow, None]; m = m | grow
    raw[..., :3] = col; raw[..., 3] = m.astype(float)
    cim.pixels[:] = raw.ravel(); cim.update(); cim.pack()   # sinon Cycles peut relire le PNG d'origine
    px0, px1, py0, py1 = xs.min(), xs.max(), ys.min(), ys.max()
    t = (pc[:, 0] - mx0) / (mx1 - mx0)
    if mirror: t = 1 - t                                            # vue de dos : gauche/droite inversées
    u = (px0 + t * (px1 - px0)) / W_
    v = 1.0 - (py0 + (mz1 - pc[:, 2]) / (mz1 - mz0) * (py1 - py0)) / H_
    uvl = lo.data.uv_layers.new(name=uvname); uvl.data.foreach_set('uv', np.stack([u, v], 1).ravel())
    ci = nt.nodes.new('ShaderNodeTexImage'); ci.image = cim; ci.extension = 'CLIP'
    pu = nt.nodes.new('ShaderNodeUVMap'); pu.uv_map = uvname; nt.links.new(pu.outputs[0], ci.inputs[0])
    return ci.outputs['Color'], ci.outputs['Alpha']

if concept and cfg.get('front_projection', True):
    fc, fa = projection(concept, 'proj_front', False)
    geo = nt.nodes.new('ShaderNodeNewGeometry'); sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(geo.outputs['Normal'], sep.inputs[0])
    neg = nt.nodes.new('ShaderNodeMath'); neg.operation = 'MULTIPLY'; neg.inputs[1].default_value = -1
    nt.links.new(sep.outputs[1], neg.inputs[0])
    mr = nt.nodes.new('ShaderNodeMapRange'); mr.interpolation_type = 'SMOOTHSTEP'
    nt.links.new(neg.outputs[0], mr.inputs['Value'])
    back = cfg.get('concept_back')
    if back:
        # face <-> dos selon la normale ; les flancs prennent un mélange des deux bords de silhouette
        mr.inputs['From Min'].default_value = -cfg.get('proj_blend', 0.3); mr.inputs['From Max'].default_value = cfg.get('proj_blend', 0.3)
        bc, ba = projection(back, 'proj_back', True)
        mc = nt.nodes.new('ShaderNodeMix'); mc.data_type = 'RGBA'
        nt.links.new(mr.outputs[0], mc.inputs['Factor']); nt.links.new(bc, mc.inputs[6]); nt.links.new(fc, mc.inputs[7])
        ma = nt.nodes.new('ShaderNodeMix'); ma.data_type = 'FLOAT'
        nt.links.new(mr.outputs[0], ma.inputs['Factor']); nt.links.new(ba, ma.inputs[2]); nt.links.new(fa, ma.inputs[3])
        pcol, palpha = mc.outputs[2], ma.outputs[0]
    else:
        mr.inputs['From Min'].default_value = cfg.get('proj_min', 0.25); mr.inputs['From Max'].default_value = cfg.get('proj_max', 0.65)
        fac = nt.nodes.new('ShaderNodeMath'); fac.operation = 'MULTIPLY'
        nt.links.new(mr.outputs[0], fac.inputs[0]); nt.links.new(fa, fac.inputs[1])
        pcol, palpha = fc, fac.outputs[0]
    # tête : sur les flancs et le dessus (normale peu tournée vers l'avant ou l'arrière), la projection
    # plane étire les yeux et la peau de la face ; on y garde les couleurs 3D de TripoSR.
    if cfg.get('head_sides', True):
        neck_z = bhead('neck_01').z + 0.02 * H
        hmask = np.clip((hco[:, 2] - neck_z) / (0.03 * H), 0, 1)
        if 'eye_frac' in cfg:
            # seule la bande du visage (cou -> sourcils) garde le repli : au-dessus (cheveux, casquette, foulard,
            # bassine, chéchia) la projection donne la bonne couleur, alors que TripoSR y est blanchâtre.
            brow_z = mz1 - (cfg['eye_frac'] - cfg.get('brow_gap', 0.025)) * (mz1 - mz0)
            hmask *= np.clip((brow_z - hco[:, 2]) / (0.02 * H), 0, 1)
        hca = lo.data.color_attributes.new('headmask', 'FLOAT_COLOR', 'POINT')
        hca.data.foreach_set('color', np.repeat(hmask, 4).ravel())
        ay = nt.nodes.new('ShaderNodeMath'); ay.operation = 'ABSOLUTE'; nt.links.new(sep.outputs[1], ay.inputs[0])
        sr = nt.nodes.new('ShaderNodeMapRange'); sr.interpolation_type = 'SMOOTHSTEP'
        sr.inputs['From Min'].default_value = cfg.get('side_min', 0.2); sr.inputs['From Max'].default_value = cfg.get('side_max', 0.5)
        nt.links.new(ay.outputs[0], sr.inputs['Value'])
        hv = nt.nodes.new('ShaderNodeVertexColor'); hv.layer_name = 'headmask'
        # facteur = alpha * (1 - tete * (1 - frontal))
        one_m = nt.nodes.new('ShaderNodeMath'); one_m.operation = 'SUBTRACT'; one_m.inputs[0].default_value = 1
        nt.links.new(sr.outputs[0], one_m.inputs[1])
        hm2 = nt.nodes.new('ShaderNodeMath'); hm2.operation = 'MULTIPLY'
        nt.links.new(hv.outputs[0], hm2.inputs[0]); nt.links.new(one_m.outputs[0], hm2.inputs[1])
        keep = nt.nodes.new('ShaderNodeMath'); keep.operation = 'SUBTRACT'; keep.inputs[0].default_value = 1
        nt.links.new(hm2.outputs[0], keep.inputs[1])
        pa2 = nt.nodes.new('ShaderNodeMath'); pa2.operation = 'MULTIPLY'
        nt.links.new(palpha, pa2.inputs[0]); nt.links.new(keep.outputs[0], pa2.inputs[1])
        palpha = pa2.outputs[0]
        if cfg.get('head_side_skin', False):
            cim2 = bpy.data.images.load(P(concept)); W2, H2 = cim2.size
            r2 = np.array(cim2.pixels[:]).reshape(H2, W2, 4)[::-1]
            yy, xx = np.where(r2[..., 3] > 0.9); wp = xx.max() - xx.min()
            side = (xx < xx.min() + 0.04 * wp) | (xx > xx.max() - 0.04 * wp)
            skin0 = cfg.get('skin') or list(np.median(r2[yy[side], xx[side], :3], 0) ** 2.2)
            skn = nt.nodes.new('ShaderNodeRGB'); skn.outputs[0].default_value = (*[float(c) for c in skin0], 1)
            sm = nt.nodes.new('ShaderNodeMix'); sm.data_type = 'RGBA'
            nt.links.new(hm2.outputs[0], sm.inputs['Factor']); nt.links.new(base, sm.inputs[6]); nt.links.new(skn.outputs[0], sm.inputs[7])
            base = sm.outputs[2]
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
    nt.links.new(palpha, mix.inputs['Factor'])
    nt.links.new(base, mix.inputs[6]); nt.links.new(pcol, mix.inputs[7])
    base = mix.outputs[2]
# mains : TripoSR les rend souvent en moufles grises. On repeint tout ce qui dépasse le poignet
# avec la couleur des mains du concept (pixels les plus latéraux de la silhouette, pose A).
if concept and cfg.get('hand_fix', True):
    cim = bpy.data.images.load(P(concept)); W_, H_ = cim.size
    raw = np.array(cim.pixels[:]).reshape(H_, W_, 4)[::-1]
    ys, xs = np.where(raw[..., 3] > 0.9)
    wpx = xs.max() - xs.min()
    hand_px = raw[ys[(xs < xs.min() + 0.04 * wpx) | (xs > xs.max() - 0.04 * wpx)], xs[(xs < xs.min() + 0.04 * wpx) | (xs > xs.max() - 0.04 * wpx)], :3]
    skin = cfg.get('skin') or list(np.median(hand_px, 0) ** 2.2)   # sRGB -> linéaire
    lco = np.array([v.co[:] for v in lo.data.vertices])
    mask = np.zeros(len(lco))
    for sg in (1, -1):
        sh = np.array(bhead('upperarm_' + ('l' if sg > 0 else 'r'))[:])
        x = lco[:, 0] * sg
        cand = lco[(x > abs(sh[0]) * 1.35) & (lco[:, 2] < sh[2] + 0.04 * H) & (lco[:, 2] > 0.25 * H)]
        if len(cand) < 30: continue
        far = cand[np.argsort(cand[:, 0] * sg)[-max(5, len(cand) // 100):]].mean(0)
        axis = far - sh; L = np.linalg.norm(axis); axis /= L
        t = (lco - sh) @ axis / L
        radial = np.linalg.norm((lco - sh) - np.outer((lco - sh) @ axis, axis), axis=1)
        sel = (t > cfg.get('hand_t', 0.8)) & (radial < 0.12 * H) & (x > abs(sh[0]))
        mask[sel] = np.clip((t[sel] - cfg.get('hand_t', 0.8)) / 0.04, 0, 1)
    ca = lo.data.color_attributes.new('handmask', 'FLOAT_COLOR', 'POINT')
    ca.data.foreach_set('color', np.repeat(mask, 4).ravel())
    print('HANDS', int((mask > 0).sum()), 'sommets, peau', [round(float(c), 3) for c in skin])
    hm = nt.nodes.new('ShaderNodeVertexColor'); hm.layer_name = 'handmask'
    sk = nt.nodes.new('ShaderNodeRGB'); sk.outputs[0].default_value = (*[float(c) for c in skin], 1)
    mh = nt.nodes.new('ShaderNodeMix'); mh.data_type = 'RGBA'
    nt.links.new(hm.outputs[0], mh.inputs['Factor']); nt.links.new(base, mh.inputs[6]); nt.links.new(sk.outputs[0], mh.inputs[7])
    base = mh.outputs[2]
nt.links.new(base, em.inputs[0])
# cuisson directe sur le mesh décimé (pas de lancer de rayons haut->bas : les doigts fins ratent la cible)
bake_node = nt.nodes.new('ShaderNodeTexImage'); bake_node.image = img; nt.nodes.active = bake_node

dst = bpy.data.materials.new(cfg['name']); dst.use_nodes = True
dn = dst.node_tree; bsdf = dn.nodes['Principled BSDF']
bsdf.inputs['Roughness'].default_value = cfg.get('roughness', 0.85)
bsdf.inputs['Specular IOR Level'].default_value = 0.25
tn = dn.nodes.new('ShaderNodeTexImage'); tn.image = img
dn.links.new(tn.outputs[0], bsdf.inputs['Base Color'])
dn.nodes.active = tn

sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 1
sc.render.bake.use_selected_to_active = False
sc.render.bake.margin = 6
lo.data.materials.clear(); lo.data.materials.append(src_mat)
activate(lo)
bpy.ops.object.bake(type='EMIT')
img.pack()
lo.data.materials.clear(); lo.data.materials.append(dst)
for layer in [l.name for l in lo.data.uv_layers if l.name != 'bake']:
    lo.data.uv_layers.remove(lo.data.uv_layers[layer])
for nm in [c.name for c in lo.data.color_attributes]: lo.data.color_attributes.remove(lo.data.color_attributes[nm])
bpy.data.objects.remove(hi, do_unlink=True)
print('BAKED', img.name, img.size[:])

# ------------------------------------------------------------------ pose A du squelette, calée sur le mesh
co = np.array([v.co[:] for v in lo.data.vertices])
def aim(bone, target):
    pb = arm.pose.bones[bone]; b = B[bone]
    head = AW @ b.head_local; rest_dir = (AW.to_3x3() @ (b.tail_local - b.head_local)).normalized()
    q = rest_dir.rotation_difference((Vector(target) - head).normalized())
    m = Matrix.Translation(head) @ q.to_matrix().to_4x4() @ Matrix.Translation(-head) @ (AW @ b.matrix_local)
    pb.matrix = AW.inverted() @ m
    bpy.context.view_layer.update()
for side, sg in (('l', 1), ('r', -1)):
    sh = bhead('upperarm_' + side)
    x = co[:, 0] * sg
    arm_v = co[(x > abs(sh.x) * 1.35) & (co[:, 2] < sh.z + 0.04 * H) & (co[:, 2] > 0.25 * H)]
    if len(arm_v) > 30:
        # en pose A, le bout des mains est le point le plus latéral du mesh
        far = arm_v[np.argsort(arm_v[:, 0] * sg)[-max(5, len(arm_v) // 100):]].mean(0)
        aim('upperarm_' + side, far)
        print('ARM', side, 'angle sous l’horizontale', round(math.degrees(math.atan2(sh.z - far[2], abs(far[0] - sh.x))), 1))
    th = bhead('thigh_' + side)
    foot = co[(co[:, 2] < 0.08 * H) & (x > 0.02 * H)]
    if len(foot) > 20 and cfg.get('fit_legs', True):
        ank = Vector((foot[:, 0].mean(), th.y, bhead('foot_' + side).z))
        aim('thigh_' + side, ank)

# ------------------------------------------------------------------ poids : chaleur des os sur une copie en pose A
arm2 = arm.copy(); arm2.data = arm.data.copy(); arm2.animation_data_clear(); sc.collection.objects.link(arm2)
for b in arm2.data.bones: b.use_deform = b.name in DEFORM
activate(arm2); bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.select_all(action='SELECT')
bpy.ops.pose.armature_apply(selected=False); bpy.ops.object.mode_set(mode='OBJECT')
activate(arm2, lo)
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
lo.parent = None
for m in list(lo.modifiers): lo.modifiers.remove(m)
bpy.data.objects.remove(arm2, do_unlink=True)

names = [g.name for g in lo.vertex_groups]
V = len(lo.data.vertices); Wt = np.zeros((V, len(names)))
for v in lo.data.vertices:
    for g in v.groups: Wt[v.index, g.group] = g.weight
# tête rigide au-dessus du cou (grosse tête chibi)
if 'Head' in names:
    hz = bhead('Head').z + 0.02 * H
    mask = co[:, 2] > hz
    Wt[mask] = 0; Wt[mask, names.index('Head')] = 1
empty = Wt.sum(1) < 1e-4
print('WEIGHTS', 'sans poids', int(empty.sum()), '/', V)
if empty.any() and (~empty).any():
    kd = KDTree(int((~empty).sum()))
    idx_ok = np.where(~empty)[0]
    for i, j in enumerate(idx_ok): kd.insert(co[j], i)
    kd.balance()
    for j in np.where(empty)[0]:
        _, i, _ = kd.find(co[j]); Wt[j] = Wt[idx_ok[i]]
# 4 influences max, normalisées
order = np.argsort(-Wt, 1)
for j in range(V): Wt[j, order[j, 4:]] = 0
Wt /= Wt.sum(1, keepdims=True)

# ------------------------------------------------------------------ skinning inverse : pose A -> pose T de repos
Ms = []
for n in names:
    pb = arm.pose.bones.get(n)
    Ms.append(np.array(AW @ pb.matrix @ B[n].matrix_local.inverted() @ AW.inverted()) if pb else np.eye(4))
Ms = np.array(Ms)
blend = np.einsum('vb,bij->vij', Wt, Ms)
hom = np.c_[co, np.ones(V)]
rest = np.einsum('vij,vj->vi', np.linalg.inv(blend), hom)[:, :3]
lo.data.vertices.foreach_set('co', rest.ravel()); lo.data.update()
for v in lo.data.vertices:
    for g in list(v.groups): pass
for g in lo.vertex_groups: g.remove(range(V))
for b in range(len(names)):
    nz = np.where(Wt[:, b] > 1e-4)[0]
    for j in nz: lo.vertex_groups[b].add([int(j)], float(Wt[j, b]), 'REPLACE')
for pb in arm.pose.bones: pb.matrix_basis = Matrix.Identity(4)
lo.parent = arm; lo.matrix_parent_inverse = Matrix.Identity(4)
md = lo.modifiers.new('Armature', 'ARMATURE'); md.object = arm
activate(lo); bpy.ops.object.shade_smooth()

# ------------------------------------------------------------------ Shoe_l / Shoe_r (lus par HumanoidRig.GroundShoes)
dom = np.array([names[i] for i in Wt.argmax(1)])
for side in ('l', 'r'):
    feet = {'foot_' + side, 'ball_' + side}
    sel = np.isin(dom, list(feet))
    bpy.ops.object.mode_set(mode='EDIT'); bm = bmesh.from_edit_mesh(lo.data); bm.verts.ensure_lookup_table()
    for f in bm.faces: f.select_set(all(sel[v.index] for v in f.verts))
    nsel = sum(1 for f in bm.faces if f.select)
    bmesh.update_edit_mesh(lo.data)
    if nsel == 0: raise SystemExit('aucune face de pied ' + side)
    before = set(bpy.data.objects)
    bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
    shoe = next(o for o in bpy.data.objects if o not in before); shoe.name = 'Shoe_' + side; shoe.data.name = 'Shoe_' + side
    activate(lo)
    # re-lit les poids pour le reste
    dom_names = [lo.vertex_groups[max(v.groups, key=lambda g: g.weight).group].name if v.groups else '' for v in lo.data.vertices]
    dom = np.array(dom_names)
    print('SHOE', side, nsel, 'faces')

# ------------------------------------------------------------------ export
for t in ad.nla_tracks: t.mute = False
tris = sum(len(o.data.polygons) for o in arm.children if o.type == 'MESH')
out = P(cfg['out']); os.makedirs(os.path.dirname(out), exist_ok=True)
activate(arm, *arm.children)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_apply=False,
                          export_animations=True, export_animation_mode='NLA_TRACKS', export_image_format='JPEG',
                          export_jpeg_quality=90)
print('EXPORTED', out, 'tris', tris, 'height', round(H, 3))

# ------------------------------------------------------------------ aperçu (Cycles CPU)
if cfg.get('preview'):
    for t in ad.nla_tracks: t.mute = t.name != cfg.get('preview_anim', 'Idle_Loop')
    sc.frame_set(cfg.get('preview_frame', 10))
    sc.cycles.samples = 24; sc.cycles.use_denoising = False
    sc.render.resolution_x, sc.render.resolution_y = 600, 800
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.78, 0.82, 0.88, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.9
    bpy.ops.object.light_add(type='SUN', rotation=(math.radians(50), math.radians(10), math.radians(-30))); bpy.context.object.data.energy = 3.0
    bpy.ops.object.camera_add(location=(1.1, -3.6, H * 0.55), rotation=(math.radians(88), 0, math.radians(17)))
    cam = bpy.context.object; cam.data.lens = 55; sc.camera = cam
    sc.render.filepath = cfg['preview']
    bpy.ops.render.render(write_still=True)
    print('PREVIEW', cfg['preview'])
