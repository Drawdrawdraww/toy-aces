"""Breakable props. Each kind is one vertex-painted mesh plus a set of real fracture pieces (Voronoi cut, capped)."""
import sys,os; sys.path.insert(0,os.path.dirname(__file__))
import numpy as np, math, bpy, bmesh, json, models
from geo import Kit, V
from glb import write
pi=math.pi
def lin(h): h=h.lstrip('#'); return np.array([((int(h[i:i+2],16)/255+.055)/1.055)**2.4 if int(h[i:i+2],16)>10 else int(h[i:i+2],16)/255/12.92 for i in(0,2,4)])
# paint: colour, roughness, metalness, glow
PM={'white':('#eee9df',.16,0),'cobalt':('#1d3f8f',.14,0),'celadon':('#7fa595',.2,0),'terracotta':('#b5653d',.8,0),'cream':('#e8dcc2',.3,0),'black':('#17171a',.35,0),'steel':('#c9ccd0',.22,1),'brass':('#d0a354',.25,1),'gold':('#e0b04a',.2,1),'copper':('#c9764c',.22,1),
 'red':('#c5342a',.3,0),'blue':('#2a67aa',.3,0),'yellow':('#e9b52c',.3,0),'green':('#368a53',.3,0),'orange':('#e07a2c',.45,0),'wood':('#8a5a34',.5,0),'darkwood':('#4a2c1a',.45,0),'bottle':('#14321c',.06,0),'wine':('#5a1220',.5,0),'wax':('#f1e7cf',.45,0),'flame':('#ffb050',1,0,14),'paper':('#e9e0cb',.9,0),'leather':('#6b2f22',.55,0),'leaf':('#3f7a3a',.45,0),
 'clear':('#cfe4e4',.04,0),'face':('#f4efe2',.4,0),'soil':('#2c2019',1,0),'jam':('#a02c3c',.3,0),'honey':('#d08a2a',.25,0),'pasta':('#e2c27c',.6,0),'marble':('#ddd8ce',.3,0),'pink':('#e58fae',.3,0),'glow':('#7fe0ff',.4,0,5),'ivory':('#e9dfc6',.25,0),'rub':('#1c1c1e',.7,0),'conew':('#efece6',.5,0),'coneo':('#ee5a1c',.45,0)}
k=Kit({q:{} for q in PM}); k.solid=False; KIND={}
def kind(n,mat,hp=1,frags=10,glass=0,h=None): k.room=n; KIND[n]=dict(mat=mat,hp=hp,frags=frags,glass=glass)
def fine(prof,n): # smooth curve through the profile, for painted porcelain
    q=[prof[0]]; m=len(prof)
    for i in range(m-1):
        a,b,c,d=[np.array(prof[min(max(j,0),m-1)]) for j in(i-1,i,i+1,i+2)]
        for u in np.arange(1,n+1)/n: q.append(tuple(.5*((2*b)+(-a+c)*u+(2*a-5*b+4*c-d)*u*u+(-a+3*b-3*c+d)*u**3)))
    return q
def shell(m,prof,t,seg=28,inner=None): # outside up, inside down: a real wall that shows its thickness when it breaks
    k.lathe(m,0,0,0,[(1e-4,0)]+prof,seg); ins=[(max(r-t,1e-4),y) for r,y in prof[1:]][::-1]; ins[-1]=(ins[-1][0],max(ins[-1][1],t)); k.lathe(inner or m,0,0,0,[prof[-1]]+ins+[(1e-4,t)],seg)
