"""The plastic army man, sculpted as smooth solids (signed distances), so his edges are as soft as they are on a moulded toy.
He is then broken along ten rough surfaces, so the game can take off his head, helmet, arms and legs and show solid plastic inside.
Sizes are those of a real soldier, in metres, facing -z; the game shrinks them to 6 cm. Writes out/army2/soldier.npy."""
import numpy as np, os, math
from skimage.measure import marching_cubes
V=lambda *a: np.array(a,np.float64); nrm=lambda a: a/np.linalg.norm(a)
# ---------- shapes ----------
def cone(P,a,b,ra,rb=None): # rounded cone
    a,b=V(*a),V(*b); rb=ra if rb is None else rb; ab=b-a; t=np.clip(((P-a)@ab)/(ab@ab),0,1); return np.linalg.norm(P-(a+t[...,None]*ab),axis=-1)-(ra+(rb-ra)*t)
def ell(P,c,r):
    q=P-V(*c); r=np.array(r); k0=np.linalg.norm(q/r,axis=-1); k1=np.linalg.norm(q/(r*r),axis=-1); return k0*(k0-1)/np.maximum(k1,1e-9)
def rx(q,a): c,s=math.cos(a),math.sin(a); return np.stack([q[...,0],q[...,1]*c+q[...,2]*s,-q[...,1]*s+q[...,2]*c],-1)
def ry(q,a): c,s=math.cos(a),math.sin(a); return np.stack([q[...,0]*c-q[...,2]*s,q[...,1],q[...,0]*s+q[...,2]*c],-1)
def rz(q,a): c,s=math.cos(a),math.sin(a); return np.stack([q[...,0]*c+q[...,1]*s,-q[...,0]*s+q[...,1]*c,q[...,2]],-1)
def box(P,c,h,r=.004,ax=0,ay=0,az=0):
    q=P-V(*c)
    if ay: q=ry(q,ay)
    if ax: q=rx(q,ax)
    if az: q=rz(q,az)
    d=np.abs(q)-(np.array(h)-r); return np.linalg.norm(np.maximum(d,0),axis=-1)+np.minimum(d.max(-1),0)-r
def tube(P,a,b,r,e=.003): # flat ended cylinder with a soft edge
    a,b=V(*a),V(*b); L=np.linalg.norm(b-a); n=(b-a)/L; q=P-a; t=q@n; rr=np.linalg.norm(q-t[...,None]*n,axis=-1); d=np.stack([rr-(r-e),np.abs(t-L/2)-(L/2-e)],-1); return np.linalg.norm(np.maximum(d,0),axis=-1)+np.minimum(d.max(-1),0)-e
def ring(P,c,n,R,r): n=nrm(V(*n)); q=P-V(*c); t=q@n; rr=np.linalg.norm(q-t[...,None]*n,axis=-1); return np.hypot(rr-R,t)-r
def su(a,b,k=.01): h=np.clip(k-np.abs(a-b),0,None)/k; return np.minimum(a,b)-h*h*k*.25
def ss(a,b,k=.004): return -su(-a,b,k)
def U(*L,k=.004):
    d=L[0]
    for e in L[1:]: d=su(d,e,k)
    return d
# ---------- the soldier: joints (arms held a little away from the body) ----------
AD=nrm(V(.62,-.785,0)); SH=V(.205,1.445,.0)
J={'pelvis':V(0,.95,0),'spine':V(0,1.10,0),'chest':V(0,1.29,0),'head':V(0,1.545,.005)}
PAR={'pelvis':None,'spine':'pelvis','chest':'spine','head':'chest'}
for s,x in(('L',-1),('R',1)):
    m=V(x,1,1); J['th'+s]=V(x*.098,.915,0); J['sh'+s]=V(x*.112,.505,-.012); J['ft'+s]=V(x*.120,.095,.012); J['ua'+s]=SH*m; J['fa'+s]=(SH+AD*.275)*m; J['ha'+s]=(SH+AD*.520)*m
    PAR.update({'th'+s:'pelvis','sh'+s:'th'+s,'ft'+s:'sh'+s,'ua'+s:'chest','fa'+s:'ua'+s,'ha'+s:'fa'+s})
