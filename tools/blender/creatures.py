"""Creature meshes for the 3D valley (things a painted sprite can't do well: bodies that bend and move).

  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup -P tools/blender/creatures.py -- static/models [preview.png]

Writes creatures.json + creatures.bin in the same layout as valley-assets.* (Float32 positions, Int8 normals, Uint8 sRGB colours,
non-indexed, flat-shaded; GLOW_* materials → the glow part). Unlike the kit, coordinates are NOT re-centred:
  imugi    body laid along +X from the snout (x=0) to the tail tip (x=L), Y up — the valley bends it along a path at runtime
  yeouiju  the wish-granting pearl, centred on the origin
"""
import bpy, bmesh, math, struct, json, sys, os
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "static/models"
PREVIEW = argv[1] if len(argv) > 1 else None
bpy.ops.wm.read_factory_settings(use_empty=True)

PAL = {"back": (0.07, 0.13, 0.11), "back2": (0.09, 0.17, 0.14), "belly": (0.55, 0.52, 0.38), "ridge": (0.16, 0.08, 0.07),
       "horn": (0.62, 0.56, 0.42), "whisker": (0.70, 0.66, 0.52), "mouth": (0.35, 0.06, 0.05),
       "GLOW_eye": (1.0, 0.78, 0.25), "GLOW_pearl": (0.75, 0.95, 1.0), "pearl_flame": (0.3, 0.55, 0.7)}


def mat(name):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.diffuse_color = (*PAL[name], 1); return m


def obj_from_bm(bm, name, mats):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(mat(m))
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o


# ---------------------------------------------------------------- imugi
L, RINGS, AROUND = 26.0, 200, 18


HEAD = .1                # the first 10% of the length (2.6 units) is a long wedge-shaped head


def radius(u):           # u = 0 at the snout, 1 at the tail tip
    if u < HEAD * .75: return .28 + (u / (HEAD * .75)) ** .7 * .72          # long snout widening to the brow
    if u < HEAD: return 1.0 - (u - HEAD * .75) / (HEAD * .25) * .32        # back of the skull to the neck
    if u < .4: return .68 + (u - HEAD) / (.4 - HEAD) * .5                   # swelling body
    return 1.18 * (1 - ((u - .4) / .6) ** 1.35) + .04                       # long taper to a point


def build_imugi():
    bm = bmesh.new(); rings = []
    for k in range(RINGS + 1):
        u = k / RINGS; x = u * L; r = radius(u)
        flat = .62 if u < HEAD else .82                       # the head is a flat wedge, the body a little flattened                            # serpents are a little flattened
        ring = [bm.verts.new((x, math.cos(a) * r, math.sin(a) * r * flat + (.12 * r if u > HEAD else .1 * r)))
                for a in (2 * math.pi * j / AROUND for j in range(AROUND))]
        rings.append(ring)
    for k in range(RINGS):
        for j in range(AROUND):
            a, b = rings[k][j], rings[k][(j + 1) % AROUND]; c, d = rings[k + 1][(j + 1) % AROUND], rings[k + 1][j]
            f = bm.faces.new((a, d, c, b))
            ang = 2 * math.pi * (j + .5) / AROUND; under = math.sin(ang) < -.35
            f.material_index = 2 if under else (1 if (k // 2 + j) % 2 else 0)            # belly plates / staggered scale rows
    bm.faces.new(list(reversed(rings[0])))                                            # snout cap
    tip = bm.verts.new((L + .3, 0, 0))
    for j in range(AROUND): bm.faces.new((rings[-1][j], rings[-1][(j + 1) % AROUND], tip))
    # dorsal ridge: little backward-raked fins along the spine
    for k in range(int(RINGS * .12), int(RINGS * .9), 4):
        u = k / RINGS; x = u * L; r = radius(u); h = .15 + .3 * r
        top = r * .82 + .12 * r
        for side in (.03, -.03):   # two-sided fin: a separate leaf of verts for each face
            v = [bm.verts.new(p) for p in ((x - .25, side, top - .05), (x + .55, side, top - .05), (x + .6, side, top + h))]
            bm.faces.new(v if side > 0 else list(reversed(v))).material_index = 3
    return bm


def add_head_details(bm):
    def prism(base, tip, w, mi):
        bx, by, bz = base; vs = [bm.verts.new((bx, by + dy, bz + dz)) for dy, dz in ((w, 0), (-w * .5, w * .87), (-w * .5, -w * .87))]
        t = bm.verts.new(tip)
        for i in range(3): bm.faces.new((vs[i], vs[(i + 1) % 3], t)).material_index = mi
        bm.faces.new(list(reversed(vs))).material_index = mi
    for s in (-1, 1):
        prism((2.0, .35 * s, .45), (4.2, 1.0 * s, 1.9), .2, 4)            # long swept-back horns
        prism((3.0, .75 * s, 1.0), (3.4, 1.5 * s, 1.7), .08, 4)           # tine
        prism((.25, .2 * s, .02), (-1.8, 2.2 * s, -.9), .045, 5)          # long trailing whiskers
        prism((.5, .22 * s, .1), (-.8, 1.4 * s, .9), .035, 5)
        prism((1.4, .62 * s, .3), (2.1, 1.1 * s, .55), .1, 4)             # brow spur
        e = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=.13)["verts"]   # eyes
        for v in e: v.co += Vector((1.55, .52 * s, .38))
        for f in {f for v in e for f in v.link_faces}: f.material_index = 6
    # open jaw: a dark wedge under the snout
    for dz in (0, -.03):
        v = [bm.verts.new(p) for p in ((.05, .22, -.12 + dz), (.05, -.22, -.12 + dz), (1.5, 0, -.5 + dz))]
        bm.faces.new(v if dz == 0 else list(reversed(v))).material_index = 7


bm = build_imugi(); add_head_details(bm)
imugi = obj_from_bm(bm, "imugi", ["back", "back2", "belly", "ridge", "horn", "whisker", "GLOW_eye", "mouth"])

# ---------------------------------------------------------------- yeouiju (pearl + flame wisps)
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=3, radius=.7)
for f in bm.faces: f.material_index = 0
for i in range(5):
    a = 2 * math.pi * i / 5; vs = [bm.verts.new((math.cos(a) * .55 + dx, math.sin(a) * .55 + dy, .2)) for dx, dy in ((.15, 0), (-.15, 0))]
    t = bm.verts.new((math.cos(a + .6) * 1.2, math.sin(a + .6) * 1.2, 1.3))
    bm.faces.new((vs[0], vs[1], t)).material_index = 1
    t2 = bm.verts.new(t.co + Vector((0, 0, -.02))); bm.faces.new((t2, bm.verts.new(vs[1].co), bm.verts.new(vs[0].co))).material_index = 1
