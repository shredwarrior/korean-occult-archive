"""Valley of the Unseen - 3D asset kit, built procedurally in Blender.

Run (from the project folder):
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup -P tools/blender/valley_assets.py -- static/models [preview.png]

Every asset is modelled at map scale (1 unit = 1 map unit; a house is about 5 wide), its origin on the ground at its centre,
its front facing Blender -Y (= +Z, toward the default camera, in three.js). Parts using a material whose name starts with
GLOW are exported separately so the map can light them (windows, lanterns, hearths) or leave them dark.

Output: valley-assets.json (index) + valley-assets.bin (Float32 positions, Int8 normals, Uint8 colours), read by static/js/valley.js.
"""
import bpy, bmesh, math, json, struct, random, sys, os
from mathutils import Vector, Matrix, noise

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['static/models']
OUT = ARGS[0]
PREVIEW = ARGS[1] if len(ARGS) > 1 else None
random.seed(7)

# ----------------------------------------------------------------- palette
PAL = {
    'plaster': '#d6ccb4', 'mud': '#9c8462', 'timber': '#4a3022', 'darkwood': '#2b1d15', 'deck': '#6b4a32',
    'stone': '#8b8a80', 'stone_d': '#5c5d56', 'stone_l': '#a7a396', 'moss': '#56683f',
    'tile_a': '#3a4043', 'tile_b': '#2a2f32', 'ridge': '#c9c2ae',
    'thatch': '#a08652', 'thatch_d': '#7b6540', 'rope': '#b09a62',
    'red': '#9a2e22', 'red_d': '#6e1f18', 'green': '#3f7a63', 'blue': '#2f5d7a', 'gold': '#c49a3c',
    'black': '#141414', 'iron': '#2c2c2e', 'white': '#e6e1d4', 'paper_d': '#3b342a',
    'bark': '#57402f', 'bark_d': '#3c2c21', 'needle': '#2d4a33', 'needle_l': '#3d5c3b', 'leaf': '#33472e', 'leaf_l': '#45603a', 'oak': '#3b5230', 'oak_l': '#56703c', 'maple_r': '#a8402a', 'maple_o': '#c8702e', 'ginkgo': '#d2ad3a', 'ginkgo_l': '#e6c65a', 'bark_g': '#6b6258',
    'grass': '#4f6640', 'earth': '#5b4834', 'reed': '#86834f', 'reed_d': '#5f5d38',
    'cloth_r': '#c8402e', 'cloth_w': '#e8e4d8', 'cloth_b': '#3c6fb0', 'cloth_y': '#e0b54e',
    'gate_dark': '#1e0c0e', 'gate_dark2': '#3a1114',
    'GLOW_paper': '#ffcf8a', 'GLOW_lantern': '#ffd9a0', 'GLOW_fire': '#ff7a2e', 'GLOW_red': '#ff3a2a', 'GLOW_candle': '#ffb45e',
}


def hex2rgb(h):
    h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def mat(name):
    m = bpy.data.materials.get(name)
    if not m:
        m = bpy.data.materials.new(name)
        r, g, b = hex2rgb(PAL[name])
        m.diffuse_color = (r ** 2.2, g ** 2.2, b ** 2.2, 1)
        if getattr(m, 'node_tree', None):
            bsdf = m.node_tree.nodes.get('Principled BSDF')
            if bsdf:
                bsdf.inputs['Base Color'].default_value = m.diffuse_color
                if name.startswith('GLOW'):
                    bsdf.inputs['Emission Color'].default_value = m.diffuse_color
                    bsdf.inputs['Emission Strength'].default_value = 4
    return m


# ----------------------------------------------------------------- scene helpers
ASSETS = []          # (name, collection)
CUR = None


def asset(name):
    global CUR
    CUR = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(CUR)
    ASSETS.append((name, CUR))
    return CUR


def obj_from_bm(bm, material, name='part', mods=()):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    me.materials.append(mat(material))
    ob = bpy.data.objects.new(name, me)
    CUR.objects.link(ob)
    for m in mods:
        m(ob)
    return ob


def T(bm, loc=(0, 0, 0), rot=0, scale=(1, 1, 1), rx=0, ry=0):
    M = Matrix.Translation(Vector(loc)) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Diagonal((*scale, 1))
    bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
    return bm


def box(material, size, loc, rot=0, bevel=0.0, name='box', rx=0, ry=0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    T(bm, loc, rot, size, rx, ry)
    mods = [lambda o: bev(o, bevel)] if bevel else []
    return obj_from_bm(bm, material, name, mods)


def cyl(material, r1, r2, h, loc, seg=8, rot=0, rx=0, ry=0, name='cyl'):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=h)
    T(bm, loc, rot, (1, 1, 1), rx, ry)
    return obj_from_bm(bm, material, name)


def ico(material, r, loc, sub=1, scale=(1, 1, 1), name='ico'):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub + 1, radius=r)  # Blender 5: subdivisions=1 is the bare icosahedron
    T(bm, loc, 0, scale)
    return obj_from_bm(bm, material, name)


def uvsphere(material, r, loc, scale=(1, 1, 1), seg=10, rings=6, name='sph'):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    T(bm, loc, 0, scale)
    return obj_from_bm(bm, material, name)


def bev(ob, w, seg=1):
    m = ob.modifiers.new('bevel', 'BEVEL'); m.width = w; m.segments = seg; m.limit_method = 'ANGLE'


_tex = {}


