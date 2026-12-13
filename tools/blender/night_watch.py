"""Build Night Watch in a fresh Blender scene, via Blender MCP or blender -b -P.
Run with the repository as the working directory. Local coordinates are Z up,
looking along -Y. Each moving part has its own pivot, loop and material groups.
The compact export bakes the authored rotations, using the valley's Y-up layout.
"""
import bpy, bmesh, json, struct, random
from pathlib import Path
from math import cos, sin, pi, sqrt
from mathutils import Vector, Matrix

out = Path.cwd() / 'static/models'
assert out.is_dir(), out
scene = bpy.context.scene
scene.render.fps = 24
scene.frame_end = 144
collection = bpy.data.collections.new("Night Watch")
scene.collection.children.link(collection)
rng = random.Random(19)
tau = 2*pi
ink, jade, red, gold, ivory = '191b29', '22766d', 'aa3424', 'f5af52', 'fff2ce'
ice, ember = '!62ffde', '!ffb553'
fur, rust, coral = 'f77b2a', 'af3519', 'fb4320'
pale, gray, slate = 'ddecff', 'a0b2c9', '424c62'
parts, clips, palette = {}, {}, {}


def material(c):
    if c not in palette:
        m = bpy.data.materials.new(('Glow ' if c.startswith('!') else 'Clay ') + c)
        rgb = [int(x,16)/255 for x in (c[-6:-4], c[-4:-2], c[-2:])]
        m.diffuse_color = (*[x**2.2 for x in rgb], 1)
        if c.startswith('!'):
            m.use_nodes = True
            bs = m.node_tree.nodes.get('Principled BSDF')
            bs.inputs['Emission Color'].default_value = m.diffuse_color
            bs.inputs['Emission Strength'].default_value = 2
        palette[c] = m
    return palette[c]


def begin():
    global bm, colors
    bm = bmesh.new()
    colors = []


def paint(c):
    if c not in colors:
        colors.append(c)
    return colors.index(c)


def solid(c, p, radii, level=1, angle=0):
    verts = (bmesh.ops.create_cube(bm, size=2) if level==0 else
             bmesh.ops.create_icosphere(bm, subdivisions=level, radius=1))['verts']
    R = Matrix.Rotation(angle, 3, 'Z')
    for v in verts:
        v.co = R @ Vector([a*b for a,b in zip(v.co,radii)]) + Vector(p)
    idx = paint(c)
    for v in verts:
        for f in v.link_faces:
            f.material_index = idx


def tube(cs, points, sides=8, flat=1, axis=(0,1,0)):
    """Sweep tapered rings along the centreline. Optionally stripe each span."""
    centers = [Vector(v[:3]) for v in points]
    up = Vector(axis)
    last = None
    for j,(p,v) in enumerate(zip(centers,points)):
        tangent = (centers[min(j+1,len(points)-1)] - centers[max(j-1,0)]).normalized()
        if abs(up.dot(tangent))>.99:
            up = Vector((1,0,0)) if abs(tangent.x)<.9 else Vector((0,0,1))
        side = up.cross(tangent).normalized()
        up = tangent.cross(side).normalized()
        ring = [bm.verts.new(p + (side*cos(i*tau/sides)+up*flat*sin(i*tau/sides))*v[3]) for i in range(sides)]
        color = paint(cs if isinstance(cs,str) else cs[max(0,j-1)])
        if last is None:
            bm.faces.new(ring[::-1]).material_index = color
        else:
            for i in range(sides):
                bm.faces.new((last[i-1],last[i],ring[i],ring[i-1])).material_index = color
        last = ring
    bm.faces.new(last).material_index = color


def beam(c,a,b,r,q=None,n=7):
    tube(c,[(*a,r),(*b,q if q is not None else r)],n)