BN=list(J) # the helmet is a piece of its own
def crease(P,c,r,f,a,ph=0): # cloth folds that gather round a joint
    q=P-V(*c); w=np.exp(-(q**2).sum(-1)/(r*r)); t=q[...,1]*f*.72+q[...,0]*f*.40+np.sin(q[...,2]*f*.55+ph)*1.4+ph; return a*1.75*w*(np.sin(t)*.65+np.sin(t*1.7+q[...,0]*f*.9+ph*3)*.35-.2)
def parts(P):
    G=parts_(P)
    for k,c,f in(('head',V(0,1.545,.005),1.13),('helmet',V(0,1.545,.005),1.13),('haL',J['haL'],1.16),('haR',J['haR'],1.16),('ftL',V(-.12,.02,0),1.10),('ftR',V(.12,.02,0),1.10)): G[k]=parts_((P-c)/f+c,k)[k]*f
    return G
def parts_(P,only=None):
    x,y,z=P[...,0],P[...,1],P[...,2]; ax=np.abs(x); G={}; Z=P*V(1,1,1.32)
    up=U(ell(P,(0,1.33,.0),(.178,.165,.122)),ell(P,(0,1.42,.006),(.200,.085,.105)),k=.06); up=su(up,cone(P,(-.15,1.450,.004),(.15,1.450,.004),.070),.05); up=up-crease(P,(0,1.22,-.05),.16,64,.0045)
    low=U(ell(P,(0,1.13,.0),(.168,.150,.122)),k=.01)-crease(P,(0,1.10,0),.16,70,.005,1.2)
    col=ring(P,(0,1.518,.004),(0,1,-.22),.068,.021); strap=np.maximum(np.maximum(su(up,low,.05)-.011,np.abs(ax-.090-.10*np.clip(1.30-y,-.2,.3)*0)-.017),1.03-y)
    pk=U(*[U(box(P,(sx*.082,1.335,-.118),(.044,.050,.018),.012),box(P,(sx*.082,1.372,-.124),(.047,.018,.017),.008),k=.004) for sx in(-1,1)])
    pack=U(box(P,(0,1.285,.170),(.125,.150,.066),.034),box(P,(0,1.262,.235),(.084,.074,.024),.018),k=.018); roll=np.maximum(cone(P,(-.150,1.470,.158),(.150,1.470,.158),.056),-1); roll=ss(roll,ring(P,(-.206,1.470,.158),(1,0,0),.026,.007),.004); roll=ss(roll,ring(P,(.206,1.470,.158),(1,0,0),.026,.007),.004)
    for sx in(-1,1): pack=U(pack,ring(P,(sx*.072,1.470,.158),(1,0,0),.058,.009),box(P,(sx*.072,1.262,.232),(.011,.150,.010),.005),k=.006)
    zp=ell(P,(0,1.40,-.115),(.0055,.12,.02))
    lap=U(*[box(P,(sx*.036,1.462,-.092),(.017,.040,.020),.006,az=-sx*.55,ax=.42) for sx in(-1,1)],*[box(P,(sx*.165,1.505,.004),(.040,.008,.022),.005,az=sx*.38) for sx in(-1,1)],k=.003); btn=np.minimum.reduce([ell(P,(.006,1.395-i*.062,-.124+(.004 if i==2 else 0)),(.0085,.0085,.008)) for i in range(3)]); G['chest']=U(su(up,roll,.02),strap,pk,col,lap,btn,pack,k=.007); G['spine']=low
    hip=U(ell(P,(0,.955,.004),(.166,.115,.130)),cone(Z,(0,1.02,.005),(0,.875,.008),.160,.180),k=.03); hip=su(hip,np.maximum(np.hypot(np.hypot(x,z*1.28)-.176-.004*np.sin(np.arctan2(z,x)*7),(y-.868)*.55)-.010,-1),.012); hip=hip-crease(P,(0,.90,-.02),.17,58,.004,.6)
    rr=np.hypot(x,z*1.30); belt=np.hypot(np.maximum(np.abs(rr-.166)-.004,0),np.maximum(np.abs(y-1.030)-.018,0))-.007
    pou=[box(P,(sx*.062,1.012,-.142),(.026,.036,.020),.009) for sx in(-1,1)]+[box(P,(sx*.122,1.012,-.112),(.026,.036,.020),.009,ay=-sx*.62) for sx in(-1,1)]+[box(P,(sx*.062,1.030,-.150),(.028,.013,.018),.006) for sx in(-1,1)]+[box(P,(sx*.122,1.030,-.120),(.028,.013,.018),.006,ay=-sx*.62) for sx in(-1,1)]
    can=U(ell(P,(.138,.948,.092),(.046,.062,.036)),tube(P,(.138,1.0,.092),(.138,1.028,.092),.013),k=.012); hol=U(box(P,(-.182,.930,.030),(.017,.066,.034),.012),k=.01); bk=box(P,(0,1.030,-.134),(.020,.017,.010),.004)
    G['pelvis']=U(hip,belt,bk,can,hol,*pou,k=.007)
    # head and helmet
    h=U(ell(P,(0,1.660,-.004),(.080,.106,.098)),ell(P,(0,1.612,-.038),(.058,.050,.060)),k=.035); h=su(h,cone(P,(0,1.50,.012),(0,1.62,.004),.058,.054),.03)
    h=su(h,cone(P,(0,1.668,-.094),(0,1.636,-.114),.011,.0165),.014); h=su(h,cone(P,(-.040,1.684,-.082),(.040,1.684,-.082),.013),.014)
    for sx in(-1,1): h=ss(h,ell(P,(sx*.033,1.663,-.099),(.019,.0125,.018)),.010); h=su(h,ell(P,(sx*.033,1.661,-.084),(.0125,.0095,.011)),.004); h=su(h,ell(P,(sx*.040,1.634,-.068),(.026,.018,.026)),.018); h=su(h,ell(P,(sx*.082,1.652,.006),(.013,.029,.019)),.008)
    h=ss(h,cone(P,(-.022,1.6015,-.098),(.022,1.6015,-.098),.0042),.006); h=su(h,cone(P,(-.016,1.592,-.093),(.016,1.592,-.093),.0072),.006); h=su(h,ell(P,(0,1.570,-.072),(.024,.017,.022)),.014)
    fy=np.arctan2(x,-z); hy=1.704+.010*np.cos(fy)-.004*np.cos(2*fy); dome=ell(P,(0,1.716,.008),(.124,.146,.150)); dome=su(dome,np.maximum(ell(P,(0,1.700,.008),(.131,.060,.160)),-1),.03); hel=np.maximum(dome,hy-y); hel=ss(hel,ell(P,(0,1.690,.006),(.112,.100,.138)),.004); er=np.hypot(x/.132,(z-.008)/.161); rim=np.hypot((er-1)*.146,(y-hy)*1.05)-.0062; band=np.maximum(dome-.0045,np.abs(y-hy-.032)-.011); hel=U(hel,band,box(P,(.074,1.752,-.118),(.020,.014,.012),.004,ay=.62),k=.004)
    hel=U(hel,rim,k=.010); chin=np.maximum(np.maximum(h-.006,np.abs(z+.010+.35*(1.72-y)-.0)-.011),y-1.73)
    G['head']=U(h,chin,k=.006); G['helmet']=hel
    for s,sx in(('L',-1),('R',1)):
        m=V(sx,1,1); Q=P*m; g=lambda n: J[n+s]*m
        t=U(cone(Q,(.096,.925,.004),(.110,.520,-.008),.100,.079),k=.01)-crease(Q,(.10,.86,-.03),.12,62,.0050)-crease(Q,(.11,.55,.0),.10,74,.0055,.9); t=su(t,U(box(Q,(.186,.735,.004),(.018,.062,.050),.012),box(Q,(.192,.783,.004),(.017,.016,.053),.007),k=.005),.012); G['th'+s]=t
        sh=U(cone(Q,(.112,.520,-.010),(.119,.250,.010),.077,.064),ell(Q,(.119,.262,.010),(.082,.050,.080)),k=.03)-crease(Q,(.115,.40,.03),.12,68,.0045,.4)-crease(Q,(.115,.27,.0),.09,84,.0045,2.1); sh=su(sh,ell(Q,(.111,.520,-.052),(.050,.054,.030)),.03); G['sh'+s]=sh
        b=U(cone(Q,(.120,.235,.014),(.121,.100,.014),.055,.050),cone(Q,(.121,.066,.040),(.126,.056,-.110),.052,.049),k=.03); b=np.maximum(b,.012-y); b=su(b,ell(Q,(.126,.056,-.118),(.054,.046,.052)),.02); b=np.maximum(b,.010-y)
        so=np.maximum(np.minimum(cone(Q*V(1,0,1),(.121,0,.044),(.121,0,.0),.052,.049),cone(Q*V(1,0,1),(.121,0,.0),(.127,0,-.116),.047,.056)),np.abs(y-.014)-.014); so=np.maximum(so,-(np.maximum(np.abs(z-.012)-.020,y-.008)))
        for i in range(4): b=su(b,cone(Q,(.100,.112+i*.024,-.052+i*.008),(.142,.120+i*.024,-.052+i*.008),.0065),.004)
        G['ft'+s]=U(b,so,ring(Q,(.120,.222,.014),(0,1,0),.052,.010),k=.006)
        A,E,W=g('ua'),g('fa'),g('ha'); ua=U(cone(Q,A+V(-.012,.000,0),E,.076,.062),k=.01)-crease(Q,A+AD*.10,.10,70,.0045,.5)-crease(Q,E,.08,82,.0050,1.7); G['ua'+s]=ua
        fa=cone(Q,E,W-AD*.02,.063,.047)-crease(Q,E+AD*.06,.09,78,.0048,2.6); fa=su(fa,ring(Q,W-AD*.030,AD,.042,.012),.006); G['fa'+s]=fa
        # a loose fist, thumb forward
        side=V(0,0,-1); out=nrm(np.cross(AD,side)); c=W+AD*.052; ha=U(cone(Q,W-AD*.02,W+AD*.03,.030,.034),ell(Q,c,(.040,.046,.044)),k=.02)
        for i in range(4): o=side*(.030-.020*i); ha=su(ha,cone(Q,c+o+AD*.034+out*.014,c+o+AD*.030-out*.030,.0125,.0118),.006); ha=su(ha,cone(Q,c+o+AD*.030-out*.030,c+o-AD*.004-out*.030,.0118,.0108),.005)
        ha=su(ha,cone(Q,c+side*.036-AD*.018,c+side*.048+AD*.022-out*.014,.0135,.0115),.008); G['ha'+s]=ha
    return G
