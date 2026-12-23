"""Bake results -> game assets: denoised lightmaps, vertex light, probe volume, geometry and level data."""
import sys,os; sys.path.insert(0,os.path.dirname(__file__))
import numpy as np, cv2, pickle, json, ctypes, glob, shutil
from glb import write
S=1.6; O='out/assets/house/'; os.makedirs(O,exist_ok=True); G=pickle.load(open('baked/geo.pkl','rb')); import house as h, scene
def load(n,shape=None):
    p=f'baked/{n}.npy'; return np.load(p,allow_pickle=True) if os.path.exists(p) else None
P=ctypes.c_void_p; o=ctypes.CDLL(glob.glob('/usr/local/lib/python3*/site-packages/bpy/lib/libOpenImageDenoise.so.2')[0])
for f in('oidnNewDevice','oidnNewFilter'): getattr(o,f).restype=P
o.oidnNewDevice.argtypes=[ctypes.c_int]; o.oidnCommitDevice.argtypes=[P]; o.oidnNewFilter.argtypes=[P,ctypes.c_char_p]; o.oidnSetSharedFilterImage.argtypes=[P,ctypes.c_char_p,P,ctypes.c_int]+[ctypes.c_size_t]*5; o.oidnSetFilterBool.argtypes=[P,ctypes.c_char_p,ctypes.c_bool]; o.oidnCommitFilter.argtypes=[P]; o.oidnExecuteFilter.argtypes=[P]; o.oidnReleaseFilter.argtypes=[P]
dev=o.oidnNewDevice(1); o.oidnCommitDevice(dev)
def denoise(a):
    a=np.ascontiguousarray(a,np.float32); b=np.zeros_like(a); H,W=a.shape[:2]; f=o.oidnNewFilter(dev,b'RT')
    for n,x in((b'color',a),(b'output',b)): o.oidnSetSharedFilterImage(f,n,x.ctypes.data,3,W,H,0,0,0)
    o.oidnSetFilterBool(f,b'hdr',True); o.oidnCommitFilter(f); o.oidnExecuteFilter(f); o.oidnReleaseFilter(f); return b
def spread(a,m,n):
    a=a*m[...,None]; m=m.astype(np.float32); K=np.ones((3,3),np.float32)
    for _ in range(n): sa=cv2.filter2D(a,-1,K,borderType=cv2.BORDER_CONSTANT); sm=cv2.filter2D(m,-1,K,borderType=cv2.BORDER_CONSTANT); g=(m==0)&(sm>0); a[g]=sa[g]/sm[g][:,None]; m[g]=1
    return a
mats=G['mats']; rng={}; nodes=[]
for room,Sz in scene.LM.items():
    ps=[load(f'lm_{room}_{q}') for q in('sun','sky')]; ps=[p.astype(np.float32) for p in ps if p is not None]
    if not ps: a=np.full((64,64,3),.35,np.float32); print('no light yet for',room)
    else:
        m=(ps[0][...,3]>.5); a=sum(p[...,:3] for p in ps); a=np.nan_to_num(a); 
        # fireflies: clamp to a local median
        med=cv2.medianBlur(a.astype(np.float32),5); a=np.minimum(a,med*3+.05); a=spread(a,m,10); a=denoise(a); a=spread(a,cv2.dilate(m.astype(np.uint8),np.ones((3,3)))>0,4)
    r=float(np.percentile(a.max(2),99.95))*1.05; rng[room]=round(r,4); e=np.clip(a/r,0,1); e=np.where(e<=.0031308,e*12.92,1.055*e**(1/2.4)-.055); e=e+(np.random.RandomState(1).rand(*e.shape[:2],1)-.5)/255
    cv2.imwrite(O+f'lm_{room}.webp',np.clip(e[::-1,:,::-1]*255+.5,0,255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,93]); print(room,'range',rng[room],'mean',a.mean().round(3))
VR=6.0; PORTRAIT=float(os.environ.get('PORTRAIT','.8'))
for (room,mat),(p,n,uv,l,t) in G['lm'].items(): nodes.append((f'{room}|lm|{mat}',dict(POSITION=p*S,NORMAL=n,TEXCOORD_0=uv,TEXCOORD_1=l),t,None))
vl={r:[load(f'vl_{r}_{q}') for q in('sun','sky')] for r in scene.LM}
from scipy.spatial import cKDTree
def smooth(P,N,C): # average with nearby points that face the same way and are about as bright: removes sampling noise
    T=cKDTree(P); D,I=T.query(P,k=28,distance_upper_bound=.24,workers=-1); ok=I<len(P); I=np.where(ok,I,0); L=C.mean(1)+1e-3
    for _ in range(2):
        l=np.log(C.mean(1)+2e-3); w=np.exp(-(np.where(ok,D,9)/.11)**2)*np.clip((np.einsum('ijk,ik->ij',N[I],N)-.75)*4,0,1)*np.exp(-((l[I]-l[:,None])/.7)**2)*ok; w[:,0]=np.maximum(w[:,0],.02); C=(C[I]*w[...,None]).sum(1)/w.sum(1)[:,None]
    return C
def heal(P,N,C): # mouldings that run into a pier or cupboard bake black at the buried end: borrow light from further along
    T=cKDTree(P); D,I=T.query(P,k=min(700,len(P)),distance_upper_bound=1.5,workers=-1); ok=I<len(P); I=np.where(ok,I,0); ok&=(np.einsum('ijk,ik->ij',N[I],N)>.94)&(np.abs(P[I][...,1]-P[:,None,1])<.12); L=C.mean(1); nl=np.where(ok,L[I],np.nan); med=np.nanpercentile(nl,65,axis=1); bad=L<.42*med
    w=ok&~bad[I]; w=w*np.exp(-np.where(ok,D,9)/.4); t=w.sum(1); fix=bad&(t>0); C=C.copy(); F=(C[I]*w[...,None]).sum(1)/np.maximum(t,1e-9)[:,None]; F*=np.minimum(1,med/np.maximum(F.mean(1),1e-9))[:,None]; C[fix]=F[fix]; return C
