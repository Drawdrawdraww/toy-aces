"""The army men's sixteen guns, built like scale models: bevelled solids with real moving parts.
Sizes are a real soldier's metres. The barrel runs along -z at height B and the right hand's grip is at the origin.
python3 tools/guns.py [gun,gun] writes out/army2/<gun>.npz, which tools/army_pack.mjs turns into assets/army/guns.bin."""
import bpy, bmesh, sys, math, json, os, numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
B=.056
# paint: colour, roughness, metalness
M=dict(steel=('#3a3d42',.36,.85),dark=('#1d1f22',.46,.55),poly=('#24262a',.60,0),rubber=('#17181a',.82,0),tan=('#8f7a58',.62,0),olive=('#4c5236',.60,0),wood=('#6e3f1d',.42,0),bright=('#a9adb3',.24,1),brass=('#c0913c',.28,1),copper=('#a65f38',.30,1),red=('#a81f1a',.40,0),white=('#e8e6de',.6,0),glow=('#4dff86',.5,0),black=('#060607',.9,0),glass=('#20303a',.08,0),orange=('#d8601c',.45,0),nickel=('#a4a8ae',.17,1),walnut=('#523527',.30,0),green=('#39512f',.5,0))
bpy.ops.wm.read_factory_settings(use_empty=True); SC=bpy.context.scene.collection
def obj(bm,n='o'):
    me=bpy.data.meshes.new(n); bm.normal_update(); bm.to_mesh(me); bm.free(); o=bpy.data.objects.new(n,me); SC.objects.link(o); return o
def solid(poly,x0,x1): # side view (z,y) pushed out from x0 to x1
    bm=bmesh.new(); a=[bm.verts.new((x0,y,z)) for z,y in poly]; b=[bm.verts.new((x1,y,z)) for z,y in poly]; bm.faces.new(a); bm.faces.new(b[::-1]); n=len(poly)
    for i in range(n): bm.faces.new((a[i],b[i],b[(i+1)%n],a[(i+1)%n]))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); return bm
def turned(prof,ax='z',n=28,c=(0,0,0),open_=False): # (along,radius) spun round an axis
    bm=bmesh.new(); R=[]
    for t,r in prof:
        L=[]
        for i in range(n if r>1e-6 else 1):
            a=(i+.5)*2*math.pi/n; u,v=r*math.cos(a),r*math.sin(a); p=dict(z=(u,v,t),x=(t,u,v),y=(u,t,v))[ax]; L.append(bm.verts.new((p[0]+c[0],p[1]+c[1],p[2]+c[2])))
        R.append(L)
    for A,Q in zip(R,R[1:]):
        for i in range(n):
            j=(i+1)%n; f=[A[i%len(A)],A[j%len(A)],Q[j%len(Q)],Q[i%len(Q)]]; f=list(dict.fromkeys(f)); 
            if len(f)>2: bm.faces.new(f)
    if not open_:
        for L in (R[0],R[-1]):
            if len(L)>2: bm.faces.new(L)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); return bm
class Gun:
    def __init__(s): s.parts={}; s.cur='body'
    def part(s,n): s.cur=n; return s
    def add(s,bm,mat,bev=.0012,seg=2,cut=(),rot=None,at=None,ang=30):
        if rot or at: 
            m=Matrix.Translation(at or (0,0,0)); 
            for ax,a in (rot or {}).items(): m=m@Matrix.Rotation(a,4,ax.upper())
            bm.transform(m)
        o=obj(bm); me=o.data; mats=[bpy.data.materials.new('a'),bpy.data.materials.new('b')]
        for q in mats: me.materials.append(q)
        cs=[]
        if cut:
            j=bmesh.new()
            for c in cut:
                t=bpy.data.meshes.new('t'); c.to_mesh(t); c.free(); j.from_mesh(t); bpy.data.meshes.remove(t)
            co=obj(j,'cut'); cs.append(co); d=o.modifiers.new('c','BOOLEAN'); d.operation='DIFFERENCE'; d.solver='EXACT'; d.use_self=True; d.object=co
        if bev: b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=seg; b.limit_method='ANGLE'; b.angle_limit=math.radians(ang); b.material=1; b.use_clamp_overlap=True; b.miter_outer='MITER_ARC'
        ev=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); q=ev.to_mesh(); k=bmesh.new(); k.from_mesh(q); ev.to_mesh_clear(); bmesh.ops.remove_doubles(k,verts=k.verts,dist=1e-6); bmesh.ops.triangulate(k,faces=k.faces)
        for _ in range(3):
            L=[e for e in k.edges if e.calc_length()>.045]
            if not L: break
            bmesh.ops.subdivide_edges(k,edges=L,cuts=1); bmesh.ops.triangulate(k,faces=[f for f in k.faces if len(f.verts)>3])
        k.verts.ensure_lookup_table(); V=np.array([v.co for v in k.verts]); F=np.array([[v.index for v in f.verts] for f in k.faces]); E=np.array([f.material_index for f in k.faces]); k.free(); s.parts.setdefault(s.cur,[]).append((V,F,E,mat))
        for q in [o]+cs: bpy.data.objects.remove(q)
        return s
    # ---- shorthand ----
    def pr(s,poly,w,mat,bev=.0012,x=0,**k): return s.add(solid(poly,x-w,x+w),mat,bev,**k)
    def bx(s,c,h,mat,bev=.0010,**k): return s.add(solid([(-h[2],-h[1]),(h[2],-h[1]),(h[2],h[1]),(-h[2],h[1])],-h[0],h[0]),mat,min(bev,min(h)*.9),at=c,**k)
    def ln(s,prof,mat,x=0,y=B,ax='z',n=28,z=0,bev=0,**k): return s.add(turned(prof,ax,n,(x,y,z)),mat,bev,**k)
    def pin(s,z,y,r,mat='steel',w=.0135,h=.0012): # a screw or pin showing on both sides
        for d in (-1,1): s.add(turned([(d*(w-.004),r),(d*(w+h*.6),r),(d*(w+h),r*.72),(d*(w+h),r*.42),(d*(w+h*.3),r*.36),(d*(w+h*.3),0)],'x',14,(0,y,z)),mat,0)
        return s
    def rail(s,z0,z1,y,mat='dark',w=.0105,h=.0060): # notched mounting rail
        s.pr([(z0,y-.002),(z1,y-.002),(z1,y+h*.45),(z0,y+h*.45)],w*.80,mat,.0004); n=int(abs(z1-z0)/.0100); d=(z1-z0)/n
        for i in range(n): c=z0+d*(i+.5); s.add(taper(c,.00275,y+h*.35,y+h,w,w*.80),mat,0)
        return s
    def text(s,t,size,z,y,x,mat='white',side=-1,depth=.00025):
        c=bpy.data.curves.new('t','FONT'); c.body=t; c.size=size; c.extrude=depth; c.resolution_u=2; o=bpy.data.objects.new('t',c); SC.objects.link(o); ev=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); q=ev.to_mesh(); k=bmesh.new(); k.from_mesh(q); ev.to_mesh_clear(); bpy.data.objects.remove(o); m=Matrix(((0,0,side,x),(0,1,0,y),(-side if side>0 else 1,0,0,z),(0,0,0,1))); k.transform(m); bmesh.ops.recalc_face_normals(k,faces=k.faces); s.add(k,mat,0); return s
def taper(z,hz,y0,y1,w0,w1): # one tooth of a rail
    bm=bmesh.new(); P=[(-w1,y0),(-w0,(y0+y1)/2),(-w1,y1),(w1,y1),(w0,(y0+y1)/2),(w1,y0)]; a=[bm.verts.new((x,y,z-hz)) for x,y in P]; b=[bm.verts.new((x,y,z+hz)) for x,y in P]; bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(6): bm.faces.new((a[i],b[i],b[(i+1)%6],a[(i+1)%6]))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); return bm
def slot(x,y,z,hx,hy,hz): return solid([(z-hz,y-hy),(z+hz,y-hy),(z+hz,y+hy),(z-hz,y+hy)],x-hx,x+hx)
def pill(x,y,z,hx,r,hl): # slot with round ends, along z
    P=[(z+hl+r*math.cos(a),y+r*math.sin(a)) for a in np.linspace(-math.pi/2,math.pi/2,7)]+[(z-hl+r*math.cos(a),y+r*math.sin(a)) for a in np.linspace(math.pi/2,3*math.pi/2,7)]; return solid(P,x-hx,x+hx)
def bent(pts,t): # a strip of thickness t that follows points (z,y)
    P=[Vector(p) for p in pts]; L,R=[],[]
    for i,p in enumerate(P):
        d=(P[min(i+1,len(P)-1)]-P[max(i-1,0)]).normalized(); n=Vector((-d.y,d.x)); L.append(tuple(p+n*t/2)); R.append(tuple(p-n*t/2))
    return L+R[::-1]
def arc(cz,cy,r,a0,a1,n=8): return [(cz+r*math.cos(math.radians(a0+(a1-a0)*i/n)),cy+r*math.sin(math.radians(a0+(a1-a0)*i/n))) for i in range(n+1)]
def curved(z0,y0,w,len_,bend,n=7): # a curved magazine's side view, from the top down
    F,K=[],[]
    for i in range(n+1): t=i/n; a=bend*t; y=y0-len_*t; z=z0-bend*len_*t*t*.55; F.append((z-w*math.cos(a),y+w*math.sin(a)*.9)); K.append((z+w*math.cos(a),y-w*math.sin(a)*.9))
    return F+K[::-1]
def grip(g,mat='poly',ang=.32,L=.108,w=.0128,z=-.006,y=.036,d=.040,bev=.0075): # pistol grip with finger swells and a stippled panel
    t=math.tan(ang); f=lambda k,o: (z+k*L*t+o,y-k*L); P=[f(0,-.004),f(.18,.004),f(.30,-.0015),f(.42,.003),f(.55,-.0015),f(.68,.002),f(.90,-.003),f(1.0,-.002),f(1.02,d-.004),f(.80,d+.001),f(.45,d+.001),f(.20,d-.003),f(.06,d+.003),f(0,d+.004)]; g.pr(P,w,mat,bev,seg=4)
    for sx in(-1,1):
        for i in range(9):
            for j in range(5): k=.26+i*.072; q=f(k,.009+j*.0052+(i%2)*.0026); g.bx((sx*(w-.0001),q[1],q[0]),(.0007,.0016,.0016),'rubber',0)
    return g
def guard(g,z0=-.010,z1=-.066,y=.034,dep=.030,mat='dark',w=.0052): g.pr(bent([(z0,y-.002),(z0-.004,y-dep*.8)]+[(z0-.012,y-dep),(z1+.012,y-dep)]+[(z1+.003,y-dep*.75),(z1,y-.002)],.0032),w,mat,.0010); return g
def trigger(g,z=-.034,y=.036,mat='steel'): g.part('trigger').pr(bent([(z+.002,y),(z+.0045,y-.008),(z+.0030,y-.016),(z-.0015,y-.022)],.0040),.0030,mat,.0010); return g.part('body')
def rounds(g,z,y,x=0,L=.045,r=.0048,lead=1): g.add(turned([(z+L*.4,r*.7),(z+L*.4-.0012,r),(z-L*.2,r),(z-L*.30,r*.66)],'z',12,(x,y,0)),'brass',0).add(turned([(z-L*.28,r*.62),(z-L*.45,r*.52),(z-L*.60,.0004)],'z',12,(x,y,0)),'copper',0); return g
META={}
def pistol():
    g=Gun(); y1=B+.0175
    port=slot(.010,B+.012,-.052,.012,.0075,.0185); ser=[slot(sx*.0142,B+.004,.036-i*.0052,.0014,.020,.0011) for sx in(-1,1) for i in range(7)]+[slot(sx*.0142,B+.004,-.112-i*.0052,.0014,.020,.0011) for sx in(-1,1) for i in range(5)]
    g.part('slide').pr([(.050,B-.012),(.050,B+.010),(.044,y1),(-.148,y1),(-.156,B+.011),(-.156,B-.012)],.0132,'steel',.0022,seg=3,cut=[port]+ser)
    g.bx((0,y1+.0040,-.143),(.0019,.0042,.0045),'dark',.0006).add(turned([(-.1384,.0011),(-.1380,.0011),(-.1380,0)],'z',10,(0,y1+.0052,0)),'white',0); g.pr([(.024,y1-.001),(.040,y1-.001),(.038,y1+.0075),(.028,y1+.0068)],.0100,'dark',.0006,cut=[slot(0,y1+.0070,.033,.0017,.0040,.02)])
    for sx in(-1,1): g.add(turned([(.0384,.0010),(.0390,.0010),(.0390,0)],'z',10,(sx*.0052,y1+.0038,0)),'white',0)
    g.text('TOY ACES  MOD.6',.0085,-.098,B-.002,-.01335,'bright')
    g.part('body').ln([(-.030,.0078),(-.150,.0078),(-.160,.0078),(-.1615,.0070),(-.1615,.0048),(-.140,.0046)],'bright',0,B+.004); g.bx((.004,B+.012,-.052),(.0078,.0062,.0178),'bright',.0010)
    g.pr([(.046,B-.012),(.046,B-.016),(.058,B-.018),(.052,.030),(.030,.026),(-.060,.026),(-.066,.030),(-.146,.030),(-.150,.034),(-.150,B-.012)],.0128,'poly',.0020,cut=[slot(0,.030,z,.02,.0022,.0024) for z in(-.092,-.108,-.124)]); g.bx((-.0134,.0415,-.030),(.0014,.0024,.0115),'dark',.0008); g.bx((.0134,.0405,-.004),(.0012,.0030,.0050),'dark',.0008)
    grip(g,'poly',.27,.104,.0142,-.010,.036,.048,.0085); guard(g,-.012,-.070,.032,.032,'poly',.0060); g.pin(.020,.036,.0022,'dark',.0124); g.pin(-.052,.036,.0022,'dark',.0124); trigger(g,-.034,.034,'dark')
    t=math.tan(.27); f=lambda k,o:(-.010+k*.104*t+o,.036-k*.104); g.part('mag').pr([f(.10,.008),f(1.0,.008),f(1.0,.040),f(.10,.040)],.0098,'dark',.0010); g.pr([f(1.0,-.004),f(1.09,-.001),f(1.09,.046),f(1.0,.045)],.0140,'poly',.0022); rounds(g,.018,.040,0,.030,.0046)
    META['pistol']=dict(muzzle=[0,B+.004,-.163],eject=[.014,B+.012,-.050],sight=[0,y1+.0088,-.143],rear=.033,kind='iron'); return g