KN=.016
def body(P): return body_(parts(P))
def body_(G):
    d=G['pelvis']
    for a,k in(('spine',.03),('chest',.03),('head',.008),('thL',.028),('thR',.028),('shL',.018),('shR',.018),('ftL',.008),('ftR',.008),('uaL',.030),('uaR',.030),('faL',.018),('faR',.018),('haL',.008),('haR',.008)): d=su(d,G[a],k)
    return d
# ---------- where he breaks: name, point, direction of the part that comes off, the bone that goes with it, and the bones beyond ----------
leg=lambda s:['th'+s,'sh'+s,'ft'+s]
CUT=[('head',V(0,1.539,0),V(0,1,0),'head',['head']),('waist',V(0,1.078,0),V(0,-1,0),'pelvis',['pelvis']+leg('L')+leg('R'))]
for s,x in(('L',-1),('R',1)):
    m=V(x,1,1); CUT+=[('arm'+s,(SH+AD*.125)*m,AD*m,'ua'+s,['ua'+s,'fa'+s,'ha'+s]),('fore'+s,(SH+AD*.345)*m,AD*m,'fa'+s,['fa'+s,'ha'+s]),('leg'+s,V(x*.103,.665,0),V(0,-1,0),'th'+s,leg(s)),('foot'+s,V(x*.114,.395,0),V(0,-1,0),'sh'+s,leg(s)[1:])]
