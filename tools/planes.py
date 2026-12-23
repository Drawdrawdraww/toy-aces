"""The other two planes: a stubby-winged racer and a twin-engined bomber. They wear the paint sheet made by plane.py; propeller and key are shared."""
import sys,os; sys.path.insert(0,os.path.dirname(__file__))
import numpy as np, math
from geo import Kit, V
from glb import write
pi=math.pi; S=2048
A=dict(fus=(8,8,2040,712),top=(8,728,2040,1240),bot=(8,1256,2040,1768),tail=(8,1784,1100,2040),fin=(1116,1784,1600,2040),misc=(1616,1784,2040,2040))
def uvr(r,u,v):
    x0,y0,x1,y1=A[r]; u,v=np.broadcast_arrays(np.asarray(u,float),np.asarray(v,float)); return np.stack([(x0+(x1-x0)*u)/S,1-(y0+(y1-y0)*v)/S],-1)
def lerp_sec(SEC,z): # smooth curve through the table
    a=np.array(SEC); i=int(np.clip(np.searchsorted(a[:,0],z)-1,0,len(a)-2)); p=[a[max(i-1,0)],a[i],a[i+1],a[min(i+2,len(a)-1)]]; h=p[2][0]-p[1][0]; t=(z-p[1][0])/h
    m1=(p[2]-p[0])/max(p[2][0]-p[0][0],1e-6)*h; m2=(p[3]-p[1])/max(p[3][0]-p[1][0],1e-6)*h; r=(2*t**3-3*t*t+1)*p[1]+(t**3-2*t*t+t)*m1+(-2*t**3+3*t*t)*p[2]+(t**3-t*t)*m2; return r[1:]
def airfoil(n=20,t=.12,camber=.02):
    x=(1-np.cos(np.linspace(0,pi,n)))/2; yt=5*t*(.2969*np.sqrt(x)-.126*x-.3516*x**2+.2843*x**3-.1015*x**4); yc=camber*4*x*(1-x); return x,yc+yt,yc-yt
