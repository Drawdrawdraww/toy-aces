"""Cockpit art: a leather flying glove sculpted from distance fields, and the painted dashboard, leather and metal textures."""
import sys,os; sys.path.insert(0,os.path.dirname(__file__))
import numpy as np, cv2, cairocffi as cairo, math
from skimage.measure import marching_cubes
from glb import write
pi=math.pi; O='out/assets/plane/'; os.makedirs(O,exist_ok=True)
# ---- glove, around a stick along +y at the origin; +z is toward the pilot
def cap(P,a,b,r0,r1=None):
    r1=r0 if r1 is None else r1; a=np.array(a,np.float32);b=np.array(b,np.float32); ab=b-a; t=np.clip(((P-a)@ab)/(ab@ab),0,1); return np.sqrt(((P-a-t[...,None]*ab)**2).sum(-1))-(r0+(r1-r0)*t)
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def ell(P,c,r): q=(P-np.array(c,np.float32))/np.array(r,np.float32); l=np.sqrt((q**2).sum(-1)); return (l-1)*min(r)
def chain(P,pts,rs,k=.004):
    d=None
    for i in range(len(pts)-1): e=cap(P,pts[i],pts[i+1],rs[i],rs[i+1]); d=e if d is None else smin(d,e,k)
    return d
def field(P):
    d=ell(P,(.030,-.004,.020),(.030,.046,.030)); d=smin(d,ell(P,(.020,-.034,.030),(.026,.024,.024)),.016) # back and heel of the hand
    d=smin(d,cap(P,(.034,-.030,.036),(.066,-.092,.106),.027,.026),.022)                                        # wrist
    for i,(y,r,R) in enumerate([(.036,.0118,.0425),(.0125,.0124,.0435),(-.0115,.0120,.0430),(-.034,.0108,.0415)]):
        a=np.radians([38,-2,-48,-98,-146,-186]); pts=[(R*(1.10 if j==0 else 1)*math.cos(t),y+(.004 if j==0 else 0)-.0012*j,R*math.sin(t)*.98) for j,t in enumerate(a)]
        f=chain(P,pts,[r*1.12,r*1.08,r*1.03,r*1.0,r*.97,r*.90]); d=smin(d,f,.0055)
    th=chain(P,[(.026,.004,.044),(.006,.030,.045),(-.012,.050,.036),(-.0125,.0635,.0165)],[.0165,.0142,.0125,.0108],.006); d=smin(d,th,.009)
    # seams and creases
    for y in(.024,.0005,-.023): d=d+.0016*np.exp(-((P[...,1]-y)/.0022)**2)*np.exp(-((P[...,2]-.030)/.022)**2)*(P[...,0]>.01)
    w=(P-np.array([.034,-.030,.036],np.float32))@(np.array([.032,-.062,.070],np.float32)/.0989); d=d+.0011*np.sin(w*330+P[...,0]*70)*np.exp(-((w-.012)/.016)**2)
    # gauntlet cuff, rolled at the end
    c=cap(P,(.054,-.069,.080),(.098,-.154,.176),.0345,.053); ax=np.array([.044,-.085,.096],np.float32); L=np.linalg.norm(ax); t=(P-np.array([.054,-.069,.080],np.float32))@(ax/L); c=np.maximum(c,-t); c=c-.0022*np.exp(-((t-.004)/.004)**2)-.0016*np.exp(-((t-.030)/.0022)**2); return np.minimum(d,c)
