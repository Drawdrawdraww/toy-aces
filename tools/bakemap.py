"""Shared by the soldier and the hands: compiles a sculpt, meshes it, unwraps it and bakes its fine detail into textures."""
import numpy as np, os, ctypes, subprocess, math
from skimage.measure import marching_cubes
V=lambda *a: np.array(a,np.float64); nrm=lambda a: a/np.linalg.norm(a)
HERE=os.path.dirname(os.path.abspath(__file__)); F32=np.ctypeslib.ndpointer(np.float32,flags='C'); I32=np.ctypeslib.ndpointer(np.int32,flags='C')
class sculpt:
    def __init__(s,name):
        so=f'/tmp/{name}.so'; subprocess.check_call(['gcc','-O3','-march=native','-ffast-math','-fopenmp','-shared','-fPIC',f'{HERE}/sculpt/{name}.c','-o',so,'-lm']); L=s.L=ctypes.CDLL(so); L.field.argtypes=[F32,ctypes.c_long,ctypes.c_int,F32]; L.surface.argtypes=[F32,ctypes.c_long,ctypes.c_int,ctypes.c_float,ctypes.c_int,ctypes.c_int,F32,F32,I32]
        if hasattr(L,'bones'): L.bones.argtypes=[F32,ctypes.c_long,F32]
    def field(s,w):
        def g(P): P=np.ascontiguousarray(P,np.float32); sh=P.shape[:-1]; q=P.reshape(-1,3); D=np.zeros(len(q),np.float32); s.L.field(np.ascontiguousarray(q),len(q),w,D); return D.reshape(sh).astype(np.float64)
        g.w=w; return g
    def bones(s,P,n): q=np.ascontiguousarray(P,np.float32); D=np.zeros((len(q),n),np.float32); s.L.bones(q,len(q),D); return D.astype(np.float64)
    def surface(s,P,w,eps=.0012,fine=0,steps=3): # points on the surface, normals, openness, material
        p=np.ascontiguousarray(P,np.float32).copy(); n=len(p); N=np.zeros((n,3),np.float32); A=np.zeros(n,np.float32); M=np.zeros(n,np.int32); s.L.surface(p,n,w,eps,fine,steps,N,A,M); return p.astype(np.float64),N.astype(np.float64),A.astype(np.float64),M
def polygonise(f,lo,hi,st):
    lo,hi=V(*lo),V(*hi); N=np.ceil((hi-lo)/st).astype(int)+1; ax=[lo[i]+np.arange(N[i])*st for i in range(3)]; F=np.stack([f(np.stack(np.meshgrid([x],ax[1],ax[2],indexing='ij'),-1))[0].astype(np.float32) for x in ax[0]]); P,T,_,_=marching_cubes(F,0,spacing=(st,)*3); P=P+lo; T=T[:,::-1]
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components # stray crumbs go
    n,l=connected_components(coo_matrix((np.ones(len(T)*2),(np.r_[T[:,0],T[:,1]],np.r_[T[:,1],T[:,2]])),shape=(len(P),)*2),directed=False); c=np.bincount(l); ok=c[l]>400; keep=ok[T[:,0]]; T=T[keep]; u,i=np.unique(T,return_inverse=True); return P[u],i.reshape(T.shape)
def decimate(P,T,n):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); me=bpy.data.meshes.new('c'); me.from_pydata(P.tolist(),[],T.tolist()); o=bpy.data.objects.new('c',me); bpy.context.scene.collection.objects.link(o); m=o.modifiers.new('d','DECIMATE'); m.ratio=min(1,n/len(T)); ev=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); q=ev.to_mesh(); q.calc_loop_triangles(); return np.array([v.co for v in q.vertices]),np.array([t.vertices for t in q.loop_triangles])
def facing(p,t,g): fn=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]); return t[:,::-1] if (fn*g[t].mean(1)).sum()<0 else t
def unwrap(p,t,n,res,pad=6,keep=.985):
    """unwraps; every triangle keeps its place in the list. Returns uv, new triangles, and which old corner each new one came from"""
    import xatlas
    a=xatlas.Atlas(); a.add_mesh(p.astype(np.float32),t.astype(np.uint32),n.astype(np.float32)); c=xatlas.ChartOptions(); c.max_cost=7; c.normal_deviation_weight=1.2; c.roundness_weight=.01; c.straightness_weight=4; c.normal_seam_weight=1; c.max_iterations=3; o=xatlas.PackOptions(); o.resolution=res; o.padding=pad; o.bilinear=True; o.rotate_charts=True; a.generate(c,o); vm,ix,uv=a[0]; print('unwrapped',a.chart_count,'pieces, use',round(float(np.ravel(a.utilization)[0]),2),flush=True); return uv.astype(np.float64)*keep,ix.astype(np.int64),vm.astype(np.int64)