def revolver(): # a heavy six-shooter. The cylinder swings out to the left on its crane
    g=Gun(); y=B+.004; R=.0125; cy=y-R; r=.0202; z0,z1=-.0345,-.0780; top=.0795
    # frame: top strap, window for the cylinder, recoil shield, and the hump over the grip
    g.pr([(.034,.036),(.031,.047),(.022,.055),(.014,.0585),(.004,.0680),(-.006,top-.002),(-.012,top),(-.082,top),(-.088,top-.004),(-.088,.0185),(-.082,.0155),(-.058,.0165),(-.030,.0200),(-.012,.0215),(.004,.0260)],.0098,'nickel',.0026,seg=3,cut=[slot(0,(cy-r-.0008+top-.0085)/2,(z0+.0020+z1-.0022)/2,.05,(top-.0085-(cy-r-.0008))/2,(z0+.0020-z1+.0022)/2),slot(0,.0700,.012,.0042,.0180,.0150)])
    g.add(turned([(z0+.0165,.0110),(z0+.0150,.0150),(z0+.0085,.0192),(z0+.0030,.0205),(z0+.0024,.0200)],'z',36,(0,cy,0)),'nickel',.0004,cut=[slot(0,cy+.0190,z0+.01,.0300,.0060,.02),slot(0,cy-.0190,z0+.01,.0300,.0045,.02)])
    # barrel with a full lug below and a ventilated rib above
    g.ln([(-.086,.0104),(-.232,.0098),(-.2345,.0088),(-.2345,.0066),(-.2325,.0060),(-.19,.0058)],'nickel',0,y,n=36)
    g.pr([(-.086,y-.004),(-.222,y-.004),(-.229,y-.0085),(-.227,y-.0190),(-.220,y-.0232),(-.086,y-.0232)],.0086,'nickel',.0052,seg=4,cut=[turned([(-.30,.0044),(-.05,.0044)],'z',14,(0,cy,0)),slot(0,cy-.0050,-.112,.05,.0046,.0190)])
    g.pr([(-.086,y+.0065),(-.230,y+.0065),(-.230,top-.0018),(-.086,top)],.0042,'nickel',.0009,cut=[pill(0,y+.0128,-.108-i*.0245,.02,.0026,.0070) for i in range(5)])
    for i in range(24): g.bx((0,top-.0004-i*.00006,-.089-i*.0050),(.0030,.0007,.0011),'dark',0)
    g.pr([(-.196,top-.002),(-.224,top-.002),(-.224,top+.0074),(-.2205,top+.0080)],.0021,'dark',.0005); g.pr([(-.2050,top+.0032),(-.2205,top+.0076),(-.2212,top+.0076),(-.2212,top+.0030)],.0022,'orange',0)
    g.pr([(.002,top-.004),(-.024,top-.002),(-.024,top+.0008),(-.006,top+.0072),(.002,top+.0072)],.0092,'dark',.0007,cut=[slot(0,top+.0070,-.004,.0020,.0040,.03)])
    for sx in(-1,1): g.add(turned([(.0024,.0010),(.0030,.0010),(.0030,0)],'z',10,(sx*.0050,top+.0036,0)),'white',0)
    # side plate, screws and the thumb latch
    g.bx((-.0100,.0430,-.0060),(.0022,.0058,.0085),'dark',.0012); [g.bx((-.0123,.0430,-.0006-i*.0027),(.0006,.0050,.0006),'nickel',0) for i in range(5)]
    for z,q in((-.0180,.0270),(.0180,.0400),(-.0700,.0205)): g.pin(z,q,.0026,'dark',.0100)
    g.text('BIG SIX',.0125,-.214,y-.0190,-.00875,'dark'); g.text('.44 CAP',.0062,-.150,y+.0002,-.0101,'dark')
    guard(g,-.004,-.066,.0225,.030,'nickel',.0052)
    # walnut grip, checkered, with a brass medallion
    t=math.tan(.30); L=.112; f=lambda k,o:(-.006+k*L*t+o,.034-k*L); P=[f(-.02,.005),f(.08,.0085),f(.20,.0060),f(.32,.0015),f(.46,.0008),f(.60,-.0015),f(.74,-.0060),f(.88,-.0125),f(.97,-.0140),f(1.02,-.0090),f(1.05,.030),f(1.00,.0440),f(.88,.0450),f(.70,.0410),f(.50,.0365),f(.32,.0350),f(.18,.0375),f(.08,.0425),f(.00,.0440)]; g.pr(P,.0152,'walnut',.0092,seg=5)
    for sx in(-1,1):
        for i in range(12):
            for j in range(6): q=f(.30+i*.047,.0085+j*.0042+(i%2)*.0021); g.bx((sx*.0151,q[1],q[0]),(.0006,.0011,.0011),'walnut',0,rot={'x':.78})
        q=f(.15,.0230); g.add(turned([(sx*.0146,.0056),(sx*.0158,.0056),(sx*.0162,.0046),(sx*.0162,0)],'x',20,(0,q[1],q[0])),'brass',0)
    trigger(g,-.030,.0235,'dark')
    g.part('hammer').pr([(-.0060,.0400),(-.0075,.0520),(-.0100,.0640),(-.0100,.0700),(-.0030,.0725),(.0050,.0705),(.0120,.0745),(.0205,.0765),(.0225,.0735),(.0150,.0665),(.0085,.0560),(.0060,.0400)],.0034,'dark',.0010); [g.bx((0,.0768-abs(i)*.0004,.0165+i*.0020),(.0042,.0008,.0005),'steel',0,rot={'x':-.25}) for i in range(-2,3)]
    # cylinder: six chambers, six flutes
    c=[math.pi/2+k*math.pi/3 for k in range(6)]; g.part('drum').ln([(z0,.0060),(z0,.0186),(z0-.0012,.0202),(z1+.0030,.0202),(z1,.0180),(z1,.0060)],'nickel',0,cy,n=60,cut=[turned([(.0,.0066),(-.2,.0066)],'z',18,(math.cos(a)*R,cy+math.sin(a)*R,0)) for a in c]+[turned([(-.0465,0),(-.0505,.0040),(-.0560,.0056),(-.10,.0060)],'z',14,(math.cos(a+math.pi/6)*.0238,cy+math.sin(a+math.pi/6)*.0238,0)) for a in c]+[slot(math.cos(a+.36)*.0203,cy+math.sin(a+.36)*.0203,z0-.0060,.0016,.0016,.0026) for a in c])
    g.part('crane').ln([(z1-.0004,.0112),(z1-.0040,.0112),(z1-.0056,.0095)],'nickel',0,cy,n=28).pr([(z1-.0006,.0300),(z1-.0056,.0300),(z1-.0056,cy),(z1-.0006,cy)],.0056,'nickel',.0010,x=-.0050).ln([(z1+.0000,.0044),(-.0874,.0044)],'nickel',-.0100,.0270,n=14)
    g.part('rod').ln([(z0-.0010,.0076),(z0+.0008,.0076),(z0+.0010,.0066),(z0+.0010,0)],'dark',0,cy,n=6).ln([(z1,.0030),(-.1230,.0030),(-.1236,.0040),(-.1320,.0040),(-.1326,.0030),(-.1326,0)],'dark',0,cy,n=14)
    g.part('rounds')
    for a in c: x,q=math.cos(a)*R,cy+math.sin(a)*R; g.add(turned([(z0+.0012,0),(z0+.0012,.0018),(z0+.0014,.0020),(z0+.0018,.0022),(z0+.0018,.0070),(z0+.0012,.0074),(z0+.0002,.0074),(z0-.0002,.0064),(z0-.0300,.0063)],'z',16,(x,q,0)),'brass',0).add(turned([(z0-.0296,.0061),(z0-.0350,.0056),(z0-.0400,.0036),(z0-.0408,0)],'z',14,(x,q,0)),'copper',0)
    g.part('loader').ln([(z0+.0022,.0080),(z0+.0024,.0190),(z0+.0040,.0200),(z0+.0130,.0200),(z0+.0146,.0186),(z0+.0150,.0090),(z0+.0190,.0084),(z0+.0200,.0118),(z0+.0300,.0118),(z0+.0312,.0100),(z0+.0312,0)],'dark',0,cy,n=36)
    for i in range(10): a=i*math.pi/5; g.bx((math.cos(a)*.0116,cy+math.sin(a)*.0116,z0+.0250),(.0012,.0012,.0046),'red',.0003)
    META['revolver']=dict(muzzle=[0,y,-.236],eject=[-.032,.033,-.030],sight=[0,top+.0083,-.222],rear=0,kind='iron',drum=[0,cy,(z0+z1)/2],pivot=[-.0100,.0270],pin=[0,.0420,.0000]); return g
def smg():
    g=Gun(); y1=B+.022
    g.pr([(.078,B-.020),(.078,y1-.004),(.072,y1),(-.150,y1),(-.150,B-.020)],.0152,'dark',.0022,seg=3,cut=[slot(.014,B+.006,-.052,.008,.0085,.0250)]); g.pr([(.074,B-.018),(.066,.026),(-.018,.026),(-.070,.026),(-.076,.016),(-.128,.016),(-.128,B-.018)],.0140,'poly',.0025,cut=[pill(sx*.0150,.036,-.103,.0014,.0050,.014) for sx in(-1,1)])
    g.pr([(-.146,B-.024),(-.146,B+.019),(-.300,B+.019),(-.306,B+.013),(-.306,B-.018),(-.300,B-.024)],.0190,'poly',.0070,seg=4,cut=[pill(sx*.0205,B-.002,-.176-i*.036,.0040,.0042,.0100) for sx in(-1,1) for i in range(4)]); g.ln([(-.29,.0125),(-.318,.0125),(-.320,.0105),(-.372,.0105),(-.374,.0125),(-.402,.0125),(-.404,.0110),(-.404,.0062),(-.37,.0058)],'steel',0,B,n=26)
    for i in range(3): g.bx((0,B,-.381-i*.0072),(.0135,.0022,.0016),'black',0)
    g.rail(.064,-.296,y1-.0005); grip(g,'poly',.22,.106,.0128); guard(g,-.010,-.072,.028,.026,'poly',.0060); trigger(g)
    # folding stock: two rods and a pad
    for sx in(-1,1): g.ln([(.074,.0050),(.262,.0050)],'steel',sx*.0098,B-.006,n=14)
    g.pr([(.074,B-.018),(.092,B-.018),(.092,B+.014),(.074,B+.014)],.0148,'dark',.0020); g.pr([(.250,B+.016),(.272,B+.018),(.280,B+.010),(.280,B-.090),(.270,B-.096),(.256,B-.086),(.246,B-.040)],.0145,'poly',.0050,seg=3); g.bx((0,B-.038,.2815),(.0135,.052,.0035),'rubber',.0020)
    # vertical front grip
    g.pr([(-.196,B-.022),(-.236,B-.022),(-.238,B-.034),(-.234,B-.100),(-.228,B-.106),(-.204,B-.106),(-.198,B-.098),(-.196,B-.034)],.0135,'poly',.0085,seg=4)
    for i in range(7): g.bx((0,B-.046-i*.0076,-.216),(.0142,.0013,.0200),'rubber',.0010)
    for z in(.056,.004,-.066): g.pin(z,.044 if z>0 else .034,.0030,'steel',.0146)
    g.bx((-.0158,.040,-.008),(.0012,.0030,.0090),'bright',.0008,rot={'x':.5}); g.text('S  1  30',.0056,-.030,.049,-.01545); g.text('BUZZ-9',.0110,-.128,B+.000,-.01555,'bright')
    g.part('bolt').bx((.0100,B+.006,-.052),(.0045,.0074,.0260),'bright',.0010); g.part('charge').add(turned([(-.012,.0045),(-.026,.0045),(-.028,.0062),(-.040,.0062),(-.042,.0046),(-.042,0)],'x',14,(0,B+.010,-.128)),'steel',0)
    g.part('mag').pr(curved(-.102,.034,.0150,.165,.12),.0100,'steel',.0022,cut=[slot(sx*.0104,y,-.103-(.034-y)*.05,.0010,.0016,.011) for sx in(-1,1) for y in(-.02,-.04,-.06,-.08,-.10)]); g.pr([(-.128,-.131),(-.093,-.131),(-.092,-.138),(-.129,-.138)],.0118,'poly',.0018); rounds(g,-.100,.037,0,.030,.0046)
    dot(g,-.020,y1+.0055); META['smg']=dict(muzzle=[0,B,-.406],eject=[.016,B+.006,-.045],sight=[0,y1+.0055+.0265,-.036],kind='dot'); return g