def finish(name, pivot=(0,0,0), parent=None, frames=0, motion=None):
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for c in colors:
        mesh.materials.append(material(c))
    obj = bpy.data.objects.new(name,mesh)
    collection.objects.link(obj)
    parts[name] = (obj,colors)
    obj.parent = parts[parent][0] if parent else None
    obj.location = pivot
    if motion:
        clips[name] = frames
        for i in range(13):
            obj.rotation_euler = motion(i*tau/12)
            obj.keyframe_insert(data_path='rotation_euler',frame=1+i*frames//12)
        obj.animation_data.action.name = name+' loop'
        for layer in obj.animation_data.action.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    for curve in bag.fcurves:
                        curve.modifiers.new('CYCLES')
    return obj


# A seated fox with a dark stocking on each foreleg and a flame-shaped bib.
begin()
solid(rust,(0,.36,.82),(.91,1.02,.82),2)
solid(fur,(0,-.15,1.24),(.78,.82,1.07),2)
for s in (-1,1):
    solid(fur,(s*.64,.14,.62),(.46,.72,.61),2)
    tube([ink,rust,fur],[(s*.37,-.83,.11,.145),(s*.36,-.75,.66,.16),
                         (s*.44,-.57,1.1,.205),(s*.43,-.29,1.47,.28)])
    solid(ink,(s*.37,-.93,.13),(.19,.32,.14),2)
    solid(rust,(s*.68,-.31,.16),(.29,.36,.16),2)
tube(ivory,[(0,-.98,.73,.025),(0,-.89,1.42,.52),(0,-.62,1.86,.73),(0,-.48,2.18,.5)],10,.55)
for i in range(-3,4):
    beam(ivory,(i*.17,-.65,1.92),(i*.27,-.92,1.1+abs(i)*.21),.21,.01)
finish('fox')

begin()
solid(fur,(0,-.09,.14),(.77,.62,.68),2)
tube([ivory,ivory,fur],[(0,-1.04,-.06,.10),(0,-.79,-.085,.24),(0,-.51,.02,.40),(0,-.26,.18,.57)],9,.68,(0,0,1))
solid(ink,(0,-1.04,-.02),(.13,.092,.085),2)
for s in (-1,1):
    tube([rust,ink],[(s*.43,.01,.41,.38),(s*.63,.08,.94,.20),(s*.78,.10,1.37,.016)],7,.55)
    tube(coral,[(s*.49,-.19,.55,.21),(s*.65,-.065,1.01,.07),(s*.73,.02,1.2,.01)],6,.28)
    for j in range(3):
        beam(ivory,(s*.35,-.32,.03-j*.08),(s*(1.03-j*.14),-.20,.14-j*.24),.234,.012)
    for c,y,w in [(ink,-.616,.103),(ice,-.646,.051)]:
        tube(c,[(s*.17,y-.065,.12,.01),(s*.355,y,.18,w),(s*.57,y+.159,.32,.012)],7,.62)
    beam(rust,(s*.16,-.655,.29),(s*.46,-.50,.42),.038,.008)
    for j in range(3):
        beam(ivory,(s*.19,-.8,-.09),(s*1.09,-.79,-.18+j*.12),.012,.003,4)
solid(ember,(0,-.663,.42),(.055,.044,.115))
finish('fox_face',(0,-.57,2.02),'fox',96,lambda t:(.04+.08*sin(2*t),.09*sin(t),.29*cos(t)))

for i in range(-4,5):
    begin()
    # Each tail bends away from its neighbours and curls back at the tip.
    a = i*.357
    length = 4.54-.06*abs(i)
    path = []
    for j,r in enumerate([.18,.27,.34,.46,.58,.58,.485,.35,.205,.012]):
        u = j/9
        bend = sin(u*pi*1.6)*.36 + .68*u**9
        path.append((length*u*sin(a)+bend*cos(a),1.45*sin(u*2.6)+.23*sin(i*2)*u,
                     length*u*cos(a)-bend*sin(a)+.38*u,r))
    tube([rust,rust,fur,fur,fur,'ffa33e',ivory,ivory,'!fff1b1'],path,9,.8)
    for side in [-1,1]:
        for k in [4,5,6]:
            x,y,z,r=path[k]
            qx,qy,qz,_=path[k+1]
            tube('ffa33e' if k==5 else ivory if k==6 else fur,[
                (x+.64*side*r*cos(a),y,z-.64*side*r*sin(a),.177),
                (qx+side*r*1.14*cos(a),qy-.042,qz-side*r*1.14*sin(a),.008)],6)
    finish('brush'+str(i+4),(i*.052,.74,.8),'fox',72,
           lambda t:(.11*cos(t+i*.6),.045*sin(t+i*.49),.08*cos(t+i)))

# The mountain mimic crouches behind a cascade of ice-white hair.
begin()
solid(gray,(0,.39,1.03),(1.11,1.96,1.03),2)
solid(pale,(0,-.7,1.37),(1.21,1.07,1.08),2)
for s in (-1,1):
    solid(gray,(s*.87,.84,.85),(.63,.86,.81),2)
    for x,y in [(.94,-1.22),(1.04,.15)]:
        tube([slate,gray,pale],[(s*x,y-.5,.13,.25),(s*x,y-.31,.7,.29),
                (s*(x+.14),y,1.1,.41),(s*(x-.18),y+.21,1.46,.44)])
        solid(gray,(s*x,y-.59,.18),(.39,.53,.22),2)
        for j in range(-1,2):
            beam(ivory,(s*x+j*.17,y-.89,.2),(s*x+j*.18,y-1.19,.07),.091,.01)
    for j in range(8):
        y=-1.1+j*.38
        tube(pale if j%3 else gray,[(s*.61,y,1.82,.37),(s*1.08,y+.13,1.15,.31),
             (s*(1.36+.13*cos(j)),y+.25,.18+.26*sin(j)**2,.011)])
finish('mimic')
begin()
tube([gray,pale,pale,slate,pale,slate,pale],[(0,0,0,.23),(.55,.57,-.23,.2),(1.38,.8,-.46,.195),
      (1.95,.7,-.24,.18),(2.26,.53,.24,.17),(2.18,.31,.7,.158),(1.92,.22,.98,.14),(1.68,.26,1.13,.02)])
finish('mimic_tail',(0,1.94,1.32),'mimic',72,lambda t:(.18*sin(t),.27*cos(t),.38*sin(t)))
begin()
solid(slate,(0,-.42,0),(.96,.83,.89),2)
solid(ink,(0,-1.02,-.07),(.72,.35,.67),2)
for s in (-1,1):
    solid(gray,(s*.86,-.29,.62),(.35,.26,.38),2)
    solid(ink,(s*.86,-.49,.64),(.22,.09,.25))
    solid('!ff4f32',(s*.29,-1.34,.10),(.129,.067,.05),2)
    beam(ink,(s*.14,-1.372,.14),(s*.42,-1.28,.24),.04,.007)
    solid(ivory,(s*.125,-1.38,-.24),(.192,.16,.16),2)
    beam(ivory,(s*.18,-1.395,-.31),(s*.174,-1.43,-.59),.062,.008)
    for j in range(13):
        x = s*(.39+.061*j)
        y = -1.27+.073*j
        tube([pale,gray if j%3==0 else pale,'b3c2d6'],[(x*.8,y+.24,.78-.052*j,.221),
             (x*1.29,y,.17,.181),(x*1.46+.08*sin(j*3),y-.06,-.54,.134),
             (x*1.61+.16*sin(j*5),y+.14*cos(j*4),-1.15+.24*sin(j*4),.006)],6)
        beam(pale,(x*.93,y-.01,.62-.048*j),(x*1.34,y-.23,-.17+.24*sin(j*3)),.147,.004)
        if j%3==0:
            tube(slate,[(x*1.2,y-.12,.38,.074),(x*1.38,y-.16,.12,.054),(x*1.56,y-.13,-.44,.003)],6)
    for j in range(3):
        beam(pale,(s*.24,-1.02,.44),(s*(.99+.13*j),-.71,.56+.23*j),.175,.01)
for i in range(-4,5):
    tube(pale,[(i*.13,-.52,.75,.248),(i*.126,-1.06,.59,.17),
               (i*.102,-1.37,.22+.1*sin(i*4)-(.5 if i==0 else 0),.006)],7)
solid(ink,(0,-1.52,-.13),(.148,.075,.084))
for s in (-1,1):
    for j in range(3):
        beam(ivory,(s*.15,-1.5,-.23),(s*.74,-1.54,-.32-j*.096),.009,.002,4)
finish('mimic_face',(0,-1.39,1.42),'mimic',144,
       lambda t:(.12*cos(t),.21*sin(t)**7,.37*sin(t+.8)))

# A crane in flight, with swept black primaries, crimson cap and trailing feet.
begin()
solid(pale,(0,0,0),(.32,.88,.28),2)
tube([gray,ink,ink,pale],[(0,-.47,.04,.24),(0,-.83,.15,.13),(0,-1.43,.21,.09),
                            (0,-1.83,.25,.087),(0,-2,.28,.13)],7,1,(0,0,1))
solid(ivory,(0,-2,.29),(.145,.223,.136),2)
solid(coral,(0,-2.03,.394),(.121,.146,.065))
beam(gold,(0,-2.14,.26),(0,-2.71,.21),.079,.006)
for s in (-1,1):
    solid(ink,(s*.126,-2.07,.3),(.035,.055,.034))
    beam(ink,(s*.11,.4,-.11),(s*.14,1.97,-.24),.046,.024)
    beam(red,(s*.14,1.96,-.24),(s*.15,2.23,-.24),.039,.009)
    beam(pale,(s*.09,.31,.06),(s*.19,1.13,.04),.179,.01)
finish('crane')
for s in (-1,1):
    begin()
    tube(pale,[(0,0,0,.34),(s*.56,-.12,.12,.5),(s*1.14,-.27,.14,.43),
               (s*1.63,-.21,.04,.24),(s*2.01,-.19,0,.01)],8,.29,(0,0,1))
    for j in range(11):
        x = .18+j*.135
        tube([pale,slate if j%2 else ink],[(s*x,-.28,.075,.109),
             (s*x*1.24,.14,.05,.17),(s*(x*1.5),.88-j**3*.00098,-.085,.015)],6,.21,(0,0,1))
    finish('wing'+str((s+1)//2),(s*.15,-.08,.06),'crane',36,
           lambda t:(.08*cos(t),s*(.13-.66*sin(t)-.065*sin(2*t)),0))

# A granite lantern, stone terrace and a windswept autumn maple.
begin()
tube([slate,gray,slate,gray,slate,gray,slate],
     [(0,0,-.52,.56),(0,0,.22,.61),(0,0,.35,.42),(0,0,.45,.31),
      (0,0,1.15,.21),(0,0,1.28,.42),(0,0,1.48,.54),(0,0,1.55,.36)],8)
tube(ember,[(0,0,1.54,.35),(0,0,2.13,.35)],8)
for j in range(8):
    x,y=.347*cos(j*pi/4),.347*sin(j*pi/4)
    beam(slate,(x,y,1.52),(x,y,2.16),.054)
tube([gray,slate,gray,slate],[(0,0,2.13,.43),(0,0,2.2,.73),(0,0,2.52,.21),
                           (0,0,2.72,.14),(0,0,2.92,.008)],8)
finish('stone_light')
begin()
for j in range(14):
    a = tau*j/14
    solid(rng.choice([slate,'59637a','646b7a']),(2.21*cos(a),2.21*sin(a),-.92),
          (.95,.87,rng.uniform(.96,1.27)),1,a)
tube([slate,'716d6b','55594f'],[(0,0,-1.2,2.7),(0,0,.14,2.66),(0,0,.31,2.43),(0,0,.36,2.29)],14)
for j in range(28):
    a=tau*j/28
    solid('998567' if j%2 else '5f6767',(2.136*cos(a),2.136*sin(a),.36),(.078,.19,.014),1,a)
finish('plinth')

# High, wind-bent conifers with broken snow caps on the north ridge.
begin()
tube('452f2b',[(0,0,-.93,.24),(0,0,2.2,.183),(.19,.16,4.6,.122),(.19,.03,7.4,.018)])
for j in range(32):
    a=j*2.4
    u=j/32
    r=2.05*(1-.79*u)*rng.uniform(.8,1.2)
    cs,sn=cos(a),sin(a)
    z=2.38+4.81*u
    x=.19*u
    beam('3d3030',(x,0,z),(x+r*cs,r*sn,z-.23),.072,.018,5)
    for k in [-1,0,1]:
        dist=r*(.75-abs(k)*.25)
        dx=x+dist*cos(a+k*.32)
        dy=dist*sin(a+k*.32)
        solid(rng.choice(['163738','1c4641','26504a']),(dx,dy,z-.13),(r*.56,.54-.25*u,.41-.2*u),1,a+k*.43)
        if k==0 and j%3:
            solid('92a8ad',(dx,dy,z+.051),(.52*r,.35-.18*u,.18-.09*u),1,a)
finish('fir')
begin()
bark='48232a'
tube(bark,[(0,0,-1,.61),(.18,.08,1.3,.48),(-.47,0,2.61,.39),
           (-1.31,.26,3.31,.32),(-1.8,.08,4.8,.21),(-2.99,0,5.63,.05)])
for i in range(9):
    a = 2.4*i
    start = Vector((-.4-.16*i,0,2.5+i*.26))
    mid = start+Vector((cos(a)*1.83,sin(a)*1.4,.61))
    end = mid+Vector((cos(a)*1.44,sin(a)*1.08,1.04))
    tube(bark,[(*start,.24),(*mid,.15),(*end,.03)])
    for j in range(4):
        top=end+Vector((rng.uniform(-1,1),rng.uniform(-.88,.88),rng.uniform(-.23,.64)))
        beam(bark,mid,top,.07,.02)
        solid(rng.choice(['be2918','e44616','ff8125','8a1623']),top,(1.21,1.08,.48),1,a)
        for k in range(4):
            q=top+Vector((rng.uniform(-1.16,1.16),rng.uniform(-1.1,1.1),rng.uniform(-.32,.12)))
            solid(rng.choice(['dd3712','ff781e','912022']),q,(.36,.27,.19),1,a)
finish('maple_arch')

# A two-tier, open-sided hexagonal pavilion with raised corners, painted beams,
# roof ribs, hanging silk lamps and a lotus finial.
begin()
def radial(i,r,h):
    a=tau*i/6
    return Vector((cos(a)*r,sin(a)*r,h))


tube([bark,jade,red,'c9824f'],[(0,0,.34,5.05),(0,0,.57,5.03),(0,0,.7,5.21),
      (0,0,.93,5.1),(0,0,1,4.98)],6)
for i in range(6):
    p=radial(i,3.8,0)
    tube([slate,gray,red,jade,red,gold],[(p.x,p.y,h,r) for h,r in
          [(-3,.4),(.96,.4),(1.33,.31),(1.44,.22),(4.55,.22),(4.82,.32),(5.03,.36)]],8)
    for h,c in [(4.58,red),(4.84,jade),(5.02,gold)]:
        beam(c,radial(i,4,h),radial(i+1,4,h),.14)
    if i!=4:
        for j in range(8):
            q=radial(i,4.75,0).lerp(radial(i+1,4.75,0),j/8)
            beam(red,(q.x,q.y,.98),(q.x,q.y,1.76),.063)
        beam(gold,radial(i,4.75,1.76),radial(i+1,4.75,1.76),.078)
    for j in (-1,1):
        beam(jade,radial(i,3.8,4.12),radial(i+j*.32,4.01,4.96),.12)
    q=radial(i,5.21,0)
    tube([red,gold,ember,ember,red,gold],[(q.x,q.y,h,r) for h,r in
          [(3.14,.09),(3.55,.04),(3.61,.21),(3.83,.31),(4.2,.24),(4.28,.13),(5.56,.03)]],8)
    for scale,base in [(1,5.18),(.61,6.91)]:
        for k in range(12):
            u=k/12
            def tile(d,z):
                return radial(i,d*scale,base+scale*z).lerp(radial(i+1,d*scale,base+scale*z),u)
            lift = abs(2*u-1)**3
            path = [( *tile(5.99,.82*lift),.26*scale),( *tile(4.07,.19+.34*lift),.27*scale),
                    ( *tile(2.2,1.0+.12*lift),.25*scale),( *tile(.25,2.29),.13*scale)]
            tube('243044' if k%2 else '364257',path,6,.59,(0,0,1))
            if k==0:
                tube('789098',[(x,y,z+.15*scale,.116*scale) for x,y,z,r in path],7)
            solid(jade,tile(5.86,-.15+.82*lift),(.25*scale,.24*scale,.11*scale))
            solid(gold,tile(6.11,.82*lift),(.065*scale,)*3)
tube([jade,red,gold],[(0,0,6.14,2.24),(0,0,6.57,2.04),(0,0,6.98,2.35),(0,0,7.14,2.33)],6)
tube([gold,red,gold,ember],[(0,0,8.13,.24),(0,0,8.39,.37),(0,0,8.72,.14),
                          (0,0,8.93,.24),(0,0,9.58,.01)],8)
finish('sea_hall')
begin()
solid('21695b',(0,0,.018),(.58,.55,.04),2)
for j in range(10):
    a=tau*j/10
    r=.26 if j%2 else .38
    tube(['b23157','!ffab84'],[(0,0,.045,.041),(.6*r*cos(a),.6*r*sin(a),.16,.152),
        (r*cos(a),r*sin(a),.59-r,.003)],6,.4,(cos(a),sin(a),0))
solid(ember,(0,0,.23),(.1,.1,.13))
finish('lotus')
begin()
tube([gold,ember,'!fe7438',red],[(0,0,.04,.27),(0,0,.11,.31),(0,0,.68,.39),
                            (0,0,.89,.36),(0,0,.93,.34)],8)
for j in range(4):
    a=j*pi/2
    beam(red,(.31*cos(a),.31*sin(a),.096),(.382*cos(a),.382*sin(a),.86),.014,n=4)
finish('votive')

# Place the editable objects in separate groups in the Blender file.
for name, loc in dict(fox=(0,0,0),mimic=(9,0,0),crane=(-8,0,2),maple_arch=(-2,6,0),
                      sea_hall=(12,12,0),lotus=(5,6,0),votive=(4,6,0),fir=(7,5,0),stone_light=(2,4,0),plinth=(0,0,-.36)).items():
    parts[name][0].location=loc
for ob in list(scene.objects):
    if ob.name in ('Cube','Camera','Light') and ob not in collection.objects.values():
        ob.hide_set(True)
        ob.hide_render=True

# Bake rotations without baking a separate mesh for every frame.
pos, normal, rgb = [], [], bytearray()
meta = {'version':1,'assets':{},'animation':{}}
def yup(v):
    return [round(v.x,5),round(v.z,5),round(-v.y,5)]


for name,(ob,colors) in parts.items():
    mesh=ob.data
    mesh.calc_loop_triangles()
    rec={}
    for glow in (False,True):
        start=len(pos)//3
        for tri in mesh.loop_triangles:
            c=colors[tri.material_index]
            if c.startswith('!')!=glow:
                continue
            for idx in tri.vertices:
                pos.extend(yup(mesh.vertices[idx].co))
                normal.extend(round(127*x) for x in yup(tri.normal))
                rgb.extend(bytes.fromhex(c[-6:]))
        if len(pos)//3>start:
            rec['glow' if glow else 'main']=[start,len(pos)//3-start]
    coords = [yup(v.co) for v in mesh.vertices]
    rec['size']=[round(max(axis)-min(axis),3) for axis in zip(*coords)]
    meta['assets'][name]=rec
    if name in clips:
        keys=[]
        for f in range(1,clips[name]+2,3):
            scene.frame_set(f)
            q=ob.rotation_euler.to_quaternion()
            keys.append(yup(q)+[round(q.w,5)])
        meta['animation'][name]=dict(parent=ob.parent.name,pivot=yup(ob.location),
                                     duration=clips[name]/24,keys=keys)
meta['vertices']=len(pos)//3
(out/'watch.bin').write_bytes(struct.pack('<%df'%len(pos),*pos)+struct.pack('<%db'%len(normal),*normal)+
                             bytes(-len(normal)%4)+rgb)
(out/'watch.json').write_text(json.dumps(meta,separators=(',',':')),encoding='utf8')
scene.frame_set(1)
source = Path.cwd()/'node_modules/valley-art'
if source.exists():
    bpy.ops.wm.save_as_mainfile(filepath=str(source/'Night Watch.blend'),copy=True,compress=True)
print('VALLEY_READY',len(pos)//9,'triangles',len(clips),'animated parts',len(parts),'models')
