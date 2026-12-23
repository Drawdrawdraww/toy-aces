"""One gloved right hand with a sleeve, jointed like a real one (the left is its mirror image).
The wrist is the origin, fingers point along -z, the palm faces -y and the thumb is on the -x side. Writes out/army2/hands.npy."""
import numpy as np, math, sys, os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from army import V,nrm,cone,ell,box,tube,ring,su,ss,U,grad,decimate,ao
from skimage.measure import marching_cubes
F=[(-.0300,.0010,-.0920,-.085,(.043,.026,.021),.0096),(-.0100,.0030,-.0960,-.020,(.047,.030,.022),.0098),(.0105,.0022,-.0920,.045,(.043,.028,.021),.0094),(.0292,-.0008,-.0830,.115,(.034,.021,.018),.0084)] # joint x,y,z, spread, bone lengths, radius
TH=dict(p=V(-.0225,-.0080,-.0200),d=nrm(V(-.66,-.30,-.69)),l=(.040,.033,.026),r=(.0150,.0122,.0112))
BONES=[('hand',-1,V(0,0,0))]; SEG=[]
for i,(x,y,z,s,L,r) in enumerate(F):
    d=V(math.sin(s),0,-math.cos(s)); p=V(x,y,z); par=0
    for k in range(3): BONES.append((f'f{i}{k}',par,p.copy())); par=len(BONES)-1; p=p+d*L[k]
p=TH['p'].copy(); par=0
for k in range(3): BONES.append((f't{k}',par,p.copy())); par=len(BONES)-1; p=p+TH['d']*TH['l'][k]
BONES.append(('arm',-1,V(0,0,.004)))
def frame(P,p,d): # finger space: along, up, side
    up=V(0,1,0); up=nrm(up-d*(up@d)); sd=np.cross(d,up); q=P-p; return q@d,q@up,q@sd
def finger(i):
    x,y,z,s,L,r=F[i]; d=V(math.sin(s),0,-math.cos(s)); p=V(x,y,z); T=sum(L); J=[0,L[0],L[0]+L[1],T]
    def f(P):
        t,u,w=frame(P,p,d); e=cone(P,p-d*.016,p+d*J[1],r*1.10,r*1.02); e=su(e,cone(P,p+d*J[1],p+d*J[2],r*1.02,r*.95),.002); e=su(e,cone(P,p+d*J[2],p+d*(T-r*.75),r*.95,r*.86),.002)
        for k,j in enumerate(J[1:3]): # knuckles bulge, and the glove creases under them
            c=p+d*j; e=su(e,ell(P,c+V(0,r*.22,0),(r*.98,r*.92,r*1.10)),.003)
            for o in(-.0030,.0012): e=ss(e,cone(P,c+d*o+V(0,-r*1.18,0)-np.cross(d,V(0,1,0))*r,c+d*o+V(0,-r*1.18,0)+np.cross(d,V(0,1,0))*r,.0011),.0016)
        q=p+d*(J[0]+L[0]*.55); a=np.stack([(t-L[0]*.56)/(L[0]*.27),(u-r*.92)/(.0032),w/(r*.72)],-1); pad=(np.sum(np.abs(a)**4,-1)**.25-1)*.0030; e=su(e,pad,.0014) # moulded guard on the first bone
        a=np.stack([(t-J[1]-L[1]*.52)/(L[1]*.27),(u-r*.86)/(.0024),w/(r*.66)],-1); e=su(e,(np.sum(np.abs(a)**4,-1)**.25-1)*.0024,.0012)
        sm=np.abs(w)-.0; e=ss(e,np.hypot(np.abs(w)-r*.98,u+r*.10)-.0007,.0009) # side seams
        e=ss(e,np.maximum(np.abs(t-(J[2]+L[2]*.30))-.0006,-(np.hypot(u,w)-r*.80)),.0008); return e
    return f,(p-V(.017,.018,0)-V(0,0,T+.012)*1,p+V(.022,.018,.022)),p,d,J