def raster(uv,t,res): # which triangle covers each texel, and where in it
    own=np.full((res,res),-1,np.int32); B=np.zeros((res,res,3),np.float32); q=uv*res-.5
    for k,(a,b,c) in enumerate(q[t]):
        x0,y0=np.floor(np.minimum(np.minimum(a,b),c)-1).astype(int); x1,y1=np.ceil(np.maximum(np.maximum(a,b),c)+1).astype(int); x0,y0=max(x0,0),max(y0,0); x1,y1=min(x1,res-1),min(y1,res-1); X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1)); d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(d)<1e-9: continue
        v=((X-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y-a[1]))/d; w=((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/d; u=1-v-w; m=np.minimum(np.minimum(u,v),w); s=own[y0:y1+1,x0:x1+1]; bb=B[y0:y1+1,x0:x1+1]; e=-.02; ok=(m>=e)&((s<0)|(m>bb.min(-1))); s[ok]=k; bb[ok]=np.stack([u,v,w],-1)[ok]
    return own,B
def bake(jobs,res,tone,rough,name,extra=None):
    """jobs: (lib, which, uv, tris, p, n). Writes <name>_n.webp (normals) and <name>_d.webp (openness, roughness, tone)"""
    from PIL import Image; import cv2
    NM=np.zeros((res,res,3),np.float32); NM[...,2]=1; DM=np.zeros((res,res,3),np.float32); DM[:]=(1,.45,1); done=np.zeros((res,res),bool)
    for lib,w,uv,t,p,n in jobs:
        own,B=raster(uv,t,res); y,x=np.nonzero(own>=0); k=own[y,x]; b=B[y,x].astype(np.float64); tt=t[k]; P=(p[tt]*b[...,None]).sum(1); N=(n[tt]*b[...,None]).sum(1); N/=np.linalg.norm(N,axis=1,keepdims=True); q,H,A,M=lib.surface(P,w,.0009 if w!=9 else .0003,1,4)
        e1,e2=p[tt[:,1]]-p[tt[:,0]],p[tt[:,2]]-p[tt[:,0]]; d1,d2=uv[tt[:,1]]-uv[tt[:,0]],uv[tt[:,2]]-uv[tt[:,0]]; sg=np.sign((np.cross(e1,e2)*N).sum(1))[:,None]; q1=np.cross(e2,N)*sg; q0=np.cross(N,e1)*sg; T=q1*d1[:,:1]+q0*d2[:,:1]; Bt=q1*d1[:,1:]+q0*d2[:,1:]; sc=1/np.sqrt(np.maximum(np.maximum((T*T).sum(1),(Bt*Bt).sum(1)),1e-30))[:,None]; T*=sc; Bt*=sc # the same frame three.js works out on screen
        a,b_,c=(T*T).sum(1),(T*Bt).sum(1),(Bt*Bt).sum(1); hn=np.maximum((H*N).sum(1),.12); h1,h2=(H*T).sum(1)/hn,(H*Bt).sum(1)/hn; det=np.maximum(a*c-b_*b_,1e-6); mxy=np.stack([(h1*c-h2*b_)/det,(h2*a-h1*b_)/det],1); l=np.linalg.norm(mxy,axis=1,keepdims=True); mxy*=np.minimum(1,3.2/np.maximum(l,1e-9)); m=np.c_[mxy,np.ones(len(mxy))]; m/=np.linalg.norm(m,axis=1,keepdims=True); NM[y,x]=m; to,ro=tone[M],rough[M]
        if extra: to,ro=extra(q,M,to,ro,A)
        DM[y,x]=np.c_[A,ro,to]; done[y,x]=True; print('baked',len(P),'texels',flush=True)
    for I in (NM,DM): # bleed outwards past the seams
        d=done.astype(np.uint8); g=I.copy(); g[~done]=0
        for _ in range(8):
            w=cv2.boxFilter(d.astype(np.float32),-1,(3,3),normalize=False); s=cv2.boxFilter(g,-1,(3,3),normalize=False); new=(w>0)&(d==0); g[new]=s[new]/w[new][:,None]; d[new]=1
        o=d>0; I[o]=g[o]
    lim=int(res*.985)+9; 
    Image.fromarray(np.round(np.clip(NM*.5+.5,0,1)*255).astype(np.uint8)).save(name+'_n.webp',quality=90,method=6); Image.fromarray(np.round(np.clip(DM,0,1)*255).astype(np.uint8)).save(name+'_d.webp',quality=86,method=6); print(name,os.path.getsize(name+'_n.webp')>>10,os.path.getsize(name+'_d.webp')>>10,'KB',flush=True)