light={}
for room in scene.LM:
    keys=[q for q in G['vl'] if q[0]==room]; arr=[]
    for q in keys: c=np.zeros((len(G['vl'][q][0]),3)); got=[v.item()[q[1]] for v in vl[room] if v is not None and q[1] in v.item()]; arr.append(sum(np.nan_to_num(g) for g in got) if got else c+.35)
    if not keys: continue
    for i_,q in enumerate(keys):
        if q[1] in('trim','sage','navy'): arr[i_]=heal(G['vl'][q][0],G['vl'][q][1],arr[i_])
    P_=np.vstack([G['vl'][q][0] for q in keys]); N_=np.vstack([G['vl'][q][1] for q in keys]); C_=smooth(P_,N_,np.vstack(arr)); o_=0
    for q in keys: m_=len(G['vl'][q][0]); light[q]=C_[o_:o_+m_]; o_+=m_
for (room,mat),(p,n,uv,t) in G['vl'].items():
    c=light[(room,mat)]
    if mat=='portrait': # the picture light on the canvas: even and close to neutral, so the face and its colours stay true
        v=(p[:,1]-p[:,1].min())/np.ptp(p[:,1]); c=PORTRAIT*(.88+.24*v)[:,None]*np.array([1.03,1.0,.955])
    e=(np.sqrt(np.clip(c/VR,0,1))*255+.5).astype(np.uint8); nodes.append((f'{room}|vl|{mat}',dict(POSITION=p*S,NORMAL=n,TEXCOORD_0=uv,COLOR_0=np.concatenate([e,np.full((len(e),1),255,np.uint8)],1)),t,None))
uvt={} # texture coordinates are stored 0..1 per mesh and stretched back when the level loads
for i,(n,a,t,_) in enumerate(nodes): u=a['TEXCOORD_0']; lo=u.min(0); r=np.maximum(u.max(0)-lo,1e-6); a['TEXCOORD_0']=np.clip((u-lo)/r,0,1); uvt[n]=[round(float(v),5) for v in(*r,*lo)]
write('out/house_raw.glb',nodes); print('nodes',len(nodes),'tris',sum(len(n[2]) for n in nodes))
# probes: mean light and its direction per colour channel
ps=[load('probe_'+q) for q in('sun','sky')]; ps=[p for p in ps if p is not None]; DIM=(51,10,40)
if ps:
    a=np.nan_to_num(sum(ps)); lum=a.mean((3,4)); ok=lum>.004; from scipy.ndimage import convolve
    for _ in range(12):
        if ok.all(): break
        K=np.ones((3,3,3)); w=convolve(ok.astype(float),K,mode='constant'); s=np.stack([[convolve(a[...,f,c]*ok,K,mode='constant') for c in range(3)] for f in range(6)]).transpose(2,3,4,0,1); g=(~ok)&(w>0); a[g]=s[g]/w[g][:,None,None]; ok|=g
    A=a.mean(3); B=[(a[...,2*i,:]-a[...,2*i+1,:])/2 for i in range(3)]; vol=np.stack([A,*B],0) # 4 volumes, z,y,x,3
else: vol=np.zeros((4,DIM[2],DIM[1],DIM[0],3)); vol[0]+=.35
np.concatenate([vol,np.ones(vol.shape[:-1]+(1,))],-1).astype(np.float16).tofile(O+'probes.bin')
used={n[0].split('|')[2] for n in nodes}; keep=('c','tint','f','n','ns','r','rt','rk','mr','m','tile','floor','surf','full','env','ghost','double','emi','emc','glass','at','sheen','ct','mt','nt','gltf','et')
J=dict(S=S,uvt=uvt,vr=VR,lm=rng,mats={m:{k:v for k,v in mats[m].items() if k in keep and v is not None} for m in used},rooms=h.ROOMS,doors=h.DOORS,win=[w[:6] for w in h.WIN],props=h.PROPS,spawn=h.SPAWN,nodes=h.NODES,pick=h.PICK,fix=h.FIX,lamps=[[round(v,3) for v in l[:3]] for l in h.LAMPS],probe=dict(dim=DIM,o=[-8,0,-5.5],st=.5),sun=dict(dir=[-6,9,-17],i=scene.SUN,c=scene.SUNC))
json.dump(J,open(O+'house.json','w'),separators=(',',':'),default=float)
need={d[k] for m,d in J['mats'].items() for k in('c','n','rt','mr','et') if k in d}; os.makedirs('out/assets/tex',exist_ok=True)
for f in need: shutil.copy(f'tex/{f}.webp','out/assets/tex/')
pj=json.load(open('out/props.json')); 
for t in pj['tex'].values(): [shutil.copy(f'tex/{t[k]}.webp','out/assets/tex/') for k in('c','mr','n') if k in t]
shutil.copy('out/props.json','out/assets/props.json')
b=cv2.imread('raw/hdr/noon_grass_2k.hdr',-1); b=b/np.percentile(b.mean(2)[300:512],60)*.42; w=np.array([.86,1.0,1.12]); b=b*w; e=b/(1+b*.22); cv2.imwrite('out/assets/house/garden.webp',np.clip(np.clip(e,0,1)**(1/2.2)*255,0,255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,84])
