"""The plastic army man: a modern rifleman, sculpted as signed distances in sculpt/soldier.c.
Here he becomes a light mesh with his fine detail (weave, stitches, folds, webbing) baked into two pictures, and is broken along ten
rough surfaces, so the game can take off his head, helmet, arms and legs and show solid plastic inside.
Sizes are those of a real soldier, in metres, facing -z; the game shrinks them to 6 cm. Writes out/army2/soldier.npy and assets/army/man_*.webp."""
import numpy as np, os, math, sys
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from bakemap import *
HERE=os.path.dirname(os.path.abspath(__file__)); LIB=sculpt('soldier')
# ---------- joints (arms held a little away from the body) ----------
AD=nrm(V(.62,-.785,0)); SH=V(.205,1.445,.0)
J={'pelvis':V(0,.95,0),'spine':V(0,1.10,0),'chest':V(0,1.29,0),'head':V(0,1.545,.005)}
PAR={'pelvis':None,'spine':'pelvis','chest':'spine','head':'chest'}
for s,x in(('L',-1),('R',1)):
    m=V(x,1,1); J['th'+s]=V(x*.098,.915,0); J['sh'+s]=V(x*.112,.505,-.012); J['ft'+s]=V(x*.120,.095,.012); J['ua'+s]=SH*m; J['fa'+s]=(SH+AD*.275)*m; J['ha'+s]=(SH+AD*.520)*m
    PAR.update({'th'+s:'pelvis','sh'+s:'th'+s,'ft'+s:'sh'+s,'ua'+s:'chest','fa'+s:'ua'+s,'ha'+s:'fa'+s})
BN=['pelvis','spine','chest','head','thL','shL','ftL','uaL','faL','haL','thR','shR','ftR','uaR','faR','haR']
TONE=np.array([1.,.58,.70,1.04,.36,.05,.27,.78]); ROUGH=np.array([.62,.55,.34,.46,.52,.07,.33,.72]) # cloth, webbing, hard shell, skin, rubber, lens, metal, knit
f=LIB.field(0); ff=LIB.field(1); hf=LIB.field(2)
def camo(q,M,to,ro,A): # three shades of his own plastic on cloth and helmet
    from scipy.ndimage import map_coordinates
    G=np.random.RandomState(11).rand(24,24,24); n=lambda f,o: map_coordinates(G,(np.c_[q[:,0],q[:,1]*.72,q[:,2]].T*f+o)%23,order=1); a=n(15,3)*.62+n(38,9)*.38; b=n(14,14)*.62+n(40,1)*.38; k=np.where(a>.575,.70,np.where(b>.59,.86,1.)); c=(M==0)|(M==2); to=np.where(c,to*(k if True else 1)*(.94+.12*n(130,2)),to*(.92+.16*n(90,5))); A[M==5]=np.maximum(A[M==5],.9); return to,ro
# ---------- where he breaks: name, point, direction of the part that comes off, the bone that goes with it, and the bones beyond ----------
leg=lambda s:['th'+s,'sh'+s,'ft'+s]
CUT=[('head',V(0,1.539,0),V(0,1,0),'head',['head']),('waist',V(0,1.078,0),V(0,-1,0),'pelvis',['pelvis']+leg('L')+leg('R'))]
for s,x in(('L',-1),('R',1)):
    m=V(x,1,1); CUT+=[('arm'+s,(SH+AD*.142)*m,AD*m,'ua'+s,['ua'+s,'fa'+s,'ha'+s]),('fore'+s,(SH+AD*.345)*m,AD*m,'fa'+s,['fa'+s,'ha'+s]),('leg'+s,V(x*.103,.665,0),V(0,-1,0),'th'+s,leg(s)),('foot'+s,V(x*.114,.395,0),V(0,-1,0),'sh'+s,leg(s)[1:])]
NEAR={'head':['head'],'waist':['spine','pelvis','thL','thR'],**{k+s:v for s in 'LR' for k,v in(('arm',['ua'+s,'fa'+s,'ha'+s]),('fore',['fa'+s,'ha'+s,'ua'+s]),('leg',leg(s)),('foot',leg(s)))}}
def rough(P,k): # the fracture: big steps, then grain
    q=P*1.0+k*3.7; n=lambda f,a: a*(np.sin(q[...,0]*f+1.3*np.sin(q[...,2]*f*.7+k))*np.cos(q[...,2]*f*1.1+np.sin(q[...,1]*f*.8))+.5*np.sin((q[...,0]+q[...,2]*.6-q[...,1]*.4)*f*2.3+k*2)); return n(38,.0110)+n(95,.0042)
