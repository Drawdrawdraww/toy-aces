"""The die-cast warbird: geometry by lofting, paintwork (panel lines, rivets, chips, grime) drawn in the same coordinates."""
import sys,os; sys.path.insert(0,os.path.dirname(__file__))
import numpy as np, math, cv2, cairocffi as cairo
from geo import Kit, V
from glb import write
pi=math.pi; S=2048
# atlas rectangles in pixels: x0,y0,x1,y1
A=dict(fus=(8,8,2040,712),top=(8,728,2040,1240),bot=(8,1256,2040,1768),tail=(8,1784,1100,2040),fin=(1116,1784,1600,2040),misc=(1616,1784,2040,2040))
M={k:{} for k in('paint','chrome','dark','rubber','glass','skin','brass','leather','prop')}
k=Kit(M); parts={}
def part(n): k.room=n
def uvr(r,u,v):
    x0,y0,x1,y1=A[r]; u,v=np.broadcast_arrays(np.asarray(u,float),np.asarray(v,float)); return np.stack([(x0+(x1-x0)*u)/S,1-(y0+(y1-y0)*v)/S],-1)
Z0,Z1=-1.46,1.66
SEC=[(-1.46,.215,.0,.215,2.0),(-1.44,.262,.0,.262,2.0),(-1.36,.305,.0,.31,2.05),(-1.15,.338,.0,.355,2.15),(-.85,.352,.01,.385,2.3),(-.45,.36,.03,.41,2.35),(.0,.352,.05,.41,2.3),(.4,.312,.06,.355,2.2),(.8,.235,.075,.27,2.1),(1.2,.15,.09,.18,2.0),(1.5,.075,.10,.105,2.0),(1.62,.03,.105,.05,2.0),(1.66,.002,.105,.004,2.0)]
def sec(z):
    a=np.array(SEC); return [np.interp(z,a[:,0],a[:,i]) for i in range(1,5)]
def smooth_sec(z): # catmull through the table for smooth curvature
    a=np.array(SEC); i=int(np.clip(np.searchsorted(a[:,0],z)-1,0,len(a)-2)); p=[a[max(i-1,0)],a[i],a[i+1],a[min(i+2,len(a)-1)]]; h=p[2][0]-p[1][0]; t=(z-p[1][0])/h
    m1=(p[2]-p[0])/max(p[2][0]-p[0][0],1e-6)*h; m2=(p[3]-p[1])/max(p[3][0]-p[1][0],1e-6)*h; r=(2*t**3-3*t*t+1)*p[1]+(t**3-2*t*t+t)*m1+(-2*t**3+3*t*t)*p[2]+(t**3-t*t)*m2; return r[1:]
part('body'); nu=48; zs=np.concatenate([np.linspace(Z0,-1.34,6),np.linspace(-1.28,1.5,40),np.linspace(1.54,Z1,6)])
P=np.zeros((len(zs),nu+1,3)); U=np.zeros((len(zs),nu+1,2)); a=np.linspace(0,2*pi,nu+1) # 0 = belly, pi = spine
for j,z in enumerate(zs):
    w,cy,h,n=smooth_sec(z); sx,cx=np.sin(a),-np.cos(a); P[j,:,0]=np.sign(sx)*np.abs(sx)**(2/n)*w; P[j,:,1]=cy+np.sign(cx)*np.abs(cx)**(2/n)*h; P[j,:,2]=z; U[j]=uvr('fus',np.full(nu+1,(z-Z0)/(Z1-Z0)),a/(2*pi))
k.grid('paint',P,closeu=True,uv=U)
g=P; 
# nose ring intake, spinner
k.lathe('dark',0,0,0,[(.19,-1.455),(.235,-1.462),(.262,-1.45)],32,'z')
def airfoil(n=20,t=.12,camber=.02):
    x=(1-np.cos(np.linspace(0,pi,n)))/2; yt=5*t*(.2969*np.sqrt(x)-.126*x-.3516*x**2+.2843*x**3-.1015*x**4); yc=camber*4*x*(1-x); return x,yc+yt,yc-yt