kind('vase_blue','ceramic',1,12); shell('white',[(.04,0),(.044,.005),*fine([(.043,.012),(.075,.05),(.092,.095),(.094,.13),(.08,.17),(.05,.205),(.036,.225),(.034,.245),(.043,.262),(.046,.266)],6)],.005,84)
kind('vase_white','ceramic',1,11); shell('white',[(.05,0),(.054,.006),(.08,.04),(.096,.09),(.092,.14),(.07,.175),(.045,.19),(.04,.2),(.048,.212)],.005,36)
kind('vase_tall','ceramic',1,14); shell('celadon',[(.045,0),(.05,.006),(.052,.03),(.07,.10),(.08,.19),(.076,.26),(.055,.32),(.036,.355),(.034,.375),(.052,.40),(.056,.404)],.005,36)
kind('jar','glass',1,9,1); shell('clear',[(.045,0),(.05,.006),(.052,.03),(.052,.10),(.04,.118),(.04,.128)],.003,24); k.cyl('steel',0,0,.124,.146,.044,seg=24); k.cyl('honey',0,0,.006,.085,.046,seg=24)
kind('mug','ceramic',1,8); shell('red',[(.036,0),(.04,.005),(.042,.04),(.042,.092),(.0415,.095)],.0038,26,'cream'); k.tube('red',[(.04,.078,0),(.066,.076,0),(.072,.05,0),(.062,.026,0),(.04,.024,0)],.0062,8,smooth=3)
kind('bowl','ceramic',1,9); shell('white',[(.03,0),(.032,.008),(.055,.02),(.08,.045),(.092,.07),(.093,.073)],.0045,34,'cobalt')
kind('plate','ceramic',1,9); shell('white',[(.055,0),(.058,.004),(.08,.009),(.125,.018),(.13,.0205)],.004,40)
kind('bottle','glass',1,10); shell('bottle',[(.036,0),(.0375,.006),(.0375,.17),(.034,.195),(.016,.23),(.0135,.25),(.0135,.285),(.0155,.287),(.0155,.297),(.013,.3)],.003,24); k.lathe('cream',0,0,0,[(.0381,.05),(.0381,.14)],24); k.lathe('wine',0,0,0,[(.0141,.245),(.0161,.286),(.0161,.299),(1e-4,.302)],18)
kind('toaster','metal',2,7); k.box('steel',-.13,.13,.012,.18,-.075,.075,b=.03,lit='v'); k.box('black',-.125,.125,0,.02,-.07,.07,b=.005,lit='v'); [k.box('black',-.1,.1,.176,.182,z-.013,z+.013,b=.002,lit='v') for z in(-.03,.03)]; [k.box('pasta',-.075,.075,.13,.205,z-.009,z+.009,b=.008,lit='v') for z in(-.03,.03)]; k.box('black',.13,.15,.11,.125,-.02,.02,b=.004,lit='v'); k.cyl('black',.05,.03,.128,.145,.014,axis='x',seg=14)
kind('utensils','ceramic',1,8); shell('cream',[(.05,0),(.055,.006),(.057,.13),(.058,.134)],.005,26); [k.tube(m,[(x*.4,.01,z*.4),(x,.26,z)],[.006,.007],8) or k.ball(m,x*1.08,.285,z*1.08,.024,12,1.5) for m,x,z in(('wood',.04,.02),('darkwood',-.04,.03),('wood',.0,-.045),('steel',-.02,-.03))]
kind('fruitbowl','ceramic',1,10); shell('celadon',[(.055,0),(.06,.008),(.11,.03),(.165,.075),(.17,.08)],.006,36); [k.ball(m,math.cos(a)*r,y,math.sin(a)*r,.042,16,.93) for m,a,r,y in(('orange',0,.07,.07),('red',1.3,.07,.07),('green',2.6,.07,.07),('orange',3.9,.07,.07),('red',5.1,.07,.07),('yellow',.6,.02,.125),('red',3.4,.045,.12))]
kind('teapot','ceramic',1,12); shell('white',[(.045,0),(.05,.006),(.082,.03),(.095,.07),(.082,.108),(.05,.128),(.046,.13)],.004,34); k.lathe('white',0,0,0,[(.05,.13),(.04,.142),(.012,.15),(.01,.156),(.014,.163),(.01,.172),(1e-4,.174)],26); k.tube('white',[(.085,.05,0),(.12,.07,0),(.135,.11,0),(.155,.128,0)],[.019,.014,.010,.008],12,smooth=3); k.tube('white',[(-.08,.10,0),(-.13,.112,0),(-.145,.075,0),(-.12,.04,0),(-.088,.045,0)],.0075,8,smooth=3)
kind('glass','glass',1,8,1); shell('clear',[(.032,0),(.033,.002),(.006,.006),(.0045,.02),(.0045,.075),(.012,.085),(.032,.105),(.038,.135),(.034,.175),(.0335,.177)],.0016,26)
kind('candle','wax',1,5); k.lathe('brass',0,0,0,[(1e-4,0),(.05,0),(.052,.006),(.03,.012),(.029,.03),(.024,.03),(1e-4,.02)],22); k.lathe('wax',0,0,0,[(.021,.02),(.021,.125),(.016,.128),(1e-4,.122)],18); k.cyl('black',0,0,.12,.137,.0012,seg=5); k.lathe('flame',0,0,0,[(1e-4,.134),(.0055,.144),(.0045,.153),(1e-4,.17)],10)
kind('book','paper',1,6); k.box('leather',-.075,.075,0,.004,-.11,.11,b=.001,lit='v'); k.box('leather',-.075,.075,.028,.032,-.11,.11,b=.001,lit='v'); k.box('leather',-.078,-.073,0,.032,-.11,.11,b=.001,lit='v'); k.box('paper',-.073,.07,.004,.028,-.106,.106,b=0,lit='v'); k.box('gold',-.03,.03,.0321,.0325,-.05,-.045,b=0,lit='v'); k.box('gold',-.045,.045,.0321,.0325,.045,.05,b=0,lit='v')
kind('camera','metal',2,7); k.box('black',-.07,.07,.0,.075,-.02,.02,b=.006,lit='v'); k.box('steel',-.07,.07,.075,.09,-.02,.02,b=.005,lit='v'); k.lathe('steel',0,.042,0,[(.032,.018),(.032,.03),(.029,.03)],24,'z'); k.lathe('black',0,.042,0,[(.028,.028),(.027,.05),(.022,.05),(.018,.04),(1e-4,.04)],24,'z'); k.box('steel',-.022,.022,.09,.108,-.016,.018,b=.004,lit='v'); k.cyl('steel',-.045,0,.09,.098,.011,seg=16); k.cyl('steel',.047,0,.09,.096,.008,seg=16)
kind('clock','glass',2,9); k.lathe('brass',0,.095,0,[(1e-4,-.03),(.07,-.03),(.08,-.022),(.082,.02),(.078,.03),(.07,.03),(.07,.022)],36,'z'); k.lathe('face',0,.095,0,[(.07,.022),(1e-4,.0221)],36,'z'); [k.box('black',math.sin(a)*.058-.002,math.sin(a)*.058+.002,.095+math.cos(a)*.058-.005,.095+math.cos(a)*.058+.005,.0225,.0235,b=0,lit='v') for a in np.arange(12)*pi/6]; k.tube('black',[(0,.095,.026),(.018,.12,.026)],.0018,5); k.tube('black',[(0,.095,.026),(-.008,.148,.026)],.0014,5); [k.tube('brass',[(sx*.04,.028,0),(sx*.055,0,0)],.006,8) for sx in(-1,1)]; [k.lathe('brass',sx*.045,.178,0,[(.026,0),(.022,.014),(.008,.022),(1e-4,.024)],16) for sx in(-1,1)]; k.tube('brass',[(-.02,.2,0),(0,.215,0),(.02,.2,0)],.003,6,smooth=3)
kind('globe','wood',2,10); k.lathe('darkwood',0,0,0,[(1e-4,0),(.055,0),(.058,.008),(.03,.018),(.012,.026),(.01,.045)],26); k.ball('blue',0,.125,0,.075,72); k.tube('brass',[(math.sin(a)*.083,.125-math.cos(a)*.083,0) for a in np.linspace(-.35,pi-.35,20)],.004,8)
kind('trophy','metal',2,8); k.box('marble',-.04,.04,0,.04,-.04,.04,b=.004,lit='v'); shell('gold',[(.03,.0),(.03,.003),(.008,.02),(.007,.05),(.022,.066),(.045,.09),(.052,.135),(.055,.15),(.056,.152)],.003,28); [k.tube('gold',[(sx*.048,.13,0),(sx*.08,.132,0),(sx*.082,.1,0),(sx*.045,.085,0)],.0045,8,smooth=3) for sx in(-1,1)]
kind('robot','metal',2,11); k.box('steel',-.05,.05,.075,.165,-.032,.032,b=.007,lit='v'); k.box('red',-.03,.03,.10,.145,.032,.036,b=.002,lit='v'); [k.ball(m,x,.132,.037,.006,10) for m,x in(('yellow',-.018),('glow',0),('green',.018))]; k.box('steel',-.035,.035,.175,.225,-.028,.028,b=.006,lit='v'); [k.lathe('glow',sx*.016,.203,0,[(.009,.028),(.008,.033),(1e-4,.034)],14,'z') for sx in(-1,1)]; k.cyl('black',0,0,.165,.176,.014,seg=14); k.cyl('steel',0,0,.225,.25,.002,seg=6); k.ball('red',0,.255,0,.007,10)
for sx in(-1,1): k.cyl('steel',.15,0,sx*.05 if sx>0 else -.062,.062 if sx>0 else -.05,.016,axis='x',seg=14); k.box('steel',sx*.057-.009,sx*.057+.009,.085,.15,-.011,.011,b=.004,lit='v'); k.box('red',sx*.057-.012,sx*.057+.012,.065,.088,-.014,.014,b=.004,lit='v'); k.box('steel',sx*.025-.013,sx*.025+.013,.02,.078,-.014,.014,b=.004,lit='v'); k.box('red',sx*.025-.017,sx*.025+.017,0,.022,-.022,.028,b=.005,lit='v')
kind('flowerpot','ceramic',1,9); shell('terracotta',[(.045,0),(.048,.005),(.062,.075),(.068,.076),(.07,.1),(.068,.102)],.006,28); k.lathe('soil',0,0,0,[(.061,.09),(1e-4,.094)],18)
rs=np.random.RandomState(3)
for i in range(15):
    a=i*2.4; el=.7+rs.rand()*.9; L=.055+.03*rs.rand(); d=V(math.cos(a)*math.cos(el),math.sin(el),math.sin(a)*math.cos(el)); sd=np.cross(d,V(0,1,0)); sd/=np.linalg.norm(sd); P=np.array([[V(0,.09,0)+d*L*t+V(0,-.02*t*t,0)+sd*s_*math.sin(pi*min(t+.05,1))*.015 for s_ in(-1,0,1)] for t in np.linspace(0,1,5)]); k.grid('leaf',P,double=True)
    if i%3==0: k.ball(['pink','yellow','red'][i//3%3],*(V(0,.09,0)+d*(L+.01)),.012,10,.8)
def blk(m,x,y,z,s=.09,ry=0,sy=None): k.at(x,y,z,ry); k.box(m,-s/2,s/2,0,sy or s,-s/2,s/2,b=.006,lit='v'); k.off()
kind('cube','wood',1,0); k.box('cream',-.045,.045,0,.09,-.045,.045,b=.006,lit='v')
kind('blocks','wood',1,0); 
for i,(m,x,y,z,r) in enumerate((('red',-.11,0,0,.1),('blue',0,0,.01,-.1),('yellow',.115,0,-.005,.2),('green',-.055,.09,0,.05),('cream',.06,.09,.005,-.12),('red',0,.18,0,.3),('blue',0,.27,0,.7),('yellow',0,.36,.004,.2))): blk(m,x,y,z,.09,r)
kind('blocks_s','wood',1,0); [blk(m,x,y,z,.06,r) for m,x,y,z,r in(('red',-.035,0,0,.2),('blue',.035,0,.01,-.1),('yellow',0,.06,0,.4),('green',0,.12,0,.8))]
kind('statue','ceramic',2,14); k.box('marble',-.05,.05,0,.025,-.05,.05,b=.005,lit='v'); k.lathe('marble',0,0,0,[(.042,.025),(.03,.04),(.026,.06),(.038,.085),(.062,.105),(.066,.12),(.05,.135),(.024,.145),(.021,.17)],28); k.ball('marble',0,.205,0,.036,22,1.25); k.ball('marble',0,.225,-.012,.037,18,1); k.tube('marble',[(0,.21,.03),(0,.195,.043),(0,.19,.034)],[.004,.008,.005],8); [k.ball('marble',sx*.055,.112,0,.024,14,.9) for sx in(-1,1)]
kind('ball','rubber',1,0); k.ball('red',0,.09,0,.09,36)
kind('cone','rubber',1,0); k.box('coneo',-.09,.09,0,.012,-.09,.09,b=.004,lit='v'); k.lathe('coneo',0,0,0,[(.065,.012),(.05,.07)],24); k.lathe('conew',0,0,0,[(.05,.07),(.038,.115)],24); k.lathe('coneo',0,0,0,[(.038,.115),(.028,.155)],24); k.lathe('conew',0,0,0,[(.028,.155),(.02,.185)],24); k.lathe('coneo',0,0,0,[(.02,.185),(.012,.22),(1e-4,.222)],24)
for c_ in('red','yellow','blue','green'): kind('balloon_'+c_,'balloon',1,0); k.lathe(c_,0,0,0,[(1e-4,-.17),(.012,-.165),(.03,-.145),(.085,-.07),(.118,.01),(.12,.05),(.10,.105),(.055,.145),(1e-4,.158)],30); k.lathe(c_,0,-.17,0,[(.014,-.014),(.004,0)],10); k.tube('white',[(0,-.18,0),(.02,-.4,.01),(-.015,-.65,-.01),(.01,-.95,0)],.0012,4,smooth=4)
kind('typewriter','metal',3,11); k.box('black',-.16,.16,.0,.075,-.09,.15,b=.018,lit='v'); k.box('black',-.15,.15,.075,.13,-.09,.02,b=.02,lit='v'); k.cyl('rub',.145,-.05,-.17,.17,.022,axis='x',seg=20); [k.cyl('steel',.145,-.05,sx*.17 if sx>0 else -.19,.19 if sx>0 else -.17,.018,axis='x',seg=16) for sx in(-1,1)]; k.box('paper',-.1,.1,.14,.30,-.078,-.076,b=0,lit='v')
for r in range(4):
    for c_ in range(10): k.cyl('ivory',-.12+c_*.026+r*.006,.05+r*.025,.08-r*.006+.004,.09-r*.006+.004,.0095,seg=10)
kind('poolball','ball',1,0); k.ball('cream',0,.0285,0,.0285,22)
BALL=['#e9b52c','#23458f','#b8281f','#4a2468','#dc6a22','#1f6b3a','#6e1a20','#17171a','#e9b52c','#23458f','#b8281f','#4a2468','#dc6a22','#1f6b3a','#6e1a20']
def paint(n,mat,P,col): # vertex-painted decoration
    if n=='vase_blue' and mat=='white':
        r=np.hypot(P[:,0],P[:,2]); a=np.arctan2(P[:,2],P[:,0]); y=P[:,1]; f=lambda b:b[:,None]; B=lin('#1c3f92'); m=np.zeros(len(P))
        for y0,w in((.02,.004),(.03,.0025),(.168,.004),(.18,.0025),(.244,.004)): m=np.maximum(m,np.clip(1-np.abs(y-y0)/w,0,1)*1.6)
        u=(a*5/(2*pi))%1-.5; v=(y-.098)/.055; R=np.hypot(u*1.25,v*.8); th=np.arctan2(v,u); m=np.maximum(m,np.clip((.32+.13*np.cos(th*6)-R)*14,0,1)*(R>.12)*(np.abs(v)<1.05)); m=np.maximum(m,np.clip(.05-np.abs(R-.0),0,1)*22); m=np.maximum(m,np.clip(1-np.abs(np.abs(u)-.5+.09*np.sin(v*5))/.035,0,1)*(np.abs(v)<.95)); return col*(1-f(np.clip(m,0,1)))+B*f(np.clip(m,0,1))
    if n in('bowl','teapot') and mat=='white': y=P[:,1]; h=y.max(); m=(np.clip(1-np.abs(y-h*.82)/.004,0,1)+np.clip(1-np.abs(y-h*.70)/.0025,0,1))[:,None].clip(0,1); return col*(1-m)+lin('#1c3f92')*m
    if n=='plate' and mat=='white': r=np.hypot(P[:,0],P[:,2]); m=(np.clip(1-np.abs(r-.118)/.005,0,1)+np.clip(1-np.abs(r-.1)/.002,0,1))[:,None].clip(0,1); return col*(1-m)+lin('#b88a3c')*m
    if n=='globe' and mat=='blue':
        d=P-[0,.125,0]; d/=np.linalg.norm(d,axis=1,keepdims=True); x,y,z=d.T; f=np.sin(x*3.1+1.3)*np.cos(z*2.7+y)+.6*np.sin(y*4.3+z*3.9+2)+.35*np.sin(x*9+z*7)+.22*np.cos(y*13-x*11); land=np.clip((f-.35)*6,0,1)[:,None]; g=lin('#b79a5a')*(.8+.3*np.sin(x*15+y*9))[:,None]; c=lin('#4f8791')*(1-land)+g*land; ice=np.clip((np.abs(y)-.86)*12,0,1)[:,None]; return c*(1-ice)+lin('#eee9df')*ice
    if n=='ball': a=np.arctan2(P[:,2],P[:,0]); s=(np.floor(a/(pi/3))%2==0)[:,None]; return np.where(s,lin('#f1ede4'),col)
    if n=='vase_tall' and mat=='celadon': y=P[:,1]; return col*(.62+.5*np.clip(y/.4,0,1)+.04*np.sin(y*120))[:,None]
    if n.startswith('vase_white'): y=P[:,1]; m=np.clip((.075-y+.012*np.sin(np.arctan2(P[:,2],P[:,0])*3)+.006*np.sin(np.arctan2(P[:,2],P[:,0])*8))*60,0,1)[:,None]; return col*(1-m)+lin('#8a6a4c')*m
    return col
def merged(n):
    P=[];N=[];C=[];R=[];T=[];c=0
    for (r,mat),b in k.vl.items():
        if r!=n: continue
        p=np.vstack(b.p); q=np.vstack(b.n); t=np.vstack(b.t); pm=PM[mat]; col=paint(n,mat,p,np.repeat(lin(pm[0])[None],len(p),0)); glow=pm[3] if len(pm)>3 else 0
        P.append(p);N.append(q);C.append(col);R.append(np.repeat([[pm[1],pm[2],glow/16,1.0 if mat=='clear' else 0]],len(p),0)); T.append(t+c); c+=len(p)
    return np.vstack(P),np.vstack(N),np.vstack(C),np.vstack(R),np.vstack(T)
def fracture(P,N,C,R,T,count,seed):
    """Voronoi cells cut from a closed mesh; cut faces are capped with the body colour."""
    me=bpy.data.meshes.new('f'); w=np.unique(np.round(P,6),axis=0,return_index=True,return_inverse=True); me.from_pydata(w[0].tolist(),[],[t for t in w[2].ravel()[T].tolist() if len(set(t))==3]); 
    for nm,A in(('c',C),('r',R[:,:3]),('w',np.repeat(R[:,3:4],3,1))): a=me.attributes.new(nm,'FLOAT_VECTOR','POINT'); a.data.foreach_set('vector',A[w[1]].astype(np.float32).ravel())
    rs=np.random.RandomState(seed); pts=P[rs.choice(len(P),count,False)]*[.92,1,.92]+rs.randn(count,3)*.004; out=[]
    base=bmesh.new(); base.from_mesh(me)
    for i in range(count):
        bm=base.copy(); 
        for j in range(count):
            if i==j or not bm.verts: continue
            d=pts[j]-pts[i]; m=(pts[i]+pts[j])/2; nn=d/np.linalg.norm(d); wob=nn+rs.randn(3)*.06; r=bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],dist=1e-6,plane_co=m,plane_no=wob,clear_outer=True); e=[g for g in r['geom_cut'] if isinstance(g,bmesh.types.BMEdge) and g.is_boundary]
            if e: 
                try: bmesh.ops.triangle_fill(bm,use_beauty=False,use_dissolve=False,edges=e)
                except Exception: pass
        if len(bm.faces)<2: bm.free(); continue
        bmesh.ops.triangulate(bm,faces=bm.faces[:]); lc=bm.verts.layers.float_vector['c']; lr=bm.verts.layers.float_vector['r']; lw=bm.verts.layers.float_vector['w']; pp=[];nn=[];cc=[];rr=[]
        bm.normal_update()
        for f in bm.faces:
            for v in f.verts: sm=v.normal if f.normal.dot(v.normal)>.8 else f.normal; pp.append(v.co[:]); nn.append(sm[:]); cc.append(v[lc][:]); rr.append((*v[lr][:],v[lw][0]))
        pp=np.array(pp); key=np.round(np.concatenate([pp*1e5,np.array(nn)*50],1)).astype(np.int64); _,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True)
        out.append((pp[ix],np.array(nn)[ix],np.array(cc)[ix],np.array(rr)[ix],inv.reshape(-1,3))); bm.free()
    base.free(); return out
