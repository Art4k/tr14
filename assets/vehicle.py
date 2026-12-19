"""Run blender -b -t 2 -P assets/vehicle.py from the project root.
Author space uses metres, X right, Y up, Z aft. Each part owns its pivot.
"""
import bpy,bmesh,os,math,random,sys
from mathutils import Vector as V
from math import sin,cos,pi
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(1615)
S=(-1,1)
mats={}
def color(name,h,rough=.6,metal=0):
    m=mats[name]=bpy.data.materials.new(name)
    if bpy.app.version < (5,0,0):m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF').inputs
    c=[(int(h[i:i+2],16)/255)**2.2 for i in [0,2,4]]+[1]
    m.diffuse_color=c
    p['Base Color'].default_value=c
    p['Metallic'].default_value=metal
    p['Roughness'].default_value=rough
    if name=='Glass':
        p['Alpha'].default_value=.31
        m.surface_render_method='BLENDED'
for spec in [('Ivory','dec5a7'),('Skirt','a32a1e'),('Scarlet','c74336'),('Rubber','221e1d'),('Black','101217'),('Steel','928e85',.39,.6),('Bright','d9d4c7',.25,.62),('Glass','35444a',.19,.12),('Rust','743b25'),('Salt','c7ad94'),('Amber','ce570e',.31),('Lens','d8d1b6',.18,.32),('Vinyl','69222a',.44),('Floor','38393d'),('Rail','df7024'),('Tube','fff7df'),('Stop','962023'),('Dash','303033'),('Green','268968'),('Pole','e8bb67'),('Rim','897969',.53,.39),('Mirror','8da2aa',.18,.76)]:
    color(*spec)
color('Console','222329',.29,.21)
color('Leather','19191c',.48)
color('Liner','e6e1d6',.45)
color('Tire','211f1e',.76)
def xyz(v):return (v[0],-v[2],v[1])
def part(name,p=(0,0,0),bevel=.004):
    global verts,faces,indices,origin,label,edge
    if 'verts' in globals() and verts:finish()
    origin=V(p);label=name;edge=bevel;verts=[];faces=[];indices=[]
def finish():
    mesh=bpy.data.meshes.new(label)
    mesh.from_pydata(verts,[],faces)
    used=list(dict.fromkeys(indices))
    for k in used:mesh.materials.append(mats[k])
    for f,k in zip(mesh.polygons,indices):f.material_index=used.index(k)
    bm=bmesh.new();bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh);bm.free()
    uv=mesh.uv_layers.new()
    for f in mesh.polygons:
        n=max(range(3),key=lambda i:abs(f.normal[i]))
        for i in f.loop_indices:
            p=mesh.vertices[mesh.loops[i].vertex_index].co
            uv.data[i].uv=(p[1 if n==0 else 0]/2,p[1 if n==2 else 2]/2)
    obj=bpy.data.objects.new(label,mesh)
    obj.location=xyz(origin)
    bpy.context.collection.objects.link(obj)
    if edge:
        b=obj.modifiers.new('Rolled edge','BEVEL')
        b.width=edge;b.segments=1 if label in ('Cab','Roof','Fascia') else 2
        b.use_clamp_overlap=False;b.harden_normals=True
def geom(k,vs,fs):
    i=len(verts);verts.extend(xyz(V(p)-origin) for p in vs)
    for f in fs:faces.append(tuple(i+j for j in f));indices.append(k)
def bridge(n,a,b):return [(a+j,a+(j+1)%n,b+(j+1)%n,b+j) for j in range(n)]
def solid(k,a,b):
    n=len(a)
    geom(k,a+b,[tuple(range(n)),tuple(range(n,n*2))]+bridge(n,0,n))
def poly(k,pts,z,d,side=False):
    def layer(t):return [(t,y,x) if side else (x,y,t) for x,y in pts]
    solid(k,layer(z-d/2),layer(z+d/2))
def box(k,x,y,z,w,h,d):poly(k,[(x+i*w/2,y+j*h/2) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]],z,d)
def circle(x,y,w,h,r,n=5):
    return [(x+sx*(w/2-r)+r*cos((j+t/n)*pi/2),y+sy*(h/2-r)+r*sin((j+t/n)*pi/2)) for j,(sx,sy) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]) for t in range(n+1)]
def rect(k,x,y,z,w,h,d,r,side=False):poly(k,circle(x,y,w,h,r),z,d,side)
def ring(k,x,y,z,w,h,d,r,t,side=False,rake=0):
    def loop(i,j):
        return [(a,b,z+j*d/2+rake*(b-y)) if not side else (z+j*d/2,b,a) for a,b in circle(x,y,w-2*i,h-2*i,max(.002,r-i))]
    n=len(loop(0,0))
    geom(k,loop(0,-1)+loop(0,1)+loop(t,1)+loop(t,-1),sum([bridge(n,i*n,(i+1)%4*n) for i in range(4)],[]))