def thumb():
    p,d,l,r=TH['p'],TH['d'],TH['l'],TH['r']; J=[0,l[0],l[0]+l[1],sum(l)]
    def f(P):
        t,u,w=frame(P,p,d); e=cone(P,p-d*.004,p+d*J[1],r[0]*1.12,r[1]*1.05); e=su(e,cone(P,p+d*J[1],p+d*J[2],r[1]*1.05,r[2]),.003); e=su(e,cone(P,p+d*J[2],p+d*(J[3]-.008),r[2],r[2]*.90),.003); e=su(e,ell(P,p+d*J[1]+V(0,.002,0),(.0130,.0118,.0130)),.004)
        a=np.stack([(t-J[1]-l[1]*.5)/(l[1]*.30),(u-r[1]*.90)/.0026,w/(r[1]*.62)],-1); e=su(e,(np.sum(np.abs(a)**4,-1)**.25-1)*.0026,.0014); e=ss(e,np.maximum(np.abs(t-(J[2]+l[2]*.34))-.0006,-(np.hypot(u,w)-r[2]*.80)),.0008); return e
    return f,(p+V(-.095,-.055,-.100),p+V(.030,.026,.026)),p,d,J
def palm(P):
    x,y,z=P[...,0],P[...,1],P[...,2]; t=np.clip(-z/.09,0,1); hw=.0300+.0115*t; d=np.stack([np.abs(x-.0005)-hw+.0125,np.abs(y+.001)-.0150+.0125+.0015*t,np.abs(z+.044)-.0480+.0125],-1); e=np.linalg.norm(np.maximum(d,0),axis=-1)+np.minimum(d.max(-1),0)-.0125
    e=su(e,ell(P,(-.0210,-.0110,-.0330),(.0190,.0150,.0310)),.010); e=su(e,ell(P,(.0260,-.0090,-.0340),(.0130,.0120,.0330)),.008); e=ss(e,ell(P,(.004,-.0230,-.052),(.018,.0105,.026)),.008)
    for i,(fx,fy,fz,s,L,r) in enumerate(F): e=su(e,ell(P,(fx,fy+.0045,fz+.004),(.0112,.0095,.0130)),.005)
    q=P-V(0,.0165,-.0800); g=np.stack([q[...,0]/.0385,(q[...,1]+q[...,0]**2*3.0)/.0052,(q[...,2]-q[...,0]**2*2.2)/.0125],-1); g=(np.sum(np.abs(g)**5,-1)**.2-1)*.0052 # knuckle guard
    for i in range(3): g=ss(g,np.hypot(x-(-.0200+.0205*i),y-.0215+(x**2)*3.0)-.0024,.0014)
    e=U(e,g,k=.0016); e=su(e,box(P,(.0015,.0150,-.0420),(.0225,.0022,.0170),.0018),.002)
    for i in range(3): e=ss(e,box(P,(.0015,.0180,-.0330-i*.0090),(.0170,.0016,.0011),.0006),.001)
    return e
def wrist(P): # strap and cuff
    x,y,z=P[...,0],P[...,1],P[...,2]; rr=np.hypot(x,(y+.001)*1.42); a=np.arctan2(y,x); e=np.maximum(rr-.0310-.012*np.clip(z*8,0,.35),np.abs(z-.008)-.024); e=np.hypot(np.maximum(rr-.0300,0),np.maximum(np.abs(z-.006)-.022,0))-.0030
    st=np.hypot(np.maximum(np.abs(rr-.0322)-.0010,0),np.maximum(np.abs(z-.0060)-.0105,0))-.0012; e=su(e,st,.0012); e=su(e,box(P,(.0060,.0238,.0060),(.0150,.0016,.0088),.0012),.001); return e
def ridge(t): s=np.sin(t); return np.sign(s)*(1-np.sqrt(1-np.clip(np.abs(s),0,1)*.999))*1.1+s*.25 # folds: soft valleys, sharper crests
def sleeve(P):
    x,y,z=P[...,0],P[...,1],P[...,2]; t=np.clip((z-.02)/.30,0,1); c=np.stack([x,(y+.001)*1.16],-1); rr=np.linalg.norm(c,axis=-1); a=np.arctan2(y,x); R=.0385+.0185*t; fold=.0036*ridge(z*88+np.sin(a*2+z*22)*1.7+.6)*np.exp(-((z-.080)/.045)**2)+.0050*ridge(z*52+a*1.3+np.sin(a*3+1)*1.0)*np.exp(-((z-.215)/.085)**2)+.0024*ridge(a*2.5+z*34+np.sin(z*40)*.8)*np.exp(-((z-.15)/.09)**2)
    e=np.maximum(rr-R-fold,np.maximum(.022-z,z-.330)); cu=np.hypot(np.maximum(np.abs(rr-.0375)-.0016,0),np.maximum(np.abs(z-.0305)-.0085,0))-.0020; e=su(e,cu,.0025); e=su(e,box(P,(.0405,.004,.0310),(.0030,.0070,.0060),.0015),.0012)
    e=ss(e,ell(P,(0,0,.018),(.0345,.0290,.012)),.002); return e*.82
