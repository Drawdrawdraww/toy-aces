"""Geometry kit: builds triangle buffers in game axes (x right, y up, z toward the front)."""
import numpy as np, math
V=lambda *a: np.array(a,np.float64)
class Buf:
    def __init__(s): s.p=[];s.n=[];s.uv=[];s.uv2=[];s.t=[];s.c=0
    def add(s,p,n,uv,t,uv2=None):
        p=np.asarray(p,np.float64).reshape(-1,3); s.p.append(p); s.n.append(np.asarray(n,np.float64).reshape(-1,3)); s.uv.append(np.asarray(uv,np.float64).reshape(-1,2)); s.t.append(np.asarray(t,np.int64).reshape(-1,3)+s.c)
        s.uv2.append(np.zeros((len(p),2)) if uv2 is None else uv2); k=s.c; s.c+=len(p); return k
class Kit:
    def __init__(s,mats): s.M=mats; s.room=None; s.lm={}; s.vl={}; s.charts={}; s.solid=True; s.col=[]; s.xf=None; s.soft=False; s.nocast=False
    # ---- transform stack (rotation about Y + translation) ----
    def at(s,x=0,y=0,z=0,ry=0): s.xf=(x,y,z,math.cos(ry),math.sin(ry)); return s
    def off(s): s.xf=None
    def X(s,p,n):
        p=np.asarray(p,np.float64).reshape(-1,3); n=np.asarray(n,np.float64).reshape(-1,3)
        if s.xf:
            x,y,z,c,k=s.xf; R=np.array([[c,0,k],[0,1,0],[-k,0,c]]); p=p@R.T+[x,y,z]; n=n@R.T
        return p,n
    def buf(s,d,mat): return d.setdefault((s.room,mat),Buf())
    def tile(s,mat): return s.M[mat].get('tile',(1,1))
    # ---- flat face with one lightmap chart; holes are cut on a grid ----
    def panel(s,mat,o,u,v,w,h,holes=(),lit='lm',uvo=(0,0),uvrot=False,uvs=None,step=None):
        o=np.asarray(o,float);u=np.asarray(u,float);v=np.asarray(v,float); n=np.cross(u,v)
        us=sorted({0,w,*[q for a in holes for q in a[:2]]}); vs=sorted({0,h,*[q for a in holes for q in a[2:4]]}); us=[q for q in us if 0<=q<=w]; vs=[q for q in vs if 0<=q<=h]
        if step:
            def sub(a): 
                r=[]
                for i in range(len(a)-1): k=max(1,int(math.ceil((a[i+1]-a[i])/step))); r+=[a[i]+(a[i+1]-a[i])*j/k for j in range(k)]
                return r+[a[-1]]
            us=sub(us); vs=sub(vs)
        nu,nv=len(us),len(vs); G=np.array([[a,b] for b in vs for a in us]); P=o+G[:,:1]*u+G[:,1:]*v
        T=[]
        for j in range(nv-1):
            for i in range(nu-1):
                cu,cv=(us[i]+us[i+1])/2,(vs[j]+vs[j+1])/2
                if any(a[0]<cu<a[1] and a[2]<cv<a[3] for a in holes): continue
                k=j*nu+i; T+=[[k,k+1,k+nu+1],[k,k+nu+1,k+nu]]
        tu,tv=s.tile(mat); g=G+np.array(uvo)
        if uvs is not None: UV=np.array([[uvs[0]+(uvs[1]-uvs[0])*a/w,uvs[2]+(uvs[3]-uvs[2])*b/h] for a,b in G])
        else: UV=np.stack([g[:,1]/tu,g[:,0]/tv],1) if uvrot else np.stack([g[:,0]/tu,g[:,1]/tv],1)
        p,N=s.X(P,np.repeat(n[None],len(P),0)); s.emit(mat,p,N,UV,T,lit,G,w,h)
    def emit(s,mat,p,N,UV,T,lit,G=None,w=0,h=0):
        if lit=='lm':
            b=s.buf(s.lm,mat); k=b.add(p,N,UV,T); s.charts.setdefault(s.room,[]).append([mat,k,len(p),G.copy(),w,h])
        else: s.buf(s.vl,mat).add(p,N,UV,T)
        if s.solid and not s.M[mat].get('ghost'): s.col.append((p[np.asarray(T).reshape(-1,3)],s.M[mat].get('surf','wood')))
    # ---- chamfered box: vertices carry the face normals so edges shade round ----
    def box(s,mat,x0,x1,y0,y1,z0,z1,b=.006,skip='',lit=None,grain=None,uvs=None):
        x0,x1=min(x0,x1),max(x0,x1); y0,y1=min(y0,y1),max(y0,y1); z0,z1=min(z0,z1),max(z0,z1)
        d=(x1-x0,y1-y0,z1-z0); b=min(b,min(d)*.45); long=int(np.argmax(d)) if grain is None else grain
        if lit is None: lit='lm' if sorted(d)[1]*sorted(d)[2]>.09 else 'v'
        lo=(x0,y0,z0); F={}
        fs=[('+x',0,1,(2,1),-1,1),('-x',0,0,(2,1),1,1),('+y',1,1,(0,2),1,-1),('-y',1,0,(0,2),1,1),('+z',2,1,(0,1),1,1),('-z',2,0,(0,1),-1,1)]
        for nm,ax,side,(a1,a2),su,sv in fs:
            if nm in skip.split(','): continue
            o=[0,0,0]; o[ax]=lo[ax]+(d[ax] if side else 0); uo=lo[a1]+b if su>0 else lo[a1]+d[a1]-b; vo=lo[a2]+b if sv>0 else lo[a2]+d[a2]-b; o[a1]=uo;o[a2]=vo
            u=np.zeros(3);u[a1]=su; v=np.zeros(3); v[a2]=sv; w=d[a1]-2*b;h=d[a2]-2*b
            rot=((long==a2) or (long==ax and d[a2]>d[a1])) and not s.M[mat].get('fixed')
            stp=.35 if lit=='v' and max(w,h)>.6 else None
            s.panel(mat,o,u,v,w,h,lit=lit,uvrot=rot,uvo=(abs(lo[0]*3.1+lo[2]*1.7)%7,abs(lo[1]*2.3+lo[0])%5),uvs=uvs,step=stp)
        if b<=0: return
        # chamfers: vertex-lit slivers
        P=[];N=[];T=[]
        sk=skip.split(',')
        c=lambda ix,iy,iz,f: V(*[ (lo[k]+d[k]*i) + (0 if k==f else (b if i==0 else -b)) for k,i in enumerate((ix,iy,iz))])
        nf=lambda f,i: np.eye(3)[f]*(1 if i else -1)
        nmf=lambda f,i: ('+' if i else '-')+'xyz'[f]
        for ax in range(3):
            f1,f2=[k for k in range(3) if k!=ax]
            for i in(0,1):
                for j in(0,1):
                    if nmf(f1,i) in sk or nmf(f2,j) in sk: continue
                    q=[]
                    for e in(0,1):
                        I=[0,0,0]; I[ax]=e; I[f1]=i; I[f2]=j; q.append((c(*I,f1),nf(f1,i))); q.append((c(*I,f2),nf(f2,j)))
                    k=len(P); P+=[a for a,_ in q]; N+=[a for _,a in q]
                    nn=np.cross(q[1][0]-q[0][0],q[2][0]-q[0][0]); T+= [[k,k+1,k+3],[k,k+3,k+2]] if nn@(nf(f1,i)+nf(f2,j))>0 else [[k,k+3,k+1],[k,k+2,k+3]]
        for ix in(0,1):
            for iy in(0,1):
                for iz in(0,1):
                    if any(nmf(f,i) in sk for f,i in enumerate((ix,iy,iz))): continue
                    k=len(P); q=[c(ix,iy,iz,f) for f in range(3)]; P+=q; N+=[nf(f,i) for f,i in enumerate((ix,iy,iz))]
                    nn=np.cross(q[1]-q[0],q[2]-q[0]); T+=[[k,k+1,k+2]] if nn@sum(N[k:k+3])>0 else [[k,k+2,k+1]]
        if P:
            P=np.array(P); tu,tv=s.tile(mat); p,n=s.X(P,N); so=s.solid; s.solid=False; s.emit(mat,p,n,np.stack([(P[:,0]+P[:,1])/tu,(P[:,2]+P[:,1])/tv],1),T,'v'); s.solid=so
    # ---- smooth grid surfaces ----
    def grid(s,mat,P,closeu=False,uvscale=None,flip=False,uv=None,double=False):
        """P: (nv,nu,3) grid. Smooth normals."""
        P=np.asarray(P,float); nv,nu=P.shape[:2]
        du=np.roll(P,-1,1)-np.roll(P,1,1) if closeu else np.gradient(P,axis=1)
        if closeu: du[:,0]=P[:,1]-P[:,-2]; du[:,-1]=du[:,0]
        dv=np.gradient(P,axis=0); N=np.cross(du,dv); L=np.linalg.norm(N,axis=2,keepdims=True)
        bad=L[...,0]<1e-9; N=np.where(L>1e-9,N/np.maximum(L,1e-12),0)
        if bad.any():
            for j in range(nv):
                if bad[j].any(): N[j]=N[j+1 if j==0 else j-1].mean(0) if bad[j].all() else N[j]; m=np.linalg.norm(N[j],axis=1,keepdims=True); N[j]/=np.maximum(m,1e-9)
        if flip: N=-N
        T=[]
        for j in range(nv-1):
            for i in range(nu-1):
                k=j*nu+i; a=[[k,k+1,k+nu+1],[k,k+nu+1,k+nu]]; T+=[t[::-1] for t in a] if flip else a
        if uv is None:
            su=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P[nv//2],axis=0),axis=1))]); sv=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P.mean(1),axis=0),axis=1)+np.abs(np.diff(P.std(1).mean(1))))])
            tu,tv=uvscale or s.tile(mat); uv=np.stack(np.meshgrid(su/tu,sv/tv),2)
        p,n=s.X(P.reshape(-1,3),N.reshape(-1,3)); s.emit(mat,p,n,uv,T,'v')
        if double: so=s.solid; s.solid=False; s.emit(mat,p,-n,uv,[t[::-1] for t in T],'v'); s.solid=so
    def lathe(s,mat,cx,cy,cz,prof,seg=24,axis='y'):
        a=np.linspace(0,2*np.pi,seg+1); pr=[]
        for q in prof: pr.append(q)
        P=np.zeros((len(pr),seg+1,3))
        for j,(r,y) in enumerate(pr): P[j,:,0]=np.cos(a)*r; P[j,:,1]=y; P[j,:,2]=-np.sin(a)*r
        if axis=='x': P=np.stack([P[...,1],P[...,0],-P[...,2]],2)*[1,1,-1]; P=P[:,::-1]
        if axis=='z': P=np.stack([P[...,0],-P[...,2],P[...,1]],2)
        P+=[cx,cy,cz]; s.grid(mat,P,closeu=True)
    def cyl(s,mat,cx,cz,y0,y1,r0,r1=None,seg=20,cap='tb',b=.004,axis='y',hs=1):
        r1=r0 if r1 is None else r1; b=min(b,min(r0,r1)*.4,(y1-y0)*.3)
        pr=[]
        if 'b' in cap: pr+=[(1e-5,y0),(r0-b,y0),(r0-b,y0)]
        pr+=[(r0,y0+b)]+[(r0+(r1-r0)*k/hs,y0+(y1-y0)*k/hs) for k in range(1,hs)]+[(r1,y1-b)]
        if 't' in cap: pr+=[(r1-b,y1),(r1-b,y1),(1e-5,y1)]
        if axis=='y': s.lathe(mat,cx,0,cz,pr,seg)
        elif axis=='x': s.lathe(mat,0,cx,cz,pr,seg,'x')   # cx=y, cz=z
        else: s.lathe(mat,cx,cz,0,pr,seg,'z')            # cx=x, cz=y
    def tube(s,mat,pts,r,seg=10,closed=False,smooth=0):
        pts=np.asarray(pts,float); n0=len(pts)
        if smooth:
            m=len(pts); q=[]
            for i in range(m-1):
                p0,p1,p2,p3=pts[max(i-1,0)],pts[i],pts[i+1],pts[min(i+2,m-1)]
                for k in range(smooth): t=k/smooth; q.append(.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t**3))
            pts=np.array(q+[pts[-1]])
        t=np.gradient(pts,axis=0); t/=np.linalg.norm(t,axis=1,keepdims=True); up=V(0,1,0) if abs(t[0][1])<.9 else V(1,0,0)
        P=np.zeros((len(pts),seg+1,3)); a=np.linspace(0,2*np.pi,seg+1); x=np.cross(up,t[0]); x/=np.linalg.norm(x)
        r=np.asarray(r,float); rr=np.full(len(pts),float(r)) if r.ndim==0 else np.interp(np.linspace(0,1,len(pts)),np.linspace(0,1,len(r)),r)
        for i,(c,d) in enumerate(zip(pts,t)):
            x=x-d*(x@d); x/=np.linalg.norm(x); y=np.cross(d,x); P[i]=c+rr[i]*(np.cos(a)[:,None]*x+np.sin(a)[:,None]*y)
        s.grid(mat,P,closeu=True)
    def ball(s,mat,x,y,z,r,seg=20,sy=1): 
        k=max(6,seg//2); s.lathe(mat,x,y,z,[(max(1e-5,math.sin(math.pi*i/k)*r),-math.cos(math.pi*i/k)*r*sy) for i in range(k+1)],seg)
    def molding(s,mat,prof,a,b,out,step=.6):
        """extrude a 2D profile (d outward, y) from a to b. out = outward unit vector (horizontal)."""
        if prof[-1][1]<prof[0][1]: prof=prof[::-1] # profiles run bottom to top, so faces look outward
        prof=[(-.008 if i in(0,len(prof)-1) and q[0]==0 else q[0],q[1]) for i,q in enumerate(prof)] # tuck the edges into the wall: no hairline gaps
        a=np.asarray(a,float);b=np.asarray(b,float);out=np.asarray(out,float); L=np.linalg.norm(b-a); k=max(1,int(L/step)); d=(b-a)/L; tu,tv=s.tile(mat)
        for i in range(len(prof)-1):
            (d0,y0),(d1,y1)=prof[i],prof[i+1]; l=math.hypot(d1-d0,y1-y0)
            if l<1e-6: continue
            P=np.array([[a+d*L*j/k+out*dd+V(0,yy,0) for j in range(k+1)] for dd,yy in((d0,y0),(d1,y1))]); n=np.cross(P[0,1]-P[0,0],P[1,0]-P[0,0]); n/=np.linalg.norm(n)
            want=out*(y1-y0)*1+V(0,-(d1-d0),0); fl=n@want<0; n=-n if fl else n
            T=[]; 
            for j in range(k): q=[[j,j+1,j+k+2],[j,j+k+2,j+k+1]]; T+=[t[::-1] for t in q] if fl else q
            pp=P.reshape(-1,3); UV=np.stack([np.tile(np.arange(k+1)*L/k/tu,2),np.repeat([y0/tv,(y0+l)/tv],k+1)],1)
            p,N=s.X(pp,np.repeat(n[None],len(pp),0)); s.emit(mat,p,N,UV,T,'v')
def pack(charts,size,pad=2):
    """shelf packer; returns density (px per metre) and placements"""
    def tryd(d):
        it=[]
        for i,(mat,k,c,G,w,h) in enumerate(charts):
            W,Hh=max(1.5,w*d),max(1.5,h*d); r=Hh>W; 
            if r: W,Hh=Hh,W
            it.append((math.ceil(Hh)+pad*2,math.ceil(W)+pad*2,i,r,W,Hh))
        it.sort(reverse=True); shelves=[]; y=0; out={}
        for hh,ww,i,r,W,Hh in it:
            if ww>size: return None
            for sh in shelves:
                if sh[2]+ww<=size and hh<=sh[1]: out[i]=(sh[2]+pad,sh[0]+pad,W,Hh,r); sh[2]+=ww; break
            else:
                if y+hh>size: return None
                shelves.append([y,hh,ww]); out[i]=(pad,y+pad,W,Hh,r); y+=hh
        return out
    lo,hi=2,600
    for _ in range(18):
        m=(lo+hi)/2
        if tryd(m): lo=m
        else: hi=m
    return lo,tryd(lo)