NEAR={'head':['head'],'waist':['spine','pelvis','thL','thR'],**{k+s:v for s in 'LR' for k,v in(('arm',['ua'+s,'fa'+s,'ha'+s]),('fore',['fa'+s,'ha'+s,'ua'+s]),('leg',leg(s)),('foot',leg(s)))}}
def rough(P,k): # the fracture: big steps, then grain
    q=P*1.0+k*3.7; n=lambda f,a: a*(np.sin(q[...,0]*f+1.3*np.sin(q[...,2]*f*.7+k))*np.cos(q[...,2]*f*1.1+np.sin(q[...,1]*f*.8))+.5*np.sin((q[...,0]+q[...,2]*.6-q[...,1]*.4)*f*2.3+k*2)); return n(38,.0110)+n(95,.0042)
def fr(P,i): _,c,n,_,_=CUT[i]; return (P-c)@n+rough(P,i)*(.35 if i==0 else 1)
def mesh_(f,lo,hi,st,n): # kept between runs; delete out/army2/raw_* after changing his shape
    k=f'out/army2/raw_{st}.npz'
    if os.path.exists(k): z=np.load(k); return z['P'],z['T']
    lo,hi=V(*lo),V(*hi); N=np.ceil((hi-lo)/st).astype(int)+1; ax=[lo[i]+np.arange(N[i])*st for i in range(3)]; F=np.stack([f(np.stack(np.meshgrid([x],ax[1],ax[2],indexing='ij'),-1))[0].astype(np.float32) for x in ax[0]]); P,T,_,_=marching_cubes(F,0,spacing=(st,)*3); P=P+lo; T=T[:,::-1]; np.savez(k,P=P,T=T); print('raw',len(T),flush=True); return P,T