class Ship:
    def __init__(s,name): s.name=name; s.k=Kit({m:{} for m in('paint','chrome','dark','rubber','glass','skin','brass','leather','prop')})
    def part(s,n): s.k.room=n
    def body(s,SEC,Z0,Z1,part='body',uvr_=('fus',0,1),x0=0,y0=0,nz=54,nu=48):
        s.part(part); zs=np.concatenate([Z0+(Z1-Z0)*(1-np.cos(np.linspace(0,pi/2,9)))*.12,np.linspace(Z0+(Z1-Z0)*.14,Z1-(Z1-Z0)*.05,nz-13),np.linspace(Z1-(Z1-Z0)*.04,Z1,4)]); P=np.zeros((len(zs),nu+1,3)); U=np.zeros((len(zs),nu+1,2)); a=np.linspace(0,2*pi,nu+1)
        for j,z in enumerate(zs):
            w,cy,h,n=lerp_sec(SEC,z); sx,cx=np.sin(a),-np.cos(a); P[j,:,0]=x0+np.sign(sx)*np.abs(sx)**(2/n)*w; P[j,:,1]=y0+cy+np.sign(cx)*np.abs(cx)**(2/n)*h; P[j,:,2]=z; q=(z-Z0)/(Z1-Z0); U[j]=uvr(uvr_[0],np.full(nu+1,uvr_[1]+(uvr_[2]-uvr_[1])*q),a/(2*pi))
        s.k.grid('paint',P,closeu=True,uv=U)
    def surf(s,part,sg,root,span,rows,y0,dih,z0,full,rt,rb): # rows: (share of span, chord, leading edge, thickness); full: half span and chord range on the sheet
        s.part(part); n=16; R=[]
        for q,ch,le,th in rows: x,yu,yl=airfoil(n,th); R.append((root+q*span,le,ch,x,yu*ch,yl*ch,y0+dih*q*span))
        for f in(0,1):
            P=np.zeros((len(R),n,3)); U=np.zeros((len(R),n,2))
            for j,(X,le,ch,x,yu,yl,y) in enumerate(R): P[j,:,0]=sg*X; P[j,:,1]=y+(yu if f==0 else yl); P[j,:,2]=z0+le+x*ch; U[j]=uvr(rt if f==0 else rb,.5+sg*np.clip(X/(2*full[0]),0,.4995),np.clip((le+x*ch-full[1])/(full[2]-full[1]),.002,.998))
            s.k.grid('paint',P,uv=U,flip=(sg>0)==(f==0))
    def fin(s,x0,y0,h,rows): # rows: (share of height, chord, leading edge)
        s.part('tail'); n=14; P=[[],[]]; U=[[],[]]; lo=min(r[2] for r in rows); hi=max(r[2]+r[1] for r in rows)
        for q,ch,le in rows:
            x,yu,yl=airfoil(n,.09,0); y=y0+q*h
            for i,yy in((0,yu),(1,yl)): P[i].append([(x0+v*ch,y,le+u*ch) for u,v in zip(x,yy)]); U[i].append(uvr('fin',(le+x*ch-lo)/(hi-lo),1-np.full(n,.03+.94*max(0,min(1,q)))))
        s.k.grid('paint',np.array(P[0]),uv=np.array(U[0]),flip=False); s.k.grid('paint',np.array(P[1]),uv=np.array(U[1]),flip=True)
    def canopy(s,z0,L,w,h,y,frames,rows=(-1.5,1.5,0)):
        def can(z,t,g=1): q=(z-z0)/L; return (math.sin(t)*w*math.sqrt(max(0,1-abs(q)**2.6))*g,y+math.cos(t)*h*math.sqrt(max(0,1-abs(q)**2.4))*g,z)
        s.part('canopy'); s.k.grid('glass',np.array([[can(z,t) for t in np.linspace(-1.7,1.7,25)] for z in np.linspace(z0-L*.998,z0+L*.998,17)]),flip=True); s.part('body')
        for z in frames: s.k.tube('chrome',[np.array(can(z,t,1.01)) for t in np.linspace(-1.55,1.55,21)],.010,6)
        for t in rows: s.k.tube('chrome',[np.array(can(z,t))+[0,.004,0] for z in np.linspace(z0-L*.97,z0+L*.97,15)],.009,6)
    def pilot(s,z,y,k=1.0):
        s.part('body'); K=s.k; K.ball('leather',0,y,z+.03*k,.125*k,18); K.ball('skin',0,y-.015*k,z-.045*k,.095*k,14); K.lathe('leather',0,y-.13*k,z+.06*k,[(.17*k,-.08*k),(.2*k,0),(.12*k,.06*k),(.07*k,.09*k)],16)
        for sx in(-1,1): K.lathe('chrome',sx*.048*k,y+.026*k,z,[(.034*k,-.13*k),(.036*k,-.142*k),(.03*k,-.146*k)],14,'z'); K.lathe('dark',sx*.048*k,y+.026*k,z,[(.03*k,-.143*k),(1e-4,-.146*k)],14,'z')
        K.tube('brass',[(0,y-.10*k,z+.05),(.03,y-.07*k,z+.16*k),(.02,y-.09*k,z+.26*k),(.05,y-.11*k,z+.36*k)],[.02*k,.028*k,.025*k,.012*k],8,smooth=3)
    def wheel(s,part,x,y,z,r=.156,spat=False,top=-.2,sg=1):
        s.part(part); K=s.k; K.tube('chrome',[(x,top,z+.06),(x,y+.03,z)],.024,10); K.tube('dark',[(x,top,z+.06),(x,(y+top)/2+.05,z+.03)],.034,10); f=r/.156; wx=x+sg*.075
        K.lathe('rubber',wx,y,z,[(.085*f,-.045),(.125*f,-.05),(.15*f,-.03),(.156*f,0),(.15*f,.03),(.125*f,.05),(.085*f,.045)],28,'x'); K.lathe('chrome',wx,y,z,[(1e-4,-.03),(.04*f,-.045),(.05*f,-.03),(.085*f,-.04),(.085*f,.04),(.05*f,.03),(1e-4,.03)],24,'x')
        if spat: s.body([(z-.30,.02,.0,.03,2),(z-.27,.07,.0,.10,2),(z-.12,.10,.01,.17,2.2),(z+.05,.10,.02,.18,2.2),(z+.25,.07,.03,.12,2),(z+.46,.012,.04,.02,2)],z-.30,z+.46,part,('fus',.50,.60),wx,y+.045,26,24)
    def save(s):
        M=[]
        for (r,mat),b in s.k.vl.items(): M.append((f'{r}|{mat}',dict(POSITION=np.vstack(b.p),NORMAL=np.vstack(b.n),TEXCOORD_0=np.vstack(b.uv).copy()),np.vstack(b.t),None))
        write(f'out/{s.name}_raw.glb',M); print(s.name,'tris',sum(len(m[2]) for m in M))