h=.0027; lo=np.array([-.075,-.20,-.065]); hi=np.array([.155,.085,.215]); n=((hi-lo)/h).astype(int); g=[np.arange(m)*h+l for m,l in zip(n,lo)]; F=np.zeros(n,np.float32)
for i in range(n[0]): Y,Z=np.meshgrid(g[1],g[2],indexing='ij'); F[i]=field(np.stack([np.full_like(Y,g[0][i]),Y,Z],-1).astype(np.float32))
V_,T_,_,_=marching_cubes(F,0); V_=V_*h+lo; e=.0012; N_=np.stack([field((V_+np.eye(3)[a]*e).astype(np.float32))-field((V_-np.eye(3)[a]*e).astype(np.float32)) for a in range(3)],1); N_/=np.linalg.norm(N_,axis=1,keepdims=True); T_=T_[:,::-1]
fn=np.cross(V_[T_[:,1]]-V_[T_[:,0]],V_[T_[:,2]]-V_[T_[:,0]]); 
if (fn*N_[T_[:,0]]).sum()<0: T_=T_[:,::-1]
ao=np.ones(len(V_)); # crevices get darker
for s in(.004,.009,.018): ao*=np.clip(field((V_+N_*s).astype(np.float32))/s*.6+.42,.25,1)
ax=np.abs(N_[T_].mean(1)).argmax(1); P=V_[T_].reshape(-1,3); N=N_[T_].reshape(-1,3); A=ao[T_].reshape(-1); AX=np.repeat(ax,3); uv=np.where((AX==0)[:,None],P[:,[2,1]],np.where((AX==1)[:,None],P[:,[0,2]],P[:,[0,1]]))/.075
# seams of stitching: darken a thin line at the cuff joint
col=np.clip(A,0,1)[:,None]*np.ones(3); write('out/pit_raw.glb',[('glove',dict(POSITION=P,NORMAL=N,TEXCOORD_0=uv,COLOR_0=(col*255).astype(np.uint8)),np.arange(len(P)).reshape(-1,3),None)]); print('glove tris',len(T_))
# ---- textures
q=cv2.IMWRITE_WEBP_QUALITY; rs=np.random.RandomState(4)
def tnoise(S,beta,seed): r=np.random.RandomState(seed); f=np.fft.rfft2(r.randn(S,S)); fy=np.fft.fftfreq(S)[:,None]*S; fx=np.fft.rfftfreq(S)[None]*S; m=np.sqrt(fx*fx+fy*fy); m[0,0]=1; a=m**(-beta/2); a[0,0]=0; x=np.fft.irfft2(f*a,(S,S)); return (x/x.std()).astype(np.float32)
def nrm(H,k): dx=(np.roll(H,-1,1)-np.roll(H,1,1))*k; dy=(np.roll(H,-1,0)-np.roll(H,1,0))*k; m=np.dstack([-dx,dy,np.ones_like(H)]); m/=np.linalg.norm(m,axis=2,keepdims=True); return ((m*.5+.5)[...,::-1]*255).astype(np.uint8)
S=512; m=1500; pt=rs.rand(m,2)*S; im=np.full((3*S,3*S),255,np.uint8)
for a in range(3):
    for b in range(3):
        for x,y in pt: im[int(y+a*S)%(3*S),int(x+b*S)%(3*S)]=0
D,lab=cv2.distanceTransformWithLabels(im,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL); L=lab.astype(np.float32); edge=((np.abs(cv2.Laplacian(L,cv2.CV_32F))>0)*1.).astype(np.float32); edge=cv2.GaussianBlur(edge,(0,0),1.8)[S:2*S,S:2*S]; H=-edge*1.5+tnoise(S,2.2,1)*.10+tnoise(S,1.2,2)*.05
cv2.imwrite(O+'pit_leather_n.webp',nrm(H,1.5),[q,88])
r=np.clip(.50+edge*.28+tnoise(S,2.4,3)*.05,0,1); c=np.clip(.80-edge*.32+tnoise(S,2.2,5)*.07,0,1); cv2.imwrite(O+'pit_leather_c.webp',(np.dstack([c,r,c])*255).astype(np.uint8),[q,88]) # R shade, G roughness
# dashboard: cream enamel on metal, screws, seams, engraved plates; x -0.62..0.62, y -0.42..0.02 in cockpit units
W,Hh=2048,727; X0,Y1=-.62,.02; K=W/1.24; px=lambda x,y:((x-X0)*K,(Y1-y)*K)
def surf(fn): s=cairo.ImageSurface(cairo.FORMAT_ARGB32,W,Hh); c=cairo.Context(s); c.set_antialias(cairo.ANTIALIAS_BEST); fn(c); return np.frombuffer(bytes(s.get_data()),np.uint8).reshape(Hh,W,4).astype(np.float32)[...,2]/255
G=[(-.27,-.17,.062),(0,-.105,.066),(.27,-.17,.062)]
def seams(c):
    c.set_source_rgb(1,1,1); c.set_line_width(2.6)
    for x in(-.42,.42): c.move_to(*px(x,.02)); c.line_to(*px(x,-.42)); c.stroke()
    for x,y,r in G: c.arc(*px(x,y),r*1.36*K,0,2*pi); c.stroke()
    a,b=px(-.205,-.215); c.rectangle(a,b,.135*K,.068*K); c.stroke()
SC=[(x+r*1.27*math.cos(t),y+r*1.27*math.sin(t)) for x,y,r in G for t in np.radians([45,135,225,315])]+[(s*.445,y) for s in(-1,1) for y in(-.20,-.27,-.34,-.41)]+[(s*.395,y) for s in(-1,1) for y in(-.16,-.25,-.34)]
def screws(c):
    c.set_source_rgb(1,1,1)
    for x,y in SC: c.arc(*px(x,y),.0062*K,0,2*pi); c.fill()
def slots(c):
    c.set_source_rgb(1,1,1); c.set_line_width(2.6)
    for i,(x,y) in enumerate(SC): a=i*2.4; u,v=px(x,y); d=.0050*K; c.move_to(u-d*math.cos(a),v-d*math.sin(a)); c.line_to(u+d*math.cos(a),v+d*math.sin(a)); c.stroke()