def wing(name,sg,span,rootx,sections,tf,ti,y0,z0,dih,rt,rb,full):
    part(name); n=16; rows=[]
    for (s_,ch,le,th) in sections:
        x,yu,yl=airfoil(n,th); X=rootx+s_*span; rows.append((X,le,ch,x,yu*ch,yl*ch,y0+dih*s_*span))
    for surf in(0,1):
        P=np.zeros((len(rows),n,3)); U=np.zeros((len(rows),n,2))
        for j,(X,le,ch,x,yu,yl,y) in enumerate(rows): P[j,:,0]=sg*X; P[j,:,1]=y+(yu if surf==0 else yl); P[j,:,2]=z0+le+x*ch; U[j]=uvr(rt if surf==0 else rb,.5+sg*X/(2*full[0]),(P[j,:,2]-full[1])/(full[2]-full[1]))
        k.grid('paint',P,uv=U,flip=(sg>0)==(surf==0))
W=(1.78,-.72,.42) # half span and chord range covered by the wing textures
ws=[]
for i in range(15):
    s_=min(1,i/11) if i<=11 else 1; 
    e=math.sqrt(max(0,1-(min(i,14)/14*.9995)**6.5)); q=min(i,14)/14; ch=.98*(1-.42*q)*max(e,.03); le=-.68+.10*q+ (.98*(1-.42*q)-ch)*.42; ws.append((q,ch,le,.13-.04*q))
for sg,n in((-1,'wingL'),(1,'wingR')): wing(n,sg,1.44,.29,ws,0,0,-.19,0,.085,'top','bot',W)
T=(.72,1.16,1.66); ts=[]
for i in range(10): q=i/9; e=math.sqrt(max(0,1-(q*.999)**5)); ch=.44*(1-.35*q)*max(e,.04); ts.append((q,ch,1.18+.08*q+(.44*(1-.35*q)-ch)*.4,.09))
for sg in(-1,1): wing('tail',sg,.64,.06,ts,0,0,.12,0,.02,'tail','tail',T)
# fin and rudder
part('tail'); n=14; P=[[],[]]; U=[[],[]]; F=(1.0,1.70,.12,.80)
for i in range(11):
    q=i/10; e=math.sqrt(max(0,1-(q*.999)**4)); c0=.62*(1-.45*q); ch=c0*max(e,.05); le=1.02+.22*q+(c0-ch)*.5; x,yu,yl=airfoil(n,.09,0); y=.14+q*.62
    for s_,yy in((0,yu),(1,yl)): P[s_].append([(v*ch,y,le+u*ch) for u,v in zip(x,yy)]); U[s_].append(uvr('fin',(le+x*ch-F[0])/(F[1]-F[0]),1-(np.full(n,y)-F[2])/(F[3]-F[2])))
k.grid('paint',np.array(P[0]),uv=np.array(U[0]),flip=False); k.grid('paint',np.array(P[1]),uv=np.array(U[1]),flip=True)
# --- fittings ---
part('body')
for sg in(-1,1):
    for i in range(6): z=-1.18+i*.105; k.tube('dark',[(sg*.315,.10,z),(sg*.385,.115,z+.02),(sg*.405,.10,z+.09)],[.028,.03,.026],8,smooth=2)
    k.box('dark',sg*.30,sg*.352,.055,.15,-1.22,-.58,b=.012,lit='v')
