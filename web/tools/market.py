"""Build original vertex-coloured market props with Blender in background mode.
blender -b --factory-startup -P tools/market.py
"""
import bpy
from math import sin, cos, pi
from pathlib import Path
from random import Random

bpy.ops.wm.read_factory_settings(use_empty=True)
rng = Random(71)
verts, faces, colors = [], [], []

def face(color, *points):
    faces.append(tuple(range(len(verts), len(verts)+len(points))))
    for x, y, z in points:
        verts.append((x, -z, y))
        colors.append(tuple((color >> bit & 255)/255 for bit in (16,8,0)) + (1,))

def finish(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    layer = mesh.color_attributes.new(name='Color', type='FLOAT_COLOR', domain='POINT')
    for item, color in zip(layer.data, colors):
        item.color = color
    bpy.context.collection.objects.link(bpy.data.objects.new(name, mesh))
    verts.clear()
    faces.clear()
    colors.clear()

def box(c,x,y,z,w,h,d):
    p = [(x+i*w/2,y+j*h/2,z+k*d/2) for k in (-1,1) for j in (-1,1) for i in (-1,1)]
    for ids in ((0,2,3,1),(4,5,7,6),(0,1,5,4),(2,6,7,3),(0,4,6,2),(1,3,7,5)):
        face(c, *(p[i] for i in ids))

def lathe(c,x,y,z,profile,n=8):
    def point(pair,i):
        r,h=pair
        return (x+cos(2*pi*i/n)*r,y+h,z+sin(2*pi*i/n)*r)
    for a,b in zip(profile,profile[1:]):
        for i in range(n):
            ring = [point(a,i),point(b,i),point(b,i+1),point(a,i+1)]
            if not a[0]:
                ring.pop()
            if not b[0]:
                ring.pop(1)
            face(c,*ring)

# Open timber trestles and slatted crates.
wood,beam,dark = 0xbb7136,0x814522,0x40271c
for s in (-1,1):
    for k in (-1,1):
        box(beam,.94*s,.38,.52*k,.095,1.12,.095)
    box(wood,0,.65,.52*s,2,.16,.07)
    box(beam,.94*s,.32,0,.075,.09,1.14)
for i in range(5):
    box(wood if i%2 else 0xa66332,0,.8,(i-2)*.26,2.25,.1,.25)
box(dark,0,1.55,-.25,.054,2.8,.054)
for j in range(3):
    x=(j-1)*.712
    box(beam,x,.91,.14,.68,.12,.79)
    for s in (-1,1):
        for y in (.96,1.075):
            box(0xd89b4d,x,y,.14+s*.39,.68,.09,.034)
            box(wood,x+s*.32,y,.14,.034,.09,.75)
    for layer in range(2):
        for u in range(3-layer):
            for v in range(3-layer):
                px=x+(u-1+layer*.5)*.195
                pz=.14+(v-1+layer*.5)*.22
                py=1.062+layer*.17+rng.random()*.035
                tint=rng.choice([(0xe32610,0xf94713),(0xffac07,0xf87307),(0x6baf18,0x9dca2b)][j])
                lathe(tint,px,py,pz,[(0,-.102),(.106,-.035),(.09,.061),(0,.113)],6)
                if layer:
                    lathe(0x315b16,px,py+.1,pz,[(.052,0),(0,.04)],5)
finish('Etal')

# Sewn panels, scalloped hems, ribs and finial.
for name,col in [('Safran',0xff9609),('Lagune',0x128686),('Bissap',0xbf241e),('Indigo',0x514599)]:
    for i in range(36):
        color=col if (i//3)%2 else 0xffeabd
        def p(t,r,h):
            a=2*pi*t/36
            return (r*cos(a),h,r*sin(a)-.25)
        a,b=p(i,.82,2.85),p(i+1,.82,2.85)
        d,e=p(i,1.68,2.48),p(i+1,1.68,2.48)
        face(color,p(0,0,3.03),b,a)
        face(color,a,b,e,d)
        face(color,d,e,p(i+1,1.68,2.38-.078*bool((i+1)%3)),p(i,1.68,2.38-.078*bool(i%3)))
        if i%3==0:
            face(dark,p(i,0,2.94),d,p(i,1.68,2.45))
    lathe(dark,0,3,-.25,[(.095,0),(.059,.087),(0,.116)])
    finish(name)

# Flap, straps, brass buckle and stitched pocket on a shopper's bag.
box(0x52291a,0,0,0,.28,.225,.106)
box(0xc26422,0,.04,.061,.276,.138,.025)
box(0x79401b,0,-.012,.08,.059,.128,.014)
box(0xffc046,0,-.029,.094,.047,.033,.014)
for s in (-1,1):
    box(0x63371e,.108*s,.158,0,.024,.13,.019)
box(0x481d12,0,.221,0,.229,.022,.02)
finish('Sac')
bpy.ops.export_scene.gltf(filepath=str(Path(__file__).resolve().parents[1]/'models'/'marche.glb'),
                          export_format='GLB',export_vertex_color='ACTIVE',export_materials='NONE',
                          export_active_vertex_color_when_no_material=True)