def grad(f,P,e): G=np.stack([f(P+np.eye(3)[i]*e)-f(P-np.eye(3)[i]*e) for i in range(3)],1); return G/np.maximum(np.linalg.norm(G,axis=1,keepdims=True),1e-9)
def decimate(P,T,n):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); me=bpy.data.meshes.new('c'); me.from_pydata(P.tolist(),[],T.tolist()); o=bpy.data.objects.new('c',me); bpy.context.scene.collection.objects.link(o); m=o.modifiers.new('d','DECIMATE'); m.ratio=min(1,n/len(T)); ev=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); q=ev.to_mesh(); q.calc_loop_triangles(); return np.array([v.co for v in q.vertices]),np.array([t.vertices for t in q.loop_triangles])
def ao(f,P,N,s): # how closed-in each point is: dark creases, open faces bright
    r=np.zeros(len(P)); w=0
    for i,h in enumerate((.5,1,2,4,7)): h*=s; k=.72**i; r+=k*np.clip((h-f(P+N*h))/h,0,1); w+=k
    return np.clip(1-1.25*r/w,.12,1)
def settle(f,p,t,st): # back onto the true surface, facing out
    p=p-grad(f,p,st*.5)*np.clip(f(p),-st*2,st*2)[:,None]; g=grad(f,p,st*.6); fn=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]); return p,g,(t[:,::-1] if (fn*g[t].mean(1)).sum()<0 else t)