def dot(g,z,y,s=1): # a small reflex sight. Its window is drawn by the game
    g.part('body').pr([(z+.026,y),(z-.026,y),(z-.026,y+.008),(z-.020,y+.011),(z+.012,y+.011),(z+.026,y+.008)],.0135,'dark',.0016); c=y+.0265
    g.pr([(z-.0215,y+.008),(z-.0105,y+.008),(z-.0105,c+.0165),(z-.0215,c+.0165)],.0178,'dark',.0024,cut=[solid([(z-.03,c-.0125),(z,c-.0125),(z,c+.0130),(z-.03,c+.0130)],-.0148,.0148)]); g.bx((.0150,y+.0055,z+.006),(.0022,.0036,.0060),'poly',.0010); g.ln([(-.0135,.0040),(-.0165,.0040),(-.0170,.0030),(-.0170,0)],'steel',0,y+.0055,ax='x',z=z+.004,n=14)
def shotgun():
    g=Gun(); y1=B+.028; by=B+.012; ty=B-.018
    g.pr([(.060,B-.022),(.060,y1-.012),(.040,y1),(-.150,y1),(-.156,y1-.006),(-.156,B-.034),(-.030,B-.034),(.020,B-.034)],.0160,'dark',.0036,seg=3,cut=[slot(.0150,B+.010,-.080,.0070,.0098,.0330),slot(0,B-.034,-.092,.0100,.0060,.0360)])
    g.ln([(-.15,.0125),(-.612,.0118),(-.614,.0140),(-.630,.0140),(-.632,.0125),(-.632,.0098),(-.58,.0094)],'steel',0,by); g.ln([(-.15,.0132),(-.520,.0132),(-.522,.0148),(-.540,.0148),(-.546,.0120),(-.546,0)],'steel',0,ty)
    # heat shield over the barrel
    g.add(shield(by,.0168,-.165,-.560),'dark',.0006); g.bx((0,(by+ty)/2,-.560),(.0060,.0160,.0070),'dark',.0015); g.pr([(-.600,by+.012),(-.618,by+.012),(-.616,by+.024),(-.608,by+.024)],.0018,'dark',.0006); g.add(turned([(-.6065,.0024),(-.6050,.0024),(-.6050,0)],'z',12,(0,by+.0225,0)),'orange',0); g.pr([(.030,y1-.002),(-.004,y1-.002),(.004,y1+.014),(.020,y1+.014)],.0090,'dark',.0010,cut=[turned([(-.05,.0042),(.05,.0042)],'z',16,(0,y1+.0085,.01)),slot(0,y1+.018,.01,.0022,.008,.03)])
    g.pr([(.050,B+.006),(.110,B-.006),(.285,B-.008),(.345,B-.006),(.352,B-.012),(.352,B-.118),(.340,B-.122),(.300,B-.098),(.200,B-.056),(.110,B-.040),(.050,B-.030)],.0170,'wood',.0100,seg=4); g.bx((0,B-.063,.3570),(.0165,.056,.0062),'rubber',.0030)
    grip(g,'wood',.30,.104,.0135,.002,.036,.040,.0090); guard(g,-.006,-.068,.026,.026); trigger(g,-.032,.030); g.pin(.030,.034,.0030); g.pin(-.050,.032,.0030)
    # shells on the side of the receiver
    g.bx((-.0172,B-.002,-.080),(.0018,.0200,.0520),'poly',.0010)
    for i in range(5): z=-.040-i*.0200; g.add(turned([(-.0230,.0082),(-.0180,.0088),(.0125,.0088),(.0160,.0088)],'y',14,(-.0265,B+.004,z)),'red',0); g.add(turned([(-.0350,.0076),(-.0345,.0094),(-.0330,.0094),(-.0325,.0088),(-.0225,.0088)],'y',14,(-.0265,B+.004,z)),'brass',0)
    g.text('DOORSTOP 12',.0090,-.150,B+.016,-.0163,'bright')
    g.part('bolt').bx((.0095,B+.010,-.080),(.0055,.0090,.0320),'bright',.0014); g.part('pump').pr([(-.292,ty-.020),(-.300,ty-.028),(-.450,ty-.028),(-.462,ty-.018),(-.462,ty+.010),(-.292,ty+.010)],.0225,'wood',.0100,seg=4,cut=[slot(sx*.0228,ty-.006,-.312-i*.0140,.0022,.020,.0026) for sx in(-1,1) for i in range(10)])
    for sx in(-1,1): g.bx((sx*.0125,ty+.004,-.220),(.0014,.0050,.0760),'steel',.0008)
    g.part('shell').ln([(.030,0),(.030,.0080),(.0290,.0098),(.0275,.0098),(.0270,.0088),(.0120,.0088)],'brass',0,0,n=16).ln([(.0120,.0086),(-.030,.0086),(-.034,.0060),(-.034,0)],'red',0,0,n=16)
    META['shotgun']=dict(muzzle=[0,by,-.635],eject=[.017,B+.010,-.070],sight=[0,by+.0225,-.606],rear=.012,kind='bead',load=[0,B-.036,-.092]); return g
def shield(y,r,z0,z1): # perforated cover round the top of the barrel
    bm=bmesh.new(); A=[math.radians(a) for a in np.linspace(-20,200,13)]; o=[(r*math.cos(a),y+r*math.sin(a)) for a in A]; i=[((r-.0018)*math.cos(a),y+(r-.0018)*math.sin(a)) for a in A]; P=o+i[::-1]; a=[bm.verts.new((x,q,z0)) for x,q in P]; b=[bm.verts.new((x,q,z1)) for x,q in P]; n=len(P); m=len(A)
    for k in range(n): bm.faces.new((a[k],b[k],b[(k+1)%n],a[(k+1)%n]))
    for k in range(m-1): bm.faces.new((a[k],a[k+1],a[n-2-k],a[n-1-k])); bm.faces.new((b[k+1],b[k],b[n-1-k],b[n-2-k]))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); return bm
def rifle():
    g=Gun(); y1=B+.028
    port=slot(.0130,B+.010,-.052,.0060,.0095,.0300)
    g.pr([(.056,B-.006),(.056,y1-.004),(.050,y1),(-.156,y1),(-.156,B-.010),(-.080,B-.012)],.0128,'dark',.0030,seg=3,cut=[port]); g.pr([(.058,B-.004),(.060,B-.018),(.044,.028),(.030,.026),(-.070,.026),(-.080,.018),(-.084,-.012),(-.152,-.018),(-.156,-.010),(-.157,.020),(-.157,B-.008)],.0136,'dark',.0030,seg=3,cut=[slot(sx*.0142,.010-i*.009,-.119,.0010,.0016,.026) for sx in(-1,1) for i in range(3)])
    g.bx((.0136,B+.021,-.056),(.0012,.0016,.0320),'dark',.0006)
    # handguard with slots all round
    H=[(.0210*math.cos(a),B+.003+.0235*math.sin(a)) for a in np.linspace(math.pi/8,2*math.pi+math.pi/8,8,endpoint=False)]; bm=bmesh.new(); a=[bm.verts.new((x,y,-.158)) for x,y in H]; b=[bm.verts.new((x,y,-.478)) for x,y in H]; bm.faces.new(a); bm.faces.new(b[::-1]); [bm.faces.new((a[i],b[i],b[(i+1)%8],a[(i+1)%8])) for i in range(8)]; bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    g.add(bm,'tan',.0022,cut=[pill(sx*.0205,B+.003,-.196-i*.0440,.0050,.0042,.0120) for sx in(-1,1) for i in range(7)]+[pill(sx*.0165,B-.0145,-.196-i*.0440,.0042,.0030,.0110) for sx in(-1,1) for i in range(7)]); g.ln([(-.16,.0148),(-.470,.0148)],'black',0,B+.003,n=16); g.rail(.046,-.474,y1-.0005)
    g.ln([(-.47,.0092),(-.600,.0088),(-.602,.0112),(-.612,.0112),(-.614,.0118),(-.672,.0118),(-.676,.0100),(-.676,.0060),(-.64,.0056)],'steel',0,B,n=28)
    for i in range(4): g.bx((0,B+.002,-.624-i*.0125),(.0124,.0040,.0028),'black',0); g.bx((0,B+.0085,-.624-i*.0125),(.0040,.0042,.0028),'black',0)
    grip(g); guard(g,-.008,-.074,.028,.024); trigger(g)
    # stock
    g.ln([(.054,.0170),(.062,.0170),(.063,.0145),(.232,.0145),(.236,.0120),(.236,0)],'dark',0,B+.004); g.pr([(.150,B+.024),(.292,B+.024),(.300,B+.020),(.300,B-.094),(.290,B-.100),(.276,B-.092),(.262,B-.052),(.190,B-.020),(.158,B-.018),(.146,B-.004)],.0165,'tan',.0050,seg=3,cut=[pill(0,B-.034,.270,.03,.0055,.0050)]+[pill(sx*.0170,B+.005,.222,.0016,.0048,.040) for sx in(-1,1)]); g.bx((0,B-.037,.3055),(.0158,.0580,.0060),'rubber',.0030); g.bx((0,B-.026,.178),(.0060,.0060,.0180),'dark',.0015)
    # angled front grip
    g.pr([(-.205,B-.022),(-.330,B-.022),(-.334,B-.030),(-.300,B-.040),(-.258,B-.078),(-.242,B-.082),(-.228,B-.074),(-.222,B-.050)],.0125,'poly',.0070,seg=4)
    for z,y in((.040,.040),(-.146,.036),(.004,.036),(-.030,.041)): g.pin(z,y,.0034,'steel',.0130)
    g.bx((-.0148,.040,.018),(.0012,.0026,.0105),'bright',.0008,rot={'x':.35}); g.ln([(-.0125,.0048),(-.0150,.0048),(-.0155,.0036),(-.0155,0)],'steel',0,.040,ax='x',z=.026,n=14); g.bx((-.0142,.0435,-.072),(.0012,.0100,.0050),'steel',.0010); g.bx((.0148,.034,-.086),(.0018,.0040,.0050),'steel',.0012)
    g.text('SAFE  SEMI  AUTO',.0046,-.004,.0475,-.01375); g.text('TOY ACES RIFLE No.4',.0074,-.150,.0025+.026,-.01375,'bright'); g.text('CAL .06 PLASTIC',.0052,-.150,.0205,-.01375)
    g.part('bolt').bx((.0090,B+.010,-.052),(.0036,.0086,.0300),'bright',.0012).add(turned([(-.030,.0030),(-.0255,.0030)],'z',10,(.0128,B+.012,0)),'dark',0); g.part('charge').pr([(.054,y1-.010),(.070,y1-.010),(.072,y1-.006),(.054,y1-.003)],.0180,'steel',.0015); g.bx((-.0185,y1-.0070,.060),(.0040,.0032,.0060),'steel',.0012)
    g.part('mag').pr(curved(-.119,.016,.0295,.168,.34,8),.0108,'poly',.0026,cut=[pill(sx*.0112,-.030,-.128,.0012,.0020,.017) for sx in(-1,1)]+[slot(sx*.0112,-.052-i*.018,-.132-i*.0065,.0012,.0028,.021) for sx in(-1,1) for i in range(4)]); g.bx((0,-.1555,-.1505),(.0128,.0062,.0340),'poly',.0026,rot={'x':.31}); rounds(g,-.114,.022,.003,.052,.0050); rounds(g,-.114,.016,-.003,.052,.0050)
    holo(g,-.030,y1+.0055); META['rifle']=dict(muzzle=[0,B,-.680],eject=[.016,B+.010,-.045],sight=[0,y1+.0055+.0335,-.030],kind='holo'); return g
def holo(g,z,y,part='body'): # square window sight. The reticle is drawn by the game
    c=y+.0335; g.part(part).pr([(z+.046,y),(z-.050,y),(z-.050,y+.012),(z-.044,y+.0165),(z+.034,y+.0165),(z+.046,y+.013)],.0150,'dark',.0024,seg=3)
    g.pr([(z-.030,y+.013),(z+.022,y+.013),(z+.022,c+.0170),(z+.016,c+.0215),(z-.024,c+.0215),(z-.030,c+.0170)],.0205,'dark',.0026,seg=3,cut=[solid([(z-.05,c-.0150),(z+.05,c-.0150),(z+.05,c+.0170),(z-.05,c+.0170)],-.0168,.0168)]); g.bx((-.0165,y+.0070,z+.020),(.0024,.0040,.0110),'poly',.0012)
    for i in range(2): g.ln([(.0135,.0042),(.0175,.0042),(.0180,.0032),(.0180,0)],'steel',0,y+.0068,ax='x',z=z-.026+i*.044,n=14)
    g.bx((0,y+.0096,z+.0466),(.0060,.0022,.0008),'red',.0004)
