"""Emit props.sculta: village + forest detail props for the /map-test/ experiment.

Sculta 0.4.6 has no rand/% or list unions, so layouts are computed here and each piece is written as its own
part named  <asset>__<n>;  tools/scene_test/glb2kit.cjs merges parts by asset name.
Z-up, metres (diorama-exaggerated). Materials named GLOW_* become the glowing layer in the valley.

  py tools/scene_test/props_gen.py && sculta eval --strict --scene --out props.glb --render props.png props.sculta
"""
import math, pathlib, random

R = random.Random(7)
OUT = pathlib.Path(__file__).with_name("props.sculta")
lines, count = [], {}


def f(v): return f"{v:.3f}".rstrip("0").rstrip(".") if isinstance(v, float) else str(v)
def t(*v): return "(" + ", ".join(f(x) for x in v) + ")"


def part(asset, expr, mat):
    n = count.get(asset, 0); count[asset] = n + 1
    lines.append(f"{asset}__{n} = {expr}\n  | {mat}")


def M(name, rgb, rough=.8, glow=None, strength=1.0):
    s = f'mat("{name}", color={t(*rgb)}, roughness={f(rough)}'
    if glow: s += f", emissive={t(*glow)}, emissive_strength={f(strength)}"
    return s + ")"


ONGGI = M("onggi", (.46, .27, .16), .3)
STONE = M("field_stone", (.66, .63, .56), .95)
WOOD = M("wet_wood", (.42, .30, .19), .8)
TILE = M("roof_tile", (.13, .14, .16), .6)