def rod(k,a,b,r,n=9,r2=None):
    a=V(a);b=V(b);v=(b-a).normalized();u=v.orthogonal().normalized();w=u.cross(v)
    def loop(p,r):return [p+r*(cos(i*2*pi/n)*u+sin(i*2*pi/n)*w) for i in range(n)]
    solid(k,loop(a,r),loop(b,r2 or r))
def path(k,pts,r,n=8):
    for a,b in zip(pts,pts[1:]):rod(k,a,b,r,n)
def pipe(k,pts,r,n=8):
    # Continuous tubing around closed planar curves, with no end caps at bends.
    points=list(map(V,pts))
    axis=(points[1]-points[0]).cross(points[len(points)//2]-points[0]).normalized()
    loops=[]
    fs=[]
    for i,p in enumerate(points):
        tangent=(points[(i+1)%len(points)]-points[i-1]).normalized()
        side=tangent.cross(axis)
        loops.extend(p+r*(axis*cos(j*2*pi/n)+side*sin(j*2*pi/n)) for j in range(n))
        fs.extend(bridge(n,i*n,((i+1)%len(points))*n))
    geom(k,loops,fs)
def disc(k,x,y,z,r,d,n=16):rod(k,(x,y,z-d/2),(x,y,z+d/2),r,n)
def trim(z,y,x,w,h,d=.05,k='Ivory'):box(k,x,y,z,d,h,w)
def arch(x,z,r):return [(x,.52+r*sin(i*pi/26),z+r*cos(i*pi/26)) for i in range(27)]
part('Chassis',bevel=0)
box('Black',0,.565,0,1.65,.28,10.96)
for s in S:
    box('Rubber',s*.69,.36,0,.108,.179,10.89)
    box('Black',s*.54,.299,-5.356,.186,.107,.495)
    rod('Steel',(s*.494,.246,-5.446),(s*.672,.246,-5.446),.025)
for z in [-4.39,-1.69,.67,3.722]:
    box('Dash',0,.366,z,1.365,.179,.104)
for z in [-3,2.42]:
    rod('Black',(-1,.52,z),(1,.52,z),.14)
    for s in S:
        box('Floor',s*.753,.887,z,.2,.327,1.19)
        # Return the wheel opening into a deep, dark well under the saloon.
        def lip(x,r,t):return (s*x,.52+r*sin(t*pi/16),z+r*cos(t*pi/16))
        for i in range(16):
            profile=[(.57,i),(.57,i+1),(.603,i+1),(.603,i)]
            solid('Rubber',*[[lip(x,r,t) for r,t in profile] for x in [.805,1.246]])
        for e in S:
            box('Black',s*1.03,.403,z+e*.596,.409,.279,.039)
        box('Rubber',s*1.041,.31,z+.64,.413,.382,.021)
box('Floor',0,.729,0,1.67,.05,11)
for a,b in [(-5.5,-3.56),(-2.44,1.86),(2.98,5.5)]:
    for s in S:box('Floor',1.016*s,.729,(a+b)/2,.36,.05,b-a)
for z in [-4.57,-.26,4.27]:
    box('Rubber',.855,.555,z,.049,.39,1.194)
    for j in range(2):
        x=1.165-.191*j
        box('Rubber',x,.37+.17*j,z,.198,.08,1.19)
        box('Steel',x+.087,.406+.17*j,z,.022,.028,1.19)
        box('Dash',x-.09,.476+.17*j,z,.02,.147,1.19)
        for d in range(4):box('Black',x-.052+d*.032,.411+.17*j,z,.012,.005,1.18)
    for s in S:
        box('Dash',1.02,.531,z+s*.6,.41,.429,.016)
part('Shell',bevel=0)
# Compound chamfered corner pillars, waist and upper cornice
for s in S:
    for f in S:
        a=[(s*x,.29,f*z) for x,z in [(1.063,5.55),(1.103,5.548),(1.236,5.37),(1.25,5.31),(1.25,5.24),(1.18,5.24),(1.045,5.48)]]
        for k,b,t in [('Skirt',.29,.82),('Ivory',.82,1.56),('Scarlet',2.93,3.126)]:
            solid(k,[(x,b,z) for x,y,z in a],[(x,t,z) for x,y,z in a])
        for x,z in [(1.084,5.5),(1.21,5.31)]:
            box('Ivory',s*x,2.25,f*z,.078,1.42,.079)
        for y in [1.579,2.912]:
            rod('Rubber',(s*1.09,y,f*5.53),(s*1.245,y,f*5.316),.027)
        box('Rim',s*1.251,.928,f*5.271,.009,1.255,.012)
        rod('Amber',(s*1.245,.664,f*5.213),(s*1.262,.664,f*5.213),.042,14)
        box('Ivory',s*1.207,2.25,5.24*f,.076,1.4,.136)
    trim(0,3.054,1.204*s,10.63,.151,.093,'Scarlet')
    trim(0,2.944,1.203*s,10.58,.075,.09)
    trim(0,2.984,1.255*s,10.58,.016,.018,'Steel')
    spans=[(-5.3,5.3)] if s<0 else [(-5.3,-5.17),(-3.97,-.86),(.34,3.67),(4.87,5.3)]
    for a,b in spans:
        x=1.211*s
        trim((a+b)/2,1.444,x,b-a,.662,.078)
        for c in (-3,2.42):
            if a<c<b:
                for t in S:
                    pts=[(c+t*.61,1.123),(c,1.123)]+[(c+t*.607*sin(i*pi/24),.52+.6*cos(i*pi/24)) for i in range(13)]
                    poly('Ivory',pts,x,.078,True)
                poly('Black',[(p[2],p[1]) for p in arch(1.061*s,c,.61)],1.061*s,.034,True)
                path('Steel',arch(1.256*s,c,.612),.015)
                path('Rubber',arch(1.253*s,c,.589),.02)
                for offset in S:trim(c+offset*.597,.409,s*1.25,.025,.229,.017,'Steel')
        cuts=[a]+[v for v in [-3.61,-2.39,-.91,.54,1.42,1.81,3.03,4.68] if a<v<b]+[b]
        for l,h in zip(cuts,cuts[1:]):
            if any(l<c<h for c in [-3,2.42]):continue
            z=(l+h)/2;w=h-l
            trim(z,.965,x,w,.31,.078)
            trim(z,.555,x,w,.528,.069,'Skirt')
            trim(z,.858,s*1.25,w,.03,.024,'Rubber')
            trim(z,.868,s*1.263,w,.011,.01,'Steel')
            trim(z,.553,s*1.25,w-.014,.483,.012,'Skirt')
            for e in S:
                trim(z+e*(w/2-.004),.549,s*1.256,.008,.526,.01,'Rust')
                for y in [.341,.775]:rod('Rim',(s*1.258,y,z+e*(w/2-.039)),(s*1.267,y,z+e*(w/2-.039)),.009,6)
            trim(z,.308,s*1.26,w-.014,.012,.007,'Rust')
            trim(z,.817,s*1.258,w-.016,.008,.011,'Salt')
            trim(z,.55,s*1.258,.038,.071,.02,'Rubber')
            trim(z,.554,s*1.268,.012,.05,.009,'Rust')
    windows=[-5.22,-3.74,-2.38,-1.02,.34,1.7,3.06,4.52,5.22] if s<0 else [-3.97,-2.415,-.86,.34,2,3.67,4.87,5.22]
    for a,b in zip(windows,windows[1:]):
        if s>0 and (a in [-.86,3.67]):continue
        w=b-a;z=(a+b)/2
        for e in [a+.018,b-.018]:trim(e,2.34,s*1.21,.036,1.152,.073)
        ring('Ivory',z,2.338,s*1.212,w-.04,1.196,.06,min(.165,w*.39),.046,True)
    if s>0:
        for z in [-4.57,-.26,4.27]:
            trim(z,2.838,1.205,1.204,.17,.074)
            trim(z,2.754,1.251,1.21,.032,.019,'Steel')
            trim(z,2.833,1.249,.243,.094,.035,'Rim')
            trim(z,2.833,1.269,.217,.071,.013,'Tube')
            for t in S:
                for y in [.482,1.64,2.507]:
                    rod('Steel',(1.259,y-.053,z+t*.602),(1.259,y+.053,z+t*.602),.014)
    if s<0:
        trim(-4.003,1.387,-1.254,.48,.42,.015)
        ring('Rim',-4.003,1.387,-1.263,.48,.42,.006,.02,.005,True)
        for a in S:
            for t in S:rod('Rust',(-1.26,1.387+a*.193,-4+t*.223),(-1.27,1.387+a*.193,-4+t*.223),.007,6)
        for i in range(15):
            for j in [-1,0,1]:
                trim(-4+j*.139,1.216+i*.024,-1.267,.122,.009,.012,'Rim')
    trim(-2.87,1.635,s*1.27,.184,.094,.041,'Rubber')
    trim(-2.87,1.64,s*1.293,.163,.08,.019,'Amber')
part('Windows',bevel=0)
for s in S:
    windows=[-5.22,-3.74,-2.38,-1.02,.34,1.7,3.06,4.52,5.22] if s<0 else [-3.97,-2.415,-.86,.34,2,3.67,4.87,5.22]
    for a,b in zip(windows,windows[1:]):
        if s>0 and a in [-.86,3.67]:continue
        z=(a+b)/2;w=b-a-.07;r=min(.127,w*.4)
        ring('Rubber',z,2.338,s*1.234,w,1.149,.058,r,.036,True)
        ring('Steel',z,2.338,s*1.264,w-.034,1.115,.005,max(.006,r-.017),.007,True)
        rect('Glass',z,2.338,s*1.237,w-.06,1.081,.006,max(.015,r-.03),True)
        if w>.52:
            trim(z,2.407,s*1.244,w-.031,.025,.04,'Rubber')
            trim(z,2.416,s*1.265,w-.055,.006,.003,'Bright')
            trim(z,2.644,s*1.247,.023,.47,.03,'Steel')
            trim(z-.05,2.586,s*1.225,.026,.057,.032,'Rubber')
    for f in S:
        solid('Glass',[(s*1.08,y,f*z) for y,z in [(1.58,5.54),(2.92,5.54),(2.92,5.53),(1.58,5.53)]],[(s*1.24,y,f*z) for y,z in [(1.58,5.333),(2.92,5.333),(2.92,5.323),(1.58,5.323)]])
        for x,z in [(1.09,5.54),(1.24,5.33)]:box('Rubber',s*x,2.25,f*z,.031,1.35,.03)
        H=1.414 if f<0 else 1.24
        Y=2.946-H/2
        z=f*5.535
        k=.061 if f<0 else 0
        ring('Rubber',s*.542,Y,z,1.086,H,.061,.023,.036,False,k)
        ring('Bright',s*.542,Y,z+f*.032,1.053,H-.031,.004,.013,.006,False,k)
        def pane(t):return [(s*.542+i*.511,Y+j*(H/2-.033),z+t+j*k*(H/2-.033)) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        solid('Glass',pane(.003),pane(-.003))
        box('Rubber',s*1.08,Y,z,.03,H,.045)
for f in S:
    box('Ivory',0,1.547 if f<0 else 1.738,f*5.469,2.136,.064,.08)
part('Roof',bevel=.006)
for f in S:
    poly('Scarlet',[(-1.09,2.93),(1.09,2.93),(1.081,3.117)]+[(x,3.232-.094*x*x) for x in [1,.75,.5,.25,0,-.25,-.5,-.75,-1]],f*5.49,.136)
    box('Black',0,3.08,f*5.566,.879,.202,.024)
    box('Skirt',0,3.08,f*5.581,.837,.162,.014)
    box('Ivory',0,3.08,f*5.59,.563,.151,.009)
    for s in S:
        disc('Rim',s*.985,3.061,f*5.572,.043,.033)
        disc('Amber',s*.985,3.061,f*5.592,.032,.022)
        disc('Lens',s*.985,3.065,f*5.605,.021,.011)
xs=[-1.24,-1.18,-1.09,-.92,-.72,-.44,0,.44,.72,.92,1.09,1.18,1.24]
poly('Scarlet',[(x,3.234-.083*x*x) for x in xs]+[(1.24,3.045),(-1.24,3.045)],0,10.82)
poly('Ivory',[(x,3.037-.06*x*x) for x in xs]+[(1.17,2.936),(-1.17,2.936)],0,10.83)
for z in [-3.4,.25,3.65]:
    box('Steel',0,3.246,z,1.69,.06,2.78)
    for i in range(14):box('Rim',0,3.282,z-1.21+i*.183,1.56,.023,.112)
for s in S:
    box('Steel',s*.909,3.265,-1,.056,.12,7.81)
    for j in range(7):
        box('Rust',s*.946,3.271,-4.8+j*1.26,.018,.088,.024)
        box('Bright',s*.957,3.291,-4.8+j*1.26,.014,.017,.024)
    box('Rubber',s*.344,3.315,.17,.27,.15,1.16)
    for i in S:rod('Rust',(s*.344+i*.076,3.352,-.29),(s*.344+i*.076,3.526,.53),.048)
    rod('Steel',(s*.344-.127,3.42,.12),(s*.344+.127,3.42,.12),.069)
    for i in range(4):
        disc('Rubber',s*.344,3.412,-.354+.036*i,.071,.024)
    path('Rubber',[(s*.344,3.42,-.298),(s*.486,3.39,-.61),(s*.64,3.33,-.67),(s*.726,3.28,-.658)],.019)
    path('Steel',[(s*.409,3.219,5.22),(s*.409,3.58,5.22),(s*.463,3.62,5.22),(s*.535,3.61,5.22),(s*.561,3.524,5.22)],.014)
part('Fascia',bevel=.004)
for f in S:
    h=1.253 if f<0 else 1.46
    box('Ivory',0,.29+h/2,f*5.5,2.17,h,.102)
    rect('Scarlet',0,.421,f*5.6,2.195,.214,.14,.018)
    for s in S:
        rect('Skirt',s*.567,.422,f*5.671,.103,.188,.04,.019)
        for y in [.358,.483]:disc('Rim',s*.567,y,f*5.696,.011,.014,6)
        box('Black',s*.873,.293,f*5.479,.341,.074,.119)
        disc('Rust',s*.984,.409,f*5.679,.053,.021)
        disc('Lens' if f<0 else 'Stop',s*.984,.409,f*5.696,.04,.019)
    rect('Black',0,.407,f*5.674,.349,.096,.018,.027)
    box('Steel',0,.383,f*5.688,.128,.03,.017)
    box('Black',0,.818,f*5.611,.531,.161,.019)
box('Rubber',0,.94,-5.558,2.096,.76,.018)
box('Ivory',0,.94,-5.571,2.079,.743,.016)
solid('Ivory',[(i*1.039,.818+j*.153,-5.577) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]],[(i*.97,.818+j*.117,-5.611) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]])
for s in S:
    x=s*.712
    for k,w,h,z in [('Rubber',.308,.239,-5.616),('Bright',.285,.221,-5.629),('Black',.247,.18,-5.641),('Lens',.221,.145,-5.65)]:
        rect(k,x,.803,z,w,h,.017,.044)
    for i in S:disc('Steel',x+i*.131,.803,-5.645,.007,.014,8)
    rect('Rust',s*.909,.801,-5.619,.095,.205,.03,.02)
    rect('Amber',s*.909,.803,-5.641,.078,.18,.019,.016)
    for y in [.73,.87]:disc('Steel',s*.91,y,-5.654,.006,.008)
    disc('Rust',s*.784,.609,-5.588,.032,.017)
    disc('Black',s*.784,.609,-5.6,.017,.012)
    box('Rust',s*.676,1.326,-5.59,.061,.142,.017)
    box('Ivory',s*.676,1.331,-5.604,.052,.13,.021)
    path('Ivory',[(s*(.829+i),1.456,z) for i,z in [(-.09,-5.548),(-.079,-5.605),(.079,-5.605),(.09,-5.548)]],.013)
    for i in S:disc('Rim',s*(.829+.063*i),1.46,-5.616,.008,.01)
    # Retrieval drums and vertical combination lamps
    disc('Rubber',s*.304,1.46,5.58,.139,.108)
    disc('Skirt',s*.304,1.46,5.649,.116,.067)
    disc('Rust',s*.304,1.46,5.692,.071,.03)
    disc('Skirt',s*.304,1.46,5.706,.055,.022)
    disc('Steel',s*.304,1.46,5.723,.016,.018,6)
    for j in range(6):
        disc('Rim',s*.304+.092*sin(j*pi/3),1.46+.092*cos(j*pi/3),5.685,.008,.013,6)
    rod('Steel',(s*.304,1.563,5.694),(s*.304,1.64,5.694),.02)
    for i,k in enumerate(['Stop','Amber']):
        box('Rubber',s*(.814+i*.154),.796,5.564,.141,.227,.03)
        for j in S:
            rect(k if j>0 else 'Stop',s*(.814+i*.154),.796+j*.051,5.587,.12,.091,.029,.012)
            for t in [-.022,0,.022]:
                box('Rust',s*(.814+i*.154),.796+j*.051+t,5.602,.111,.004,.004)
box('Rim',0,.232,5.53,2.21,.21,.03)
part('Mirrors',bevel=0)
for s in S:
    x=-1.52 if s<0 else 1.43;z=-5.295 if s<0 else -5.625
    # The kerb mirror is mounted above the driver's mirror.
    rise=.22 if s>0 else 0
    for y in [1.973+rise,2.525+rise]:
        path('Black',[(s*1.219,y,-5.211),(x-s*.027,y,z),(x,y+(.051 if y<2.1+rise else -.051),z),(x,2.23+rise,z)],.013)
    rect('Black',x,2.244+rise,z,.205,.486,.069,.067)
    rect('Rubber',x,2.244+rise,z-.036,.183,.464,.018,.062)
    rod('Black',(x-s*.096,1.992+rise,z-.018),(x-s*.096,2.495+rise,z-.018),.012)
    for y in [2.019+rise,2.467+rise]:
        disc('Steel',x-s*.093,y,z-.03,.011,.02,6)
        box('Rubber',1.246*s,y,-5.211,.035,.092,.049)
    rect('Mirror',x,2.244+rise,z+.038,.179,.45,.012,.052)
for s in S:
    x=s*.528
    part('Wiper'+str(s),(x,1.467,-5.627),0)
    disc('Black',x,1.467,-5.627,.026,.044)
    for i in [-.019,.011]:
        rod('Black',(x+i,1.47,-5.633),(x+.405+i,1.955,-5.603),.009)
        disc('Steel',x+i,1.467,-5.651,.008,.009,6)
    disc('Rubber',x+.405,1.955,-5.609,.019,.016,8)
    part('Blade'+str(s),(x+.405,1.955,-5.603),0)
    rod('Rubber',(x+.403,1.63,-5.606),(x+.405,2.31,-5.563),.014)
    rod('Steel',(x+.403,1.77,-5.623),(x+.406,2.113,-5.601),.006)
for s in S:
    for j,z in enumerate([-3,2.42]):
        part('Wheel%d_%d'%(j,s),(1.05*s,.52,z),0)
        def axle(k,a,b,r,n=32):rod(k,(s*a,.52,z),(s*b,.52,z),r,n)
        profile=[(.896,.305),(.889,.45),(.923,.504),(.955,.52),(1.146,.52),(1.18,.509),(1.202,.479),(1.214,.38),(1.2,.313),(1.205,.287),(1.22,.301),(1.224,.311),(1.231,.306),(1.231,.281),(1.188,.264),(1.139,.246),(1.14,.209),(1.186,.184)]
        for idx,((a,r),(b,t)) in enumerate(zip(profile,profile[1:])):
            geom('Tire' if idx<9 else 'Rim',[(s*x,.52+d*sin(i*pi/24),z+d*cos(i*pi/24)) for x,d in [(a,r),(b,t)] for i in range(48)],bridge(48,0,48))
        if j:axle('Tire',.579,.902,.507)
        axle('Rim',1.112,1.19,.191)
        axle('Steel',1.19,1.235,.123)
        axle('Rim',1.23,1.25,.098)
        for i in range(10):
            a=i*pi/5
            for k,x,r,t in [('Black',1.164,.237,.035),('Rust',1.196,.157,.023),('Steel',1.222,.157,.016),('Rust',1.251,.079,.009)]:
                y=.52+r*sin(a);l=z+r*cos(a)
                rod(k,(s*(x-.02),y,l),(s*x,y,l),t,6 if t<.02 else 10)
        for r,x in [(.355,1.213),(.431,1.208),(.487,1.195)]:
            pipe('Black',[(s*x,.52+r*sin(i*pi/24),z+r*cos(i*pi/24)) for i in range(48)],.0035,4)
        for i in range(54):
            a=i*pi/27
            path('Black',[(s*x,.52+.519*cos(a+t),z+.519*sin(a+t)) for x,t in [(.94,0),(1.05,.047),(1.16,0)]],.006,4)
for j,z in enumerate([-4.57,-.26,4.27]):
    for s in S:
        c=z+s*.3
        part('Door%d_%d'%(j,s),(1.215,1.54,z+s*.598),.003)
        trim(c,.637,1.216,.593,.644,.058)
        trim(c,2.686,1.217,.594,.127,.056)
        for i in S:trim(c+i*.277,1.79,1.216,.049,1.722,.057)
        ring('Rubber',c,1.783,1.222,.539,1.711,.064,.03,.027,True)
        rect('Glass',c,1.78,1.223,.489,1.67,.008,.02,True)
        trim(c,1.427,1.222,.542,.038,.06,'Steel')
        trim(z+s*.018,1.53,1.217,.037,2.4,.085,'Rubber')
        rod('Rail',(1.143,1.37,c-s*.209),(1.143,2.621,c+s*.209),.018)
part('Saloon',bevel=0)
box('Liner',0,2.967,0,2.357,.069,10.82)
box('Steel',0,2.928,0,.022,.012,10.82)
for s in S:
    # Coved ceiling above the glass and long aluminium window sills.
    solid('Liner',*[[(s*x,y,z) for x,y in [(1.168,2.842),(1.195,2.948),(.94,2.948),(.94,2.929)]] for z in [-5.39,5.39]])
    for a,b in ([(-5.18,5.18)] if s<0 else [(-3.957,-.86),(.355,3.664),(4.89,5.19)]):
        trim((a+b)/2,1.751,s*1.164,b-a,.026,.072,'Steel')
        trim((a+b)/2,.819,s*1.163,b-a,.115,.027,'Rubber')
for y in [1.507,2.861]:
    box('Ivory',-.471,y,-3.929,1.38,.114,.066)
box('Ivory',-.464,1.141,-3.929,1.417,.79,.07)
for x in [-1.17,-.329,.23]:
    box('Rubber',x,2.232,-3.926,.042,1.37,.054)
for x,w in [(-.75,.812),(-.05,.522)]:
    box('Glass',x,2.194,-3.928,w,1.27,.012)
box('Rubber',.035,1.604,-3.877,.166,.037,.035)
for z in [-3.61,-2.61,-1.34,.16,1.514,2.66,3.54,4.923]:
    box('Steel',0,2.924,z,2.33,.021,.029)
for s in S:
    x=s*.581
    for z in [-3.57,-.95,.435,3.513,4.922]:
        rod('Rail',(x,.757,z),(x,2.943,z),.018)
        for y in [.81,2.753,2.916]:rod('Steel',(x,y-.025,z),(x,y+.025,z),.027)
        rod('Rim',(x,.754,z),(x,.775,z),.054,12,.037)
        rod('Rail',(x,2.901,z),(x,2.935,z),.029,12,.063)
        for y in [2.72,2.783]:rod('Rubber',(x,y-.008,z),(x,y+.008,z),.024)
    rod('Rail',(x,2.751,-3.87),(x,2.751,5.234),.017)
    for i in range(8):
        z=i*1.065-3.092
        rod('Rubber',(x,2.751,z-.022),(x,2.751,z+.022),.026)
        rod('Rubber',(x,2.751,z),(x,2.649,z),.012)
        path('Rubber',[(x,2.65,z),(x,2.563,z-.063),(x,2.544,z-.053),(x,2.544,z+.053),(x,2.563,z+.063),(x,2.65,z)],.011)
    for z in [-4.33,-2.19,.37,2.765,4.72]:
        box('Steel',s*.758,2.91,z,.166,.054,1.29)
        box('Tube',s*.758,2.868,z,.128,.045,1.18)
        for t in S:box('Dash',s*.758,2.874,z+t*.581,.142,.054,.03)
    for z in [-2.46,2.128]:
        trim(z,1.157,s*1.142,1.385,.199,.082,'Steel')
        for i in range(6):trim(z,1.106+i*.023,s*1.098,1.223,.013,.012,'Black')
for z in [-1.492,1.677,4.261]:
    box('Steel',0,.759,z,.747,.008,1.094)
    box('Floor',0,.767,z,.716,.008,1.062)
    for s in S:
        for d in S:rod('Bright',(s*.342,.771,z+d*.509),(s*.342,.774,z+d*.509),.009,6)
    box('Rubber',0,2.92,z,.297,.059,.301)
    for i in range(8):box('Steel',0,2.887,z-.134+i*.034,.246,.01,.012)
rod('Stop',(-1,.78,-3.711),(-1,1.39,-3.711),.102)
box('Black',-1,1.417,-3.711,.229,.051,.056)
box('Rail',.584,1.923,.441,.177,.31,.173)
box('Black',.486,1.973,.441,.035,.069,.136)
box('Steel',-.897,.96,-.171,.489,.411,.657)
box('Green',-.897,1.186,-.171,.498,.054,.684)
for z in [-.394,.052]:
    box('Dash',-.64,1.144,z,.022,.117,.063)
    box('Bright',-.625,1.142,z,.019,.083,.045)
part('Seats',bevel=0)
for x,zs in [(-.914,[-2.965,-2.191,-1.416,.718,1.49,2.275,3.046,3.825,4.638]),(.898,[-2.931,-2.147,-1.372,.93,1.701,2.468,3.23]),(-.655,[-4.452]),(0,[5.032]),(.476,[5.032]),(-.474,[5.032])]:
    for z in zs:
        box('Dash',x*.774,.946,z,.118,.383,.226)
        box('Black',x,1.126,z,.451,.05,.429)
        # Rolled vinyl edges with a welt around the slightly reclined back.
        def cushion(cross,point):
            loops=[point(a,b,t) for t,outline in cross for a,b in outline]
            n=len(cross[0][1])
            geom('Vinyl' if z>-4 else 'Rim',loops,[tuple(range(n)),tuple(range(len(loops)-n,len(loops)))]+
                 sum([bridge(n,i*n,(i+1)*n) for i in range(len(cross)-1)],[]))
        cushion([(y,circle(0,0,.458-t,.437-t,.045,3)) for y,t in [(1.142,.027),(1.177,0),(1.215,.005),(1.242,.064)]],
                lambda a,b,t:(x+a,t,z+b))
        def back(a,b,t):return (x+a,1.443+b,z+.177+t+b*.124)
        cushion([(d,circle(0,0,.44-t,.522-t,.094,3)) for d,t in [(-.061,.077),(-.044,.013),(.022,0),(.049,.031)]],back)
        pipe('Vinyl',[back(a,b,.036) for a,b in circle(0,0,.433,.515,.095,3)],.004,5)
        path('Steel',[(x+a,y,z+.223+.125*(y-1.44)) for a,y in [(-.229,1.098),(-.229,1.69),(-.217,1.734),(-.177,1.749),(.177,1.749),(.217,1.734),(.229,1.69),(.229,1.098)]],.014)
        for a in S:
            box('Dash',x+a*.167,1.106,z,.037,.057,.379)
part('Cab',bevel=.0017)
box('Dash',-.514,1.241,-5.258,1.278,.441,.427)
box('Dash',-1.071,1.222,-4.715,.241,.453,1.052)
box('Console',-.525,1.479,-5.241,1.278,.049,.46)
box('Bright',-.525,1.47,-5.008,1.274,.007,.01)
box('Steel',-.525,1.424,-5.039,1.253,.011,.014)
for x in [-1.132,-.912,-.515,-.239,.084]:
    for z in [-5.32,-5.028]:
        rod('Steel',(x,1.503,z),(x,1.508,z),.006,8)
        box('Black',x,1.508,z,.008,.001,.002)
for x in [-.946,-.648,-.342]:
    box('Dash',x,1.511,-5.393,.245,.016,.076)
    for t in range(13):box('Black',x-.105+t*.0175,1.52,-5.393,.011,.005,.059)
for i in range(5):
    x=-.429+i*.118
    for k,y,r in [('Black',1.509,.036),('Bright',1.518,.032),('Rubber',1.523,.028)]:
        rod(k,(x,y-.005,-5.065),(x,y+.005,-5.065),r,16)
for i in range(4):
    x=-1.071+i*.047
    box('Black',x,1.517,-5.078,.045,.026,.07)
    box('Stop' if i<2 else 'Green',x,1.532,-5.078,.039,.013,.061)
    box('Liner',x,1.54,-5.069,.029,.005,.024)
rod('Black',(-.651,1.415,-4.917),(-.899,1.512,-4.953),.011)
rod('Leather',(-.898,1.513,-4.953),(-.967,1.54,-4.964),.018,12,.024)
for x in [-.732,-.467]:
    box('Rubber',x,.848,-5.014,.134,.054,.183)
    for j in range(4):box('Steel',x,.879,-5.077+j*.038,.12,.011,.014)
for x in [-.973,-.812,-.648,-.44,-.269,-.11]:
    r=.099 if x==-.648 else .057
    def gauge(t):return (x,1.567+.832*t,-5.188+.555*t)
    for k,a,b,extra in [('Black',-.143,-.011,.012),('Steel',-.016,-.006,.009),('Bright',-.007,-.003,.006),('Rubber',-.004,-.001,.003)]:
        rod(k,gauge(a),gauge(b),r+extra,32)
for i in range(4):
    box('Rubber',-1.062,1.456,-4.417-i*.127,.131,.032,.079)
    box('Stop',-1.062,1.478,-4.417-i*.127,.063,.029,.054)
rod('Black',(-.651,.755,-5.022),(-.651,1.536,-4.892),.048)
for t in range(5):
    y=.797+t*.027
    rod('Rubber',(-.651,y,-5.003),(-.651,y+.018,-5.003),.094-.007*t,16)
# Angled fare terminal on the passenger side of the desk.
box('Dash',.226,1.17,-5.251,.186,.824,.161)
box('Steel',.226,1.556,-5.206,.251,.214,.175)
rect('Black',.226,1.568,-5.112,.239,.181,.02,.014)
box('Rubber',.226,1.442,-5.114,.207,.033,.078)
box('Liner',.226,1.437,-5.073,.122,.007,.062)
for i in S:disc('Steel',.226+i*.109,1.491,-5.098,.006,.009,8)
box('Steel',.31,2.646,-5.192,.361,.159,.059)
box('Mirror',.31,2.646,-5.157,.327,.134,.016)
box('Black',.872,1.561,-5.391,.277,.327,.033)
part('Steering',(-.651,1.536,-4.892),0)
def wheel(x,z):return (-.651+x,1.536-z*.635,-4.892+z*.7725)
pipe('Leather',[wheel(.258*cos(i*pi/40),.258*sin(i*pi/40)) for i in range(80)],.018,14)
for a in [.312,pi-.312]:
    rod('Leather',wheel(0,0),wheel(.257*cos(a),.257*sin(a)),.047,12,.018)
def horn(t):
    return [V(wheel(x,z))+t*V((0,.7725,.635)) for x,z in circle(0,.009,.194,.129,.054)]
solid('Black',horn(-.021),horn(.037))
solid('Leather',horn(.037),horn(.044))
for x in S:
    a=V(wheel(x*.069,0))
    rod('Dash',a+.044*V((0,.7725,.635)),a+.046*V((0,.7725,.635)),.005)
part('Wear',bevel=0)
# Stippled salt and corrosion under the glass, bumper and side hatches.
for i in range(830):
    z=random.uniform(-5.18,5.17)
    y=random.choice([1.764,.879,.799,3.073])+random.gauss(0,.011)
    x=-1.254 if y>1 else -1.265
    if y<1 and min(abs(z-j) for j in [-3,2.42])<.63:continue
    h=random.random()**3*.063+.002
    w=.002+random.random()**2*.013
    geom(random.choice(['Rust','Salt','Rim']),[(x,y,z-w),(x,y+.005,z+w),(x,y-h,z+w*.33)],[(0,1,2)])
for i in range(380):
    x=random.uniform(-1.059,1.059)
    y,z=random.choice([(.491,-5.671),(.314,-5.671),(1.528,-5.554),(1.304,-5.583)])
    y+=random.gauss(0,.009)
    w=.001+random.random()**4*.027
    geom(random.choice(['Rust','Salt','Rim']),[(x-w,y,z),(x+w,y+.005,z),(x,y-random.random()*.016,z)],[(0,1,2)])
for i in range(660):
    z=random.uniform(-5.22,5.22)
    y=random.choice([3.098,.787,.326])+random.gauss(0,.026)
    if y<1 and min(abs(z-j) for j in [-3,2.42])<.63:continue
    x=-1.259
    w=random.random()**3*.102+.003
    h=random.random()*.018
    geom(random.choice(['Salt','Rust','Rim','Scarlet']),[(x,y,z-w),(x,y+h,z+w),(x,y-h,z+w*.33),(x,y-h*.33,z-w*.63)],[(0,1,2,3)])
for i in range(1560):
    s=random.choice(S)
    z=random.uniform(-5.18,5.18)
    if s==1 and min(abs(z-j) for j in [-4.57,-.26,4.27])<.622:continue
    y=random.choice([3.116,.325,.843,1.768,3.24])+random.gauss(0,.013)
    if y<1 and min(abs(z-j) for j in [-3,2.42])<.63:continue
    x=.941 if y>3.18 else 1.261 if y<1 else 1.252
    w=random.random()**3*.038+.002
    h=random.random()*.013
    geom(random.choice(['Salt','Rust','Rim'] if y<3.19 else ['Rust']),[(x*s,y,z-w),(x*s,y+h,z+w),(x*s,y-h*random.uniform(1,4),z+.003)],[(0,1,2)])
finish()
sys.path.insert(0, os.path.dirname(__file__))
sys.dont_write_bytecode=True
from occlusion import bake
bake(list(bpy.context.scene.objects),mats)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('assets/1615.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/1615.glb'),export_apply=True,export_yup=True,export_format='GLB')