def build(f,lo,hi,st,n,aos):
    lo,hi=V(*lo),V(*hi); N=np.ceil((hi-lo)/st).astype(int)+1; P=np.stack(np.meshgrid(*[lo[i]+np.arange(N[i])*st for i in range(3)],indexing='ij'),-1); G=np.stack([f(P[i:i+1])[0] for i in range(N[0])]).astype(np.float32)
    p,t,_,_=marching_cubes(G,0,spacing=(st,)*3); p=p+lo; t=t[:,::-1]; p,t=decimate(p,t,n); p=p-grad(f,p,st*.5)*np.clip(f(p),-st,st)[:,None]; g=grad(f,p,st*.6); fn=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]])
    if (fn*g[t].mean(1)).sum()<0: t=t[:,::-1]
    return p,g,ao(f,p,g,aos),t
def main():
    PP,NN,CC,II,SI,SW=[],[],[],[],[],[]; base=0
    def put(m,tone,rough,si,sw):
        nonlocal base
        p,g,o,t=m; n=len(p); PP.append(p); NN.append(g); CC.append(np.c_[np.full((n,3),tone),o,np.full(n,rough),np.zeros((n,3))]); II.append(t.ravel()+base); SI.append(si); SW.append(sw); base+=n; print(n,len(t),flush=True)
    def chain(m,p,d,J,first,own=.012): # weights along a finger
        P=m[0]; t=(P-p)@d; n=len(P); W=np.zeros((n,4)); e=.0075; s=lambda x: np.clip((t-x+e)/(2*e),0,1); a,b,c=s(J[0]),s(J[1]),s(J[2]); W[:,0]=1-a; W[:,1]=a*(1-b); W[:,2]=b*(1-c); W[:,3]=c; si=np.tile(np.array([0,first,first+1,first+2],np.uint8),(n,1)); return si,q8(W)
    def q8(W): w=np.round(W/W.sum(1,keepdims=True)*255).astype(int); k=W.argmax(1); w[np.arange(len(W)),k]+=255-w.sum(1); return w.astype(np.uint8)
    for i in range(4):
        f,(lo,hi),p,d,J=finger(i); m=build(f,lo,hi,.0011,1500,.003); put(m,.34,.50,*chain(m,p,d,J,1+i*3))
    f,(lo,hi),p,d,J=thumb(); m=build(f,lo,hi,.0013,1700,.003); put(m,.34,.50,*chain(m,p,d,J,13))
    m=build(palm,(-.055,-.034,-.112),(.055,.030,.012),.0013,3400,.004); n=len(m[0]); one=lambda n,b:(np.tile(np.array([b,0,0,0],np.uint8),(n,1)),np.tile(np.array([255,0,0,0],np.uint8),(n,1))); put(m,.34,.50,*one(n,0))
    m=build(wrist,(-.042,-.036,-.022),(.042,.036,.034),.0014,1500,.004); n=len(m[0]); put(m,.20,.60,*one(n,0))
    m=build(sleeve,(-.078,-.070,.012),(.078,.070,.338),.0026,4200,.009); n=len(m[0]); W=np.zeros((n,4)); a=np.clip((m[0][:,2]-.020)/.05,0,1); W[:,0]=1-a; W[:,1]=a; put(m,1.0,.46,np.tile(np.array([0,16,0,0],np.uint8),(n,1)),q8(W))
    np.save('out/army2/hands.npy',dict(meta=dict(bones=[[n,p,*[round(float(v),5) for v in q]] for n,p,q in BONES],spread=[f[3] for f in F],thumb=TH['d'].round(4).tolist()),meshes=[dict(name='hand',p=np.concatenate(PP),n=np.concatenate(NN),c=np.concatenate(CC),i=np.concatenate(II),skin=(np.concatenate(SI),np.concatenate(SW)))]),allow_pickle=True)
if __name__=='__main__': main()