def fr(P,i): _,c,n,_,_=CUT[i]; return (P-c)@n+rough(P,i)*(.35 if i==0 else 1)
def bones_of(p): return LIB.bones(p,16)
def refine(p,t): # small triangles where he will break
    import bpy,bmesh
    me=bpy.data.meshes.new('r'); me.from_pydata(p.tolist(),[],t.tolist()); bm=bmesh.new(); bm.from_mesh(me)
    for _ in range(4):
        bm.verts.ensure_lookup_table(); bm.verts.index_update(); Q=np.array([v.co for v in bm.verts]); near=np.zeros(len(Q),bool); own=np.array(BN)[bones_of(Q).argmin(1)]
        for i,c in enumerate(CUT): near|=(np.abs(fr(Q,i))<.026)&np.isin(own,NEAR[c[0]])
        L=[e for e in bm.edges if e.calc_length()>.0085 and near[e.verts[0].index] and near[e.verts[1].index]]
        if not L: break
        bmesh.ops.subdivide_edges(bm,edges=L,cuts=1); bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>3])
    bm.verts.index_update(); return np.array([v.co for v in bm.verts]),np.array([[v.index for v in f.verts] for f in bm.faces])
def loops(E): # chain directed edges into closed rings
    nx={a:b for a,b in E}; out=[]
    while nx:
        a,b=nx.popitem(); L=[a]
        while b!=a and b in nx: L.append(b); b=nx.pop(b)
        if len(L)>5: out.append(L)
    return out
def inside(poly,q):
    x,y=q[:,0],q[:,1]; r=np.zeros(len(q),bool); n=len(poly)
    for i in range(n):
        x0,y0=poly[i]; x1,y1=poly[(i+1)%n]; c=(y0>y)!=(y1>y); xx=(x1-x0)*(y-y0)/((y1-y0) if y1!=y0 else 1e-12)+x0; r^=c&(x<xx)
    return r