def attrs(P,N,C,R): 
    e=lambda c:(np.clip(c,0,1)*65535).astype(np.uint16); return dict(POSITION=P,NORMAL=N,COLOR_0=np.concatenate([e(C),np.full((len(P),1),65535,np.uint16)],1),_RM=(np.clip(np.concatenate([R[:,:3],R[:,3:4] if R.shape[1]>3 else np.zeros((len(P),1))],1),0,1)*255).astype(np.uint8))
meshes=[]; info={}; tot=[0,0]
for i,(n,d) in enumerate(KIND.items()):
    P,N,C,R,T=merged(n); meshes.append((n,attrs(P,N,C,R),T,None)); tot[0]+=len(T); r=float(np.hypot(P[:,0],P[:,2]).max()) if not n.startswith('balloon') else .12; y0=max(P[:,1].min(),-.17); info[n]=dict(mat=d['mat'],hp=d['hp'],r=round(r,4),y0=round(float(y0),4),y1=round(float(P[:,1].max()),4),glass=d['glass'],n=0)
    if d['frags']:
        fr=fracture(P,N,C,R,T,d['frags'],i+5); info[n]['n']=len(fr)
        for q,(p,nn,c,r_,t) in enumerate(fr): meshes.append((f'{n}~{q}',attrs(p,nn,c,r_),t,None)); tot[1]+=len(t)
