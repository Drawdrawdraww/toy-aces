"""Marmalade the cat: sculpted as one smooth solid from anatomy, then given a skeleton, tabby markings and fur directions.
Real metres, facing -z, standing. Writes out/assets/cat.bin (a small header, then packed arrays)."""
import numpy as np, json, struct, os
from skimage.measure import marching_cubes
V=lambda *a: np.array(a,np.float64)
H=V(0,.292,-.232) # middle of the head
# ---------- skeleton: name, parent, position of the joint ----------
BONES=[('pelvis',None,V(0,.215,.135)),('spine','pelvis',V(0,.222,.045)),('chest','spine',V(0,.215,-.055)),('neck','chest',V(0,.238,-.130)),('head','neck',V(0,.275,-.190)),('earL','head',V(-.030,.326,-.230)),('earR','head',V(.030,.326,-.230)),('jaw','head',V(0,.270,-.238))]
for s,x in(('L',-1),('R',1)):
    BONES+=[('fu'+s,'chest',V(x*.036,.195,-.100)),('fl'+s,'fu'+s,V(x*.037,.118,-.078)),('fp'+s,'fl'+s,V(x*.035,.040,-.098)),
            ('hu'+s,'pelvis',V(x*.038,.200,.140)),('hl'+s,'hu'+s,V(x*.046,.122,.098)),('hm'+s,'hl'+s,V(x*.043,.072,.182)),('hp'+s,'hm'+s,V(x*.042,.020,.160))]
TL=[V(0,.232,.200),V(0,.240,.250),V(0,.252,.300),V(0,.272,.347),V(0,.303,.386),V(0,.343,.410),V(0,.387,.416),V(0,.428,.402)]
for i in range(7): BONES.append((f't{i}','pelvis' if i==0 else f't{i-1}',TL[i]))
J={n:p for n,_,p in BONES}; ID={n:i for i,(n,_,_) in enumerate(BONES)}
# ---------- shapes ----------
def cone(P,a,b,ra,rb): # rounded cone
    ab=b-a; t=np.clip(((P-a)@ab)/(ab@ab),0,1); return np.linalg.norm(P-(a+t[...,None]*ab),axis=-1)-(ra+(rb-ra)*t)
def ell(P,c,r,rx=0): # ellipsoid, optionally tipped about x
    q=P-c
    if rx: ca,sa=np.cos(rx),np.sin(rx); q=np.stack([q[...,0],q[...,1]*ca-q[...,2]*sa,q[...,1]*sa+q[...,2]*ca],-1)
    r=np.array(r); k0=np.linalg.norm(q/r,axis=-1); k1=np.linalg.norm(q/(r*r),axis=-1); return k0*(k0-1)/np.maximum(k1,1e-9)
def su(a,b,k): h=np.clip(k-np.abs(a-b),0,None)/k; return np.minimum(a,b)-h*h*k*.25
def ss(a,b,k): return -su(-a,b,k) # a minus b
h=lambda x,y,f: H+V(x,y,-f)
def ear(P,x):
    base=h(x*.0265,.026,.000); tip=h(x*.0450,.0730,-.002); ax=tip-base; L=np.linalg.norm(ax); ax/=L; q=P-base; t=np.clip(q@ax/L,-.25,1)
    fwd=V(x*.42,.0,-1); fwd-=ax*(fwd@ax); fwd/=np.linalg.norm(fwd); side=np.cross(ax,fwd); c=P-(base+t[...,None]*ax*L); w=.0262*(1-np.clip(t,0,1)**1.25)**.82+.0026; u=c@side; v=c@fwd
    bend=v+.55*(u*u)/np.maximum(w,.004)-.2*w; d=np.sqrt((np.maximum(np.abs(u)-w*.72,0))**2+(np.maximum(np.abs(bend)-.0016,0))**2)-.0030*(1.2-.5*np.clip(t,0,1)); over=np.maximum(np.maximum((q@ax)-L,-.25*L-(q@ax)),0); return np.where(over>0,np.hypot(np.maximum(d,0),over),d)