if __name__=='__main__':
    from scipy.spatial import Delaunay
    os.makedirs('out/army2',exist_ok=True); lo,hi=(-.76,-.006,-.26),(.76,1.93,.32); M=[]; RES=int(os.environ.get('RES','2048'))
    def settle(w,p,t): p,g,_,_=LIB.surface(p,w,.0022,0,3); return p,g,facing(p,t,g)
    P,T=polygonise(f,lo,hi,.0042); print('raw',len(T),flush=True); p,t=decimate(P,T,22000); p,g,t=settle(0,p,t); p,t=refine(p,t); p,g,t=settle(0,p,t); print('fine',len(t),flush=True)
    own=np.array(BN)[bones_of(p).argmin(1)]; pts=[*p]; rim=[]
    side=np.zeros((len(t),len(CUT)),bool) # which triangles lie beyond each break
    for i,c in enumerate(CUT):
        Q=np.array(pts); S=np.isin(own,NEAR[c[0]]); far=np.isin(own,c[4]); d=np.where(S,fr(Q,i),np.where(far,1.,-1.)); d=np.where(np.abs(d)<1e-5,1e-5,d); key={}; nt=[]; ns=[]; E=[]; d=list(d); own=list(own)
        def mid(a,b):
            k=(min(a,b),max(a,b))
            if k not in key: u=d[a]/(d[a]-d[b]); q=pts[a]*(1-u)+pts[b]*u; key[k]=len(pts); pts.append(q); own.append(own[a]); d.append(0.)
            return key[k]
        for tri,sd in zip(t,side):
            v=[int(x) for x in tri]; s=[d[x]>0 for x in v]
            if all(s) or not any(s): sd=sd.copy(); sd[i]=s[0]; nt.append(v); ns.append(sd); continue
            k=next(j for j in range(3) if s[j]!=s[(j+1)%3] and s[j]!=s[(j+2)%3]); a,b,e=v[k],v[(k+1)%3],v[(k+2)%3]; m,n=mid(a,b),mid(a,e); A,B_=sd.copy(),sd.copy(); A[i]=s[k]; B_[i]=not s[k]; nt+=[[a,m,n],[m,b,e],[m,e,n]]; ns+=[A,B_,B_.copy()]; E.append((m,n) if s[k] else (n,m)) # ring runs anticlockwise seen from the part that comes off
        t=np.array(nt); side=np.array(ns); own=np.array(own); rim.append(loops(E)); print(c[0],[len(l) for l in rim[-1]],flush=True)
    p=np.array(pts); _,g,o,_=LIB.surface(p,0,.0032,0,0); D=bones_of(p); D=D-D.min(1,keepdims=True); kk=np.array([.030 if b in('pelvis','spine','chest') else .022 if b[:2] in('th','ua') else .016 for b in BN]); W=np.exp(-D/kk); W[D>.09]=0; W/=W.sum(1,keepdims=True)
    for i,c in enumerate(CUT): # at a break, all the weight sits on the bone that leaves, so both sides move as one until it opens
        S=np.isin(own,NEAR[c[0]]); F=np.where(S,fr(p,i),9.); b=BN.index(c[3]); j=[BN.index(x) for x in c[4]]; k=[x for x in range(len(BN)) if x not in j]; u=np.clip(1-np.abs(F)/np.where(F>0,.045,.075),0,1); u=(u*u*(3-2*u))[:,None]; far=S&(F>0); W[far,b]+=W[np.ix_(far,k)].sum(1); W[np.ix_(far,k)]=0; W=W*(1-u); W[:,b]+=u[:,0]
        rv=sorted({x for l in rim[i] for x in l}); W[rv]=0; W[rv,b]=1
    names=['torso']+[c[0] for c in CUT]; order={'head':3,'waist':1,**{k+s:v for s in 'LR' for k,v in(('arm',2),('fore',4),('leg',2),('foot',4))}}
    piece=np.zeros(len(t),int); best=np.zeros(len(t))
    for i,c in enumerate(CUT): b=order[c[0]]; q=side[:,i]&(best<b); piece[q]=i+1; best[q]=b
    par={'fore':'arm','foot':'leg'}; NB=len(BN); ST={c[0]:NB+i for i,c in enumerate(CUT)}; VP,VN,VC,VW,IX=[],[],[],[],[]; base=0; groups={}
    def skin(w,pc): # a stump keeps its own copy of the bone that leaves with the limb
        w=np.c_[w,np.zeros((len(w),len(CUT)))]; pc=names[pc] if isinstance(pc,(int,np.integer)) else pc
        for i,c in enumerate(CUT): # does this piece lie beyond the break?
            chain=[pc]; q=pc[:-1]
            if q in par: chain.append(par[q]+pc[-1]); q=par[q]
            if q in('leg',) or pc[:-1]=='foot': chain.append('waist')
            j=[BN.index(b) for b in c[4]]; k=[x for x in range(NB) if x not in j]
            if c[0] in chain: w[:,BN.index(c[3])]+=w[:,k].sum(1); w[:,k]=0
            else: s=w[:,j].sum(1); w[:,j]=0; w[:,ST[c[0]]]+=s
        return w
    def out(P,N,C,Wt,I,name):
        global base
        VP.append(P); VN.append(N); VC.append(C); VW.append(Wt); groups[name]=[int(sum(len(x) for x in IX)),int(I.size)]; IX.append(I.ravel()+base); base+=len(P)
    for k,nm in enumerate(names):
        tt=t[piece==k]; u,inv=np.unique(tt,return_inverse=True); n=len(u); C=np.c_[np.ones((n,3)),o[u],np.full(n,.45),np.zeros((n,3))]; out(p[u],g[u],C,skin(W[u],k),inv.reshape(tt.shape),nm)
    for i,c in enumerate(CUT):
        nm,cc,n,b,_=c; ux=nrm(np.cross(n,V(0,0,1) if abs(n[2])<.9 else V(1,0,0))); uy=np.cross(n,ux); up=names.index(par[nm[:-1]]+nm[-1]) if nm[:-1] in par else (names.index('waist') if nm[:3]=='leg' else 0); A=[]; Bk=[]; IA=[]; vo=0
        for L in rim[i]:
            q=p[L]; uv=np.c_[(q-cc)@ux,(q-cc)@uy]; a,bx=uv.min(0),uv.max(0); gr=np.stack(np.meshgrid(np.arange(a[0],bx[0],.0082),np.arange(a[1],bx[1],.0082)),-1).reshape(-1,2); gr=gr+np.random.RandomState(i).uniform(-.0022,.0022,gr.shape); gr=gr[inside(uv,gr)]; dd=np.min(np.linalg.norm(gr[:,None]-uv[None],axis=-1),1); gr=gr[dd>.0042]; al=np.r_[uv,gr]; tr=Delaunay(al).simplices; ce=al[tr].mean(1); tr=tr[inside(uv,ce)]; x=cc+gr[:,:1]*ux+gr[:,1:]*uy
            for _ in range(4): x=x-fr(x,i)[:,None]*n
            Q=np.r_[q,x]; e1,e2=al[tr[:,1]]-al[tr[:,0]],al[tr[:,2]]-al[tr[:,0]]; fl=(e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0])<0; tr[fl]=tr[fl][:,::-1]; nr=np.array([L[j] for j in np.argmin(np.linalg.norm(al[:,None]-uv[None],axis=-1),1)]); G=np.stack([fr(Q+np.eye(3)[j]*.0012,i)-fr(Q-np.eye(3)[j]*.0012,i) for j in range(3)],1); G/=np.linalg.norm(G,axis=1,keepdims=True); ed=np.r_[np.full(len(q),.62),np.full(len(x),1.)]; A.append((Q,G,ed,nr)); IA.append(tr+vo); vo+=len(Q)
        Q,G,ed,nr=[np.concatenate([a[j] for a in A]) for j in range(4)]; I=np.concatenate(IA); C=np.c_[np.ones((len(Q),3)),ed,np.full(len(Q),.74),np.zeros(len(Q)),np.ones(len(Q)),np.zeros(len(Q))]; hand=np.cross(ux,uy)@n>0
        out(Q,G,C,skin(W[nr],up),I if hand else I[:,::-1],'stump:'+nm); out(Q,-G,C,skin(W[nr],nm),I[:,::-1] if hand else I,'end:'+nm)
    # unwrap what shows (the broken ends stay plain), with the helmet, and bake the detail
    Ph,Th=polygonise(hf,(-.19,1.60,-.27),(.19,1.95,.23),.0030); hp,ht=decimate(Ph,Th,5200); hp,hg,ht=settle(2,hp,ht); print('helmet',len(ht),flush=True)
    VP,VN,VC,VW,IX=map(np.concatenate,(VP,VN,VC,VW,[x for x in IX])); IX=IX.reshape(-1,3); skin_n=sum(groups[n][1] for n in names)//3; body_=IX[:skin_n]; nv=body_.max()+1; assert all(groups[n][0]//3<skin_n for n in names)
    P2=np.r_[VP[:nv],hp]; N2=np.r_[VN[:nv],hg]; T2=np.r_[body_,ht+nv]; uv,tx,vm=unwrap(P2,T2,N2,RES); hb=tx[skin_n:]; bb=tx[:skin_n]
    bake([(LIB,0,uv,bb,P2[vm],N2[vm]),(LIB,2,uv,hb,P2[vm],N2[vm])],RES,TONE,ROUGH,os.environ.get('OUT','../toy-aces/assets/army')+'/man',camo); PLAIN=np.array([.5,.9945])
    def take(F): # the vertices some triangles use, and those triangles renumbered
        u,i=np.unique(F,return_inverse=True); return u,i.reshape(-1,3)
    ub,ib=take(bb); src=vm[ub]; rest=np.arange(nv,len(VP)); k0=len(ub); P=np.r_[VP[src],VP[rest]]; N=np.r_[VN[src],VN[rest]]; C=np.r_[VC[src],VC[rest]]; C[:k0,3]=1; Wt=np.r_[VW[src],VW[rest]]; UVs=np.r_[uv[ub],np.tile(PLAIN,(len(rest),1))]; I=np.r_[ib,IX[skin_n:]-nv+k0]
    ix=np.argsort(-Wt,1)[:,:4]; ww=np.take_along_axis(Wt,ix,1); ww/=ww.sum(1,keepdims=True); wq=np.round(ww*255).astype(int); wq[:,0]+=255-wq.sum(1); info=dict(groups=groups,keep=1)
    M.append(dict(name='man',p=P,n=N,c=C,uv=UVs,i=I.ravel(),skin=(ix.astype(np.uint8),wq.astype(np.uint8)),info=info)); print('man',len(P),len(I),{k:v[1]//3 for k,v in groups.items()},flush=True)
    uh,ih=take(hb); src=vm[uh]; M.append(dict(name='helmet',p=P2[src]-J['head'],n=N2[src],c=np.c_[np.ones((len(uh),1)),np.zeros((len(uh),1)),np.ones((len(uh),2)),np.full(len(uh),.45),np.zeros((len(uh),3))],uv=uv[uh],i=ih.ravel()))
    # further off he is lighter, in one piece with his helmet, and painted corner by corner
    Pf,Tf=polygonise(ff,lo,hi,.0072); q,tf=decimate(Pf,Tf,6800); q,gf,tf=settle(1,q,tf); _,_,of,mf=LIB.surface(q,1,.004,0,0); D=bones_of(q); D=D-D.min(1,keepdims=True); w=np.exp(-D/kk); w[D>.09]=0; ix=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,ix,1); ww/=ww.sum(1,keepdims=True); wq=np.round(ww*255).astype(int); wq[:,0]+=255-wq.sum(1); hd=hf(q)<f(q)+.004; ix[hd]=[BN.index('head'),0,0,0]; wq[hd]=[255,0,0,0]
    M.append(dict(name='man_far',p=q,n=gf,c=np.c_[TONE[mf][:,None].clip(0,1),np.ones((len(q),2)),of,ROUGH[mf],np.zeros((len(q),3))],uv=np.tile(PLAIN,(len(q),1)),i=tf.ravel(),skin=(ix.astype(np.uint8),wq.astype(np.uint8)))); print('far',len(tf),flush=True)
    np.save('out/army2/soldier.npy',dict(meta=dict(bones=[[b,-1 if PAR[b] is None else BN.index(PAR[b]),*J[b].round(4).tolist()] for b in BN],cuts=[[c[0],c[3],*c[1].round(4).tolist()] for c in CUT]),meshes=M),allow_pickle=True)