def sniper():
    g=Gun(); y1=B+.020
    g.ln([(.082,.0165),(.080,.0180),(-.150,.0180),(-.154,.0170),(-.20,.0135),(-.700,.0112),(-.702,.0150),(-.712,.0156),(-.800,.0156),(-.806,.0138),(-.806,.0062),(-.76,.0058)],'steel',0,B,n=32,cut=[slot(.0170,B+.004,-.050,.0080,.0095,.0400)]+[slot(math.cos(a)*.0135,B+math.sin(a)*.0135,-.42,.0022,.0022,.20) for a in np.linspace(0,2*math.pi,8,endpoint=False)])
    for i in range(3): g.bx((0,B,-.728-i*.0240),(.0170,.0066,.0060),'black',0)
    # chassis stock
    g.pr([(.084,B-.006),(.100,B-.004),(.110,B-.012),(.330,B-.012),(.338,B-.018),(.338,B-.122),(.326,B-.126),(.310,B-.118),(.250,B-.070),(.130,B-.052),(.080,.018),(.030,.024),(-.056,.024),(-.066,.010),(-.128,.006),(-.140,.016),(-.430,B-.040),(-.438,B-.034),(-.438,B-.010),(-.160,B-.004)],.0195,'olive',.0060,seg=3,cut=[pill(0,B-.040,.225,.05,.0120,.045)]+[pill(sx*.0200,B-.024,-.210-i*.050,.0020,.0052,.0140) for sx in(-1,1) for i in range(4)])
    g.pr([(.150,B-.014),(.158,B+.012),(.166,B+.017),(.290,B+.017),(.300,B+.010),(.304,B-.014)],.0165,'poly',.0070,seg=4); g.bx((0,B-.070,.3440),(.0185,.0540,.0072),'rubber',.0035); grip(g,'olive',.26,.106,.0140); guard(g,-.008,-.066,.026,.024); trigger(g,-.032,.030)
    g.rail(.070,-.140,y1-.003)
    # scope
    y=y1+.040; g.ln([(.150,.0168),(.152,.0210),(.108,.0210),(.100,.0205),(.078,.0150),(.0,.0150),(-.050,.0150),(-.110,.0152),(-.150,.0250),(-.158,.0262),(-.228,.0262),(-.230,.0240),(-.2295,.0232),(-.200,.0225)],'dark',0,y,n=36); g.ln([(.1505,.0180),(.1505,0)],'glass',0,y,n=28); g.ln([(-.2050,.0225),(-.2050,0)],'glass',0,y,n=28)
    g.ln([(.012,.0125),(.014,.0140),(.026,.0140),(.028,.0128),(.028,0)],'dark',0,y,ax='y',z=-.020,n=22) ; g.add(turned([(.012,.0125),(.014,.0140),(.026,.0140),(.028,.0128),(.028,0)],'x',22,(0,y,-.020)),'dark',0); g.add(turned([(-.012,.0125),(-.014,.0140),(-.022,.0140),(-.024,.0128),(-.024,0)],'x',22,(0,y,-.020)),'dark',0)
    for z in(.045,-.090): g.pr([(z-.0095,y1+.001),(z+.0095,y1+.001),(z+.0095,y+.0185),(z-.0095,y+.0185)],.0180,'steel',.0040,seg=3,cut=[turned([(-.4,.0149),(.4,.0149)],'z',24,(0,y,0))]); g.pin(z,y+.008,.0024,'bright',.0176); g.pin(z,y1+.006,.0034,'bright',.0176)
    # folded legs
    g.bx((0,B-.048,-.405),(.0150,.0070,.0140),'steel',.0020)
    for sx in(-1,1): g.ln([(-.400,.0062),(-.235,.0062),(-.233,.0078),(-.222,.0078),(-.220,.0060)],'steel',sx*.0130,B-.056,n=14)
    for z in(.020,-.050): g.pin(z,.034,.0036,'steel',.0186)
    g.text('LONG NAP .338',.0100,-.128,B-.010-.006,-.0197,'white')
    p=g.part('bolt'); p.ln([(.150,.0090),(.148,.0110),(.082,.0110),(.080,.0118),(-.088,.0118)],'bright',0,B,n=20); bm=turned([(0,.0050),(.044,.0044)],'y',12); p.add(bm,'bright',0,rot={'z':-2.05},at=(.006,B,.070)); p.add(turned([(.040,.0050),(.044,.0095),(.052,.0125),(.062,.0118),(.070,.0060),(.071,0)],'y',16),'dark',0,rot={'z':-2.05},at=(.006,B,.070))
    g.part('mag').pr([(-.068,.014),(-.126,.010),(-.128,-.046),(-.070,-.044)],.0122,'poly',.0030,cut=[slot(sx*.0126,-.010-i*.012,-.098,.0012,.0020,.020) for sx in(-1,1) for i in range(3)]); rounds(g,-.096,.020,0,.056,.0058)
    META['sniper']=dict(muzzle=[0,B,-.808],eject=[.020,B+.004,-.040],sight=[0,y,-.02],kind='scope'); return g
def mg():
    g=Gun(); y1=B+.034
    g.pr([(.100,B-.026),(.100,B+.010),(.092,B+.016),(-.170,B+.016),(-.176,B+.010),(-.176,B-.036),(-.150,B-.040),(.060,B-.034)],.0215,'dark',.0032,seg=3,cut=[slot(.0220,B+.002,-.060,.0060,.0080,.0320),slot(-.0220,B+.006,-.105,.0060,.0085,.0300)])
    g.part('cover').pr([(.088,B+.016),(.080,y1-.002),(.070,y1),(-.150,y1),(-.166,y1-.006),(-.172,B+.016)],.0205,'dark',.0034,seg=3,cut=[slot(sx*.0205,B+.026,.05-i*.012,.0016,.006,.0026) for sx in(-1,1) for i in range(4)]); g.rail(.066,-.140,y1-.0005)
    holo(g,-.036,y1+.0055,'cover')
    g.part('body').ln([(-.17,.0190),(-.200,.0190),(-.204,.0110),(-.610,.0105),(-.612,.0150),(-.622,.0155),(-.690,.0135),(-.694,.0120),(-.694,.0066),(-.65,.0060)],'steel',0,B,n=28)
    for i in range(3): g.bx((0,B,-.634-i*.0180),(.0165,.0040,.0050),'black',0)
    bm=turned([(-.20,.0250),(-.520,.0250)],'z',10,(0,B,0)); g.add(bm,'dark',.0016,cut=[turned([(-.7,.0225),(0,.0225)],'z',10,(0,B,0))]+[pill(sx*.0240,B,-.232-i*.0400,.0060,.0062,.0095) for sx in(-1,1) for i in range(7)]+[solid([(-.232-i*.0400-.0150,B+.018),(-.232-i*.0400+.0150,B+.018),(-.232-i*.0400+.0150,B+.03),(-.232-i*.0400-.0150,B+.03)],-.0055,.0055) for i in range(7)]); g.ln([(-.18,.0085),(-.540,.0085),(-.546,.0070),(-.546,0)],'steel',0,B-.0350,n=16)
    g.pr([(-.545,B+.010),(-.560,B+.010),(-.558,B+.060),(-.551,B+.060)],.0022,'dark',.0008); g.bx((0,B+.004,-.5520),(.0140,.0180,.0090),'dark',.0025)
    # carrying handle, legs, stock
    g.bx((.026,B+.026,-.212),(.0150,.0050,.0060),'steel',.0020,rot={'z':.35}); g.ln([(-.205,.0070),(-.208,.0088),(-.230,.0115),(-.312,.0115),(-.316,.0095)],'poly',.038,B+.032,n=16)
    for sx in(-1,1): g.ln([(-.500,.0068),(-.500,.0068),(-.285,.0062),(-.283,.0085),(-.262,.0085),(-.258,.0060)],'steel',sx*.0210,B-.040,n=14)
    g.pr([(.098,B+.006),(.130,B+.010),(.300,B+.010),(.312,B+.004),(.312,B-.092),(.300,B-.100),(.280,B-.090),(.236,B-.046),(.130,B-.030),(.098,B-.026)],.0190,'poly',.0070,seg=3,cut=[pill(0,B-.030,.262,.05,.0090,.0100)]); g.bx((0,B-.043,.3185),(.0180,.0540,.0070),'rubber',.0032)
    grip(g,'poly',.24,.108,.0142,.000,.030); guard(g,-.004,-.066,.022,.024); trigger(g,-.030,.026)
    for z in(.080,.010,-.130): g.pin(z,B-.022,.0040,'steel',.0210)
    g.text('GRUDGE',.0150,-.020,B-.012,-.02175,'bright'); g.text('BELT FED TOY  5.56mm TALL',.0052,-.076,B-.024,-.02175)
    g.part('charge').add(turned([(.020,.0045),(.034,.0045),(.036,.0062),(.052,.0062),(.054,.0046),(.054,0)],'x',14,(0,B-.012,-.110)),'steel',0); g.part('bolt').bx((.0165,B+.002,-.060),(.0035,.0072,.0320),'bright',.0012)
    # ammunition box and the belt feeding in from the left
    g.part('mag').pr([(-.048,B-.044),(-.158,B-.044),(-.164,B-.050),(-.164,B-.152),(-.156,B-.160),(-.052,B-.160),(-.044,B-.152),(-.044,B-.050)],.0400,'olive',.0050,x=-.008,seg=3,cut=[slot(-.0490,B-.080-i*.024,-.104,.0014,.0040,.046) for i in range(3)]); g.text('60',.0300,-.122,B-.146,-.0482,'white')
    g.part('belt')
    for i in range(8): a=i/7*1.45; x=-.022-.030*math.sin(a) if i<8 else 0; q=B+.008-.060*(1-math.cos(a*.92)); rounds(g,-.105,q,x,.056,.0052); g.bx((x,q,-.098),(.0058,.0056,.0050),'dark',.0012)
    META['mg']=dict(muzzle=[0,B,-.698],eject=[.024,B+.002,-.055],sight=[0,y1+.0055+.0335,-.036],kind='holo'); return g
def mosin(): # a long wooden bolt-action rifle with open sights
    g=Gun(); rs=B+.0285
    # barrel and receiver, open on top for the clip
    g.ln([(-.095,.0162),(-.128,.0158),(-.150,.0128),(-.230,.0112),(-.560,.0092),(-.835,.0084),(-.838,.0074),(-.838,.0050),(-.80,.0046)],'steel',0,B,n=32)
    g.ln([(.072,.0120),(.068,.0160),(.040,.0166),(-.096,.0166)],'steel',0,B,n=30,cut=[slot(0,B+.0140,-.0420,.0098,.0140,.0420),slot(.0140,B+.0060,.0080,.0120,.0062,.0120),turned([(-.4,.0100),(.4,.0100)],'z',20,(0,B,0)),slot(0,B+.0160,.0400,.0058,.0120,.0480)])
    g.bx((-.0150,B+.0060,-.042),(.0020,.0070,.0420),'steel',.0010); g.pr([(.004,B+.0120),(-.004,B+.0200),(-.0085,B+.0200),(-.0085,B+.0120)],.0110,'steel',.0008,cut=[slot(0,B+.0190,-.004,.0066,.0050,.02)]) # clip guide
    # stock: one long piece, thin at the wrist
    top=B-.0030; P=[(-.7050,top),(-.7120,top-.007),(-.7060,top-.0190),(-.560,top-.0225),(-.300,top-.0280),(-.130,top-.0325),(-.112,top-.0330),(-.048,top-.0330),(.004,top-.0350),(.040,top-.0430),(.078,top-.0560),(.120,top-.0740),(.200,top-.0930),(.330,top-.1180),(.338,top-.1130),(.342,top-.0180),(.334,top-.0090),(.260,top-.0060),(.170,top-.0080),(.118,top-.0140),(.092,top-.0150),(.072,top-.0060),(.064,top)]
    g.pr(P,.0182,'walnut',.0098,seg=5,cut=[slot(0,B-.024,-.079,.0092,.03,.0290),pill(0,top-.0600,.268,.05,.0062,.0110),pill(0,top-.0145,-.470,.05,.0040,.0100)])
    g.ln([(-.250,.0128),(-.256,.0152),(-.640,.0132),(-.645,.0118)],'walnut',0,B+.0006,n=26) # wood over the barrel
    g.pr([(.330,top-.1200),(.3410,top-.1190),(.3465,top-.0160),(.3420,top-.0070),(.3300,top-.0060)],.0186,'steel',.0030,seg=3)
    for sx in(-1,1):
        for z,y,w in((.268,top-.0600,.0182),(-.470,top-.0145,.0170)): g.add(pill(sx*(w+.0002),y,z,.0012,.0082,.0120),'steel',.0005,cut=[pill(sx*(w+.0002),y,z,.004,.0058,.0108)])
    for z,h in((-.330,.0),(-.610,.0)): g.bx((0,B-.0085,z),(.0192,.0245,.0062),'dark',.0075,seg=4); g.add(turned([(.0190,.0032),(.0212,.0032),(.0216,.0022),(.0216,0)],'x',12,(0,B-.0150,z)),'steel',0)
    g.ln([(-.700,.0028),(-.792,.0028),(-.7925,.0040),(-.804,.0040),(-.8045,.0028),(-.8045,0)],'steel',0,B-.0170,n=12)
    # rear sight: a leaf on a ramp, with numbers
    g.pr([(-.148,B+.0100),(-.246,B+.0095),(-.246,B+.0150),(-.206,B+.0205),(-.152,B+.0178)],.0098,'steel',.0009); g.pr([(-.150,B+.0186),(-.236,B+.0212),(-.236,B+.0236),(-.158,B+.0216),(-.156,rs),(-.150,rs)],.0072,'dark',.0005,cut=[slot(0,rs+.0004,-.153,.0025,.0044,.01)])
    for i in range(7): g.bx((-.0050,B+.0232-(i*.00022),-.176-i*.0085),(.0014,.0003,.0005),'white',0)
    # front sight: a post in a ring
    g.bx((0,B+.0100,-.812),(.0052,.0046,.0110),'steel',.0012); g.add(turned([(B+.0110,.0024),(B+.0288,.0019),(B+.0288,0)],'y',12,(0,0,-.812)),'dark',0); g.add(turned([(-.8020,.0142),(-.8220,.0142),(-.8220,.0126),(-.8020,.0126),(-.8020,.0142)],'z',30,(0,B+.0262,0),True),'steel',0)
    # magazine, guard and trigger
    g.pr([(-.049,top-.0300),(-.109,top-.0300),(-.1085,top-.0560),(-.1020,top-.0800),(-.0940,top-.0840),(-.0680,top-.0660),(-.0520,top-.0480)],.0088,'dark',.0022,seg=3); guard(g,.012,-.052,top-.0325,.0270,'dark',.0058); trigger(g,-.028,top-.0320,'steel')
    for z in(-.118,.016): g.add(turned([(top-.0365,.0044),(top-.0350,.0044),(top-.0340,.0044)],'y',14,(0,0,z)),'steel',0)
    g.text('91/30',.0068,-.128,B+.0036,-.0163,'white'); g.text('NEVER MISSES  1943',.0040,-.128,B-.0014,-.0166,'white')
    p=g.part('bolt'); p.ln([(.076,.0094),(-.070,.0094),(-.074,.0080),(-.074,0)],'bright',0,B,n=22); p.ln([(.076,.0112),(.078,.0126),(.100,.0126),(.103,.0104),(.103,0)],'steel',0,B,n=20,cut=[slot(math.cos(a)*.0130,B+math.sin(a)*.0130,.09,.0011,.0011,.02) for a in np.linspace(0,2*math.pi,12,endpoint=False)]); p.bx((.0110,B+.0005,-.0300),(.0045,.0048,.0400),'bright',.0012)
    p.add(turned([(.006,.0062),(.022,.0056),(.044,.0050),(.0500,.0056),(.0540,.0082),(.0600,.0104),(.0670,.0104),(.0730,.0078),(.0755,.0040),(.0758,0)],'x',20,(0,B-.0010,.0060)),'bright',0)
    p=g.part('clip'); p.pr([(-.0125,B+.0110),(-.0110,B+.0110),(-.0110,B+.0760),(-.0125,B+.0760)],.0072,'steel',.0002); [p.pr([(-.0175,B+.0110),(-.0120,B+.0110),(-.0120,B+.0760),(-.0175,B+.0760)],.0006,'steel',0,x=sx*.0068) for sx in(-1,1)]
    p=g.part('rounds')
    for i in range(5):
        y=B+.0150+i*.0122; z=-.0140; p.add(turned([(z,0),(z,.0062),(z-.0016,.0062),(z-.0018,.0050),(z-.0030,.0050),(z-.0034,.0060),(z-.0400,.0054),(z-.0450,.0042),(z-.0540,.0041)],'z',14,(0,y,0)),'brass',0); p.add(turned([(z-.0535,.0039),(z-.0620,.0036),(z-.0740,.0014),(z-.0760,0)],'z',12,(0,y,0)),'copper',0)
    META['mosin']=dict(muzzle=[0,B,-.840],eject=[.012,B+.010,-.030],sight=[0,B+.0290,-.812],rear=.02,kind='iron',knob=[.062,B-.001,.006],lift=1.5,throw=.082); return g