def bones_of(p): G=parts(p); return np.stack([G[b] for b in BN],1)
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
    os.makedirs('out/army2',exist_ok=True); lo,hi=(-.74,-.004,-.26),(.74,1.95,.32); f=body; M=[]
    P,T=mesh_(f,lo,hi,.0062,0); p,t=decimate(P,T,12500); p,g,t=settle(f,p,t,.0062); p,t=refine(p,t); p,g,t=settle(f,p,t,.0062); print('fine',len(t),flush=True)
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
    p=np.array(pts); g=grad(f,p,.0037); o=ao(f,p,g,.012); D=bones_of(p); D=D-D.min(1,keepdims=True); kk=np.array([.030 if b in('pelvis','spine','chest') else .022 if b[:2] in('th','ua') else .016 for b in BN]); W=np.exp(-D/kk); W[D>.09]=0; W/=W.sum(1,keepdims=True)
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
        tt=t[piece==k]; u,inv=np.unique(tt,return_inverse=True); n=len(u); C=np.c_[np.ones((n,3)),o[u],np.full(n,.40),np.zeros((n,3))]; out(p[u],g[u],C,skin(W[u],k),inv.reshape(tt.shape),nm)
    for i,c in enumerate(CUT):
        nm,cc,n,b,_=c; ux=nrm(np.cross(n,V(0,0,1) if abs(n[2])<.9 else V(1,0,0))); uy=np.cross(n,ux); up=names.index(par[nm[:-1]]+nm[-1]) if nm[:-1] in par else (names.index('waist') if nm[:3]=='leg' else 0); A=[]; Bk=[]; IA=[]; vo=0
        for L in rim[i]:
            q=p[L]; uv=np.c_[(q-cc)@ux,(q-cc)@uy]; a,bx=uv.min(0),uv.max(0); gr=np.stack(np.meshgrid(np.arange(a[0],bx[0],.0082),np.arange(a[1],bx[1],.0082)),-1).reshape(-1,2); gr=gr+np.random.RandomState(i).uniform(-.0022,.0022,gr.shape); gr=gr[inside(uv,gr)]; dd=np.min(np.linalg.norm(gr[:,None]-uv[None],axis=-1),1); gr=gr[dd>.0042]; al=np.r_[uv,gr]; tr=Delaunay(al).simplices; ce=al[tr].mean(1); tr=tr[inside(uv,ce)]; x=cc+gr[:,:1]*ux+gr[:,1:]*uy
            for _ in range(4): x=x-fr(x,i)[:,None]*n
            Q=np.r_[q,x]; e1,e2=al[tr[:,1]]-al[tr[:,0]],al[tr[:,2]]-al[tr[:,0]]; fl=(e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0])<0; tr[fl]=tr[fl][:,::-1]; nr=np.array([L[j] for j in np.argmin(np.linalg.norm(al[:,None]-uv[None],axis=-1),1)]); G=np.stack([fr(Q+np.eye(3)[j]*.0012,i)-fr(Q-np.eye(3)[j]*.0012,i) for j in range(3)],1); G/=np.linalg.norm(G,axis=1,keepdims=True); ed=np.r_[np.full(len(q),.62),np.full(len(x),1.)]; A.append((Q,G,ed,nr)); IA.append(tr+vo); vo+=len(Q)
        Q,G,ed,nr=[np.concatenate([a[j] for a in A]) for j in range(4)]; I=np.concatenate(IA); C=np.c_[np.ones((len(Q),3)),ed,np.full(len(Q),.74),np.zeros(len(Q)),np.ones(len(Q)),np.zeros(len(Q))]; hand=np.cross(ux,uy)@n>0
        out(Q,G,C,skin(W[nr],up),I if hand else I[:,::-1],'stump:'+nm); out(Q,-G,C,skin(W[nr],nm),I[:,::-1] if hand else I,'end:'+nm)
    Wt=np.concatenate(VW); ix=np.argsort(-Wt,1)[:,:4]; ww=np.take_along_axis(Wt,ix,1); ww/=ww.sum(1,keepdims=True); wq=np.round(ww*255).astype(int); wq[:,0]+=255-wq.sum(1); info=dict(groups=groups,keep=1)
    M.append(dict(name='man',p=np.concatenate(VP),n=np.concatenate(VN),c=np.concatenate(VC),i=np.concatenate(IX),skin=(ix.astype(np.uint8),wq.astype(np.uint8)),info=info)); print('man',base,sum(len(x) for x in IX)//3,{k:v[1]//3 for k,v in groups.items()},flush=True)
    # further off he is lighter, and in one piece with his helmet
    ff=lambda P:(lambda G:su(body_(G),G['helmet'],.004))(parts(P)); hf=lambda P:parts(P)['helmet']
    Pf,Tf=mesh_(ff,lo,hi,.0085,0); q,tf=decimate(Pf,Tf,4200); q,gf,tf=settle(ff,q,tf,.0085); D=bones_of(q); D=D-D.min(1,keepdims=True); w=np.exp(-D/kk); w[D>.09]=0; ix=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,ix,1); ww/=ww.sum(1,keepdims=True); wq=np.round(ww*255).astype(int); wq[:,0]+=255-wq.sum(1); hd=hf(q)<ff(q)+.004; ix[hd]=[BN.index('head'),0,0,0]; wq[hd]=[255,0,0,0]
    M.append(dict(name='man_far',p=q,n=gf,c=np.c_[np.ones((len(q),3)),ao(ff,q,gf,.012),np.full(len(q),.40),np.zeros((len(q),3))],i=tf.ravel(),skin=(ix.astype(np.uint8),wq.astype(np.uint8))))
    Ph,Th=mesh_(hf,(-.19,1.60,-.23),(.19,1.95,.23),.0036,0); q,th=decimate(Ph,Th,2600); q,gh,th=settle(hf,q,th,.0036); both=lambda P:np.minimum(hf(P),body(P)); M.append(dict(name='helmet',p=q-J['head'],n=gh,c=np.c_[np.ones((len(q),3)),ao(hf,q,gh,.012),np.full(len(q),.40),np.zeros((len(q),3))],i=th.ravel()))
    np.save('out/army2/soldier.npy',dict(meta=dict(bones=[[b,-1 if PAR[b] is None else BN.index(PAR[b]),*J[b].round(4).tolist()] for b in BN],cuts=[[c[0],c[3],*c[1].round(4).tolist()] for c in CUT]),meshes=M),allow_pickle=True)