def ell(n,a,b,c,taper=.42,p=6.5,th0=.13,th1=.09,full=14): # rounded wing planform: chord a at the root, leading edge b, sweep c
    R=[]
    for i in range(n+1): q=min(i,full)/full if n!=full else i/full; e=math.sqrt(max(0,1-(q*.9995)**p)); c0=a*(1-taper*q); ch=c0*max(e,.03); R.append((q,ch,b+c*q+(c0-ch)*.42,th0+(th1-th0)*q))
    return R

# ---------- racer: long nose, cockpit far back, clipped wings, wheels in spats ----------
r=Ship('racer'); K=r.k
r.body([(-1.74,.165,.0,.165,2.0),(-1.70,.185,.0,.185,2.0),(-1.5,.222,.0,.226,2.1),(-1.1,.252,.0,.275,2.3),(-.6,.268,.01,.305,2.4),(-.1,.268,.02,.318,2.4),(.35,.252,.04,.315,2.3),(.75,.215,.07,.28,2.15),(1.15,.15,.10,.205,2.0),(1.5,.08,.135,.12,2.0),(1.74,.02,.16,.035,2.0)],-1.74,1.74)
K.lathe('dark',0,0,0,[(.13,-1.735),(.16,-1.745),(.166,-1.73)],32,'z')
# the long spinner comes with the propeller, stretched
for sg in(-1,1): # row of six short exhausts, and a scoop
    for i in range(6): z=-1.42+i*.10; K.tube('dark',[(sg*.232,.09,z),(sg*.285,.105,z+.02),(sg*.302,.095,z+.075)],[.024,.026,.022],8,smooth=2)
P=[]
for z,q in((-.62,.10),(-.64,.12),(-.60,.13),(-.15,.13),(.30,.03)): P.append([(math.cos(t)*q*1.1,-.27+math.sin(t)*q*.7,z) for t in np.linspace(0,2*pi,25)])
K.grid('chrome',np.array(P),closeu=True); K.lathe('dark',0,-.27,0,[(1e-4,-.60),(.085,-.60)],20,'z')
K.box('dark',-.13,.13,.24,.33,.12,.62,b=.03,lit='v'); r.pilot(.36,.43,.78); r.canopy(.36,.42,.155,.27,.27,(.10,.36,.60))
for sg,n in((-1,'wingL'),(1,'wingR')):
    r.surf(n,sg,.21,.98,ell(14,.92,-.62,.16,.30,5.0,.115,.08),-.17,.07,.06,(1.42,-.66,.46),'top','bot')
    r.part(n)
    for dx in(0,.10): K.cyl('dark',sg*(.50+dx),-.115+dx*.07,-.80,-.40,.018,axis='z',seg=10); K.cyl('chrome',sg*(.50+dx),-.115+dx*.07,-.83,-.78,.022,axis='z',seg=10)
    r.wheel(n,sg*.42,-.50,-.32,.135,True,-.17,sg)
for sg in(-1,1): r.surf('tail',sg,.05,.50,ell(9,.40,1.16,.10,.35,5,.09,.08,9),.14,.02,0,(.72,1.10,1.66),'tail','tail')
r.fin(0,.16,.56,[(i/10,(.62*(1-.52*i/10))*max(math.sqrt(max(0,1-((i/10)*.999)**4)),.05),1.02+.34*i/10+(.62*(1-.52*i/10))*(1-max(math.sqrt(max(0,1-((i/10)*.999)**4)),.05))*.5) for i in range(11)])
r.part('tail'); K.tube('chrome',[(0,.05,1.50),(0,-.06,1.60)],.013,8); K.lathe('rubber',0,-.08,1.61,[(.02,-.018),(.042,-.018),(.046,0),(.042,.018),(.02,.018)],16,'x')
r.save()