HK=1.14 # the head is a little larger than life
def sdf(P):
    Q=(P-H)/HK+H
    d=ell(P,V(0,.206,-.070),(.054,.066,.078)); d=su(d,ell(P,V(0,.206,.005),(.057,.060,.095)),.05); d=su(d,ell(P,V(0,.200,.085),(.054,.057,.085)),.05); d=su(d,ell(P,V(0,.208,.150),(.049,.054,.058)),.04)
    d=su(d,cone(P,V(0,.222,-.105),V(0,.272,-.196),.052,.043),.05); d=su(d,ell(P,V(0,.190,-.128),(.036,.046,.032)),.03)
    for x in(-1,1):
        s='L' if x<0 else 'R'; f=[J[n+s] for n in('fu','fl','fp')]; b=[J[n+s] for n in('hu','hl','hm','hp')]
        d=su(d,ell(P,f[0]+V(-x*.004,-.002,.004),(.023,.050,.036),.25),.03); leg=cone(P,f[0]+V(0,-.02,0),f[1],.026,.0195); leg=su(leg,cone(P,f[1],f[2],.0185,.0125),.012)
        paw=su(cone(P,f[2],f[2]+V(0,-.020,-.012),.0128,.0150),ell(P,V(x*.035,.0145,-.121),(.0170,.0125,.0225)),.012)
        for i,(tx,tz) in enumerate(((-.0115,-.133),(-.0042,-.1395),(.0042,-.1395),(.0115,-.133))): paw=su(paw,ell(P,V(x*.035+tx,.0105,tz),(.0058,.0085,.0085)),.004)
        d=su(d,su(leg,paw,.010),.022)
        d=su(d,ell(P,V(x*.033,.178,.135),(.031,.062,.056),.35),.032); leg=cone(P,b[0]+V(0,-.03,0),b[1],.036,.0245); leg=su(leg,cone(P,b[1],b[2],.0235,.0125),.014); leg=su(leg,cone(P,b[2],b[3],.0125,.0128),.012)
        paw=ell(P,V(x*.042,.0140,.142),(.0165,.0120,.0270))
        for tx,tz in((-.0112,.124),(-.0041,.1175),(.0041,.1175),(.0112,.124)): paw=su(paw,ell(P,V(x*.042+tx,.0100,tz),(.0056,.0080,.0085)),.004)
        d=su(d,su(leg,paw,.012),.020)
    t=1e9
    for i in range(7): t=su(np.asarray(t),cone(P,TL[i],TL[i+1],.0140-.0004*i,.0136-.0004*i),.004) if i else cone(P,TL[0]+V(0,-.004,-.03),TL[1],.020,.0136)
    d=su(d,t,.018)
    # head
    e=ell(Q,h(0,.007,-.004),(.0405,.0365,.0430)); e=su(e,ell(Q,h(-.0205,-.0095,.007),(.0245,.0225,.0245)),.016); e=su(e,ell(Q,h(.0205,-.0095,.007),(.0245,.0225,.0245)),.016)
    e=su(e,ell(Q,h(0,-.0120,.0300),(.0205,.0150,.0190)),.014); e=su(e,cone(Q,h(0,.0170,.0290),h(0,-.0015,.0455),.0105,.0068),.014)
    for x in(-1,1): e=ss(e,ell(Q,h(x*.0195,.0050,.0395),(.0110,.0088,.0085)),.007); e=su(e,ell(Q,h(x*.0088,-.0140,.0425),(.0105,.0088,.0098)),.005); e=su(e,cone(Q,h(x*.008,.0185,.0330),h(x*.0270,.0165,.0230),.0040,.0036),.008)
    e=su(e,ell(Q,h(0,-.0240,.0330),(.0105,.0075,.0105)),.007); e=su(e,ell(Q,h(0,-.0035,.0505),(.0062,.0042,.0044)),.0035)
    for x in(-1,1): e=su(e,ear(Q,x),.010)
    return su(d,e*HK,.026)
def noise3(P,f,seed): # smooth value noise
    r=np.random.RandomState(seed).rand(32,32,32); q=P*f; i=np.floor(q).astype(int); u=q-i; u=u*u*(3-2*u); g=lambda a,b,c: r[(i[:,0]+a)%32,(i[:,1]+b)%32,(i[:,2]+c)%32]
    return sum(g(a,b,c)*(u[:,0] if a else 1-u[:,0])*(u[:,1] if b else 1-u[:,1])*(u[:,2] if c else 1-u[:,2]) for a in(0,1) for b in(0,1) for c in(0,1))