def double(): # two barrels side by side that break open on a hinge
    g=Gun(); y=B+.0060; ox=.0124; zb=-.0450; wt=B-.0135
    # action: standing breech, flat below the barrels, side plates, tang
    g.pr([(.058,B-.0250),(.050,B-.0050),(.030,B+.0085),(-.004,B+.0190),(-.020,B+.0215),(zb+.0006,B+.0215),(zb+.0006,wt),(-.0920,wt-.0010),(-.0975,wt-.0060),(-.0960,B-.0300),(-.0800,B-.0370),(-.0200,B-.0390),(.0200,B-.0400),(.0500,B-.0400)],.0232,'nickel',.0062,seg=4)
    for sx in(-1,1):
        g.add(solid([(.036,B-.0060),(.022,B+.0030),(-.030,B+.0070),(-.036,B-.0060),(-.034,B-.0230),(.020,B-.0290),(.040,B-.0220)],sx*.0226,sx*.0246),'steel',.0008); g.pin(.026,B-.0150,.0030,'nickel',.0247); g.pin(-.026,B-.0060,.0024,'nickel',.0247); g.add(turned([(sx*.0246,.0050),(sx*.0252,.0050),(sx*.0256,.0036),(sx*.0256,0)],'x',16,(0,B-.0100,.0040)),'nickel',0)
        for i in range(5): a=i*.9; g.add(turned([(sx*.0246,.0066+i*.0012),(sx*.0250,.0066+i*.0012),(sx*.0250,.0061+i*.0012),(sx*.0246,.0061+i*.0012)],'x',18,(0,B-.0145,-.0120-i*.0020),True),'nickel',0) if i%2==0 else None
        g.add(turned([(zb-.0004,.0036),(zb+.0010,.0036)],'z',12,(sx*ox,y,0)),'dark',0); g.add(turned([(zb-.0010,.0011),(zb+.0010,.0011)],'z',8,(sx*ox,y,0)),'bright',0)
    # stock with a checkered wrist
    g.pr([(.040,B-.0080),(.066,B-.0140),(.110,B-.0230),(.142,B-.0180),(.300,B-.0250),(.314,B-.0300),(.322,B-.1420),(.312,B-.1470),(.240,B-.1200),(.160,B-.0900),(.112,B-.0720),(.078,B-.0590),(.050,B-.0470),(.032,B-.0400)],.0196,'walnut',.0125,seg=5); g.bx((0,B-.0870,.3225),(.0196,.0580,.0050),'rubber',.0040)
    for sx in(-1,1):
        for i in range(8):
            for j in range(-2,3): zz=.0700+i*.0072+(j%2)*.0036; g.bx((sx*.0191,B-.0355-(zz-.066)*.27-j*.0046,zz),(.0008,.0012,.0012),'walnut',0,rot={'x':.78+.27})
    guard(g,.014,-.056,B-.0370,.0280,'nickel',.0058); trigger(g,-.024,B-.0370,'steel'); g.pr(bent([(.000,B-.0370),(.0022,B-.0450),(.0008,B-.0530),(-.0034,B-.0580)],.0040),.0030,'steel',.0010)
    g.text('LAST SLICE',.0066,-.0320,B-.0215,-.0247,'dark')
    # what swings: barrels, rib, lump, forend
    p=g.part('barrels')
    for sx in(-1,1): p.add(turned([(zb,.0098),(zb,.0146),(-.075,.0144),(-.150,.0128),(-.330,.0116),(-.578,.0110),(-.580,.0104),(-.580,.0092),(-.120,.0092),(-.112,.0098),(zb,.0098)],'z',34,(sx*ox,y,0),True),'steel',0)
    p.pr([(-.047,y+.0085),(-.577,y+.0055),(-.577,y+.0118),(-.047,y+.0158)],.0050,'dark',.0008); p.pr([(-.090,y-.0040),(-.575,y-.0040),(-.575,y-.0090),(-.090,y-.0120)],.0036,'dark',.0006)
    for i in range(30): p.bx((0,y+.0159-(i*.0166+.004)*.0076,-.052-i*.0166),(.0044,.0004,.0009),'black',0)
    p.pr([(-.535,y+.0100),(-.577,y+.0100),(-.577,y+.0185),(-.560,y+.0185)],.0026,'dark',.0006); p.add(turned([(0,.0),(.0010,.0020),(.0028,.0030),(.0046,.0020),(.0056,0)],'y',14,(0,y+.0180,-.570)),'brass',0)
    p.pr([(-.0470,y-.0090),(-.0860,y-.0090),(-.0860,B-.0310),(-.0600,B-.0310),(-.0500,B-.0220)],.0058,'steel',.0012); p.bx((0,y-.0010,zb-.0020),(.0105,.0060,.0018),'bright',.0006)
    p.pr([(-.0990,B-.0120),(-.1010,B-.0340),(-.1500,B-.0375),(-.2600,B-.0330),(-.3080,B-.0200),(-.3120,B-.0060),(-.3000,B+.0010),(-.1000,B+.0010)],.0225,'walnut',.0115,seg=5)
    for sx in(-1,1):
        for i in range(14):
            for j in range(3): p.bx((sx*.0220,B-.0125-j*.0058,-.128-i*.0092-(j%2)*.0046),(.0009,.0013,.0013),'walnut',0,rot={'x':.78})
    p.pr([(-.0975,B-.0110),(-.1030,B-.0110),(-.1050,B-.0350),(-.0980,B-.0330)],.0205,'nickel',.0030); p.add(turned([(B-.0385,.0052),(B-.0360,.0052)],'y',16,(0,0,-.205)),'brass',0)
    p=g.part('shells')
    for sx in(-1,1): p.add(turned([(zb+.0012,0),(zb+.0012,.0022),(zb+.0008,.0088),(zb,.0106),(zb-.0016,.0106),(zb-.0018,.0092),(zb-.0170,.0092)],'z',18,(sx*ox,y,0)),'brass',0); p.add(turned([(zb-.0168,.0090),(zb-.0600,.0090),(zb-.0640,.0070),(zb-.0640,0)],'z',18,(sx*ox,y,0)),'red',0)
    g.part('lever').pr([(.0360,B+.0175),(.0300,B+.0190),(-.0060,B+.0225),(-.0130,B+.0225),(-.0130,B+.0200),(.0300,B+.0125),(.0360,B+.0130)],.0042,'bright',.0012).add(turned([(B+.0195,.0062),(B+.0232,.0062),(B+.0240,.0050),(B+.0240,0)],'y',18,(0,0,-.0080)),'bright',0)
    H=[(.0078,B-.0080),(-.0030,B-.0080),(-.0058,B+.0060),(-.0130,B+.0165),(-.0210,B+.0210),(-.0205,B+.0262),(-.0110,B+.0250),(-.0020,B+.0258),(.0052,B+.0335),(.0118,B+.0350),(.0136,B+.0318),(.0076,B+.0230),(.0062,B+.0110)]
    g.part('hamL').pr(H,.0034,'steel',.0011,x=-.0208); g.part('hamR').pr(H,.0034,'steel',.0011,x=.0208)
    META['double']=dict(muzzle=[0,y,-.584],eject=[0,B+.012,-.030],sight=[0,y+.0222,-.570],rear=.01,kind='bead',hinge=[wt-.0080,-.0880],pin=[0,B-.0050,.0020]); return g
def ring(z0,z1,r0,r1,c,n=26): return turned([(z0,r1),(z1,r1),(z1,r0),(z0,r0),(z0,r1)],'z',n,c,True) # a short tube
def tommy(): # the gangster's favourite: a drum below, two wooden grips, fins on the barrel
    g=Gun(); y1=B+.0200
    g.pr([(.074,B-.0200),(.074,B+.0150),(.066,y1),(-.168,y1),(-.176,B+.0130),(-.176,B-.0200)],.0146,'steel',.0024,seg=3,cut=[slot(.0140,B+.0080,-.0620,.0060,.0085,.0260),slot(0,y1,-.0750,.0034,.0060,.0600)]); g.pr([(.084,B-.0180),(.080,.0300),(.050,.0240),(-.066,.0240),(-.084,.0240),(-.092,.0300),(-.142,.0320),(-.142,B-.0180)],.0128,'steel',.0024,seg=3)
    F=[(-.172,.0100)]; [F.extend([(-.178-i*.0052,.0098),(-.1784-i*.0052,.0138),(-.1806-i*.0052,.0138),(-.1810-i*.0052,.0098)]) for i in range(19)]; g.ln(F+[(-.282,.0100),(-.284,.0086),(-.396,.0080)],'steel',0,B,n=30); g.ln([(-.392,.0104),(-.396,.0136),(-.446,.0142),(-.450,.0128),(-.450,.0072),(-.42,.0066)],'dark',0,B,n=30,cut=[slot(0,B+.0140,-.4060-i*.0098,.0100,.0090,.0024) for i in range(4)])
    g.pr([(-.4280,B+.0100),(-.4480,B+.0100),(-.4460,B+.0320),(-.4400,B+.0320),(-.4360,B+.0180)],.0021,'dark',.0006); g.pr([(.058,y1-.001),(.030,y1-.001),(.030,y1+.0040),(.0440,y1+.0060),(.0460,B+.0350),(.0530,B+.0350),(.058,y1+.0060)],.0105,'dark',.0010,cut=[slot(0,B+.0345,.05,.0022,.0044,.02)])
    # wood: grips and stock
    grip(g,'walnut',.24,.106,.0142,-.004,.034,.042,.0098); t=.018; f=lambda k,o:(-.2140-k*t+o,B-.0220-k*.096); g.pr([f(0,-.002),f(.10,.0010),f(.22,-.0035),f(.34,.0010),f(.46,-.0035),f(.58,.0010),f(.70,-.0035),f(.84,.0005),f(1,-.0040),f(1.02,-.034),f(.80,-.0400),f(.40,-.0390),f(0,-.0370)][::-1],.0138,'walnut',.0098,seg=5)
    g.pr([(-.170,B-.0125),(-.262,B-.0125),(-.262,B-.0230),(-.176,B-.0230)],.0076,'steel',.0016); g.pr([(.070,B-.0030),(.118,B-.0140),(.330,B-.0450),(.342,B-.0520),(.344,B-.1560),(.332,B-.1620),(.220,B-.1080),(.130,B-.0640),(.080,B-.0400)],.0182,'walnut',.0112,seg=5); g.pr([(.330,B-.1640),(.3460,B-.1590),(.3480,B-.0500),(.3340,B-.0420)],.0186,'steel',.0030,seg=3)
    guard(g,-.008,-.074,.026,.027,'steel',.0060); trigger(g,-.034,.026); g.pin(.040,B-.0060,.0034,'dark',.0146); g.pin(-.1300,B-.0060,.0030,'dark',.0146); g.bx((-.0158,.0410,.0140),(.0014,.0030,.0110),'bright',.0010,rot={'x':.35}); g.bx((-.0158,.0430,-.0160),(.0014,.0026,.0080),'bright',.0010,rot={'x':-.2})
    g.text('CHATTERBOX',.0104,-.150,B-.0010,-.0149,'bright')
    g.part('bolt').add(turned([(y1-.004,.0036),(y1+.0040,.0036),(y1+.0044,.0068),(y1+.0110,.0072),(y1+.0120,.0056),(y1+.0120,0)],'y',18,(0,0,-.1080)),'steel',0,cut=[slot(0,y1+.012,-.108,.0016,.0040,.02)]); g.bx((.0098,B+.0080,-.0620),(.0040,.0070,.0270),'bright',.0010)
    c=(0,-.0160,-.1080); p=g.part('mag'); p.add(turned([(-.0225,.0),(-.0225,.0560),(-.0205,.0600),(-.0060,.0610),(-.0050,.0600),(.0050,.0600),(.0060,.0610),(.0205,.0600),(.0225,.0560),(.0225,0)],'x',46,c),'steel',.0004)
    for sx in(-1,1):
        p.add(turned([(sx*.0224,.0470),(sx*.0242,.0460),(sx*.0242,.0360),(sx*.0224,.0350)],'x',46,c),'dark',0); p.add(turned([(sx*.0224,.0170),(sx*.0250,.0160),(sx*.0250,0)],'x',24,c),'dark',0)
        for i in range(6): a=i*math.pi/3+.3; p.bx((sx*.0232,c[1]+math.sin(a)*.0265,c[2]+math.cos(a)*.0265),(.0012,.0022,.0085),'dark',.0006,rot={'x':-a})
    p.bx((0,B-.0190,-.1080),(.0100,.0140,.0220),'steel',.0016); rounds(p,-.1060,B-.0060,0,.030,.0052); p.bx((-.0262,c[1],c[2]),(.0016,.0030,.0140),'bright',.0008,rot={'x':.6})
    META['tommy']=dict(muzzle=[0,B,-.454],eject=[.016,B+.008,-.055],sight=[0,B+.0330,-.4400],rear=.05,kind='iron'); return g