P=[]; # chin intake
for z,r in((-1.30,.13),(-1.32,.15),(-1.28,.16),(-.9,.15),(-.55,.05)): P.append([(math.cos(t)*r*1.15,-.33-.02+math.sin(t)*r*.62+(z+.9)*-.02,z) for t in np.linspace(0,2*pi,25)])
k.grid('chrome',np.array(P),closeu=True); k.lathe('dark',0,-.34,0,[(1e-4,-1.27),(.12,-1.27)],20,'z')
# cockpit tub, pilot, canopy
k.box('dark',-.2,.2,.26,.40,-.42,.34,b=.03,lit='v'); k.ball('leather',0,.53,.03,.125,18); k.ball('skin',0,.515,-.045,.095,14); k.lathe('leather',0,.40,.06,[(.17,-.08),(.2,.0),(.12,.06),(.07,.09)],16)
k.tube('dark',[(-.115,.555,-.02),(-.07,.56,-.125),(.07,.56,-.125),(.115,.555,-.02)],.02,8,smooth=3)
for sx in(-1,1): k.lathe('chrome',sx*.048,.556,0,[(.034,-.13),(.036,-.142),(.03,-.146)],14,'z'); k.lathe('dark',sx*.048,.556,0,[(.03,-.143),(1e-4,-.146)],14,'z')
k.tube('brass',[(0,.43,.05),(.03,.46,.16),(.02,.44,.26),(.05,.42,.36)],[.02,.028,.025,.012],8,smooth=3)
part('canopy'); P=[]; nz=17
def can(z,t): q=(z+.12)/.62; w=.215*math.sqrt(max(0,1-abs(q)**2.6)); h=.33*math.sqrt(max(0,1-abs(q)**2.4)); return (math.sin(t)*w,.33+math.cos(t)*h,z)
P=np.array([[can(z,t) for t in np.linspace(-1.7,1.7,25)] for z in np.linspace(-.739,.499,nz)]); k.grid('glass',P,flip=True)
part('body')
for z in(-.42,-.12,.2): k.tube('chrome',[np.array(can(z,t))*[1.012,1,1]+[0,.003,0] for t in np.linspace(-1.55,1.55,21)],.011,6)
for t in(-1.5,1.5,0): k.tube('chrome',[np.array(can(z,t))+[0,.004,0] for z in np.linspace(-.72,.48,15)],.010,6)
k.tube('dark',[(0,.40,.62),(0,.62,.66)],[.012,.006],6); k.tube('dark',[(0,.62,.66),(0,.70,1.42)],.0035,4)
# wind-up key: it is a toy after all
part('key'); k.cyl('brass',0,0,0,.14,.022,seg=12); 
for sg in(-1,1): k.tube('brass',[(0,.13,0),(sg*.05,.15,0),(sg*.12,.19,0),(sg*.135,.25,0),(sg*.08,.29,0),(sg*.03,.25,0),(0,.17,0)],.018,8,smooth=3)
# guns and landing gear hang on the wings
for sg,n in((-1,'wingL'),(1,'wingR')):
    part(n)
    for dx in(0,.11): k.cyl('dark',sg*(.72+dx),-.135+dx*.08,-.84,-.45,.019,axis='z',seg=10); k.cyl('chrome',sg*(.72+dx),-.135+dx*.08,-.87,-.82,.023,axis='z',seg=10)
    x=sg*.55; k.tube('chrome',[(x,-.2,-.32),(x+sg*.03,-.55,-.38)],.024,10); k.tube('dark',[(x,-.2,-.32),(x+sg*.02,-.42,-.36)],.034,10)
    wx=x+sg*.075; k.lathe('rubber',wx,-.58,-.38,[(.085,-.045),(.125,-.05),(.15,-.03),(.156,0),(.15,.03),(.125,.05),(.085,.045)],28,'x'); k.lathe('chrome',wx,-.58,-.38,[(1e-4,-.03),(.04,-.045),(.05,-.03),(.085,-.04),(.085,.04),(.05,.03),(1e-4,.03)],24,'x')
    k.tube('chrome',[(x+sg*.03,-.55,-.38),(wx,-.58,-.38)],.018,8)