# ---------- bomber: glazed nose, two engines, turret, twin fins ----------
b=Ship('bomber'); K=b.k
b.body([(-1.42,.335,.0,.355,2.1),(-1.36,.345,.0,.366,2.1),(-1.0,.385,.0,.43,2.25),(-.5,.405,.01,.465,2.4),(.1,.405,.02,.465,2.4),(.6,.372,.04,.425,2.3),(1.1,.30,.08,.335,2.2),(1.6,.205,.12,.225,2.1),(1.95,.11,.15,.12,2.0),(2.06,.03,.16,.035,2.0)],-1.42,2.06,nz=58)
# glazed nose with ribs, bombardier inside
nose=lambda q,t,g=1:(math.sin(t)*.335*math.cos(q)*g,-math.cos(t)*.355*math.cos(q)*g,-1.42-math.sin(q)*.56*(1 if g==1 else 1.008))
b.part('canopy'); K.grid('glass',np.array([[nose(q,t) for t in np.linspace(0,2*pi,41)] for q in np.linspace(pi/2*.999,0,13)]),closeu=True,flip=False); b.part('body')
for t in np.linspace(0,2*pi,9)[:-1]: K.tube('chrome',[nose(q,t,1.006) for q in np.linspace(0,pi/2*.93,12)],.010,6)
for q in(.0,.52,1.02): K.tube('chrome',[nose(q,t,1.006) for t in np.linspace(0,2*pi,33)],.012 if q else .018,6)
K.lathe('dark',0,0,0,[(1e-4,-1.40),(.33,-1.40)],28,'z'); K.ball('leather',0,-.06,-1.56,.115,16); K.ball('skin',0,-.075,-1.63,.088,12); K.tube('dark',[(0,-.20,-1.75),(0,-.24,-2.14)],.020,8); K.cyl('chrome',0,-.247,-2.18,-2.12,.024,axis='z',seg=10)
K.box('dark',-.22,.22,.34,.47,-.98,-.42,b=.03,lit='v'); b.pilot(-.72,.575,.92); b.canopy(-.70,.50,.255,.30,.40,(-.98,-.72,-.46))
# turret: dome on a ring with two guns facing back
K.lathe('chrome',0,.40,.66,[(.215,.0),(.235,.02),(.235,.06),(.205,.075)],32); b.part('canopy'); K.lathe('glass',0,.47,.66,[(.20*math.cos(q),.21*math.sin(q)) for q in np.linspace(0,pi/2*.98,9)],28); b.part('body')
for t in(0,pi/2): K.tube('chrome',[(math.cos(t)*.203*math.cos(q),.47+.213*math.sin(q),.66+math.sin(t)*.203*math.cos(q)) for q in np.linspace(0,pi,17)],.008,6)
K.ball('leather',0,.54,.64,.085,14)
for sx in(-.05,.05): K.cyl('dark',sx,.545,.72,1.18,.016,axis='z',seg=10); K.cyl('chrome',sx,.545,1.16,1.22,.020,axis='z',seg=10)
K.tube('dark',[(0,.52,.20),(0,.72,.22)],[.012,.006],6)
for sg,n in((-1,'wingL'),(1,'wingR')):
    b.surf(n,sg,.34,2.05,ell(14,1.12,-.70,.20,.46,7.5,.15,.09),.02,.10,.12,(2.42,-.74,.46),'top','bot')
    # engine nacelle carries the paint of a plane's nose
    ex,ey=sg*.92,.045; b.body([(-1.30,.205,.0,.205,2.0),(-1.27,.245,.0,.245,2.0),(-1.15,.27,.0,.27,2.0),(-.9,.272,.0,.272,2.0),(-.5,.255,-.01,.262,2.0),(.0,.215,-.02,.235,2.0),(.45,.12,.0,.14,2.0),(.72,.02,.02,.025,2.0)],-1.30,.72,n,('fus',.0,.44),ex,ey,34,36)
    K.lathe('dark',ex,ey,0,[(1e-4,-1.24),(.19,-1.24),(.212,-1.285)],28,'z')
    for i in range(9): a=i*2*pi/9+.2; K.cyl('chrome',ex+math.cos(a)*.115,ey+math.sin(a)*.115,-1.275,-1.23,.034,axis='z',seg=12)
    for i in range(3): K.tube('dark',[(ex+sg*.24,ey-.05,-.62+i*.13),(ex+sg*.30,ey-.055,-.60+i*.13),(ex+sg*.315,ey-.06,-.51+i*.13)],[.026,.028,.024],8,smooth=2)
    b.wheel(n,ex-sg*.075,-.62,-.55,.19,False,-.15,sg)
for sg in(-1,1): b.surf('tail',sg,.10,.80,ell(9,.46,1.52,.05,.12,9,.09,.08,9),.19,.04,0,(1.04,1.44,2.08),'tail','tail')
for sg in(-1,1): b.fin(sg*.86,-.06,.72,[(q,(.60*(1-.30*abs(q-.42)*1.7))*max(math.sqrt(max(0,1-(abs(q-.42)/.585)**3.2)),.06),1.44+.16*q+.30*(1-max(math.sqrt(max(0,1-(abs(q-.42)/.585)**3.2)),.06))) for q in np.linspace(-.16,1.0,14)])
b.part('tail'); K.tube('chrome',[(0,-.02,1.62),(0,-.24,1.72)],.018,8); K.lathe('rubber',0,-.27,1.73,[(.02,-.025),(.06,-.025),(.066,0),(.06,.025),(.02,.025)],16,'x')
b.save()
