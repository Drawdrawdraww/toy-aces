"""The hands you see in first person: a tactical glove and the sleeve of a combat shirt, sculpted in sculpt/hand.c and jointed like real ones.
The wrist is the origin, fingers point along -z, the palm faces -y and the thumb is on the -x side (the left hand is its mirror image).
Writes out/army2/hands.npy and assets/army/hand_*.webp."""
import numpy as np, math, sys, os, ctypes
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from bakemap import *
LIB=sculpt('hand'); LIB.L.chains.argtypes=[F32,ctypes.c_long,F32]
F=[(-.0300,.0010,-.0920,-.085,(.043,.026,.021)),(-.0100,.0030,-.0960,-.020,(.047,.030,.022)),(.0105,.0022,-.0920,.045,(.043,.028,.021)),(.0292,-.0008,-.0830,.115,(.034,.021,.018))] # knuckle x,y,z, spread, bone lengths
TP,TD,TL=V(-.0225,-.0080,-.0200),nrm(V(-.66,-.30,-.69)),(.040,.033,.026)
BONES=[('hand',-1,V(0,0,0))]
for i,(x,y,z,s,L) in enumerate(F):
    d=V(math.sin(s),0,-math.cos(s)); p=V(x,y,z); par=0
    for k in range(3): BONES.append((f'f{i}{k}',par,p.copy())); par=len(BONES)-1; p=p+d*L[k]
p=TP.copy(); par=0
for k in range(3): BONES.append((f't{k}',par,p.copy())); par=len(BONES)-1; p=p+TD*TL[k]
BONES.append(('arm',-1,V(0,0,.004)))
TONE=np.array([.360,.255,.150,.215,1.,.5,.3]); ROUGH=np.array([.74,.50,.40,.66,.80,.7,.8]) # mesh, leather, moulded rubber, strap, cloth, thread, lining
sm=lambda a,b,x: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def camo(q,M,to,ro,A): # three shades of the wearer's colour on the sleeve, worn paler on the high spots
    from scipy.ndimage import map_coordinates
    rs=np.random.RandomState(5); G=rs.rand(24,24,24); n=lambda f,o: map_coordinates(G,(np.c_[q[:,0],q[:,1],q[:,2]*.62].T*f+o)%23,order=1); a=n(62,3)*.65+n(140,9)*.35; b=n(58,14)*.65+n(150,1)*.35; k=np.where(a>.585,.66,np.where(b>.60,.84,1.)); c=M==4; to=np.where(c,to*k*(.93+.14*n(420,2)),to*(.90+.20*n(300,5))); return to,ro
def main():
    P,T=polygonise(LIB.field(0),(-.10,-.046,-.200),(.062,.046,.036),.00080); print('raw glove',len(T),flush=True); gp,gt=decimate(P,T,15000)
    P,T=polygonise(LIB.field(1),(-.085,-.080,.018),(.085,.080,.340),.0013); print('raw sleeve',len(T),flush=True); sp,st=decimate(P,T,8000)
    gp,gn,_,_=LIB.surface(gp,0,.0006,0,3); gt=facing(gp,gt,gn); sp,sn,_,_=LIB.surface(sp,1,.0016,0,3); st=facing(sp,st,sn)
    # the open ends inside the sleeve never show
    c=gp[gt].mean(1); gt=gt[~((c[:,2]>.024)&(np.hypot(c[:,0],c[:,1])<.026))]; u,i=np.unique(gt,return_inverse=True); gp,gn,gt=gp[u],gn[u],i.reshape(-1,3); ng,nt=len(gp),len(gt); p=np.r_[gp,sp]; n=np.r_[gn,sn]; t=np.r_[gt,st+ng]
    # joints: which finger a point belongs to, and how far along it lies
    D=np.zeros((ng,10),np.float32); q=np.ascontiguousarray(gp,np.float32); LIB.L.chains(q,ng,D); tt,rr=D[:,0::2],D[:,1::2]; W=np.zeros((len(p),17)); fi=rr[:,:4].copy(); fi[tt[:,:4]<-.03]=9; own=fi.argmin(1); r_=np.arange(ng)
    base=np.zeros((ng,5)); g=tt[r_,own]; base[r_,own]=sm(-.0095,.0095,g); th=sm(1.75,1.10,rr[:,4])*sm(-.004,.024,tt[:,4]); th=np.where(tt[:,4]>.046,1,th)*(rr[:,4]<1.9); th*=(gp[:,2]>-.115); base[:,:4]*=(1-th)[:,None]; base[:,4]=th
    for f in range(5):
        L=F[f][4] if f<4 else TL; b=1+f*3; a1=sm(L[0]-.0080,L[0]+.0080,tt[:,f]); a2=sm(L[0]+L[1]-.0068,L[0]+L[1]+.0068,tt[:,f]); W[:ng,b]+=base[:,f]*(1-a1); W[:ng,b+1]+=base[:,f]*a1*(1-a2); W[:ng,b+2]+=base[:,f]*a1*a2
    W[:ng,0]=1-W[:ng,1:].sum(1); a=sm(.028,.082,p[ng:,2]); W[ng:,16]=a; W[ng:,0]=1-a; ix=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,ix,1); w/=w.sum(1,keepdims=True); wq=np.round(w*255).astype(int); wq[:,0]+=255-wq.sum(1)
    RES=int(os.environ.get('RES','2048')); uv,tx,vm=unwrap(p,t,n,RES); bake([(LIB,0,uv,tx[:nt],p[vm],n[vm]),(LIB,1,uv,tx[nt:],p[vm],n[vm])],RES,TONE,ROUGH,os.environ.get('OUT','../toy-aces/assets/army')+'/hand',camo,eps=.00026)
    k=len(vm); print('hand',k,len(tx),flush=True); np.save('out/army2/hands.npy',dict(meta=dict(bones=[[a,b,*[round(float(v),5) for v in q]] for a,b,q in BONES],spread=[f[3] for f in F],thumb=TD.round(4).tolist()),meshes=[dict(name='hand',p=p[vm],n=n[vm],c=np.c_[np.ones((k,1)),np.zeros((k,1)),np.ones((k,2)),np.full(k,.45),np.zeros((k,3))],uv=uv,i=tx.ravel(),skin=(ix[vm].astype(np.uint8),wq[vm].astype(np.uint8)))]),allow_pickle=True)
if __name__=='__main__': main()