pearl = obj_from_bm(bm, "yeouiju", ["GLOW_pearl", "pearl_flame"])


# ---------------------------------------------------------------- export (same layout as valley_assets.export)
def to_srgb(c): return round(255 * (c * 12.92 if c <= .0031308 else 1.055 * c ** (1 / 2.4) - .055))


def export(objs):
    P, N, C, meta = [], [], [], {"version": 1, "assets": {}}
    for o in objs:
        me = o.data; me.calc_loop_triangles(); parts = {"main": [], "glow": []}
        for tri in me.loop_triangles:
            m = me.materials[tri.material_index]; glow = m.name.startswith("GLOW")
            col = [to_srgb(x) for x in PAL[m.name]] if m.name in PAL else [200, 200, 200]
            n = tri.normal
            parts["glow" if glow else "main"].append(([me.vertices[i].co.copy() for i in tri.vertices], n.copy(), col))
        rec = {}
        cos = [v.co for v in me.vertices]
        mn = [min(c[i] for c in cos) for i in range(3)]; mx = [max(c[i] for c in cos) for i in range(3)]
        rec["size"] = [round(mx[0] - mn[0], 3), round(mx[2] - mn[2], 3), round(mx[1] - mn[1], 3)]
        rec["min"] = [round(mn[0], 3), round(mn[2], 3), round(-mx[1], 3)]
        for part, tris in parts.items():
            if not tris: continue
            rec[part] = [len(P) // 3, len(tris) * 3]
            for vs, n, col in tris:
                for v in vs:
                    P += [v.x, v.z, -v.y]; N += [max(-127, min(127, round(c * 127))) for c in (n.x, n.z, -n.y)]; C += col
        meta["assets"][o.name] = rec
    n = len(P) // 3; meta["vertices"] = n; pad = (4 - (n * 3) % 4) % 4
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, "creatures.bin"), "wb") as f:
        f.write(struct.pack(f"<{len(P)}f", *P)); f.write(struct.pack(f"<{len(N)}b", *N)); f.write(b"\0" * pad); f.write(bytes(C))
    json.dump(meta, open(os.path.join(OUT, "creatures.json"), "w"))
    print(f"creatures: {n // 3} triangles, {len(meta['assets'])} assets")


export([imugi, pearl])

if PREVIEW:
    sc = bpy.context.scene; sc.render.engine = "BLENDER_EEVEE"; sc.render.resolution_x, sc.render.resolution_y = 1600, 700
    pearl.location = (-2.5, 0, .5)
    for o in (imugi, pearl):
        for m in o.data.materials:
            m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = m.diffuse_color
            if m.name.startswith("GLOW"): b.inputs["Emission Color"].default_value = m.diffuse_color; b.inputs["Emission Strength"].default_value = 3
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (13, -30, 14); cam.rotation_euler = (math.radians(62), 0, math.radians(22)); cam.data.lens = 35
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); sun.data.energy = 4; sun.rotation_euler = (.7, .2, .5); sc.collection.objects.link(sun)
    sc.world = bpy.data.worlds.new("w"); sc.world.color = (.05, .06, .08)
    sc.render.filepath = PREVIEW; bpy.ops.render.render(write_still=True)