def displace(ob, strength, size=0.6, seed=0):
    key = (size, seed)
    if key not in _tex:
        t = bpy.data.textures.new(f'clouds{len(_tex)}', 'CLOUDS'); t.noise_scale = size; t.noise_depth = 2
        _tex[key] = t
    m = ob.modifiers.new('disp', 'DISPLACE'); m.texture = _tex[key]; m.strength = strength; m.mid_level = .5
    m.texture_coords = 'GLOBAL' if seed == 0 else 'LOCAL'


def mesh_obj(verts, faces, mats, name='mesh'):
    """faces: list of (indices, material_name)"""
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], [f for f, _ in faces])
    names = []
    for _, m in faces:
        if m not in names: names.append(m)
    for m in names: me.materials.append(mat(m))
    for poly, (_, m) in zip(me.polygons, faces): poly.material_index = names.index(m)
    ob = bpy.data.objects.new(name, me); CUR.objects.link(ob)
    return ob


# ----------------------------------------------------------------- roofs
def roof(L, W, H, z0, ridge_frac=.46, lift=.42, thickness=.22, tiles=('tile_a', 'tile_b'), round_=False, nx=14, ny=7, rings=9, ridge_mat='ridge'):
    """Hip-and-gable style roof: concave sweep from the eaves to the ridge, eave corners lifted (cheoma).
    round_=True gives a soft thatched dome instead."""
    verts, faces = [], []
    per = []  # perimeter param points of a unit rectangle, counter-clockwise, fixed count
    for i in range(nx): per.append((-1 + 2 * i / nx, -1))
    for i in range(ny): per.append((1, -1 + 2 * i / ny))
    for i in range(nx): per.append((1 - 2 * i / nx, 1))
    for i in range(ny): per.append((-1, 1 - 2 * i / ny))
    P = len(per)
    for k in range(rings + 1):
        t = k / rings
        if round_:
            ax = (L / 2) * (1 - t * .55) if t < 1 else L / 2 * .45
            ay = (W / 2) * math.cos(t * math.pi / 2) + .02
            z = z0 + H * math.sin(t * math.pi / 2)
        else:
            ax = L / 2 + (L * ridge_frac / 2 - L / 2) * t
            ay = W / 2 * (1 - t) + .04
            z = z0 + H * (t ** 1.55)
        for (ux, uy) in per:
            if round_:
                # superellipse-ish rounding of the corners
                n = 2.6
                ang = math.atan2(uy, ux)
                c, s = math.cos(ang), math.sin(ang)
                rr = (abs(c) ** n + abs(s) ** n) ** (-1 / n)
                px, py = ax * c * rr * 1.0, ay * s * rr
                pz = z
            else:
                px, py = ux * ax, uy * ay
                corner = max(0.0, (abs(ux) + abs(uy)) - 1.45) / .55
                eave_curve = abs(ux) ** 3 * .18 * (1 - t)
                pz = z + lift * (corner ** 2) * (1 - t) ** 2 + eave_curve
            verts.append((px, py, pz))
    for k in range(rings):
        for i in range(P):
            a = k * P + i; b = k * P + (i + 1) % P; c = (k + 1) * P + (i + 1) % P; d = (k + 1) * P + i
            m = tiles[(i // (1 if not round_ else 3)) % 2] if not round_ else (tiles[1] if i % 4 == 0 else tiles[0])
            faces.append(((a, b, c, d), m))
    # cap the ridge
    top = [rings * P + i for i in range(P)]
    faces.append((tuple(top), tiles[0]))
    # eave underside
    faces.append((tuple(reversed(range(P))), 'darkwood' if not round_ else tiles[1]))
    ob = mesh_obj(verts, faces, None, 'roof')
    m = ob.modifiers.new('solid', 'SOLIDIFY'); m.thickness = thickness; m.offset = -1
    if not round_:
        rz = z0 + H
        box(ridge_mat, (L * ridge_frac + .5, .34, .3), (0, 0, rz + .08), name='ridge')
        box('tile_b', (L * ridge_frac + .7, .42, .12), (0, 0, rz + .27), name='ridgecap')
        for sx in (-1, 1):  # upturned ridge ends (chimi)
            box('tile_b', (.22, .36, .55), (sx * (L * ridge_frac / 2 + .32), 0, rz + .4), ry=sx * .35, name='chimi')
    return ob


# ----------------------------------------------------------------- buildings
def posts(material, L, W, h, z0, r=.12, mid=True, seg=8):
    xs = [-L / 2, L / 2] + ([0] if mid else []) + ([-L / 6, L / 6] if L > 7 else [])
    for x in xs:
        for y in (-W / 2, W / 2):
            cyl(material, r, r * .9, h, (x, y, z0 + h / 2), seg=seg)


def lattice_door(x, y, z, w, h, glow=True, face=-1):
    box('GLOW_paper' if glow else 'paper_d', (w, .04, h), (x, y + face * .01, z))
    for i in range(1, 4):
        box('timber', (.04, .07, h), (x - w / 2 + i * w / 4, y + face * .03, z))
    for j in range(1, 4):
        box('timber', (w, .07, .04), (x, y + face * .03, z - h / 2 + j * h / 4))
    box('timber', (w + .12, .08, .08), (x, y + face * .03, z + h / 2))
    box('timber', (w + .12, .08, .08), (x, y + face * .03, z - h / 2))


def hanok(L=5.6, W=3.6, wall_h=2.2, tiled=True, roof_h=1.7, post_mat='timber', base_h=.45, doors=3, porch=True, wall_mat='plaster', chimney=False):
    box('stone', (L + .9, W + .9, base_h), (0, 0, base_h / 2), bevel=.06)
    z0 = base_h
    box('deck', (L, W, .14), (0, 0, z0 + .07))
    posts(post_mat, L, W, wall_h, z0)
    box(wall_mat, (L - .16, W - .16, wall_h - .2), (0, 0, z0 + (wall_h - .2) / 2 + .05))
    box(post_mat, (L + .14, W + .14, .24), (0, 0, z0 + wall_h - .05))           # top beam
    box(post_mat, (L + .1, W + .1, .14), (0, 0, z0 + .2))                       # sill
    if post_mat == 'red':
        box('green', (L + .2, W + .2, .2), (0, 0, z0 + wall_h + .15))           # dancheong band
        box('blue', (L + .24, W + .24, .1), (0, 0, z0 + wall_h + .3))
    for i in range(doors):
        x = -L / 2 + (i + .5) * L / doors
        lattice_door(x, -W / 2 + .06, z0 + wall_h * .5, min(1.0, L / doors * .55), wall_h * .58, glow=True)
    lattice_door(L * .2, W / 2 - .06, z0 + wall_h * .55, .7, .6, glow=True, face=1)
    if porch:
        box('deck', (L * .92, .9, .12), (0, -W / 2 - .45, z0 + .25))
        for x in (-L * .44, 0, L * .44):
            box('stone_d', (.3, .3, .3), (x, -W / 2 - .8, z0 + .02))
    top = z0 + wall_h + (.35 if post_mat == 'red' else .1)
    if tiled:
        roof(L + 2.0, W + 1.9, roof_h, top)
    else:
        roof(L + 1.3, W + 1.4, roof_h * .95, top - .05, round_=True, tiles=('thatch', 'thatch_d'), thickness=.35)
    if chimney:
        box('stone_d', (.5, .5, 1.4), (L / 2 + .4, W / 2 - .2, .7), bevel=.05)
        cyl('black', .18, .18, .2, (L / 2 + .4, W / 2 - .2, 1.45))


def build_houses():
    asset('house_tiled'); hanok()
    asset('house_thatch'); hanok(L=5, W=3.2, wall_h=2.0, tiled=False, roof_h=1.5, wall_mat='mud', doors=2, chimney=True)
    asset('hall')
    box('stone_d', (11.6, 7.6, .5), (0, 0, .25), bevel=.05)
    box('stone', (10.6, 6.8, .5), (0, 0, .75), bevel=.05)
    for i in range(3): box('stone', (2.4, .45, .5 - i * .0), (0, -3.6 - i * .4, .5 - i * .17 - .05), bevel=.03)
    # raise a hanok onto the terrace: build it, then lift its parts
    before = set(CUR.objects)
    hanok(L=9, W=5.2, wall_h=2.8, roof_h=2.4, post_mat='red', base_h=.3, doors=5)
    for o in set(CUR.objects) - before: o.location.z += 1.0
    stone_lantern((-4.2, -4.6, 0)); stone_lantern((4.2, -4.6, 0))
    asset('school'); hanok(L=11, W=3.8, wall_h=2.3, roof_h=1.8, doors=6, porch=False)


def stone_lantern(at=(0, 0, 0), s=1.0):
    x, y, z = at
    box('stone_d', (.6 * s, .6 * s, .2 * s), (x, y, z + .1 * s))
    cyl('stone', .12 * s, .12 * s, .9 * s, (x, y, z + .65 * s), seg=6)
    box('stone', (.55 * s, .55 * s, .45 * s), (x, y, z + 1.3 * s))
    box('GLOW_candle', (.3 * s, .58 * s, .22 * s), (x, y, z + 1.3 * s))
    cyl('stone', .5 * s, .05 * s, .35 * s, (x, y, z + 1.7 * s), seg=6)


def build_pavilion():
    asset('pavilion')  # Yeongnamnu: a two-level river pavilion
    box('stone_d', (12, 8, .6), (0, 0, .3), bevel=.08)
    for x in (-4.5, -1.5, 1.5, 4.5):
        for y in (-2.8, 2.8):
            box('stone', (.5, .5, 2.0), (x, y, 1.6), bevel=.04)          # stone lower posts
            cyl('red', .17, .15, 3.0, (x, y, 4.1))                        # red upper posts
    box('deck', (10.4, 6.8, .25), (0, 0, 2.7))
    for y in (-3.3, 3.3):
        box('red_d', (10.2, .1, .5), (0, y, 3.15))                        # railing
        for x in range(-10, 11): box('red_d', (.06, .06, .5), (x * .5, y, 3.05))
    for x in (-5.1, 5.1): box('red_d', (.1, 6.6, .5), (x, 0, 3.15))
    box('red', (10.4, 6.6, .3), (0, 0, 5.6))
    box('green', (10.6, 6.8, .24), (0, 0, 5.85))
    box('blue', (10.7, 6.9, .1), (0, 0, 6.0))
    roof(13.6, 9.6, 3.0, 6.0, ridge_frac=.48, lift=.7)
    for x in (-2.8, 2.8):  # hanging lanterns
        cyl('red_d', .02, .02, .9, (x, -3.2, 5.0), seg=4)
        uvsphere('GLOW_lantern', .32, (x, -3.2, 4.4), scale=(1, 1, 1.25), seg=8, rings=5)
    # stair
    for i in range(6): box('stone', (1.8, .5, .3), (0, -6.2 + i * .46, .3 + i * .42))


def build_gates():
    asset('hongsalmun'); red_gate('red', 'red_d', 'blue')
    asset('gate_jeoseung'); red_gate('gate_dark', 'gate_dark2', 'GLOW_red', glow=True)
    asset('iljumun')  # temple one-pillar gate: two huge posts carrying a heavy roof
    for x in (-2.6, 2.6):
        box('stone', (.9, .9, .5), (x, 0, .25), bevel=.05)
        cyl('red', .32, .3, 5.2, (x, 0, 2.9), seg=10)
    box('red', (6.4, .6, .5), (0, 0, 5.2))
    box('green', (6.8, 1.1, .5), (0, 0, 5.65))     # bracket clusters (gongpo)
    box('blue', (7.0, 1.4, .25), (0, 0, 6.0))
    for x in (-2.4, 0, 2.4): box('gold', (.6, 1.5, .3), (x, 0, 6.2))
    roof(8.4, 4.6, 2.2, 6.2, ridge_frac=.5, lift=.8)
    box('black', (1.6, .1, .7), (0, -.32, 5.25))   # name board
    box('gold', (1.4, .11, .5), (0, -.33, 5.25))


def red_gate(main, dark, accent, glow=False):
    for x in (-2.7, 2.7):
        box('stone_d', (.8, .8, .4), (x, 0, .2), bevel=.05)
        cyl(main, .2, .18, 7.2, (x, 0, 3.6), seg=10)
    for z in (5.7, 6.5):
        box(main, (6.0, .26, .26), (0, 0, z))
    for i in range(-10, 11):
        if abs(i) < 2: continue
        cyl(main, .045, .045, 1.5, (i * .26, 0, 6.85), seg=4)
        cyl(dark, .0, .09, .3, (i * .26, 0, 7.7), seg=4)      # arrow tips
    # taegeuk and trident in the middle
    cyl(accent if glow else 'red', .45, .45, .1, (0, 0, 6.9), seg=16, rx=math.pi / 2)
    if not glow: cyl('blue', .45, .45, .11, (0, -.01, 6.79), seg=16, rx=math.pi / 2)
    cyl(dark, .05, .05, 1.3, (0, 0, 7.6), seg=4)
    for x in (-.25, 0, .25): cyl(dark, .0, .07, .45, (x, 0, 8.3), seg=4)
    box(dark, (.6, .06, .06), (0, 0, 8.05))
    if glow:
        for x in (-2.7, 2.7): box('GLOW_red', (.08, .44, 6.2), (x, 0, 3.4))


def build_shrines():
    asset('shrine')  # sansingak: a small red shrine for the mountain god
    box('stone_d', (4.4, 3.8, .5), (0, 0, .25), bevel=.05)
    posts('red', 3.2, 2.6, 2.0, .5, r=.11, mid=False)
    box('red_d', (3.0, 2.4, 1.85), (0, 0, 1.45))
    box('green', (3.5, 2.9, .22), (0, 0, 2.6))
    lattice_door(0, -1.22, 1.45, 1.1, 1.2, glow=True)
    roof(4.8, 4.2, 1.6, 2.7, ridge_frac=.3, lift=.6)
    stone_lantern((-1.9, -2.4, 0), .8); stone_lantern((1.9, -2.4, 0), .8)

    asset('altar')  # yeodan: an open stone altar for the unfed dead
    box('stone_d', (6, 6, .5), (0, 0, .25), bevel=.05)
    box('stone', (4.2, 4.2, .5), (0, 0, .75), bevel=.05)
    box('stone_l', (2.2, 1.2, .7), (0, .4, 1.35), bevel=.04)
    for x in (-.6, 0, .6):
        cyl('white', .18, .12, .15, (x, .1, 1.78), seg=8)
    for i, x in enumerate((-1.4, -.7, 0, .7, 1.4)):
        box('darkwood', (.22, .06, .8 + (i % 2) * .2), (x, 1.5, 1.4 + (i % 2) * .1))   # spirit tablets
    for x in (-2.6, 2.6):
        cyl('darkwood', .08, .08, 3.4, (x, -2.6, 1.7), seg=5)
        box('cloth_w', (.05, .5, 2.2), (x + .1, -2.6, 2.2))

    asset('jangseung')  # carved village guardian posts
    for sx, hat in ((-1, True), (1, False)):
        x = sx * .9
        cyl('bark', .36, .3, 4.0, (x, 0, 2.0), seg=9)
        for ex in (-.14, .14):
            uvsphere('white', .12, (x + ex, -.3, 3.0), seg=8, rings=5)
            uvsphere('black', .055, (x + ex, -.4, 3.0), seg=6, rings=4)
        box('bark_d', (.14, .14, .4), (x, -.34, 2.68))
        box('white', (.34, .06, .1), (x, -.33, 2.35))
        for tx in (-.12, 0, .12): box('black', (.03, .07, .1), (x + tx, -.34, 2.35))
        box('red', (.4, .04, 1.4), (x, -.33, 1.2))           # painted title
        if hat:
            cyl('black', .55, .55, .05, (x, 0, 4.0), seg=12)
            cyl('black', .22, .18, .45, (x, 0, 4.25), seg=10)
        else:
            uvsphere('bark_d', .36, (x, 0, 4.0), scale=(1, 1, .6), seg=9, rings=5)

    asset('haetae')  # a stone haetae on a plinth, built from metaballs
    box('stone_d', (1.7, 2.3, .6), (0, 0, .3), bevel=.05)
    mb = bpy.data.metaballs.new('haetaeMB'); mb.resolution = .09; mb.render_resolution = .09
    def ball(x, y, z, r, sx=1, sy=1, sz=1):
        e = mb.elements.new(); e.co = (x, y, z); e.radius = r; e.type = 'ELLIPSOID'; e.size_x, e.size_y, e.size_z = sx, sy, sz
    ball(0, .2, 1.15, .62, .9, 1.4, .8)      # body
    ball(0, -.45, 1.55, .58, .9, .8, .9)     # chest
    ball(0, -.65, 2.05, .5, 1, 1, .95)       # head
    ball(0, -1.0, 1.95, .28, 1, 1, .7)       # snout
    ball(0, -.45, 2.35, .45, 1.25, .5, .5)   # mane
    ball(-.4, -.35, 2.0, .3, .6, .8, 1.2); ball(.4, -.35, 2.0, .3, .6, .8, 1.2)
    for x in (-.35, .35):
        ball(x, -.6, .85, .22, 1, 1, 1.6); ball(x, .75, .85, .24, 1, 1, 1.5)
    ball(0, 1.0, 1.55, .2, .6, .6, 1.4)      # tail
    ball(0, -.7, 2.55, .12, .6, .6, 1.4)     # horn
    o = bpy.data.objects.new('haetae', mb); CUR.objects.link(o); mb.materials.append(mat('stone'))


def build_forge():
    asset('forge')
    box('earth', (6, 5, .25), (0, 0, .12))
    for x in (-2.1, 2.1):
        for y in (-1.6, 1.6): cyl('timber', .14, .12, 2.6, (x, y, 1.4), seg=7)
    box('timber', (4.6, 3.6, .2), (0, 0, 2.7))
    roof(5.6, 4.6, 1.3, 2.75, round_=True, tiles=('thatch', 'thatch_d'), thickness=.3)
    box('stone_d', (1.6, 1.3, .9), (-.8, .4, .55), bevel=.05)        # hearth
    box('GLOW_fire', (1.0, .8, .12), (-.8, .4, 1.02))
    cyl('stone_d', .45, .35, 4.6, (-.8, 1.2, 2.3), seg=7)            # chimney
    box('iron', (.8, .35, .3), (1.0, -.3, .75)); box('darkwood', (.5, .5, .55), (1.0, -.3, .38))   # anvil on a stump
    for i in range(5): cyl('iron', .03, .03, .7, (1.9, .9 - i * .2, .6), seg=4, ry=.3)


def build_ruins():
    asset('ruin')  # an abandoned hut: broken walls, bare rafters
    box('stone_d', (5.4, 3.6, .3), (0, 0, .15))
    box('mud', (5, .18, 1.6), (0, -1.6, .95)); box('mud', (2.2, .18, 2.0), (-1.4, 1.6, 1.15))
    box('mud', (.18, 3.2, 1.1), (-2.4, 0, .7)); box('mud', (.18, 1.4, 1.9), (2.4, .8, 1.1))
    for x in (-2.4, 2.4):
        for y in (-1.6, 1.6): cyl('bark_d', .11, .1, 2.2 if (x + y) > 0 else 1.5, (x, y, 1.2), seg=6, rx=random.uniform(-.1, .1))
    for i in range(6):
        cyl('bark_d', .06, .06, 3.9, (-2 + i * .8, 0, 2.5), seg=5, rx=math.pi / 2 + random.uniform(-.25, .25), ry=random.uniform(-.1, .1))
    for i in range(7): box('thatch_d', (random.uniform(.6, 1.4), random.uniform(.6, 1.2), .15), (random.uniform(-2, 2), random.uniform(-1.4, 1.4), .35), rot=random.random() * 3)
    lattice_door(.8, -1.71, 1.0, .8, .9, glow=False)


def build_nature():
    for v in range(3):
        asset(f'pine{v}')
        pine(v)
    asset('bigtree'); big_tree()
    for v in range(2):
        asset(f'broad{v}'); broad_tree(v)
    asset('maple'); maple_tree()
    asset('ginkgo'); ginkgo_tree()
    for v in range(2):
        asset(f'dead{v}'); dead_tree(v)
    for v in range(3):
        asset(f'rock{v}')
        o = ico('stone', 1.0, (0, 0, .25), sub=2, scale=(1.2 + v * .2, 1.0, .75 - v * .1))
        displace(o, .55, size=.55 + v * .2)
        for k in range(v):
            o2 = ico('stone_d', .55, (random.uniform(-1, 1), random.uniform(-.8, .8), .1), sub=1, scale=(1, 1, .7)); displace(o2, .3)
        moss = ico('moss', .7, (0, 0, .62 - v * .08), sub=1, scale=(1.2, 1, .25)); displace(moss, .25)
    asset('mound')  # a round Korean burial mound with its stone tablet and offering table
    o = uvsphere('grass', 1.0, (0, 0, -.05), scale=(1.8, 1.8, .85), seg=16, rings=8); displace(o, .12, size=.4)
    box('stone_l', (.5, .16, .9), (0, -2.1, .45), bevel=.03)
    box('stone_d', (.62, .22, .12), (0, -2.1, .93))
    box('stone', (1.2, .7, .35), (0, -2.75, .2), bevel=.03)
    box('earth', (4.4, 4.4, .06), (0, -.4, .0))
    asset('reeds')
    for i in range(26):
        a = random.uniform(0, 6.28); r = random.uniform(0, 1.2); h = random.uniform(1.2, 2.3)
        cyl('reed' if i % 3 else 'reed_d', .05, .0, h, (math.cos(a) * r, math.sin(a) * r, h / 2), seg=3, rx=random.uniform(-.25, .25), ry=random.uniform(-.25, .25))
        if i % 4 == 0: uvsphere('thatch_d', .07, (math.cos(a) * r, math.sin(a) * r, h + .05), scale=(1, 1, 3), seg=5, rings=3)


def trunk_path(h, bend, wob, seed):
    pts = []
    for i in range(9):
        t = i / 8
        pts.append(Vector((bend * t * t + math.sin(t * 5 + seed) * wob, math.cos(t * 4 + seed) * wob * .6, t * h)))
    return pts


def tube(material, pts, r0, r1, seg=7, name='tube'):
    verts, faces = [], []
    for i, p in enumerate(pts):
        t = i / (len(pts) - 1); r = r0 + (r1 - r0) * t
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        a = d.orthogonal().normalized(); b = d.cross(a)
        for k in range(seg):
            ang = k / seg * math.tau
            verts.append(tuple(p + (a * math.cos(ang) + b * math.sin(ang)) * r))
    for i in range(len(pts) - 1):
        for k in range(seg):
            faces.append(((i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k), material))
    faces.append((tuple(range(seg - 1, -1, -1)), material))
    faces.append((tuple((len(pts) - 1) * seg + k for k in range(seg)), material))
    return mesh_obj(verts, faces, None, name)


def pine(v):
    """Korean red pine: a leaning, twisting trunk with flat layered needle pads."""
    rnd = random.Random(40 + v)
    h = [5.2, 6.4, 4.4][v]
    path = trunk_path(h, [1.1, -1.4, .7][v], .25, v * 2.0)
    tube('bark', path, .26, .08)
    pads = [(.55, 1.5), (.72, 1.25), (.88, .95), (1.0, .7)] if v != 2 else [(.6, 1.6), (.85, 1.2), (1.0, .8)]
    for (t, rad) in pads:
        p = path[min(8, int(t * 8))]
        side = Vector((rnd.uniform(-.8, .8), rnd.uniform(-.8, .8), 0))
        if t < .9:  # a branch out to the pad
            tube('bark_d', [p, p + side * .5 + Vector((0, 0, .25)), p + side + Vector((0, 0, .35))], .09, .04, seg=5)
            c = p + side + Vector((0, 0, .45))
        else:
            c = p + Vector((0, 0, .3))
        o = ico('needle' if rnd.random() > .4 else 'needle_l', rad, tuple(c), sub=1, scale=(1.25, 1.1, .42)); displace(o, .45, size=.35)


def broad_tree(v):
    """Oak / zelkova of the lower slopes: a short forked trunk under a rounded, lumpy crown."""
    rnd = random.Random(70 + v)
    path = trunk_path([3.2, 2.6][v], [.4, -.5][v], .18, v * 3.0)
    tube('bark', path, .3, .14, seg=7)
    for a in range(3):
        ang = a * 2.1 + v
        tube('bark_d', [path[5], path[5] + Vector((math.cos(ang) * .9, math.sin(ang) * .9, .9))], .14, .06, seg=5)
    top = path[-1]
    for i in range(6 + v * 2):
        ang = rnd.uniform(0, 6.28); r = rnd.uniform(.4, 1.3)
        o = ico('oak' if i % 3 else 'oak_l', rnd.uniform(1.0, 1.5), (top.x + math.cos(ang) * r, top.y + math.sin(ang) * r, top.z + rnd.uniform(-.2, 1.0)), sub=1, scale=(1, 1, .8))
        displace(o, .4, size=.4, seed=i + v * 10)


def maple_tree():
    """Danpung: an autumn maple, a spreading open crown in reds and orange."""
    rnd = random.Random(91)
    path = trunk_path(3.0, .6, .2, 5.0)
    tube('bark_d', path, .22, .1, seg=6)
    for i in range(9):
        ang = i * .7; r = .5 + (i % 3) * .5
        o = ico('maple_r' if i % 2 else 'maple_o', .75 + rnd.uniform(0, .35), (path[-1].x + math.cos(ang) * r, path[-1].y + math.sin(ang) * r, path[-1].z - .4 + (i % 3) * .45), sub=1, scale=(1.2, 1.2, .6))
        displace(o, .3, size=.3, seed=i)


def ginkgo_tree():
    """Eunhaeng: an upright ginkgo, a tall narrow crown of gold."""
    path = trunk_path(5.2, .1, .08, 2.0)
    tube('bark_g', path, .28, .1, seg=7)
    for i in range(7):
        t = .35 + i * .1; p = path[min(8, int(t * 8))]; rad = 1.25 * (1 - i / 9)
        o = ico('ginkgo' if i % 2 else 'ginkgo_l', rad, (p.x + math.sin(i * 2.4) * .3, p.y + math.cos(i * 2.4) * .3, p.z + .6), sub=1, scale=(1, 1, .7))
        displace(o, .25, size=.3, seed=i + 40)


def dead_tree(v):
    """A bare, crooked dead tree: the road to Jeoseung, the grave hill, the woods where things go wrong."""
    rnd = random.Random(120 + v)
    path = trunk_path([4.2, 3.4][v], [1.2, -.9][v], .35, v * 4.0 + 1)
    tube('bark_g', path, .24, .05, seg=6)
    for i in range(5 + v):
        p = path[rnd.randint(3, 7)]; ang = rnd.uniform(0, 6.28); L = rnd.uniform(.9, 1.8)
        mid = p + Vector((math.cos(ang) * L * .5, math.sin(ang) * L * .5, L * .35))
        end = mid + Vector((math.cos(ang + rnd.uniform(-.6, .6)) * L * .6, math.sin(ang + .4) * L * .6, L * .5))
        tube('bark_g', [p, mid, end], .08, .02, seg=4)


def big_tree():
    """The seonangdang tree: a wide old zelkova hung with cloth, a cairn of stones at its foot."""
    path = trunk_path(5.0, .3, .3, 1.0)
    tube('bark', path, .95, .45, seg=9)
    for a in range(5):  # buttress roots
        ang = a * 1.26
        tube('bark_d', [Vector((0, 0, .9)), Vector((math.cos(ang) * 1.2, math.sin(ang) * 1.2, .25)), Vector((math.cos(ang) * 1.9, math.sin(ang) * 1.9, -.1))], .4, .12, seg=6)
    for a in range(4):
        ang = a * 1.6 + .3
        tube('bark', [path[6], path[6] + Vector((math.cos(ang) * 1.6, math.sin(ang) * 1.6, 1.4)), path[6] + Vector((math.cos(ang) * 3.2, math.sin(ang) * 3.2, 2.2))], .3, .12, seg=6)
    for i in range(9):
        ang = i * .7; r = 2.2 + (i % 3) * 1.1
        o = ico('leaf' if i % 2 else 'leaf_l', 2.2 + (i % 2) * .6, (math.cos(ang) * r, math.sin(ang) * r, 7.0 + (i % 3) * .9), sub=2, scale=(1, 1, .75)); displace(o, .9, size=.6)
    # straw rope (geumjul) round the trunk with cloth strips
    ring = [Vector((math.cos(k / 16 * math.tau) * 1.0, math.sin(k / 16 * math.tau) * 1.0, 2.4 + math.sin(k) * .05)) for k in range(17)]
    tube('rope', ring, .07, .07, seg=5)
    cols = ['cloth_r', 'cloth_w', 'cloth_b', 'cloth_y', 'cloth_w', 'cloth_r', 'cloth_w']
    for k, c in enumerate(cols):
        ang = k / len(cols) * math.tau - 1.2
        box(c, (.22, .03, 1.5), (math.cos(ang) * 1.04, math.sin(ang) * 1.04, 1.65), rot=ang + math.pi / 2)
    for i in range(18):  # the cairn (doltap)
        ang = random.uniform(0, 6.28); r = random.uniform(0, .9) * (1 - i / 20)
        o = ico('stone' if i % 3 else 'stone_d', random.uniform(.25, .45), (2.6 + math.cos(ang) * r, -1.6 + math.sin(ang) * r, .2 + i * .06), sub=1, scale=(1, 1, .7))


def build_water_things():
    asset('bridge')  # a stone arch bridge, piers standing in the river; deck along X
    L, Wd, top = 15.0, 3.2, 1.9
    xs = [-L / 2 + L * i / 60 for i in range(61)]
    def under(x):
        # two arches springing from three piers
        for c in (-L / 4, L / 4):
            d = abs(x - c)
            if d < 3.0: return -.3 + math.sqrt(9.0 - d * d) * .55   # arch opening, highest at its centre
        return -2.5                                                   # piers run down into the river bed
    verts, faces = [], []
    for x in xs:
        u = under(x)
        for y in (-Wd / 2, Wd / 2):
            verts += [(x, y, u), (x, y, top)]
    n = len(xs)
    for i in range(n - 1):
        a = i * 4
        b = a + 4
        faces.append(((a, b, b + 1, a + 1), 'stone'))           # front face (y-)
        faces.append(((a + 2, a + 3, b + 3, b + 2), 'stone'))   # back face
        faces.append(((a + 1, b + 1, b + 3, a + 3), 'stone_l')) # deck
        faces.append(((a, a + 2, b + 2, b), 'stone_d'))         # underside
    faces.append(((0, 1, 3, 2), 'stone')); faces.append((((n - 1) * 4, (n - 1) * 4 + 2, (n - 1) * 4 + 3, (n - 1) * 4 + 1), 'stone'))
    mesh_obj(verts, faces, None, 'bridge')
    for y in (-Wd / 2 + .15, Wd / 2 - .15):
        for i in range(15):
            box('stone_d', (.35, .3, .55), (-L / 2 + .5 + i * (L - 1) / 14, y, top + .27), bevel=.03)
        box('stone', (L - .4, .22, .14), (0, y, top + .6))
    for x in (-L / 2 - .6, L / 2 + .6):
        box('stone_d', (1.4, Wd + .8, top + 2.6), (x, 0, (top - 2.6) / 2 + .0), bevel=.06)

    asset('boat')
    verts = [(-1.8, 0, .55), (-1.1, -.6, .15), (1.1, -.6, .15), (1.9, 0, .7), (1.1, .6, .15), (-1.1, .6, .15),
             (-1.0, -.3, -.2), (1.0, -.3, -.2), (1.0, .3, -.2), (-1.0, .3, -.2)]
    faces = [((1, 2, 7, 6), 'deck'), ((4, 5, 9, 8), 'deck'), ((6, 7, 8, 9), 'darkwood'), ((0, 1, 6), 'deck'), ((0, 9, 5), 'deck'), ((0, 6, 9), 'darkwood'),
             ((3, 7, 2), 'deck'), ((3, 4, 8), 'deck'), ((3, 8, 7), 'darkwood'), ((0, 5, 4, 3, 2, 1), 'darkwood')]
    o = mesh_obj(verts, faces, None, 'hull'); m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = .08
    cyl('timber', .05, .05, 3.0, (.2, 0, 1.5), seg=5)
    box('cloth_w', (.04, 1.0, 1.7), (.3, 0, 1.9))

    asset('banner')  # ssitgim-gut banner pole on the shore
    cyl('darkwood', .08, .06, 8.0, (0, 0, 4), seg=6)
    box('cloth_w', (.05, .8, 5.6), (.08, .45, 4.6))
    for k in range(4): box(['cloth_r', 'cloth_b', 'cloth_y', 'cloth_r'][k], (.06, .82, .3), (.09, .45, 2.4 + k * 1.4))


# ----------------------------------------------------------------- export
def export():
    dg = bpy.context.evaluated_depsgraph_get()
    pos, nor, col = [], [], []
    index = {}
    for name, coll in ASSETS:
        parts = {'main': ([], [], []), 'glow': ([], [], [])}
        lo = Vector((1e9, 1e9, 1e9)); hi = -lo
        for ob in coll.objects:
            ev = ob.evaluated_get(dg)
            try:
                me = ev.to_mesh()
            except RuntimeError:
                continue
            if me is None: continue
            me.transform(ob.matrix_world)
            me.calc_loop_triangles()
            for tri in me.loop_triangles:
                mname = me.materials[tri.material_index].name if me.materials else 'stone'
                key = 'glow' if mname.startswith('GLOW') else 'main'
                base = hex2rgb(PAL.get(mname, '#888888'))
                c0 = sum((me.vertices[i].co for i in tri.vertices), Vector()) / 3
                jit = 1 + (noise.noise(c0 * 1.7) * .14 if key == 'main' else 0)
                rgb = tuple(max(0, min(1, ch * jit)) for ch in base)
                n = tri.normal
                P, N, C = parts[key]
                for vi in tri.vertices:
                    co = me.vertices[vi].co
                    P.append((co.x, co.z, -co.y))                     # Blender Z-up -> three Y-up
                    N.append((n.x, n.z, -n.y)); C.append(rgb)
                    lo = Vector(map(min, lo, (co.x, co.z, -co.y))); hi = Vector(map(max, hi, (co.x, co.z, -co.y)))
            ev.to_mesh_clear()
        entry = {'size': [round(v, 3) for v in (hi - lo)], 'min': [round(v, 3) for v in lo]}
        for key, (P, N, C) in parts.items():
            if P:
                entry[key] = [len(pos), len(P)]
                pos += P; nor += N; col += C
        index[name] = entry
        print(f'  {name:14s} {len(parts["main"][0]) // 3:6d} tris' + (f' + {len(parts["glow"][0]) // 3} glow' if parts['glow'][0] else ''))
    os.makedirs(OUT, exist_ok=True)
    n = len(pos)
    with open(os.path.join(OUT, 'valley-assets.bin'), 'wb') as f:
        f.write(struct.pack(f'<{n * 3}f', *[c for p in pos for c in p]))
        nb = bytes(int(max(-127, min(127, round(c * 127)))) & 0xFF for v in nor for c in v)
        f.write(nb + b'\0' * ((-len(nb)) % 4))
        f.write(bytes(int(round(c * 255)) for v in col for c in v))
    with open(os.path.join(OUT, 'valley-assets.json'), 'w') as f:
        json.dump({'version': 1, 'vertices': n, 'assets': index}, f, indent=1)
    print(f'exported {len(index)} assets, {n // 3} triangles -> {OUT}')


def preview(path):
    """Lay every asset out on a grid and render a contact sheet."""
    sc = bpy.context.scene
    cols = 6; gap = 15
    for i, (name, coll) in enumerate(ASSETS):
        for ob in coll.objects:
            ob.location.x += (i % cols) * gap; ob.location.y -= (i // cols) * gap
    rows = (len(ASSETS) + cols - 1) // cols
    cx, cy = (cols - 1) * gap / 2, -(rows - 1) * gap / 2
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam)
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = max(cols, rows) * gap * 1.05
    cam.location = (cx, cy - 70, 70); cam.rotation_euler = (math.radians(45), 0, 0)
    sc.camera = cam
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sc.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(40), math.radians(15), math.radians(-30)); sun.data.energy = 3
    w = bpy.data.worlds.new('w'); sc.world = w; w.color = (.05, .06, .08)
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 1800, int(1800 * rows / cols * 1.0)
    sc.render.filepath = os.path.abspath(path)
    bpy.ops.render.render(write_still=True)


# ----------------------------------------------------------------- main
for ob in list(bpy.data.objects): bpy.data.objects.remove(ob)
build_houses(); build_pavilion(); build_gates(); build_shrines(); build_forge(); build_ruins(); build_nature(); build_water_things()
export()
if PREVIEW: preview(PREVIEW)
