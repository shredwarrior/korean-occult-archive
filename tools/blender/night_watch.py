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

# Mountain mimic. The shoulder is the high point, the wrists nearly touch
# the ground. Keep the long, broken silhouette of sprite-jangsanbeom.
coat, bone, shade, gum = 'a29580', 'dfd0b3', '554d45', '321d20'
hair = random.Random(81)
def locks(x,y,z,dx,dy,length,r,n):
    """Layer coarse wet locks with flyaways. A separate seed keeps the valley stable."""
    for i in range(n):
        w = hair.uniform(.16,.74)*r if i else r*1.12
        h = length*hair.uniform(.64,1.14)
        xx, yy = x+hair.uniform(-r,r), y+hair.uniform(-r,r)
        bend = hair.uniform(-.09,.09)
        col = hair.choice(['988e7e','c4bca9','e6ddc9','b8a993','d9d0b9','eee4d3'])
        points=[]
        for j in range(6):
            u=j/5
            wave = sin(u*8+i)*min(h*.07,.055)
            points.append((xx+u*dx+bend*sin(u*6)+wave*.42, yy+u*dy+wave,
                           z-u*h, max(.001,w*(1-u)**.8*(.14 if j==0 else 1))))
        tube([shade if i==0 else col,col,col,col,col],points,4,.58)

begin()
tube(coat,[(0,1.93,1.91,.19),(0,1.64,2.07,.59),(0,.95,2.25,.64),
           (0,.32,2.42,.51),(0,-.44,2.71,.72),(0,-1,3.02,.84),
           (0,-1.46,3.34,.58),(0,-1.9,3.59,.39)],16,1.22,(0,0,1))
for s in (-1,1):
    # Scapula, elbow held back, thin wrist and four splayed hooked digits.
    b=.24*s
    tube(coat,[(s*.45,-.49,3.34,.18),(s*.56,-.8,3.09,.393),
        (s*.68,-.93,2.74,.344),(s*.77,-.88,2.19,.214),
        (s*.78,-.82,1.84,.175),(s*.81,-1.04,1.48,.213),
        (s*.89,-1.47+b*.5,.84,.129),(s*.98,-1.89+b,.32,.111),
        (s*.99,-2.05+b,.22,.166)],12,1.11)
    for j in range(4):
        x=s*(.98+(j-1.5)*.148)
        y=-2.45+b+.074*abs(j-1.5)
        tube([coat,coat,shade,'221b17'],[(s*.99,-1.99+b,.257,.10),
             (x,-2.19+b,.15,.075),(x,y,.17,.058),
             (x,y-.11,.091,.036),(x,y-.125,.008,.003)],7)
    # Folded stifle and raised hock, set back from the forelimbs.
    tube(coat,[(s*.36,1.43,2.28,.27),(s*.49,1.16,1.94,.43),
         (s*.54,.78,1.69,.354),(s*.58,.23+b,1.18,.216),
         (s*.59,.44+b,1.04,.23),(s*.65,1.32+b,.63,.124),
         (s*.67,1.14+b,.33,.12),(s*.69,.93+b,.12,.135)],12)
    for j in range(-1,2):
        solid(shade,(s*.69+j*.123,.76+b,.106),(.081,.257,.1),2)
    for i in range(15):
        u=i/14
        locks(s*.36,-1.43+u*2.81,3.85-u*1.08,.37*s,.35,.79,.071,5)
        locks(s*.59,-1.05+u*.62,3.42-u*.35,.19*s,.27,1.13,.043,4)
        locks(s*.49,1.02+u*.65,2.58-u*.17,.24*s,.32,1.02,.047,3)
finish('mimic')
begin()
tube(shade,[(0,0,0,.2),(.14,.42,-.22,.19),(.37,.61,-.65,.129),
     (.45,.72,-1.17,.116),(.59,.98,-1.48,.093),(.74,1.01,-1.73,.018)],10)
locks(.52,.81,-1.28,.23,.23,.68,.095,10)
finish('mimic_tail',(0,1.63,2.09),'mimic',120,lambda t:(.08*sin(t),.13*cos(t),.21*sin(t)))
begin()
solid(coat,(0,-.29,.02),(.567,.641,.549),3)
solid('191312',(0,-.825,-.201),(.315,.17,.34),3)
solid(gum,(0,-.965,-.39),(.19,.045,.08),2)
for s in (-1,1):
    solid(shade,(s*.41,-.035,.314),(.132,.121,.17),2)
    # Recessed eyes under an overhanging brow. Broken cheek markings.
    solid('221c18',(s*.255,-.797,.12),(.177,.081,.102),2,s*.31)
    solid('!ffc575',(s*.252,-.872,.114),(.048,.032,.024),2)
    solid('1f1513',(s*.25,-.905,.114),(.009,.006,.028),2)
    tube(bone,[(s*.074,-.881,.13,.036),(s*.24,-.819,.204,.081),
               (s*.459,-.585,.26,.066),(s*.513,-.373,.22,.011)],9)
    for i in range(3):
        tube('3a322c',[(s*.273,-.858,.055-i*.067,.006),
            (s*.42,-.713,.061-i*.085,.03),(s*.537,-.465,.115-i*.117,.005)],6)
    solid('a69882',(s*.139,-.949,-.038),(.174,.183,.104),3)
    for j in range(4):
        tube(shade,[(s*.036,-1.05+j*.052,.032+j*.031,.009),
            (s*.104,-1.004+j*.056,.077+j*.024,.024),(s*.207,-.918+j*.05,.078+j*.031,.004)],6)
        locks(s*(.38+.024*j),-.676+j*.04,.239-.061*j,s*.118,.16,.49,.03,6)
    beam(bone,(s*.194,-1.041,-.095),(s*.16,-1.065,-.301),.039,.004,8)
    for j in range(5):
        beam(bone,(s*(.028+j*.03),-1.078,-.107),(s*(.03+j*.03),-1.079,-.16),.018,.003)
        beam('c9bda4',(s*.157,-1.098,-.039-j*.017),
             (s*(.53+.061*j),-1.171,-.062-j*.069),.005,.001,4)
    for i in range(19):
        u=i/18
        locks(s*(.28+.13*sin(u*pi)), -.64+u*.98,.32+.082*sin(u*pi),
              s*(.44+.14*u),.27*u-.09,2.03+.29*sin(i*3),.078,9)
    for i in range(12):
        u=i/11
        locks(s*(.046+u*.291),-.652,.398+.085*cos(u*3),s*.44,-.112,.36+.84*u,.041,6)
        locks(s*.109,-.48+u*.62,.505-.102*u,s*.63,.15,.72+.23*u,.045,5)
    locks(s*.26,-.67,-.27,s*.19,.017,.92,.046,9)
solid('29211d',(0,-1.11,.018),(.125,.057,.057),2)
finish('mimic_face',(0,-1.66,3.56),'mimic',144,
       lambda t:(.065*cos(t)+.032,.083*sin(t),.18*sin(t+.8)+.34))
begin()
tube(shade,[(0,0,0,.21),(0,-.21,-.156,.243),(0,-.475,-.188,.215),
            (0,-.555,-.154,.137)],10,.45,(0,0,1))
for s in (-1,1):
    beam(bone,(s*.139,-.483,-.118),(s*.137,-.523,.004),.032,.002)
    locks(s*.081,-.421,-.201,s*.06,.09,.285,.029,5)
finish('mimic_jaw',(0,-.484,-.292),'mimic_face',72,lambda t:(.093*sin(t)+.05,0,0))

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
                normal.extend(round(127*x) for x in yup(mesh.vertices[idx].normal if name.startswith('mimic') else tri.normal))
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