def lever(): # a brass-framed repeater worked by the big loop round your fingers
    g=Gun(); top=B+.0165; by=B+.0050
    g.pr([(.052,B-.0300),(.048,B+.0060),(.036,top),(-.110,top),(-.110,B-.0340),(-.0620,B-.0370),(.030,B-.0370)],.0146,'brass',.0030,seg=4,cut=[slot(0,top,-.0220,.0072,.0085,.0560),slot(0,B+.0100,.0420,.0042,.0200,.0100)])
    for sx in(-1,1): g.add(solid([(.030,B-.0060),(-.060,B-.0020),(-.092,B-.0090),(-.092,B-.0240),(-.050,B-.0290),(.018,B-.0280),(.034,B-.0180)],sx*.0145,sx*.0154),'brass',.0006); g.pin(.022,B-.0160,.0026,'steel',.0154); g.pin(-.0980,B-.0160,.0022,'steel',.0154); g.pin(-.0560,B-.0320,.0030,'steel',.0144)
    g.add(pill(.0152,B-.0180,-.0340,.0010,.0066,.0110),'steel',.0008)
    g.add(turned([(-.108,.0128),(-.620,.0112),(-.6215,.0100),(-.6215,.0056),(-.58,.0052)],'z',8,(0,by,0)),'steel',.0004); g.ln([(-.108,.0088),(-.588,.0088),(-.590,.0078),(-.590,0)],'steel',0,B-.0185,n=22); g.pr([(-.110,by-.0010),(-.112,B-.0310),(-.200,B-.0330),(-.302,B-.0300),(-.306,by-.0040),(-.302,by+.0010)],.0172,'walnut',.0098,seg=5)
    for z in(-.3060,-.5600): g.bx((0,(by+B-.0185)/2,z),(.0136 if z<-.4 else .0178,.0245 if z<-.4 else .0230,.0052),'brass',.0080,seg=4)
    g.pr([(-.140,by+.0095),(-.170,by+.0092),(-.170,by+.0128),(-.156,by+.0140),(-.1540,B+.0285),(-.1490,B+.0285),(-.1480,by+.0130)],.0078,'dark',.0007,cut=[slot(0,B+.0290,-.152,.0026,.0050,.01)]); g.pr([(-.584,by+.0090),(-.612,by+.0090),(-.610,B+.0280),(-.603,B+.0280)],.0018,'dark',.0005); g.add(turned([(-.6052,.0024),(-.6030,.0024),(-.6030,0)],'z',12,(0,B+.0276,0)),'brass',0)
    # straight stock with a curved brass butt
    g.pr([(.046,B-.0010),(.074,B-.0080),(.120,B-.0170),(.162,B-.0140),(.318,B-.0300),(.330,B-.0350),(.3240,B-.0620),(.3230,B-.0900),(.3330,B-.1380),(.322,B-.1430),(.205,B-.1000),(.130,B-.0660),(.082,B-.0480),(.044,B-.0370)],.0174,'walnut',.0112,seg=5); g.pr([(.326,B-.0310),(.335,B-.0340),(.3290,B-.0620),(.3280,B-.0900),(.3380,B-.1390),(.330,B-.1430),(.3215,B-.0900),(.3225,B-.0620)],.0178,'brass',.0020)
    trigger(g,-.022,B-.0360,'steel'); g.text('HIGH NOON',.0110,-.0860,B-.0200,-.0156,'dark'); g.text('16 SHOT WONDER',.0044,-.560,by-.0020,-.0112,'white') if False else None
    p=g.part('loop'); pv=(-.0560,B-.0340); p.pr(bent([(-.0600,B-.0330),(-.0600,B-.0520),(-.0520,B-.0620),(-.0100,B-.0630),(.0000,B-.0570),(.0040,B-.0420)],.0050),.0060,'steel',.0014); p.pr(bent([(-.0040,B-.0600),(.0060,B-.0800),(.0240,B-.1000),(.0520,B-.1080),(.0800,B-.1010),(.0980,B-.0820),(.1000,B-.0620),(.0900,B-.0530),(.0400,B-.0440),(.0040,B-.0440)],.0056),.0068,'steel',.0018,seg=3); p.bx((0,B-.0310,-.0560),(.0056,.0070,.0080),'steel',.0016)
    g.part('hammer').pr([(.0320,B-.0140),(.0300,B+.0060),(.0270,B+.0170),(.0300,B+.0250),(.0380,B+.0260),(.0460,B+.0320),(.0530,B+.0330),(.0540,B+.0290),(.0460,B+.0200),(.0440,B+.0060),(.0430,B-.0140)],.0036,'steel',.0010)
    g.part('bolt').bx((0,B+.0120,-.0240),(.0066,.0056,.0540),'bright',.0014); g.part('round').add(turned([(.0220,0),(.0220,.0062),(.0204,.0062),(.0200,.0054),(-.0160,.0052)],'z',14),'brass',0).add(turned([(-.0156,.0050),(-.0230,.0046),(-.0270,.0030),(-.0275,0)],'z',12),'copper',0)
    META['lever']=dict(muzzle=[0,by,-.624],eject=[.004,B+.022,-.030],sight=[0,B+.0276,-.603],rear=0,kind='iron',pivot=[pv[1],pv[0]],pin=[0,B-.0080,.0380]); return g
def garand(): # eight quick shots, and the clip sings when it jumps out
    g=Gun(); top=B-.0040; sy=B+.0300
    g.ln([(-.100,.0150),(-.130,.0140),(-.200,.0110),(-.600,.0086),(-.602,.0076),(-.602,.0046),(-.56,.0042)],'steel',0,B,n=28); g.pr([(.066,B-.0080),(.066,B+.0080),(.056,B+.0120),(.016,B+.0120),(.010,B+.0060),(-.092,B+.0060),(-.098,B+.0120),(-.118,B+.0130),(-.124,B+.0080),(-.124,B-.0100)],.0180,'steel',.0024,seg=3,cut=[slot(0,B+.0120,-.0420,.0104,.0220,.0460)])
    P=[(-.302,top),(-.306,top-.0100),(-.299,top-.0260),(-.120,top-.0340),(-.050,top-.0360),(.008,top-.0380),(.036,top-.0580),(.054,top-.0760),(.074,top-.0790),(.094,top-.0680),(.200,top-.0920),(.316,top-.1180),(.327,top-.1130),(.332,top-.0230),(.322,top-.0120),(.200,top-.0090),(.120,top-.0180),(.088,top-.0160),(.068,top-.0040),(.060,top)]
    g.pr(P,.0184,'walnut',.0102,seg=5,cut=[slot(0,B,-.045,.0110,.04,.0470)]); g.pr([(.318,top-.1200),(.3300,top-.1150),(.3360,top-.0210),(.3240,top-.0100),(.3180,top-.0110)],.0188,'steel',.0028,seg=3)
    g.ln([(-.140,.0130),(-.145,.0170),(-.300,.0158),(-.302,.0140)],'walnut',0,B+.0010,n=26); g.ln([(-.318,.0140),(-.322,.0172),(-.500,.0150),(-.504,.0130)],'walnut',0,B-.0030,n=26); g.bx((0,B-.0060,-.3100),(.0186,.0230,.0070),'steel',.0085,seg=4)
    g.ln([(-.500,.0100),(-.506,.0128),(-.584,.0128),(-.588,.0112),(-.5885,0)],'steel',0,B-.0180,n=24); g.bx((0,B-.0040,-.5160),(.0126,.0170,.0080),'steel',.0060,seg=3); g.bx((0,B-.0040,-.5760),(.0126,.0170,.0090),'steel',.0060,seg=3); g.bx((0,B-.0340,-.5560),(.0044,.0060,.0120),'steel',.0012)
    # front post between two wings, rear peep
    g.bx((0,B+.0110,-.5740),(.0070,.0040,.0110),'steel',.0014); g.pr([(-.570,B+.0120),(-.578,B+.0120),(-.577,sy-.0004),(-.573,sy-.0004)],.0015,'dark',.0003); [g.pr([(-.562,B+.0120),(-.586,B+.0120),(-.582,B+.0330),(-.568,B+.0330)],.0011,'steel',.0004,rot={'z':-sx*.24},at=(sx*.0098,-.0010,0)) for sx in(-1,1)]
    g.pr([(.062,B+.0100),(.030,B+.0100),(.030,B+.0190),(.036,B+.0230),(.054,B+.0230),(.062,B+.0180)],.0150,'dark',.0018,cut=[slot(0,B+.0260,.046,.0095,.0080,.05)]); g.add(ring(.0460,.0500,.0030,.0098,(0,sy,0)),'dark',0); g.bx((0,B+.0190,.0480),(.0050,.0060,.0022),'dark',.0006)
    for sx in(-1,1): g.add(turned([(sx*.0148,.0070),(sx*.0200,.0072),(sx*.0212,.0060),(sx*.0212,0)],'x',18,(0,B+.0165,.0460)),'dark',0)
    guard(g,.006,-.060,top-.0370,.0270,'steel',.0062); trigger(g,-.026,top-.0360); g.text('RIFLE  CAL .06',.0052,.0200,B+.0010,-.0184,'white') if False else None; g.text('PING',.0120,-.0100,top-.0300,-.0187,'dark')
    p=g.part('bolt'); p.ln([(.008,.0088),(-.086,.0088),(-.090,.0070),(-.090,0)],'bright',0,B+.0050,n=20); p.pr([(-.012,B+.0030),(-.150,B-.0040),(-.150,B-.0110),(-.012,B-.0080)],.0024,'steel',.0010,x=.0206); p.pr([(.002,B-.0060),(.002,B+.0110),(-.010,B+.0140),(-.022,B+.0120),(-.026,B-.0060)],.0046,'steel',.0022,x=.0250,seg=3); p.pr([(-.004,B+.0040),(-.012,B+.0090),(-.018,B+.0040)],.0090,'steel',.0012,x=.0350)
    p=g.part('clip'); p.pr([(-.0060,B+.0080),(-.0040,B+.0080),(-.0040,B+.0520),(-.0060,B+.0520)],.0096,'dark',.0004); [p.pr([(-.0200,B+.0080),(-.0050,B+.0080),(-.0050,B+.0500),(-.0140,B+.0500)],.0007,'dark',.0002,x=sx*.0096) for sx in(-1,1)]
    for i in range(4):
        for sx in(-1,1): y=B+.0130+i*.0104+(sx>0)*.0050; z=-.0070; p.add(turned([(z,0),(z,.0054),(z-.0014,.0054),(z-.0016,.0044),(z-.0028,.0044),(z-.0032,.0052),(z-.0370,.0048),(z-.0410,.0038),(z-.0480,.0037)],'z',12,(sx*.0046,y,0)),'brass',0); p.add(turned([(z-.0478,.0036),(z-.0570,.0030),(z-.0680,.0004)],'z',10,(sx*.0046,y,0)),'copper',0)
    META['garand']=dict(muzzle=[0,B,-.604],eject=[.016,B+.014,-.030],sight=[0,sy,-.5750],rear=.048,kind='iron',knob=[.036,B+.006,-.012]); return g