part('tail'); k.tube('chrome',[(0,-.02,1.35),(0,-.16,1.45)],.016,8); k.lathe('rubber',0,-.18,1.46,[(.02,-.02),(.05,-.02),(.055,0),(.05,.02),(.02,.02)],16,'x')
# propeller, modelled round its own axis
part('prop'); k.lathe('chrome',0,0,0,[(1e-4,-.36),(.035,-.35),(.085,-.29),(.14,-.18),(.185,-.05),(.205,.02),(.2,.04),(1e-4,.04)],36,'z')
for b in range(3):
    a0=b*2*pi/3; rows=[]
    for i in range(12):
        q=i/11; r=.12+q*.72; c=.105*(math.sin(pi*min(1,q*.86+.16))**.7)+.012; tw=math.radians(62-44*q); th=.03*(1-q)+.008; loop=[]
        for t in np.linspace(0,2*pi,13): u=math.cos(t)*c; v=math.sin(t)*th; loop.append((u*math.cos(tw)-v*math.sin(tw),r,-(u*math.sin(tw)+v*math.cos(tw))-.07))
        rows.append(loop)
    P=np.array(rows); R=np.array([[math.cos(a0),-math.sin(a0),0],[math.sin(a0),math.cos(a0),0],[0,0,1]]); P=P@R.T; uv=np.stack(np.meshgrid(np.linspace(0,1,13),np.linspace(0,1,12)),2); k.grid('prop',P,closeu=True,uv=uv,flip=False)
# ---------- paint ----------
s=cairo.ImageSurface(cairo.FORMAT_ARGB32,S,S); c=cairo.Context(s)
lines=cairo.ImageSurface(cairo.FORMAT_ARGB32,S,S); L=cairo.Context(lines); L.set_source_rgb(1,1,1)
mask=cairo.ImageSurface(cairo.FORMAT_ARGB32,S,S); m=cairo.Context(mask) # white = team colour
def hx(h): h=h.lstrip('#'); return [int(h[i:i+2],16)/255 for i in(0,2,4)]
c.set_source_rgb(1,1,1); c.paint(); m.set_source_rgb(1,1,1); m.paint()
CREAM='#ece4d2'; BLACK='#1c1d1f'
def rect(x,y,w,h,col): 
    for q in(c,): q.rectangle(x,y,w,h); q.set_source_rgb(*hx(col)); q.fill()
    m.rectangle(x,y,w,h); m.set_source_rgb(0,0,0); m.fill()
def X(z): return A['fus'][0]+(z-Z0)/(Z1-Z0)*(A['fus'][2]-A['fus'][0])
fy0,fy1=A['fus'][1],A['fus'][3]; fh=fy1-fy0; Y=lambda t: fy0+t*fh # t: 0 belly .5 spine
rect(X(-1.46),fy0,X(-1.30)-X(-1.46),fh,CREAM); rect(X(.86),fy0,X(1.02)-X(.86),fh,CREAM)
c.rectangle(X(-1.30),Y(.40),X(-.60)-X(-1.30),fh*.20); c.set_source_rgb(*hx(BLACK)); c.fill(); m.rectangle(X(-1.30),Y(.40),X(-.60)-X(-1.30),fh*.20); m.set_source_rgb(0,0,0); m.fill()
rect(X(-1.46),Y(-.02),X(1.66)-X(-1.46),fh*.115,'#b9bdb9'); rect(X(-1.46),Y(.905),X(1.66)-X(-1.46),fh*.115,'#b9bdb9') # grey belly
def spade(q,r,up=1):
    q.save(); q.scale(1,up); q.move_to(0,-r); q.curve_to(r*.25,-r*.55,r*.95,-r*.2,r*.85,r*.32); q.curve_to(r*.78,r*.72,r*.25,r*.7,r*.12,r*.38); q.curve_to(r*.14,r*.7,r*.25,r*.88,r*.42,r*.95); q.line_to(-r*.42,r*.95)
    q.curve_to(-r*.25,r*.88,-r*.14,r*.7,-r*.12,r*.38); q.curve_to(-r*.25,r*.7,-r*.78,r*.72,-r*.85,r*.32); q.curve_to(-r*.95,-r*.2,-r*.25,-r*.55,0,-r); q.close_path(); q.restore()