# textured models used as props
TX={}
for n,src,sc,rat,mat,hp,fr in(('teacup','DiffuseTransmissionTeacup',1.25,.12,'ceramic',1,10),('radio','BoomBox',11.0,1,'metal',2,9),('car','ToyCar',3.2,.10,'metal',2,0)):
    models.MINP=2500; mt=models.materials(src); g=models.geometry(src,rat); c=0; P=[];N=[];U=[];T=[]
    for m,(p,q,u,t) in g.items():
        if m in('Fabric','Glass'): continue
        key=m; P.append(p*sc);N.append(q);U.append(u);T.append((m,t+c)); c+=len(p)
    P=np.vstack(P);N=np.vstack(N);U=np.vstack(U); mn,mx=P.min(0),P.max(0); P-=[(mn[0]+mx[0])/2,mn[1],(mn[2]+mx[2])/2]
    for m,t in T: ids=np.unique(t); rm=np.zeros(len(P),int); rm[ids]=np.arange(len(ids)); meshes.append((f'{n}@{m}',dict(POSITION=P[ids],NORMAL=N[ids],TEXCOORD_0=U[ids]),rm[t],None)); TX[f'{n}@{m}']={q:v for q,v in mt[m].items() if q in('c','mr','n','ns','f','m','r')}
    info[n]=dict(mat=mat,hp=hp,r=round(float(np.hypot(P[:,0],P[:,2]).max()),4),y0=0,y1=round(float(P[:,1].max()),4),glass=0,n=0,tex=[m for m,_ in T],frag='mug' if n=='teacup' else 'camera')
write('out/props_raw.glb',meshes); json.dump(dict(info=info,tex=TX,ball=[[round(float(x),4) for x in lin(h)] for h in BALL]),open('out/props.json','w')); print('kinds',len(info),'tris',tot,'missing',{q for q in __import__('house').PROPS and [p['k'] for p in __import__('house').PROPS]}-set(info))
print({n:v['n'] for n,v in info.items()})