# --- jangdokdae: stone terrace of fermenting jars
part("jangdokdae", "box(4.4, 2.6, 0.5, z0=0) | bevel(vertical, 0.25)", M("terrace_stone", (.6, .58, .53), .9))
for i in range(10):
    h, r = .9 + R.random() * .6, .38 + R.random() * .18
    x, y = -1.6 + (i % 5) * .8, -.6 + (i // 5) * 1.15
    prof = [(0, 0), (r * .62, 0), (r * .92, h * .25), (r, h * .5), (r * .82, h * .8), (r * .56, h * .9), (r * .6, h), (0, h)]
    part("jangdokdae", f"revolve([{', '.join(t(*p) for p in prof)}], segs=16) | move({f(x)}, {f(y)}, 0.48)", ONGGI)

# --- doldam: dry-stone wall with a tiled cap
for row in range(3):
    x = -3.7
    while x < 3.6:
        w = .5 + R.random() * .45
        part("doldam", f"box({f(w)}, 0.62, {f(.36 + R.random() * .14)}) | bevel(vertical, 0.08) | rot(0, 0, {f((R.random() - .5) * 12)}) | move({f(x + w / 2)}, {f((R.random() - .5) * .08)}, {f(.2 + row * .38)})", STONE)
        x += w * .92
part("doldam", "box(7.8, 0.7, 0.14, z0=1.12) | bevel(vertical, 0.06)", M("wall_tile", (.3, .3, .3), .6))

# --- well
part("well", "pipe(0.85, 0.62, 0.8) | move(0, 0, 0.4)", M("well_stone", (.45, .44, .40), .9))
for e in ["box(0.16, 0.16, 2.4, at=(-0.95, 0, 1.2))", "box(0.16, 0.16, 2.4, at=(0.95, 0, 1.2))", "box(2.3, 0.14, 0.14, at=(0, 0, 2.2))", "cyl(0.2, 0.32, axis=y, at=(0, 0, 1.75))"]:
    part("well", e, WOOD)
part("well", "extrude2d([(-1.5, 0), (1.5, 0), (0, 0.75)], -0.75, 0.75) | rot(90, 0, 0) | move(0, 0, 2.3)", TILE)

# --- millstone
part("millstone", "cyl(0.78, 0.3, at=(0, 0, 0.15)) | cut(cyl(0.08, 2))", M("granite", (.52, .50, .47), .95))
part("millstone", "cyl(0.72, 0.28, at=(0, 0, 0.45)) | cut(cyl(0.08, 2))", M("granite", (.52, .50, .47), .95))
part("millstone", "box(0.08, 0.08, 0.5, at=(0.55, 0, 0.84))", WOOD)

# --- sotdae: bird poles at the village gate
for i, (h, a) in enumerate([(4.6, 20), (5.3, -35), (6.0, 70)]):
    x, y = i * .7 - .7, (i % 2) * .4
    part("sotdae", f"cyl(0.06, {f(h)}, segs=8, at=({f(x)}, {f(y)}, {f(h / 2)}))", M("pole_wood", (.33, .25, .17), .85))
    part("sotdae", f"sphere(0.18, segs=10) | scale(1.8, 0.8, 0.8) | rot(0, 0, {a}) | move({f(x)}, {f(y)}, {f(h + .14)})", M("carved_bird", (.36, .30, .22), .8))

# --- lantern pole with a hanging red lantern
part("lantern_pole", "cyl(0.07, 3.6, segs=8, at=(0, 0, 1.8))", M("pole_dark", (.2, .14, .09), .85))
part("lantern_pole", "box(1.2, 0.08, 0.08, at=(0.5, 0, 3.5))", M("pole_dark", (.2, .14, .09), .85))
part("lantern_pole", "cyl(0.26, 0.55, segs=12, at=(1.0, 0, 2.95)) | subsurf(1)", M("GLOW_lantern", (.95, .32, .18), .5, (1, .35, .15), 2))

# --- firewood stack
for i in range(30):
    part("firewood", f"cyl({f(.11 + R.random() * .05)}, {f(1.5 + R.random() * .25)}, segs=8, axis=x, at=({f((R.random() - .5) * .2)}, {f(-.9 + (i % 8) * .25)}, {f(.12 + (i // 8) * .22)}))", M("split_logs", (.6, .45, .3), .9))

# --- chili drying mat
part("chili_mat", "box(2.6, 1.6, 0.06, z0=0.02)", M("straw_mat", (.72, .6, .38), 1))
for i in range(45):
    part("chili_mat", f"cyl(0.045, 0.32, segs=6, axis=x) | rot(0, 0, {f(R.random() * 180)}) | move({f(-1.1 + R.random() * 2.2)}, {f(-.65 + R.random() * 1.3)}, 0.1)", M("dried_chili", (.85, .12, .08), .5))

# --- persimmon tree with glowing fruit
for e in ["tube([(0, 0, 0), (0.2, 0.1, 1.6), (-0.1, 0.2, 2.8)], r=0.22)", "tube([(0.1, 0.1, 1.9), (1.2, 0.6, 3.0), (1.8, 0.4, 3.4)], r=0.11)",
          "tube([(0, 0.1, 2.2), (-1.1, -0.5, 3.2), (-1.6, -0.9, 3.5)], r=0.1)", "tube([(-0.1, 0.2, 2.8), (0.2, -0.3, 4.0)], r=0.09)"]:
    part("persimmon", e, M("persimmon_bark", (.17, .12, .09), .9))
for i in range(30):
    part("persimmon", f"sphere(0.14, segs=8) | move({f(-1.8 + R.random() * 3.6)}, {f(-1.1 + R.random() * 2)}, {f(2.9 + R.random() * 1.3)})", M("GLOW_persimmon", (1, .45, .08), .5, (.9, .35, .05), .6))

# --- ox cart
CART = M("cart_wood", (.5, .36, .22), .85)
for e in ["box(2.4, 1.4, 0.12, at=(0, 0, 0.95))", "box(2.4, 0.08, 0.4, at=(0, 0.66, 1.2))", "box(2.4, 0.08, 0.4, at=(0, -0.66, 1.2))", "box(2.6, 0.1, 0.1, at=(-2.4, 0.3, 0.9))", "box(2.6, 0.1, 0.1, at=(-2.4, -0.3, 0.9))", "cyl(0.06, 1.9, axis=y, at=(0.2, 0, 0.78))"]:
    part("ox_cart", e, CART)
for y in (.82, -.82):
    part("ox_cart", f"torus(0.75, 0.07, segs=20) | rot(90, 0, 0) | move(0.2, {f(y)}, 0.78)", CART)
    for a in (0, 45, 90, 135):
        part("ox_cart", f"box(1.45, 0.05, 0.06) | rot(0, {a}, 0) | move(0.2, {f(y)}, 0.78)", CART)

# --- ruined stone pagoda (forest)
PG = M("lichen_granite", (.62, .65, .56), .95)
for e in ["box(2.2, 2.2, 0.6, at=(0, 0, 0.3))", "box(1.4, 1.4, 1.2, at=(0, 0, 1.2))", "box(2.0, 2.0, 0.22, at=(0, 0, 1.9)) | bevel(vertical, 0.2)",
          "box(1.1, 1.1, 0.6, at=(0, 0, 2.3))", "box(1.7, 1.7, 0.2, at=(0, 0, 2.7)) | bevel(vertical, 0.2) | rot(0, 5, 0)", "box(0.8, 0.8, 0.45, at=(0.08, 0, 3.0)) | rot(0, 6, 4)",
          "box(1.4, 1.4, 0.18) | bevel(vertical, 0.18) | rot(28, 10, 20) | move(1.8, 0.6, 0.35)", "box(0.6, 0.6, 0.4) | rot(0, 0, 30) | move(-1.6, -0.9, 0.2)"]:
    part("pagoda", e, PG)

# --- bamboo clump
for i in range(18):
    h = 5.5 + R.random() * 3
    part("bamboo", f"cyl(0.07, {f(h)}, segs=6) | rot({f((R.random() - .5) * 10)}, {f((R.random() - .5) * 10)}, 0) | move({f((R.random() - .5) * 2.2)}, {f((R.random() - .5) * 2.2)}, {f(h / 2)})", M("bamboo_culm", (.5, .62, .34), .6))
for i in range(70):   # slender drooping leaf blades in tufts near the culm tops
    a = R.random() * 360
    part("bamboo", f"box(0.9, 0.12, 0.03) | rot(0, {f(-25 - R.random() * 30)}, {f(a)}) | move({f((R.random() - .5) * 2.6)}, {f((R.random() - .5) * 2.6)}, {f(4.0 + R.random() * 4.2)})", M("bamboo_leaf", (.3, .45, .22), .7))
# culm nodes
for i in range(30):
    part("bamboo", f"cyl(0.085, 0.08, segs=6) | move({f((R.random() - .5) * 2.2)}, {f((R.random() - .5) * 2.2)}, {f(.6 + R.random() * 5)})", M("bamboo_node", (.42, .5, .28), .6))

# --- stone cairn
z = .2
for i in range(7):
    r = .6 - i * .07
    part("cairn", f"sphere({f(r)}, segs=10) | scale({f(1.2 - R.random() * .2)}, 1, 0.45) | rot(0, 0, {f(R.random() * 90)}) | move({f((R.random() - .5) * .12)}, {f((R.random() - .5) * .12)}, {f(z)})", M("cairn_stone", (.68, .66, .6), .95))
    z += r * .8

# --- spirit-mushroom ring
for i in range(11):
    a = 2 * math.pi * i / 11; x, y = 1.3 * math.cos(a), 1.3 * math.sin(a)
    part("mushrooms", f"cyl(0.05, 0.35, segs=6, at=({f(x)}, {f(y)}, 0.17))", M("stem_pale", (.75, .75, .68), .7))
    part("mushrooms", f"sphere({f(.16 + R.random() * .06)}, segs=10) | scale(1, 1, 0.55) | move({f(x)}, {f(y)}, 0.36)", M("GLOW_mushroom", (.45, .95, .85), .5, (.3, .95, .8), 1.5))

# --- fallen log with bracket fungus
part("fallen_log", "cyl(0.42, 5.2, segs=12, axis=x, at=(0, 0, 0.36)) | rot(0, 0, 12)", M("rotten_log", (.22, .17, .12), .95))
for i in range(5):
    part("fallen_log", f"sphere(0.22, segs=8) | scale(1, 0.6, 0.25) | move({f(-1.6 + i * .8)}, {f(.1 + (i % 2) * .7 - .35)}, {f(.55 + (i % 3) * .12)})", M("GLOW_fungus", (.85, .75, .4), .5, (.6, .5, .2), .7))

# --- floating sky lantern
part("sky_lantern", "cyl(0.32, 0.6, segs=10) | subsurf(1)", M("GLOW_sky_lantern", (1, .75, .4), .5, (1, .7, .35), 2))

OUT.write_text("# generated by props_gen.py\n" + "\n".join(lines) + "\n")
print(OUT, sum(count.values()), "parts in", len(count), "assets")