def roundel(x,y,r,sx=1,sy=1,rot=0,up=1):
    for q in(c,m):
        q.new_path(); q.save(); q.translate(x,y); q.scale(sx,sy); q.rotate(rot)
        for rr,col,mk in((r,CREAM,0),(r*.86,BLACK,0),(r*.66,'#ffffff',1)): q.arc(0,0,rr,0,7); q.set_source_rgb(*(hx(col) if q is c else (mk,)*3)); q.fill()
        spade(q,r*.58,up); q.set_source_rgb(*(hx(CREAM) if q is c else (0,0,0))); q.fill(); q.restore()
pxz=(A['fus'][2]-A['fus'][0])/(Z1-Z0); pxa=fh/(2*pi*.30)
c.select_font_face('DejaVu Sans',cairo.FONT_SLANT_NORMAL,cairo.FONT_WEIGHT_BOLD); m.select_font_face('DejaVu Sans',cairo.FONT_SLANT_NORMAL,cairo.FONT_WEIGHT_BOLD)
for t,fl in((.25,1),(.75,-1)):
    roundel(X(.60),Y(t),58,1,pxa/pxz,0,-1 if fl>0 else 1)
    for q in(c,m): q.save(); q.translate(X(-.06),Y(t)); q.scale(-fl*1.0 if fl>0 else 1,(pxa/pxz)*(1 if fl<0 else -1)); q.set_font_size(108); q.move_to(-70,40); q.set_source_rgb(*(hx(CREAM) if q is c else (0,0,0))); q.show_text('07'); q.new_path(); q.restore()
for r in('top','bot'):
    x0,y0,x1,y1=A[r]; px=(x1-x0)/(2*W[0]); pz=(y1-y0)/(W[2]-W[1]); WX=lambda x:x0+(x+W[0])*px; WZ=lambda z:y0+(z-W[1])*pz
    if r=='bot': rect(x0,y0,x1-x0,y1-y0,'#b9bdb9')
    for sg in(-1,1):
        a_=sorted((WX(sg*1.42),WX(sg*1.80))); rect(a_[0],y0,a_[1]-a_[0],y1-y0,CREAM); a_=sorted((WX(sg*1.34),WX(sg*1.38))); rect(a_[0],y0,a_[1]-a_[0],y1-y0,BLACK)
        roundel(WX(sg*1.0),WZ(-.22),98,1,pz/px)
        L.set_line_width(2.6)
        for x in(.42,.62,.86,1.14,1.40,1.56): L.move_to(WX(sg*x),y0); L.line_to(WX(sg*x),y1); L.stroke()
        L.move_to(WX(sg*.3),WZ(-.42)); L.line_to(WX(sg*1.7),WZ(-.38)); L.stroke(); L.set_line_width(4.5); L.move_to(WX(sg*.42),WZ(.10)); L.line_to(WX(sg*.86),WZ(.075)); L.move_to(WX(sg*.90),WZ(.07)); L.line_to(WX(sg*1.56),WZ(-.03)); L.line_to(WX(sg*1.56),WZ(.2)); L.move_to(WX(sg*.88),WZ(.07)); L.line_to(WX(sg*.88),WZ(.3)); L.stroke()
        L.set_line_width(2.2); L.rectangle(min(WX(sg*.66),WX(sg*.82)),WZ(-.30),abs(px*.16),pz*.16); L.stroke()