PL=[(-.27,-.262,'THROTTLE'),(0,-.198,'AIRSPEED'),(.27,-.262,'HULL'),(.125,-.274,'ROCKETS'),(-.1375,-.228,'MAGS   PUMP   LAMPS')]
def plates(c):
    c.set_source_rgb(1,1,1)
    for x,y,t in PL[:4]: w=(.012*len(t)*.72+.02)*K; u,v=px(x,y); c.rectangle(u-w/2,v-.0085*K,w,.017*K); c.fill()
def text(c):
    c.set_source_rgb(1,1,1); c.select_font_face('Barlow Condensed SemiBold' if False else 'DejaVu Sans Condensed',cairo.FONT_SLANT_NORMAL,cairo.FONT_WEIGHT_BOLD)
    for i,(x,y,t) in enumerate(PL): c.set_font_size((.0125 if i<4 else .0085)*K); e_=c.text_extents(t); u,v=px(x,y); c.move_to(u-e_[2]/2-e_[0],v-e_[3]/2-e_[1]); c.show_text(t)
se,sc,sl,pl,tx=[surf(f) for f in(seams,screws,slots,plates,text)]
bl=lambda a,s:cv2.GaussianBlur(a,(0,0),s); n1=cv2.resize(tnoise(1024,1.9,7),(W,W))[:Hh]; n2=cv2.resize(tnoise(1024,1.1,8),(W,W))[:Hh]; n3=cv2.resize(tnoise(1024,2.6,9),(W,W))[:Hh]
yy,xx=np.mgrid[0:Hh,0:W].astype(np.float32); X=xx/K+X0; Yv=Y1-yy/K; top=-.005-.27*np.abs(X/.62)**2.2; edge_=np.clip(np.exp(-(top-Yv)/.012),0,1.5)
wear=np.clip(bl(se,5)*2.6,0,1)*.8+edge_*1.2+np.clip(bl(sc,7)*1.3,0,1)*.5; chip=bl((n1*.55+n2*.7+wear*1.35>2.55).astype(np.float32),.7); chip*=1-np.clip(sc+pl,0,1); halo=np.clip(bl(chip,2.2)-chip,0,1)
base=np.array([.80,.745,.62])*(1+n3*.03+n1*.012)[...,None]; ao=np.ones((Hh,W),np.float32)
for x,y,r in G: d=np.hypot(X-x,Yv-y+.008); ao*=1-.62*np.exp(-np.clip((d-r*1.16)/.014,0,None)**1.2)
ao*=1-.60*np.exp(-np.clip((top-Yv-.012)/.030,0,None)); dx=np.maximum(np.abs(X-.125)-.065,0); dy=np.maximum(np.abs(Yv+.229)-.0375,0); ao*=1-.55*np.exp(-np.hypot(dx,dy)/.010)
rgb=base*(1-se*.72)[...,None]*(1-np.clip(bl(se,4)*1.0+bl(sc,5)*.55*(1-sc),0,.6)*.6)[...,None]*(1-halo*.45)[...,None]; rgb=rgb*(1-chip[...,None])+np.array([.46,.46,.45])*(1+n2*.08)[...,None]*chip[...,None]
rgb=rgb*(1-pl[...,None])+np.array([.035,.034,.033])*pl[...,None]; rgb=rgb*(1-tx[...,None])+(np.array([.86,.83,.74])*np.clip(pl+0,0,1)[...,None]+np.array([.12,.10,.09])*(1-np.clip(pl,0,1))[...,None])*tx[...,None]
rgb=rgb*(1-sc[...,None])+np.array([.56,.55,.52])*sc[...,None]; rgb*=(1-sl*.85)[...,None]*ao[...,None]
cv2.imwrite(O+'pit_dash_c.webp',(np.clip(rgb,0,1)[...,::-1]*255).astype(np.uint8),[q,90])
met=np.clip(chip+sc,0,1); rough=np.clip(.36+n3*.03+n2*.015+halo*.3+bl(se,3)*.4,.1,1)*(1-met)+.36*met; rough=rough*(1-pl)+.42*pl
cv2.imwrite(O+'pit_dash_mr.webp',(np.clip(np.dstack([met,rough,ao]),0,1)*255).astype(np.uint8),[q,88])
hh=-bl(se,1.4)*2.2+bl(sc,2.0)*2.2-bl(sl,.9)*1.4+bl(pl,1.0)*.9-chip*.25+n1*.035+n2*.012; cv2.imwrite(O+'pit_dash_n.webp',nrm(hh,1.1),[q,88])
print({f:os.path.getsize(O+f)//1024 for f in os.listdir(O)})