def minigun(): # six barrels, one motor, no manners
    g=Gun(); cy=B+.0040; R=.0225
    g.ln([(.074,.0200),(.070,.0330),(.056,.0370),(.000,.0380),(-.004,.0410),(-.060,.0410),(-.064,.0380),(-.104,.0380),(-.110,.0420),(-.128,.0420),(-.132,.0340),(-.132,.0100)],'dark',0,cy,n=44,cut=[pill(math.cos(a)*.0400,cy+math.sin(a)*.0400,-.0840,.0070,.0040,.0090) for a in np.linspace(0,2*math.pi,8,endpoint=False)+.2]); g.ln([(.0725,.0170),(.0760,.0160),(.0760,0)],'steel',0,cy,n=26)
    for i in range(6): a=i*math.pi/3+.5; g.add(turned([(.0560,.0030),(.0600,.0030),(.0600,0)],'z',10,(math.cos(a)*.0330,cy+math.sin(a)*.0330,.0120)),'bright',0)
    # motor, handle, sights
    g.ln([(.050,.0160),(.046,.0185),(-.040,.0185),(-.044,.0160),(-.044,0)],'olive',.0440,cy+.0250,n=26); g.ln([(.050,.0160),(.054,.0120),(.054,0)],'dark',.0440,cy+.0250,n=20); g.bx((.0310,cy+.0170,.0040),(.0110,.0100,.0240),'dark',.0030)
    g.pr([(.030,cy+.0340),(.018,cy+.0340),(.010,cy+.0760),(.018,cy+.0820)],.0060,'steel',.0018); g.pr([(-.092,cy+.0340),(-.104,cy+.0340),(-.096,cy+.0820),(-.086,cy+.0760)],.0060,'steel',.0018); g.ln([(.020,.0060),(.018,.0100),(-.092,.0100),(-.094,.0060)],'rubber',0,cy+.0800,n=20); g.pr([(-.110,cy+.0400),(-.122,cy+.0400),(-.119,cy+.1000),(-.114,cy+.1000)],.0018,'dark',.0005); g.pr([(.036,cy+.0360),(.026,cy+.0360),(.026,cy+.1000),(.032,cy+.1000)],.0085,'dark',.0008,cut=[slot(0,cy+.1010,.03,.0030,.0090,.02)])
    grip(g,'rubber',.18,.106,.0140,-.004,.024,.042,.0085); g.pr([(.050,.0300),(-.092,.0300),(-.092,.0190),(-.060,.0150),(.046,.0180)],.0150,'dark',.0030,seg=3); guard(g,-.008,-.070,.0160,.0270,'dark',.0060); trigger(g,-.034,.0170,'red')
    g.pr([(-.146,B-.0260),(-.186,B-.0260),(-.188,B-.0380),(-.184,B-.1100),(-.178,B-.1160),(-.154,B-.1160),(-.148,B-.1080)],.0142,'rubber',.0088,seg=4); g.pr([(-.100,B-.0220),(-.192,B-.0220),(-.192,B-.0320),(-.100,B-.0380)],.0110,'dark',.0024); g.add(ring(-.1880,-.1720,.0345,.0390,(0,cy,0),40),'dark',0); [g.bx((sx*.0260,cy-.0270,-.1500),(.0040,.0040,.0360),'dark',.0010) for sx in(-1,1)]
    g.text('SPIN CYCLE',.0140,-.1010,cy-.0050,-.0412,'white'); g.text('1400 PER MINUTE',.0052,-.1010,cy-.0150,-.0412,'white')
    p=g.part('drum'); 
    for i in range(6): a=i*math.pi/3; p.ln([(-.128,.0070),(-.300,.0066),(-.560,.0060),(-.562,.0052),(-.562,.0036),(-.53,.0034)],'steel',math.cos(a)*R,cy+math.sin(a)*R,n=14)
    for z,h,r in((-.150,.0060,.0330),(-.330,.0050,.0318),(-.520,.0070,.0318)): p.add(turned([(z+h,.0060),(z+h,r-.0012),(z+h-.0012,r),(z-h+.0012,r),(z-h,r-.0012),(z-h,.0060)],'z',40,(0,cy,0)),'dark',0)
    p.ln([(-.120,.0075),(-.545,.0075),(-.548,0)],'dark',0,cy,n=14)
    p=g.part('mag'); p.pr([(-.018,B-.0580),(-.128,B-.0580),(-.134,B-.0640),(-.134,B-.1660),(-.126,B-.1740),(-.024,B-.1740),(-.016,B-.1660),(-.016,B-.0640)],.0440,'olive',.0050,x=-.0140,seg=3,cut=[slot(-.0590,B-.0860-i*.026,-.075,.0014,.0040,.048) for i in range(4)]); p.text('150',.0300,-.112,B-.1560,-.0588,'white')
    g.part('belt'); 
    for i in range(9): a=i/8*1.5; x=-.034-.026*math.sin(a); q=B-.0060-.052*(1-math.cos(a)); rounds(g,-.066,q,x,.050,.0050); g.bx((x,q,-.060),(.0056,.0054,.0048),'dark',.0012)
    META['minigun']=dict(muzzle=[0,cy+R,-.566],eject=[.030,cy-.030,-.050],sight=[0,cy+.0980,-.1165],rear=.03,kind='iron',drum=[0,cy,-.34]); return g
def hose(g,pts,r,mat,n=10): # a round tube through points (x,y,z)
    P=[Vector(p) for p in pts]; Q=[]
    for i in range(len(P)-1): # smooth it
        a,b,c,d=P[max(i-1,0)],P[i],P[i+1],P[min(i+2,len(P)-1)]
        for k in range(6): t=k/6; Q.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    Q.append(P[-1]); bm=bmesh.new(); R=[]; u=Vector((1,0,0))
    for i,q in enumerate(Q):
        d=(Q[min(i+1,len(Q)-1)]-Q[max(i-1,0)]).normalized(); u=(u-d*u.dot(d)).normalized(); v=d.cross(u); R.append([bm.verts.new(q+(u*math.cos(k*2*math.pi/n)+v*math.sin(k*2*math.pi/n))*r) for k in range(n)])
    for A,C in zip(R,R[1:]):
        for k in range(n): bm.faces.new((A[k],A[(k+1)%n],C[(k+1)%n],C[k]))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); g.add(bm,mat,0); return g
def flamer(): # a long nozzle, a red tank and very poor judgement
    g=Gun(); y=B+.0060
    g.ln([(.070,.0170),(.066,.0215),(-.060,.0215),(-.064,.0180),(-.250,.0165),(-.390,.0150)],'steel',0,y,n=30); g.add(shield(y,.0235,-.235,-.402),'dark',.0006); g.ln([(-.385,.0150),(-.392,.0190),(-.432,.0232),(-.436,.0232),(-.436,.0200),(-.400,.0130),(-.38,.0120)],'steel',0,y,n=32)
    for i in range(8): a=i*math.pi/4; g.add(pill(0,0,0,.0030,.0030,.0070),'black',0,rot={'z':a},at=(math.cos(a)*.0212,y+math.sin(a)*.0212,-.4120))
    # the little flame that lights the big one
    g.ln([(-.200,.0048),(-.398,.0048),(-.400,.0062),(-.428,.0062),(-.430,.0050),(-.430,.0034),(-.41,.0030)],'brass',.0,y-.0280,n=16); g.bx((0,y-.0200,-.3000),(.0040,.0100,.0050),'dark',.0012); g.bx((0,y-.0200,-.3860),(.0040,.0100,.0050),'dark',.0012)
    # frame, grip, stock
    g.pr([(.078,.0280),(.078,y+.0060),(.060,y+.0200),(-.086,y+.0200),(-.092,y+.0060),(-.092,.0280)],.0150,'olive',.0036,seg=3); grip(g,'rubber',.24,.106,.0138,-.002,.032,.042,.0090); guard(g,-.008,-.070,.0260,.0270,'dark',.0060); trigger(g,-.034,.0260,'red')
    for sx in(-1,1): g.ln([(.076,.0052),(.262,.0052)],'steel',sx*.0100,y-.0040,n=14)
    g.pr([(.250,y+.0140),(.272,y+.0160),(.282,y+.0080),(.282,y-.0980),(.270,y-.1040),(.256,y-.0940),(.246,y-.0440)],.0150,'rubber',.0055,seg=3)
    # pressure bottle on the left, gauge on top, hoses
    g.ln([(.050,.0080),(.044,.0160),(.034,.0200),(-.052,.0200),(-.062,.0160),(-.068,.0090),(-.076,.0090),(-.076,0)],'orange',-.0360,y+.0030,n=28); [g.bx((-.0250,y+.0030,z),(.0140,.0070,.0046),'dark',.0014) for z in(.020,-.036)]
    g.add(turned([(.0215,.0130),(.0300,.0150),(.0335,.0150),(.0335,.0132),(.0322,.0130),(.0322,0)],'y',28,(0,y,-.0200)),'brass',0); g.add(turned([(.0323,.0128),(.0325,.0128),(.0325,0)],'y',28,(0,y,-.0200)),'white',0); g.bx((.0020,y+.0330,-.0235),(.0008,.0004,.0070),'red',0,rot={'y':-.5}); [g.bx((math.cos(a)*.0104,y+.0327,-.0200-math.sin(a)*.0104),(.0005,.0003,.0014),'black',0,rot={'y':a+math.pi/2}) for a in np.linspace(-.5,3.64,7)]
    hose(g,[(-.0360,y+.0030,-.0750),(-.0360,y+.0050,-.1050),(-.0220,y+.0120,-.1300),(-.0120,y+.0100,-.1480)],.0048,'rubber'); hose(g,[(0,B-.0500,-.0760),(.0060,B-.0420,-.0600),(.0230,B-.0220,-.0580),(.0270,y-.0020,-.0800),(.0190,y+.0060,-.1100)],.0056,'rubber'); g.pr([(-.3180,y-.0160),(-.3560,y-.0160),(-.3580,y-.0400),(-.3540,y-.1120),(-.3480,y-.1180),(-.3260,y-.1180),(-.3200,y-.1100)],.0140,'rubber',.0088,seg=4)
    for i in range(7): g.bx((0,y-.0420-i*.0086,-.3370),(.0147,.0014,.0200),'dark',.0010)
    g.pr([(-.392,y+.0210),(-.404,y+.0210),(-.401,y+.0480),(-.396,y+.0480)],.0018,'dark',.0005); g.pr([(.050,y+.0190),(.038,y+.0190),(.038,y+.0480),(.044,y+.0480)],.0088,'dark',.0008,cut=[slot(0,y+.0490,.042,.0026,.0070,.02)])
    g.text('TOAST RESPONSIBLY',.0066,-.0860,y+.0060,-.0153,'white')
    p=g.part('mag'); q=B-.0540; p.ln([(-.0720,.0100),(-.0800,.0110),(-.0860,.0300),(-.0980,.0385),(-.2440,.0385),(-.2560,.0300),(-.2620,.0120),(-.2620,0)],'red',0,q,n=36); [p.ln([(z+.0060,.0386),(z+.0050,.0404),(z-.0050,.0404),(z-.0060,.0386)],'dark',0,q,n=36) for z in(-.112,-.228)]; p.text('MARSHMALLOW',.0140,-.2160,q-.0030,-.0388,'white') if False else None; p.bx((-.0388,q,-.1700),(.0006,.0150,.0360),'white',.0002); p.text('FUEL',.0220,-.2010,q-.0080,-.0396,'red'); p.ln([(-.0700,.0130),(-.0760,.0130)],'brass',0,q,n=18)
    META['flamer']=dict(muzzle=[0,y,-.440],eject=[0,y,-.10],sight=[0,y+.0475,-.398],rear=.04,kind='iron',pilot=[0,y-.028,-.434]); return g