x0,y0,x1,y1=A['tail']; px=(x1-x0)/(2*T[0]); pz=(y1-y0)/(T[2]-T[1])
for sg in(-1,1):
    a_=sorted((x0+(sg*.56+T[0])*px,x0+(sg*.72+T[0])*px)); rect(a_[0],y0,a_[1]-a_[0],y1-y0,CREAM); L.set_line_width(4); L.move_to(x0+(sg*.08+T[0])*px,y0+(1.45-T[1])*pz); L.line_to(x0+(sg*.62+T[0])*px,y0+(1.47-T[1])*pz); L.stroke(); L.set_line_width(2.4)
    for x in(.2,.38): L.move_to(x0+(sg*x+T[0])*px,y0); L.line_to(x0+(sg*x+T[0])*px,y1); L.stroke()
x0,y0,x1,y1=A['fin']; w_,h_=x1-x0,y1-y0; rect(x0,y0+h_*.10,w_,h_*.14,CREAM); rect(x0,y0+h_*.30,w_,h_*.10,CREAM); L.set_line_width(4); L.move_to(x0+w_*.58,y0); L.line_to(x0+w_*.60,y1); L.stroke(); L.set_line_width(2.4); L.move_to(x0,y0+h_*.62); L.line_to(x0+w_*.58,y0+h_*.62); L.stroke()
L.set_line_width(2.8)
for z in(-1.30,-1.02,-.60,-.30,.28,.52,.84,1.04,1.26): L.move_to(X(z),fy0); L.line_to(X(z),fy1); L.stroke()
for t in(.12,.30,.70,.88): L.move_to(X(-1.30),Y(t)); L.line_to(X(1.26),Y(t)); L.stroke()
for t in(.36,.64): L.move_to(X(-1.02),Y(t)); L.line_to(X(-.60),Y(t)); L.stroke()
L.rectangle(X(.33),Y(.16),70,60); L.rectangle(X(-.27),Y(.78),60,46); L.stroke(); L.arc(X(.1),Y(.5),22,0,7); L.stroke()
def arr(q): q.flush(); return np.frombuffer(q.get_data(),np.uint8).reshape(S,q.get_stride()//4,4)[:,:S,:3].astype(np.float32).copy()/255
col=arr(s); ln=arr(lines)[...,0]; ms=arr(mask)[...,0]
riv=np.zeros((S,S),np.float32) # rivets follow the panel lines on both sides
hl=cv2.morphologyEx((ln>.5).astype(np.uint8),cv2.MORPH_OPEN,np.ones((1,41),np.uint8)); vl=cv2.morphologyEx((ln>.5).astype(np.uint8),cv2.MORPH_OPEN,np.ones((41,1),np.uint8))
ys,xs=np.nonzero(hl); 
for y,x in zip(ys,xs):
    if x%15==0 and hl[y-1,x]==0: cv2.circle(riv,(x,y-8),2,1,-1,cv2.LINE_AA)
ys,xs=np.nonzero(vl)
for y,x in zip(ys,xs):
    if y%15==0 and vl[y,x-1]==0: cv2.circle(riv,(x-8,y),2,1,-1,cv2.LINE_AA); cv2.circle(riv,(x+11,y),2,1,-1,cv2.LINE_AA)
from numpy.fft import rfft2,irfft2
def noise(beta,seed,ax=1,ay=1):
    r=np.random.RandomState(seed); f=rfft2(r.randn(S,S)); fy=np.fft.fftfreq(S)[:,None]*S*ay; fx=np.fft.rfftfreq(S)[None]*S*ax; q=np.sqrt(fx*fx+fy*fy); q[0,0]=1; a_=q**(-beta/2); a_[0,0]=0; n=irfft2(f*a_,(S,S)); return (n/n.std()).astype(np.float32)
n1=noise(1.9,1); n2=noise(1.2,2); n3=noise(2.4,3)
# wear map: leading edges, nose and panel edges lose paint first
wear=np.zeros((S,S),np.float32); yy,xx=np.mgrid[0:S,0:S].astype(np.float32)
for r in('top','bot'): x0,y0,x1,y1=A[r]; le=y0+((-.68+.10*np.abs((xx-x0)/(x1-x0)*2-1)-W[1])/(W[2]-W[1]))*(y1-y0); d=(yy-le); R_=(yy>=y0)&(yy<=y1); wear[R_]=np.maximum(wear,np.exp(-np.clip(d,0,None)/26)*1.9)[R_]
x0,y0,x1,y1=A['fus']; R_=(yy<=y1); wear[R_]=np.maximum(wear,np.exp(-(xx-x0)/34)*1.5)[R_]
ed=cv2.GaussianBlur(ln,(0,0),5); wear+=np.clip(ed*2.2,0,.75); chips=(n1*.55+n2*.75+wear*1.55>2.62).astype(np.float32); chips=np.maximum(chips,(n2*.9+n1*.35>3.55).astype(np.float32)); chips=cv2.GaussianBlur(chips,(0,0),.7)
halo=np.clip(cv2.GaussianBlur(chips,(0,0),1.8)-chips,0,1)
grime=np.clip(cv2.GaussianBlur(ln,(0,0),4)*1.6,0,1)*.35+np.clip(cv2.GaussianBlur(ln,(81,1),0)*1.0,0,1)*.0
streak=np.zeros((S,S),np.float32); x0,y0,x1,y1=A['fus']
for t in(.31,.69): b_=np.exp(-((yy-Y(t))/26)**2)*np.clip((xx-X(-1.15))/60,0,1)*np.exp(-np.clip(xx-X(-.6),0,None)/520); streak=np.maximum(streak,b_*np.clip(.75+n3*.25,0,1.2)*(yy<y1))
rgb=col[...,::-1].copy(); tone=1+n3*.028+n1*.012; rgb*=tone[...,None]; rgb*=(1-.55*ln*.8-grime*.55)[...,None]; rgb*=(1-riv*.12)[...,None]; rgb=rgb*(1-streak[...,None]*.62)+np.array([.10,.085,.07])*streak[...,None]*.62; rgb*=(1-halo*.5)[...,None]
metal=np.array([.72,.72,.70])*(1+n2*.05)[...,None]; rgb=rgb*(1-chips[...,None])+metal*chips[...,None]; ms=ms*(1-chips)
rough=.30+n3*.025+n1*.02+grime*.35+streak*.35; rough=rough*(1-chips)+.34*chips; met=chips*.95
h=-cv2.GaussianBlur(ln,(0,0),1.1)*1.0+cv2.GaussianBlur(riv,(0,0),.9)*.55-chips*.18+n2*.006; dx=(np.roll(h,-1,1)-np.roll(h,1,1))*1.5; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*1.5; n=np.dstack([-dx,dy,np.ones_like(h)]); n/=np.linalg.norm(n,axis=2,keepdims=True)
O='out/assets/plane/'; os.makedirs(O,exist_ok=True); q=cv2.IMWRITE_WEBP_QUALITY
half=lambda i:cv2.resize(i,(1024,1024),interpolation=cv2.INTER_AREA)
bgra=np.dstack([np.clip(rgb,0,1)[...,::-1],np.clip(ms,0,1)]); 
cv2.imwrite(O+'plane_c.webp',(np.clip(rgb,0,1)[...,::-1]*255).astype(np.uint8),[q,90]); orm=half(np.dstack([met,rough,ms]).astype(np.float32)); cv2.imwrite(O+'plane_mrt.webp',(np.clip(orm,0,1)*255).astype(np.uint8),[q,92]); cv2.imwrite(O+'plane_n.webp',((n*.5+.5)[...,::-1]*255).astype(np.uint8),[q,90])
meshes=[]
for (r,mat),b in k.vl.items():
    P=np.vstack(b.p); N=np.vstack(b.n); UV=np.vstack(b.uv).copy(); TT=np.vstack(b.t); meshes.append((f'{r}|{mat}',dict(POSITION=P,NORMAL=N,TEXCOORD_0=UV),TT,None))
write('out/plane_raw.glb',meshes); print('tris',sum(len(m_[2]) for m_ in meshes),[m_[0] for m_ in meshes])