def grad(P,e=.0006):
    G=np.stack([sdf(P+np.eye(3)[i]*e)-sdf(P-np.eye(3)[i]*e) for i in range(3)],1); return G/np.maximum(np.linalg.norm(G,axis=1,keepdims=True),1e-9)
if __name__=='__main__':
    lo=V(-.085,-.006,-.310); hi=V(.085,.455,.445); st=.0030; n=np.ceil((hi-lo)/st).astype(int)+1; F=np.empty(n,np.float32); ys,zs=[lo[i]+np.arange(n[i])*st for i in(1,2)]
    for i in range(n[0]):
        P=np.stack(np.meshgrid([lo[0]+i*st],ys,zs,indexing='ij'),-1); F[i]=sdf(P)[0]
    P,T,_,_=marching_cubes(F,0,spacing=(st,)*3); P=P+lo; print('raw',len(P),len(T))
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); me=bpy.data.meshes.new('c'); me.from_pydata(P.tolist(),[],T[:,::-1].tolist()); o=bpy.data.objects.new('c',me); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active=o
    r=np.linalg.norm((P-H)/HK,axis=1); lo_,hi_=.3,1.0; vg=o.vertex_groups.new(name='w'); m=o.modifiers.new('d','DECIMATE'); m.vertex_group='w'; m.vertex_group_factor=.35 # about two fifths of the detail goes to the face
    for _ in range(9):
        wh=(lo_+hi_)/2; [vg.add(np.nonzero(q_)[0].tolist(),w_,'REPLACE') for q_,w_ in((r<.075,wh),(r>=.075,1.0))]; m.ratio=.5; m.ratio=min(1,19000/len(T)); me.update(); ev=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); q=ev.to_mesh(); q.calc_loop_triangles(); P2=np.array([v.co for v in q.vertices]); T2=np.array([t.vertices for t in q.loop_triangles]); sh=(np.linalg.norm((P2-H)/HK,axis=1)<.075).mean()
        if sh<.40: hi_=wh
        else: lo_=wh
        if abs(sh-.40)<.03: break
    print('face share',sh.round(2)); P,T=P2,T2
    for _ in range(3): P=P-grad(P)*np.clip(sdf(P),-.002,.002)[:,None]
    N=grad(P); g=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]); 
    if (np.sum(g*N[T[:,0]],1)>0).mean()<.5: T=T[:,::-1]
    print('mesh',len(P),len(T))
    # ---------- skin weights: every bone pulls on the skin nearest to it ----------
    seg={}; kids={}
    for nme,p,_ in BONES: kids.setdefault(p,[]).append(nme)
    end=dict(jaw=H+(h(0,-.024,.040)-H)*HK,earL=H+(h(-.045,.073,-.002)-H)*HK,earR=H+(h(.045,.073,-.002)-H)*HK,head=h(0,.004,.030),t6=TL[7],neck=J['head'],chest=J['neck'],spine=J['chest'],pelvis=J['spine'])
    for s,x in(('L',-1),('R',1)): end['fp'+s]=V(x*.035,.012,-.130); end['hp'+s]=V(x*.042,.010,.125); end['fu'+s]=J['fl'+s]; end['fl'+s]=J['fp'+s]; end['hu'+s]=J['hl'+s]; end['hl'+s]=J['hm'+s]; end['hm'+s]=J['hp'+s]
    for i in range(6): end[f't{i}']=TL[i+1]
    rad=dict(pelvis=.050,spine=.055,chest=.058,neck=.040,head=.040,earL=.004,earR=.004,jaw=.008); D=np.empty((len(P),len(BONES)))
    for i,(nme,_,p) in enumerate(BONES):
        a=J[nme]; b=end[nme]; rr=rad.get(nme,{'fu':.024,'fl':.016,'fp':.014,'hu':.034,'hl':.019,'hm':.0125,'hp':.012}.get(nme[:2],.0135)); D[:,i]=np.maximum(cone(P,a,b,rr,rr*(.8 if nme[0] in 'fh' and nme!='head' else 1)),-.004)
    loc=(P-H)/HK; inhead=np.linalg.norm(loc*[1,1,1],axis=1)<.066
    D[:,[ID['earL'],ID['earR']]]=9
    D[~(inhead&(loc[:,1]<-.0185)&(loc[:,2]<-.012)),ID['jaw']]=9
    for s,x in(('L',-1),('R',1)):
        for nme in('fu','fl','fp','hu','hl','hm','hp'): D[P[:,0]*x<-.004,ID[nme+s]]=9
        D[:,ID['fu'+s]]+=.006*np.clip((P[:,1]-.17)/.03,0,1.5); D[:,ID['hu'+s]]+=.004*np.clip((P[:,1]-.19)/.03,0,1.5)
        for nme in('fl','fp'): D[P[:,1]>.150,ID[nme+s]]=9
        for nme in('hl','hm','hp'): D[(P[:,1]>.165),ID[nme+s]]=9
        for nme in('fu','fl','fp'): D[P[:,2]>.0,ID[nme+s]]=9
        for nme in('hu','hl','hm','hp'): D[P[:,2]<.045,ID[nme+s]]=9
    for i in range(7): D[P[:,2]<.17,ID[f't{i}']]=9
    D[P[:,1]<.115,:ID['neck']]=9; D[P[:,2]>.24,:3]=9
    tail=(P[:,2]>.235)&(P[:,1]>.2); D[np.ix_(tail,[i for i in range(len(BONES)) if BONES[i][0][0]!='t'])]=9
    W=np.exp(-(D-D.min(1,keepdims=True))/.0065); W[W<.02]=0; W/=W.sum(1,keepdims=True)
    # smooth the weights along the surface, so joints bend softly
    E=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); E=np.concatenate([E,E[:,::-1]]); from scipy.sparse import coo_matrix; A=coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),shape=(len(P),)*2).tocsr(); A.data[:]=1; deg=np.asarray(A.sum(1)); stiff=(inhead&(loc[:,1]>-.03))[:,None]
    for _ in range(7): Wn=np.asarray(A@W)/deg; W=np.where(stiff,W,.45*W+.55*Wn)
    for sx,nme in((-1,'earL'),(1,'earR')): # ears hinge cleanly at their base
        k_=np.clip((loc[:,1]-.029-.10*np.clip(.030-np.abs(loc[:,0]),0,1))/.013,0,1)*(np.sign(P[:,0])==sx)*(np.linalg.norm(loc,axis=1)<.12)*(P[:,2]<-.17)*(np.abs(loc[:,0])>.010); W*=(1-k_)[:,None]; W[:,ID[nme]]+=k_
    ix=np.argsort(-W,1)[:,:4]; ww=np.take_along_axis(W,ix,1); ww/=ww.sum(1,keepdims=True)
    # ---------- colour: ginger tabby with white socks, bib and muzzle ----------
    x,y,z=P.T; n1=noise3(P+1,38,1); n2=noise3(P+1,95,2); n3=noise3(P+1,16,3); sm=lambda a,b,t: (lambda u:u*u*(3-2*u))(np.clip((t-a)/(b-a),0,1)); ax=np.abs(x)
    lin=lambda c: np.array([((int(c[i:i+2],16)/255+.055)/1.055)**2.4 for i in(1,3,5)])
    GING,DARK,CREAM,WHITE=lin('#cf8443'),lin('#7a3510'),lin('#efc793'),lin('#f6efe4'); C=np.tile(GING,(len(P),1)); mix=lambda C,c,k: C*(1-np.clip(k,0,1)[:,None])+c*np.clip(k,0,1)[:,None]
    C=mix(C,lin('#b9662b'),(n3-.35)*.8); body=(z>-.16)&(z<.21)&(y>.12); ph=(z+.030*np.sin(y*36+n3*5)+.016*(n1-.5)+(y-.2)*.25)*2*np.pi/.046; st_=sm(-.15,.45,np.sin(ph)+.75*(n1-.5)); band=sm(.145,.185,y)*sm(-.20,-.12,z)*sm(.235,.19,z)
    spine_=np.exp(-(ax/.0085)**2)*sm(.245,.258,y)*sm(-.17,-.12,z); C=mix(C,DARK,np.maximum(st_*band*.92,spine_*.90)*(z<.24)*(1-sm(-.17,-.20,z)))
    legs=(y<.165)&(z>-.16)&(z<.24); C=mix(C,DARK,sm(.25,.8,np.sin(y*2*np.pi/.034+n1*2.2+ax*30))*.62*legs*sm(.165,.14,y)*(ax>.018))
    tl=z>.225; s_=np.zeros(len(P)); L_=0
    for i in range(7): a,b=TL[i],TL[i+1]; t=np.clip(((P-a)@(b-a))/((b-a)@(b-a)),0,1); dd=np.linalg.norm(P-(a+t[:,None]*(b-a)),axis=1); hit=dd<.022; s_=np.where(hit,L_+t*np.linalg.norm(b-a),s_); L_+=np.linalg.norm(b-a)
    C=mix(C,DARK,sm(.0,.6,np.sin(s_*2*np.pi/.040+n1*1.2))*.78*tl); C=mix(C,WHITE,sm(L_-.030,L_-.014,s_+(n1-.5)*.012)*tl)
    under=sm(-.35,-.85,N[:,1])*(y>.11)*(y<.24)*(z>-.14); C=mix(C,CREAM,under*.9); bib=np.exp(-(ax/.030)**2*1.2)*sm(-.115,-.150,z)*sm(.262,.235,y)*sm(.11,.15,y)*sm(-.02,-.35,N[:,2]); C=mix(C,WHITE,sm(.25,.55,bib+(n1-.5)*.3))
    sock=sm(.052,.040,y+(n1-.5)*.012)*(z<0)+sm(.040,.030,y+(n1-.5)*.010)*(z>0); C=mix(C,WHITE,sock)
    l=loc.copy(); l[:,2]*=-1; X,Y,Z=l.T; aX=np.abs(X); hd=np.linalg.norm(l,axis=1)<.115; hd&=(z<-.170)
    M=sm(.3,.8,np.cos((aX-.004)/.0098*2*np.pi)*.8+(n2-.5)*.5)*sm(.015,.024,Y)*sm(-.022,.004,Z)*(aX<.0265); C=mix(C,DARK,M*.72*hd) # the tabby M
    ck=sm(.45,.9,np.sin((Y+aX*.55+.35*Z)*2*np.pi/.0155+(n2-.5)))*sm(.026,.034,aX)*sm(.012,.002,Y)*sm(-.035,-.02,Y)*sm(-.03,.0,Z); C=mix(C,DARK,ck*.6*hd)
    eyeD=np.sqrt(((aX-.0193)/.0125)**2+((Y-.0050)/.0100)**2+((Z-.0360)/.016)**2); C=mix(C,CREAM,sm(1.75,1.15,eyeD)*.85*hd); 
    muz=np.sqrt((X/.0225)**2+((Y+.0165)/.0150)**2+((Z-.041)/.026)**2); C=mix(C,WHITE,sm(1.18,.86,muz+(n2-.5)*.16)*hd); C=mix(C,WHITE,sm(.0060,.0030,aX+(n2-.5)*.003)*sm(.024,.012,Y)*sm(.02,.032,Z)*hd*.85); C=mix(C,WHITE,sm(-.022,-.032,Y+(n1-.5)*.01)*hd*sm(-.03,.0,Z))
    C=mix(C,lin('#3a2115'),sm(1.10,.92,eyeD)*hd); nose=np.sqrt((X/.0068)**2+((Y+.0030)/.0044)**2+((Z-.0530)/.0052)**2); C=mix(C,lin('#d58a7c'),sm(1.25,.95,nose)*hd)
    C=mix(C,lin('#7d4a3a'),(sm(.0011,.0004,aX)*sm(-.0062,-.0075,Y)*sm(-.019,-.017,Y)*sm(.044,.048,Z)+sm(.0011,.0003,np.abs(Y+.0188-aX*.22))*sm(.0135,.011,aX)*sm(.036,.041,Z))*.8*hd)
    pads=(N[:,1]<-.75)&(y<.008); C=mix(C,lin('#c98877'),pads*1.0)
    earM=np.zeros(len(P))
    for sx in(-1,1):
        Ph=(P-H)/HK+H; base=h(sx*.0265,.026,.0); tip=h(sx*.0450,.0730,-.002); a_=tip-base; t=((Ph-base)@a_)/(a_@a_); f=V(sx*.42,0,-1); f-=a_*(f@a_)/(a_@a_); f/=np.linalg.norm(f); sd=np.cross(a_/np.linalg.norm(a_),f); uu=np.abs((Ph-base-t[:,None]*a_)@sd)/np.maximum(.0262*(1-np.clip(t,0,1)**1.25)**.82,.002); inn=(t>.05)&(t<1.0)&(np.sign(x)==sx)&(Y>.030); e=inn*sm(.25,.7,N@f)*sm(.92,.70,t)*sm(.80,.58,uu); earM=np.maximum(earM,e); C=mix(C,lin('#e2a893'),e*.95)
    # ---------- fur: length (mm), and which way it lies ----------
    fur=np.full(len(P),9.5); fur=np.where(tl,13.5,fur); fur+=5.0*np.exp(-(ax/.035)**2)*sm(-.105,-.15,z)*sm(.27,.24,y)*sm(.12,.16,y)*(~hd); fur+=3.0*under; fur=fur*(1-.62*sm(.15,.06,y)*(z<.24)); fur=np.where(y<.045,np.minimum(fur,3.0),fur); fur=np.where(y<.012,1.4,fur)
    face=2.0+4.6*sm(.024,.040,aX)*sm(.016,-.004,Y)+3.6*sm(.012,-.024,Z)+1.6*sm(-.018,-.03,Y); fur=np.where(hd,np.minimum(fur,face),fur); fur*=1-.93*sm(1.35,1.0,nose)*hd; fur*=1-.75*sm(1.35,1.0,eyeD)*hd; fur*=1-.55*sm(1.1,.8,muz)*hd; fur*=1-.72*earM; fur=np.where(hd&(Y>.045),np.minimum(fur,2.4),fur); fur=np.where(pads,.2,fur)
    fur=np.asarray(A@fur)/deg[:,0]*.6+fur*.4
    lie=np.tile(V(0,-.30,1.0),(len(P),1)); lie[legs]=V(0,-1,.25); lie[tl]=0
    for i in range(7):
        a,b=TL[i],TL[i+1]; t=((P-a)@(b-a))/((b-a)@(b-a)); m_=tl&(t>=-.1)&(t<=1.1); lie[m_]=(b-a)/np.linalg.norm(b-a)
    lie[tl&(np.linalg.norm(lie,axis=1)==0)]=V(0,.3,.9); fl=(P-H)/HK+H-h(0,-.004,.060); fl/=np.maximum(np.linalg.norm(fl,axis=1,keepdims=True),1e-6); lie[hd]=fl[hd]
    lie-=N*np.sum(lie*N,1,keepdims=True); lie/=np.maximum(np.linalg.norm(lie,axis=1,keepdims=True),1e-6)
    for _ in range(4): lie=np.asarray(A@lie)/deg*.7+lie*.3; lie-=N*np.sum(lie*N,1,keepdims=True); lie/=np.maximum(np.linalg.norm(lie,axis=1,keepdims=True),1e-6)
    # vertex order for the graphics card, then pack
    q16=np.round((P-lo)/(hi-lo)*65535).clip(0,65535).astype(np.uint16); i8=lambda a: np.round(np.clip(a,-1,1)*127).astype(np.int8); u8=lambda a: np.round(np.clip(a,0,1)*255).astype(np.uint8)
    wq=np.round(ww*255).astype(int); wq[:,0]+=255-wq.sum(1)
    arrs=[('position',q16,3),('normal',np.c_[i8(N),np.zeros(len(P),np.int8)],4),('color',np.c_[u8(np.sqrt(C)),u8(fur/20)],4),('skinIndex',ix.astype(np.uint8),4),('skinWeight',wq.astype(np.uint8),4),('lie',np.c_[i8(lie),np.zeros(len(P),np.int8)],4),('index',T.astype(np.uint16).ravel(),1)]
    B=bytearray(); meta=[]
    for nme,a,s_ in arrs:
        while len(B)%4: B.append(0)
        meta.append([nme,str(a.dtype),s_,len(B),a.size]); B+=np.ascontiguousarray(a).tobytes()
    hj=json.dumps(dict(lo=lo.tolist(),size=(hi-lo).tolist(),bones=[[n_,-1 if p is None else ID[p],*np.round(c,5).tolist()] for n_,p,c in BONES],head=H.tolist(),arrays=meta)).encode(); hj+=b' '*((4-len(hj)%4)%4); os.makedirs('out/assets',exist_ok=True); open('out/assets/cat.bin','wb').write(struct.pack('<I',len(hj))+hj+bytes(B)); print('cat.bin',(len(B)+len(hj))//1024,'KB'); np.savez('out/cat_dbg.npz',P=P,N=N,T=T,C=C,fur=fur)