def launcher():
    g=Gun(); cy=B-.004; R=.0410
    g.pr([(.104,B-.022),(.104,B+.030),(.096,B+.036),(.020,B+.050),(.012,B+.050),(.012,B-.056),(.030,B-.050),(.060,.012)],.0190,'dark',.0040,seg=3); g.pr([(.016,B+.056),(-.176,B+.056),(-.184,B+.050),(-.184,B+.062),(-.176,B+.068),(.010,B+.068),(.018,B+.062)],.0130,'dark',.0025,seg=3); g.pr([(.016,B-.066),(-.176,B-.066),(-.176,B-.076),(.010,B-.076)],.0110,'dark',.0022); g.pr([(-.166,B+.060),(-.182,B+.060),(-.182,B-.074),(-.166,B-.074)],.0230,'dark',.0040,seg=3)
    g.ln([(-.17,.0300),(-.186,.0300),(-.190,.0275),(-.400,.0275),(-.404,.0310),(-.432,.0310),(-.436,.0295),(-.436,.0232),(-.30,.0228)],'steel',0,B+.0370-.0,n=32)
    g.rail(.000,-.176,B+.0675); trigger(g.part('body'),-.034,.022); guard(g,-.006,-.066,.012,.028); grip(g,'poly',.22,.106,.0142,.002,.022)
    g.ln([(.100,.0150),(.215,.0150)],'dark',0,B+.004); g.pr([(.170,B+.022),(.300,B+.022),(.308,B+.016),(.308,B-.086),(.298,B-.092),(.280,B-.080),(.250,B-.040),(.176,B-.016)],.0170,'poly',.0060,seg=3); g.bx((0,B-.033,.3140),(.0160,.0530,.0065),'rubber',.0030)
    g.pr([(-.240,B+.010),(-.290,B+.010),(-.290,B-.004),(-.284,B-.090),(-.276,B-.096),(-.250,B-.096),(-.244,B-.088)],.0150,'poly',.0095,seg=4)
    for i in range(7): g.bx((0,B-.026-i*.0088,-.264),(.0156,.0015,.0225),'rubber',.0012)
    g.pr([(-.146,B+.072),(-.160,B+.072),(-.157,B+.102),(-.151,B+.102)],.0020,'dark',.0006); g.add(turned([(-.1500,.0022),(-.1485,.0022),(-.1485,0)],'z',12,(0,B+.0995,0)),'orange',0); g.pr([(-.004,B+.072),(-.012,B+.072),(-.012,B+.106),(-.004,B+.106)],.0120,'dark',.0010,cut=[slot(0,B+.1025,-.008,.0024,.0080,.02)])
    g.text('POPCORN 40',.0120,.020,B+.014,-.0194,'bright'); g.pin(.030,B-.034,.0042,'steel',.0184); g.pin(.086,B+.020,.0042,'steel',.0184)
    g.part('drum').ln([(.006,.0100),(.004,.0580),(.000,.0600),(-.150,.0600),(-.156,.0570),(-.158,.0100)],'steel',0,cy,n=48,cut=[pill(math.cos(a)*.064,cy+math.sin(a)*.064,-.075,.0090,.0090,.048) if abs(math.sin(a))<.1 else turned([(-.128,.0092),(-.022,.0092)],'z',12,(math.cos(a)*.0635,cy+math.sin(a)*.0635,0)) for a in [math.pi/6+k*math.pi/3 for k in range(6)]])
    for k in range(6):
        a=math.pi/2+k*math.pi/3; x,y=math.cos(a)*R,cy+math.sin(a)*R; g.add(turned([(.0066,0),(.0066,.0140),(.0056,.0168),(.0035,.0168)],'z',18,(x,y,0)),'brass',0); g.add(turned([(-.1560,.0172),(-.1610,.0172),(-.1610,.0148),(-.1540,.0146)],'z',18,(x,y,0),True),'dark',0); g.add(turned([(-.1560,.0146),(-.1660,.0110),(-.1700,.0050),(-.1705,0)],'z',18,(x,y,0)),'orange',0)
    META['launcher']=dict(muzzle=[0,B+.037,-.440],eject=[.03,B,-.02],sight=[0,B+.0995,-.150],rear=-.008,kind='iron',drum=[0,cy,-.075]); return g
def bazooka():
    g=Gun(); y=B+.034; r=.0430
    g.ln([(.440,.0560),(.430,.0600),(.420,.0600),(.360,.0450),(.350,r),(-.500,r),(-.506,.0480),(-.530,.0480),(-.534,.0450),(-.534,.0380),(-.40,.0372)],'green',0,y,n=40); g.add(turned([(.4395,.0545),(.300,.0360),(.300,0)],'z',40,(0,y,0),True),'black',0); g.add(turned([(-.5335,.0378),(-.420,.0370),(-.420,0)],'z',40,(0,y,0),True),'black',0)
    for z in(-.330,-.080,.140,.300): g.ln([(z-.012,r+.0002),(z-.011,r+.0042),(z+.011,r+.0042),(z+.012,r+.0002)],'dark',0,y,n=40)
    g.ln([(.262,r+.0004),(.260,r+.0060),(.176,r+.0060),(.174,r+.0004)],'poly',0,y,n=40)
    g.pr([(.040,y-r+.004),(-.080,y-r+.004),(-.080,.036),(-.060,.028),(.030,.028),(.040,.036)],.0140,'dark',.0030,seg=3); grip(g,'poly',.20,.106,.0140,-.006,.034); guard(g,-.008,-.070,.030,.028); trigger(g,-.036,.032)
    g.pr([(-.222,y-r+.004),(-.278,y-r+.004),(-.276,.030),(-.270,-.056),(-.262,-.062),(-.238,-.062),(-.230,-.054),(-.224,.030)],.0145,'poly',.0095,seg=4)
    for i in range(7): g.bx((0,.012-i*.0088,-.2510),(.0152,.0015,.0215),'rubber',.0012)
    g.pr([(.235,y-r+.004),(.150,y-r+.004),(.152,y-r-.030),(.166,y-r-.044),(.226,y-r-.044),(.236,y-r-.030)],.0210,'rubber',.0110,seg=4)
    # sight on the left
    g.pr([(-.060,y+.010),(-.130,y+.010),(-.126,y+.052),(-.064,y+.052)],.0060,'dark',.0020,x=-.050); sx=-.066; sy=y+.066; g.ln([(-.030,.0185),(-.032,.0205),(-.060,.0205),(-.064,.0170),(-.120,.0170),(-.150,.0230),(-.176,.0230),(-.178,.0205),(-.160,.0195)],'dark',sx,sy,n=30,cut=[turned([(-.3,.0150),(.1,.0150)],'z',24,(sx,sy,0))])
    g.text('FRONT TOWARD CAT',.0130,-.310,y-.004,-.0438,'white'); g.text('70 mm TOY ROCKET',.0072,-.310,y-.016,-.0438,'white')
    p=g.part('rocket'); p.add(turned([(-.700,0),(-.698,.0060),(-.690,.0075),(-.640,.0300),(-.560,.0420),(-.540,.0420),(-.500,.0260),(-.470,.0180),(-.300,.0170)],'z',32,(0,y,0)),'olive',0); p.add(turned([(-.566,.0424),(-.552,.0424)],'z',32,(0,y,0),True),'orange',0); p.add(turned([(-.7075,.0),(-.7070,.0040),(-.697,.0062)],'z',14,(0,y,0)),'bright',0)
    META['bazooka']=dict(muzzle=[0,y,-.540],eject=[0,y,.44],sight=[sx,sy,-.10],kind='dot',back=[0,y,.46]); return g
# ---------- loose things ----------
def bits():
    g=Gun(); g.part('case').ln([(.010,0),(.010,.0040),(.0092,.0050),(.0080,.0050),(.0072,.0042),(.0062,.0050),(-.0085,.0048),(-.0105,.0036),(-.0150,.0036),(-.0148,.0028),(-.004,.0028)],'brass',0,0,n=12); g.part('case9').ln([(.0080,0),(.0080,.0040),(.0072,.0050),(.0060,.0050),(.0052,.0042),(.0044,.0050),(-.0095,.0048),(-.0093,.0038),(0,.0038)],'brass',0,0,n=12)
    g.part('hull').ln([(.030,0),(.030,.0080),(.0290,.0098),(.0275,.0098),(.0270,.0088),(.0120,.0088)],'brass',0,0,n=14).ln([(.0120,.0086),(-.034,.0088),(-.034,.0074),(-.01,.0072)],'red',0,0,n=14)
    g.part('nade').ln([(.030,0),(.030,.0180),(.028,.0195),(.010,.0195),(.0085,.0180),(.007,.0195),(-.006,.0195),(-.020,.0165),(-.032,.0090),(-.036,0)],'olive',0,0,n=22).ln([(.0095,.0196),(.0125,.0196)],'orange',0,0,n=22); g.part('shot').add(turned([(-.120,0),(-.118,.0060),(-.110,.0075),(-.060,.0300),(.020,.0420),(.040,.0420),(.080,.0260),(.110,.0180),(.250,.0170),(.262,.0140),(.262,0)],'z',26),'olive',0).add(turned([(.014,.0424),(.028,.0424)],'z',26,(0,0,0),True),'orange',0)
    for k in range(4): a=k*math.pi/2+math.pi/4; g.add(solid([(.170,.016),(.255,.016),(.262,.052),(.220,.052)],-.0016,.0016),'dark',.0004,rot={'z':a})
    return g
# ---------- finishing ----------
def srgb(h): c=np.array([int(h[i:i+2],16) for i in(1,3,5)])/255; return c
def finish(name,g):
    allV=[]; allF=[]; o=0
    for L in g.parts.values():
        for V,F,E,m in L: allV.append(V); allF.append(F+o); o+=len(V)
    bvh=BVHTree.FromPolygons([tuple(v) for v in np.concatenate(allV)],[tuple(int(i) for i in f) for f in np.concatenate(allF)]); rng=np.random.RandomState(4); D=rng.normal(size=(40,3)); D/=np.linalg.norm(D,axis=1,keepdims=True); out={}
    for pn,L in g.parts.items():
        PP,NN,CC,II=[],[],[],[]; base=0
        for V,F,E,m in L:
            a,b,c=V[F[:,0]],V[F[:,1]],V[F[:,2]]; fn=np.cross(b-a,c-a); ar=np.linalg.norm(fn,axis=1); ok=ar>1e-12; F,E,fn,ar=F[ok],E[ok],fn[ok],ar[ok]; u=fn/ar[:,None]; adj=[[] for _ in range(len(V))]
            for i,f in enumerate(F):
                for v in f: adj[v].append(i)
            key={}; P,N,K,I=[],[],[],[]; cs=math.cos(math.radians(38)); col,ro,me=M[m]; col=srgb(col)
            for i,f in enumerate(F):
                for v in f:
                    q=np.array(adj[v]); s=(u[q]@u[i])>cs; n=(fn[q[s]]*np.where(E[q[s]]==1,.25,1)[:,None]).sum(0); n/=np.linalg.norm(n)+1e-12; k=(int(v),int(E[i]),*np.round(n*40).astype(int)); j=key.get(k)
                    if j is None: j=key[k]=len(P); P.append(V[v]); N.append(n); K.append(E[i])
                    I.append(j)
            P,N,K=np.array(P),np.array(N),np.array(K); ao=np.zeros(len(P))
            for i in range(len(P)):
                hits=0; w=0; o=Vector(P[i]+N[i]*.0006)
                for d in D:
                    c=d@N[i]; d=d if c>0 else -d; c=abs(c)
                    if c<.08: continue
                    w+=c; h=bvh.ray_cast(o,Vector(d),.07)
                    if h[0] is not None: hits+=c*(1-h[3]/.07*.7)
                ao[i]=1-hits/max(w,1e-6)
            PP.append(P); NN.append(N); CC.append(np.c_[np.tile(col,(len(P),1)),np.clip(ao,.05,1),np.full(len(P),ro),np.full(len(P),me),K,np.zeros(len(P))]); II.append(np.array(I)+base); base+=len(P)
        out[pn+':p']=np.concatenate(PP); out[pn+':n']=np.concatenate(NN); out[pn+':c']=np.concatenate(CC); out[pn+':i']=np.concatenate(II)
    if name!='bits': far(name,g)
    np.savez('out/army2/'+name+'.npz',**out); print(name,{k[:-2]:len(v)//3 for k,v in out.items() if k.endswith(':i')},flush=True)
def far(name,g,n=1900): # one light mesh for guns in other soldiers' hands
    from scipy.spatial import cKDTree
    PP,FF,CC=[],[],[]; o=0
    for pn,L in g.parts.items():
        if pn in('shell','loader','rod','rounds','clip','shells','round'): continue
        for V,F,E,m in L:
            sz=V.max(0)-V.min(0)
            if sz.max()<.006 or m in('white',): continue
            col,ro,me=M[m]; PP.append(V); FF.append(F+o); CC.append(np.tile(np.r_[srgb(col),1,ro,me,0,0],(len(V),1))); o+=len(V)
    P,F,C=np.concatenate(PP),np.concatenate(FF),np.concatenate(CC); me=bpy.data.meshes.new('f'); me.from_pydata(P.tolist(),[],F.tolist()); ob=bpy.data.objects.new('f',me); SC.objects.link(ob); d=ob.modifiers.new('d','DECIMATE'); d.ratio=n/len(F); d.use_collapse_triangulate=True; ev=ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); q=ev.to_mesh(); q.calc_loop_triangles(); V=np.array([v.co for v in q.vertices]); T=np.array([t.vertices for t in q.loop_triangles]); ev.to_mesh_clear(); bpy.data.objects.remove(ob)
    a,b,c=V[T[:,0]],V[T[:,1]],V[T[:,2]]; fn=np.cross(b-a,c-a); ar=np.linalg.norm(fn,axis=1); ok=ar>1e-10; T,fn,ar=T[ok],fn[ok],ar[ok]; u=fn/ar[:,None]; adj=[[] for _ in V]
    for i,f in enumerate(T):
        for v in f: adj[v].append(i)
    tree=cKDTree(P); ctr=V[T].mean(1); near=tree.query(ctr)[1]; key={}; Po,No,Co,I=[],[],[],[]
    for i,f in enumerate(T):
        for v in f:
            q=np.array(adj[v]); s=(u[q]@u[i])>.72; nn=fn[q[s]].sum(0); nn/=np.linalg.norm(nn)+1e-12; col=tuple(C[near[i]]); k=(int(v),*np.round(nn*20).astype(int),col); j=key.get(k)
            if j is None: j=key[k]=len(Po); Po.append(V[v]); No.append(nn); Co.append(col)
            I.append(j)
    np.savez(f'out/army2/{name}_far.npz',p=np.array(Po),n=np.array(No),c=np.array(Co),i=np.array(I)); print(name,'far',len(I)//3,len(Po))
if __name__=='__main__':
    A=dict(pistol=pistol,revolver=revolver,smg=smg,tommy=tommy,double=double,lever=lever,garand=garand,mosin=mosin,minigun=minigun,flamer=flamer,shotgun=shotgun,rifle=rifle,sniper=sniper,mg=mg,launcher=launcher,bazooka=bazooka,bits=bits)
    for n in (sys.argv[1].split(',') if len(sys.argv)>1 else A): finish(n,A[n]())
    p='out/army2/meta.json'; J=json.load(open(p)) if os.path.exists(p) else {}; J.update(META); json.dump(J,open(p,'w'))
