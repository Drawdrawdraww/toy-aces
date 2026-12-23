"""The plastic army man, his eight guns and the hands you see in first person.
Everything is sculpted as smooth solids (signed distances), so edges are as soft as they are on a moulded toy.
Sizes are those of a real soldier, in metres, facing -z; the game shrinks them to 6 cm. Writes out/assets/army.bin."""
import numpy as np, json, struct, os, sys, math
from multiprocessing import Pool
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
BN=list(J)
def crease(P,c,r,f,a,ph=0): # cloth folds that gather round a joint
    q=P-V(*c); w=np.exp(-(q**2).sum(-1)/(r*r)); t=q[...,1]*f*.72+q[...,0]*f*.40+np.sin(q[...,2]*f*.55+ph)*1.4+ph; return a*1.75*w*(np.sin(t)*.65+np.sin(t*1.7+q[...,0]*f*.9+ph*3)*.35-.2)
def parts(P):
    G=parts_(P)
    for k,c,f in(('head',V(0,1.545,.005),1.13),('haL',J['haL'],1.16),('haR',J['haR'],1.16),('ftL',V(-.12,.02,0),1.10),('ftR',V(.12,.02,0),1.10)): G[k]=parts_((P-c)/f+c,k)[k]*f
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
    G['head']=U(h,hel,chin,k=.006)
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
def body(P):
    G=parts(P); d=G['pelvis']
    for a,k in(('spine',.03),('chest',.03),('head',.008),('thL',.028),('thR',.028),('shL',.018),('shR',.018),('ftL',.008),('ftR',.008),('uaL',.030),('uaR',.030),('faL',.018),('faR',.018),('haL',.008),('haR',.008)): d=su(d,G[a],k)
    return d
# ---------- guns: the right hand holds the grip at the origin, the barrel runs along -z at height B ----------
B=.056
def grip(P,ang=.20,L=.115,w=.0155,dz=.021): return U(box(P,(0,-L/2+.018,.002+L/2*math.tan(ang)),(w,L/2+.020,dz),.010,ax=ang),k=.004)
def guard(P,z0=-.020,z1=-.070,y=.012): q=P-V(0,y,(z0+z1)/2); d=np.abs(np.hypot(q[...,2]/abs(z1-z0)*2,q[...,1]/.026)-1)*.024; return np.maximum(np.hypot(d,np.maximum(np.abs(q[...,0])-.004,0))-.0036,q[...,1]-.012)
def trig(P,z=-.040): return cone(P,(0,.030,z+.004),(0,.004,z-.004),.0040,.0036)
def bore(d,P,z,r,y=B,x=0): return ss(d,tube(P,(x,y,z-.02),(x,y,z+.05),r,.001),.003)
def ribs(P,z0,z1,n,y,R,r): return U(*[ring(P,(0,y,z0+(z1-z0)*i/(n-1)),(0,0,1),R,r) for i in range(n)],k=.002)
def stock(P,z0,z1,y0=B-.012,drop=.045,w=.017,h0=.022,h1=.058): # shoulder stock
    q=P-V(0,0,z0); t=np.clip(q[...,2]/(z1-z0),0,1); yc=y0-drop*t; hh=h0+(h1-h0)*t**1.3; d=np.stack([np.abs(q[...,0])-(w+.004*t)+.010,np.abs(q[...,1]-yc)-hh+.010,np.abs(q[...,2]-(z1-z0)/2)-(z1-z0)/2+.010],-1); return np.linalg.norm(np.maximum(d,0),axis=-1)+np.minimum(d.max(-1),0)-.010
def pistol(P):
    d=U(box(P,(0,B+.004,-.052),(.0145,.0185,.112),.0045),box(P,(0,.030,-.050),(.0125,.014,.092),.004),k=.003); d=su(d,grip(P,.22,.122,.0150,.0225),.008); d=U(d,guard(P),trig(P),k=.003); d=su(d,tube(P,(0,B+.002,-.150),(0,B+.002,-.172),.0098),.002); d=bore(d,P,-.176,.0062,B+.002)
    for i in range(6): d=ss(d,box(P,(.0165,B+.006,.028+i*.0062),(.0030,.013,.0013),.0006),.001); d=ss(d,box(P,(-.0165,B+.006,.028+i*.0062),(.0030,.013,.0013),.0006),.001)
    d=ss(d,box(P,(.013,B+.010,-.030),(.006,.008,.026),.002),.002); d=U(d,box(P,(0,B+.025,-.152),(.0022,.005,.007),.0015),box(P,(-.007,B+.025,.050),(.0035,.0055,.006),.0015),box(P,(.007,B+.025,.050),(.0035,.0055,.006),.0015),cone(P,(0,B-.006,.062),(0,B+.012,.076),.0058,.0050),cone(P,(0,.028,.048),(0,.018,.074),.008,.006),box(P,(0,-.118,.032),(.0165,.006,.026),.003,ax=.22),k=.003)
    for i in range(5): d=ss(d,box(P,(.0165,-.030-i*.013,.012+i*.0029),(.0025,.0022,.014),.001),.0015); d=ss(d,box(P,(-.0165,-.030-i*.013,.012+i*.0029),(.0025,.0022,.014),.001),.0015)
    return d
def smg(P):
    d=U(tube(P,(0,B,.150),(0,B,-.180),.0235,.004),box(P,(0,.030,-.010),(.0135,.018,.085),.005),k=.008); d=su(d,grip(P,.16,.112),.006); d=U(d,guard(P),trig(P),k=.003); sh=tube(P,(0,B,-.17),(0,B,-.345),.0195,.003)
    for i in range(6):
        for a in range(6): t=a*math.pi/3+(i%2)*math.pi/6; sh=ss(sh,ell(P,(math.cos(t)*.0205,B+math.sin(t)*.0205,-.198-i*.0245),(.0075,.0075,.0085)),.002)
    d=su(d,sh,.004); d=su(d,tube(P,(0,B,-.33),(0,B,-.385),.0105),.003); d=bore(d,P,-.388,.0062); d=U(d,box(P,(0,-.030,-.112),(.0125,.088,.0175),.004,ax=-.06),box(P,(0,.030,-.112),(.0165,.016,.0235),.005),k=.003)
    for i in range(5): d=ss(d,box(P,(.0135,-.012-i*.019,-.112),(.0020,.0025,.0125),.001),.0015); d=ss(d,box(P,(-.0135,-.012-i*.019,-.112),(.0020,.0025,.0125),.001),.0015)
    d=U(d,cone(P,(.018,B+.004,-.055),(.050,B+.004,-.055),.0052,.0062),box(P,(0,B+.026,.110),(.0085,.009,.006),.002),box(P,(0,B+.027,-.336),(.0022,.011,.005),.0015),cone(P,(.010,B-.004,.150),(.010,B-.026,.330),.0058),cone(P,(-.010,B-.004,.150),(-.010,B-.026,.330),.0058),cone(P,(0,B-.002,.335),(0,B-.110,.345),.0085),k=.004); return d
def shotgun(P):
    d=U(box(P,(0,B-.006,-.055),(.0170,.030,.110),.009),tube(P,(0,B+.010,-.15),(0,B+.010,-.640),.0135),tube(P,(0,B-.020,-.15),(0,B-.020,-.560),.0125),k=.004); d=bore(d,P,-.644,.0095,B+.010); d=su(d,stock(P,.045,.360,B-.018,.055,.0165,.021,.056),.010); d=U(d,guard(P,-.012,-.066),trig(P,-.036),k=.003)
    d=su(d,cone(P,(0,B-.022,.05),(0,.012,.030),.017,.0155),.012); d=su(d,cone(P,(0,.012,.030),(0,-.050,.060),.0165,.0170),.014); f=U(tube(P,(0,B-.018,-.300),(0,B-.018,-.455),.0245,.006),k=.003)
    for i in range(9): f=ss(f,ring(P,(0,B-.018,-.316-i*.0155),(0,0,1),.0262,.0030),.0015)
    d=U(d,f,box(P,(0,B-.004,-.552),(.009,.024,.008),.003),ell(P,(0,B+.0265,-.632),(.0036,.0040,.0036)),box(P,(0,-.020+B-.018,.362),(.0215,.060,.008),.004),k=.003); d=ss(d,box(P,(.018,B+.006,-.075),(.004,.010,.034),.003),.002); return d
def rifle(P):
    d=U(box(P,(0,B-.002,-.040),(.0160,.027,.128),.006),box(P,(0,B+.006,-.330),(.0205,.0245,.155),.010),k=.006)
    for i in range(6):
        for s in(-1,1): d=ss(d,box(P,(s*.0215,B+.008,-.215-i*.045),(.0040,.0095,.0140),.003),.002)
    d=U(d,tube(P,(0,B+.006,-.48),(0,B+.006,-.640),.0098),tube(P,(0,B+.006,-.622),(0,B+.006,-.690),.0135),k=.003); d=bore(d,P,-.694,.0065,B+.006)
    for i in range(3): d=ss(d,box(P,(0,B+.006,-.644-i*.014),(.020,.0035,.0030),.001),.001)
    d=su(d,grip(P,.30,.112),.006); d=U(d,guard(P),trig(P),k=.003); m=None
    for i in range(7): t=i/6; q=box(P,(0,B-.040-.128*t,-.104-.040*t*t),(.0118,.017,.0265),.004,ax=-.50*t); m=q if m is None else su(m,q,.004)
    d=U(d,m,k=.003); d=su(d,stock(P,.075,.320,B-.004,.030,.0150,.020,.048),.006); d=U(d,box(P,(0,B+.034,-.470),(.0030,.026,.010),.002),box(P,(0,B+.034,.040),(.0110,.013,.020),.003),box(P,(0,B+.0395,-.090),(.0070,.0060,.110),.002),cone(P,(.014,B+.012,.020),(.040,B+.012,.024),.0050,.0058),box(P,(0,B-.030,.326),(.0205,.052,.008),.004),k=.003); d=ss(d,box(P,(0,B+.050,.040),(.0032,.010,.030),.001),.001); return d
def sniper(P):
    d=U(tube(P,(0,B,.090),(0,B,-.190),.0190,.004),cone(P,(0,B,-.18),(0,B,-.82),.0140,.0105),tube(P,(0,B,-.800),(0,B,-.880),.0155),k=.004); d=bore(d,P,-.884,.0068)
    for i in range(3): d=ss(d,box(P,(0,B,-.822-i*.018),(.022,.0040,.0042),.001),.001)
    w=U(box(P,(0,B-.024,-.230),(.0205,.021,.230),.012),k=.004); w=su(w,box(P,(0,B-.022,.010),(.0195,.022,.100),.012),.010); d=su(d,w,.004); d=su(d,stock(P,.080,.375,B-.018,.040,.0175,.022,.058),.010); d=su(d,box(P,(0,B-.010,.255),(.0155,.026,.070),.010),.010); d=su(d,cone(P,(0,B-.030,.045),(0,-.055,.062),.0185,.0180),.016); d=U(d,guard(P,-.006,-.062),trig(P,-.030),box(P,(0,B-.062,-.110),(.0125,.026,.030),.004),k=.004)
    y=B+.056; sc=U(tube(P,(0,y,.120),(0,y,-.170),.0140,.002),tube(P,(0,y,.170),(0,y,.108),.0215,.004),tube(P,(0,y,-.150),(0,y,-.245),.0265,.005),k=.012); sc=ss(sc,tube(P,(0,y,.150),(0,y,.190),.0175,.001),.002); sc=ss(sc,tube(P,(0,y,-.262),(0,y,-.222),.0222,.001),.002); sc=U(sc,tube(P,(0,y,-.010),(0,y+.030,-.010),.0105),tube(P,(0,y,-.010),(.028,y,-.010),.0100),*[box(P,(0,y-.012,z),(.0110,.026,.012),.004) for z in(-.105,.062)],k=.004)
    d=U(d,sc,cone(P,(.012,B+.004,.066),(.048,B-.012,.072),.0060,.0055),ell(P,(.056,B-.016,.074),(.0110,.0110,.0110)),box(P,(0,B-.040,.381),(.0215,.060,.009),.005),k=.004); return d
def mg(P):
    d=U(box(P,(0,B-.004,-.060),(.0235,.036,.170),.007),box(P,(0,B+.034,-.080),(.0260,.007,.120),.004),k=.005); j=tube(P,(0,B,-.22),(0,B,-.560),.0265,.005)
    for i in range(8):
        for a in range(6): t=a*math.pi/3+(i%2)*math.pi/6; j=ss(j,ell(P,(math.cos(t)*.0285,B+math.sin(t)*.0285,-.255-i*.0365),(.0095,.0095,.0125)),.002)
    d=U(d,j,tube(P,(0,B,-.55),(0,B,-.700),.0110),cone(P,(0,B,-.672),(0,B,-.728),.0125,.0205),k=.005); d=bore(d,P,-.750,.0085); d=su(d,grip(P,.18,.112,.0160),.008); d=U(d,guard(P),trig(P),k=.003)
    dr=U(tube(P,(-.050,B-.090,-.120),(.050,B-.090,-.120),.0800,.010),box(P,(0,B-.040,-.120),(.0180,.030,.034),.004),k=.006)
    for r in(.030,.056): dr=ss(dr,np.maximum(ring(P,(-.052,B-.090,-.120),(1,0,0),r,.0040),-1),.002); dr=ss(dr,ring(P,(.052,B-.090,-.120),(1,0,0),r,.0040),.002)
    d=U(d,dr,k=.004); d=su(d,stock(P,.095,.330,B-.004,.030,.0170,.026,.056),.010); d=U(d,cone(P,(0,B+.036,-.200),(0,B+.088,-.190),.0065),cone(P,(0,B+.036,-.110),(0,B+.088,-.118),.0065),cone(P,(0,B+.090,-.205),(0,B+.090,-.105),.0110),box(P,(0,B+.045,-.545),(.0030,.026,.008),.002),box(P,(0,B+.048,.055),(.0100,.013,.010),.003),*[cone(P,(s*.012,B-.030,-.520),(s*.022,B-.052,-.300),.0068,.0060) for s in(-1,1)],*[ell(P,(s*.022,B-.053,-.296),(.010,.007,.014)) for s in(-1,1)],k=.004); return d
def launcher(P):
    d=U(tube(P,(0,B,-.16),(0,B,-.440),.0370,.005),tube(P,(0,B,-.405),(0,B,-.450),.0420,.005),box(P,(0,B-.004,.060),(.0200,.040,.060),.008),k=.004); d=bore(d,P,-.456,.0295); d=ss(d,tube(P,(0,B,-.47),(0,B,-.36),.0290,.001),.002); cy=tube(P,(0,B-.006,.008),(0,B-.006,-.148),.0590,.007)
    for a in range(6): t=a*math.pi/3; cy=su(cy,tube(P,(math.cos(t)*.043,B-.006+math.sin(t)*.043,.004),(math.cos(t)*.043,B-.006+math.sin(t)*.043,-.144),.0285,.006),.003); cy=ss(cy,tube(P,(math.cos(t)*.043,B-.006+math.sin(t)*.043,-.140),(math.cos(t)*.043,B-.006+math.sin(t)*.043,-.170),.0185,.001),.002)
    d=U(d,cy,box(P,(0,B+.060,-.100),(.0085,.0085,.190),.004),box(P,(0,B-.070,-.075),(.0095,.0080,.110),.004),k=.004); d=su(d,cone(P,(0,B-.03,.080),(0,-.004,.028),.020,.018),.01); d=su(d,grip(P,.16,.115,.0165),.010); d=U(d,guard(P,-.018,-.068,.004),trig(P),k=.003)
    d=su(d,cone(P,(0,B-.034,-.300),(0,B-.135,-.292),.0160,.0175),.010)
    for i in range(4): d=ss(d,ring(P,(0,B-.070-i*.017,-.297),(0,1,0),.0185,.0028),.0015)
    d=su(d,stock(P,.110,.330,B-.006,.028,.0160,.022,.050),.008); d=U(d,box(P,(0,B+.080,-.270),(.0030,.018,.006),.002),box(P,(0,B+.076,.050),(.0090,.012,.006),.002),k=.003); return d
def bazooka(P):
    y=B+.030; d=U(tube(P,(0,y,.420),(0,y,-.560),.0430,.004),cone(P,(0,y,.395),(0,y,.470),.0440,.0660),k=.006); d=np.maximum(d,P[...,2]-.468); f=cone(P,(0,y,-.500),(0,y,-.575),.0430,.0780); f=np.maximum(f,-.572-P[...,2]); d=su(d,f,.006); d=ss(d,tube(P,(0,y,-.62),(0,y,-.30),.0355,.001),.003); d=ss(d,cone(P,(0,y,.44),(0,y,.52),.036,.062),.003)
    for z in(-.36,-.14,.10,.30): d=su(d,ring(P,(0,y,z),(0,0,1),.0430,.0062),.003)
    d=su(d,U(grip(P,.14,.118,.0155),box(P,(0,.020,-.020),(.0120,.020,.050),.005),k=.006),.006); d=U(d,guard(P),trig(P),cone(P,(0,.045,-.250),(0,-.062,-.242),.0145,.0155),k=.004); d=su(d,box(P,(0,y-.060,.215),(.0190,.026,.075),.012),.010); d=U(d,box(P,(-.052,y+.030,-.180),(.0045,.036,.0055),.002),ring(P,(-.052,y+.080,-.180),(0,0,1),.0170,.0035),box(P,(-.050,y+.050,.020),(.0045,.028,.0050),.002),k=.004); return d
def shell(P): # the rocket that sits in the bazooka
    d=U(cone(P,(0,0,-.030),(0,0,-.115),.0310,.0060),tube(P,(0,0,.0),(0,0,-.045),.0310,.004),cone(P,(0,0,0),(0,0,.080),.0290,.0150),tube(P,(0,0,.05),(0,0,.200),.0145),k=.006)
    for a in range(4): t=a*math.pi/2+math.pi/4; d=su(d,box(rz(P,t),(.022,0,.170),(.016,.0022,.030),.0015),.002)
    return d
def nade(P):
    d=U(tube(P,(0,0,.030),(0,0,-.020),.0260,.004),ell(P,(0,0,-.022),(.0260,.0260,.030)),ring(P,(0,0,.012),(0,0,1),.0262,.0030),k=.004); return d
def handR(P): # right hand round a grip; forearm goes back, down and to the right
    d=ell(P,(.020,-.036,.040),(.025,.046,.030)); W=V(.030,-.050,.084)
    for i in range(3):
        y=-.024-.0235*i; r=.0128-.0006*i; c=lambda a,R=.0350: (math.cos(a)*R*.92,y-.006*math.sin(a),.012+i*.004-math.sin(a)*R*1.12); A=[c(a) for a in(-.35,.55,1.45,2.45,3.10)]
        for p,q in zip(A,A[1:]): d=su(d,cone(P,p,q,r,r*.97),.0055)
    d=su(d,U(cone(P,(.028,.004,.026),(.0275,.018,-.016),.0130,.0122),cone(P,(.0275,.018,-.016),(.0150,.0135,-.046),.0122,.0105),k=.003),.007); d=su(d,U(cone(P,(.010,-.010,.056),(-.018,.008,.034),.0155,.0138),cone(P,(-.018,.008,.034),(-.0265,.017,-.004),.0135,.0112),k=.004),.010)
    d=su(d,cone(P,(.022,-.040,.052),W,.0270,.0275),.02); d=su(d,ell(P,(.040,-.022,.028),(.010,.016,.018)),.012); return U(d,arm(P,W,V(.105,-.205,.470)),k=.006)
def arm(P,W,E):
    n=nrm(E-W); L=np.linalg.norm(E-W); q=P-W; t=q@n; a=np.arctan2(q@nrm(np.cross(n,V(0,1,0))),q[...,1]); f=.0036*np.sin(t*86+np.sin(a*2+t*30)*1.5)*np.clip((t-.03)/.05,0,1); cuff=U(ring(P,W+n*.020,n,.0355,.0105),ring(P,W+n*.038,n,.0375,.0085),k=.008); return U(cuff,cone(P,W+n*.022,E,.0420,.0640)-f,k=.008)
def handL(P): # left hand under the barrel: palm up, forearm goes back, down and to the left
    d=ell(P,(-.012,-.036,.004),(.034,.022,.046)); W=V(-.038,-.070,.066)
    for i in range(4):
        z=-.036+.0235*i; r=.0128-.0005*abs(i-1); A=[(-.004,-.038,z),(.024,-.033,z),(.0385,-.010,z-.003),(.0330,.014,z-.004)]
        for p,q in zip(A,A[1:]): d=su(d,cone(P,p,q,r,r*.96),.0055)
    d=su(d,U(cone(P,(-.030,-.032,.018),(-.0420,-.010,-.012),.0155,.0135),cone(P,(-.0420,-.010,-.012),(-.0345,.0130,-.036),.0132,.0112),k=.004),.010); d=su(d,cone(P,(-.016,-.040,.030),W,.0270,.0275),.022); return U(d,arm(P,W,V(-.215,-.265,.440)),k=.006)
SH_={'soldier':(body,(-.74,-.004,-.26),(.74,1.95,.32),.0070,9500,1700),'pistol':(pistol,(-.03,-.15,-.20),(.03,.11,.10),.0018,4200,500),'smg':(smg,(-.06,-.15,-.41),(.07,.11,.38),.0024,7500,700),'shotgun':(shotgun,(-.05,-.09,-.67),(.05,.11,.39),.0026,6000,600),'rifle':(rifle,(-.05,-.15,-.72),(.06,.13,.35),.0026,7500,700),'sniper':(sniper,(-.05,-.10,-.91),(.08,.16,.41),.0028,8000,700),'mg':(mg,(-.07,-.13,-.78),(.07,.17,.35),.0028,10000,900),'launcher':(launcher,(-.09,-.13,-.48),(.09,.17,.35),.0027,9000,800),'bazooka':(bazooka,(-.10,-.13,-.60),(.10,.21,.49),.0030,7500,800),'shell':(shell,(-.05,-.05,-.13),(.05,.05,.22),.0018,1500,0),'nade':(nade,(-.035,-.035,-.06),(.035,.035,.04),.0014,900,0),'handR':(handR,(-.05,-.30,-.09),(.19,.07,.56),.0024,7000,0),'handL':(handL,(-.31,-.36,-.08),(.07,.05,.53),.0024,7000,0)}
def slab(a): n,i,x,ys,zs=a; P=np.stack(np.meshgrid([x],ys,zs,indexing='ij'),-1); return SH_[n][0](P)[0].astype(np.float32)
def grad(f,P,e): G=np.stack([f(P+np.eye(3)[i]*e)-f(P-np.eye(3)[i]*e) for i in range(3)],1); return G/np.maximum(np.linalg.norm(G,axis=1,keepdims=True),1e-9)
def decimate(P,T,n):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); me=bpy.data.meshes.new('c'); me.from_pydata(P.tolist(),[],T.tolist()); o=bpy.data.objects.new('c',me); bpy.context.scene.collection.objects.link(o); m=o.modifiers.new('d','DECIMATE'); m.ratio=min(1,n/len(T)); ev=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); q=ev.to_mesh(); q.calc_loop_triangles(); return np.array([v.co for v in q.vertices]),np.array([t.vertices for t in q.loop_triangles])
def ao(f,P,N,s): # how closed-in each point is: dark creases, open faces bright
    r=np.zeros(len(P)); w=0
    for i,h in enumerate((.5,1,2,4,7)): h*=s; k=.72**i; r+=k*np.clip((h-f(P+N*h))/h,0,1); w+=k
    return np.clip(1-1.25*r/w,.12,1)
def build(n):
    f,lo,hi,st,big,small=SH_[n]; lo,hi=V(*lo),V(*hi); N=np.ceil((hi-lo)/st).astype(int)+1; ax=[lo[i]+np.arange(N[i])*st for i in range(3)]
    with Pool(2) as p: F=np.stack(p.map(slab,[(n,i,ax[0][i],ax[1],ax[2]) for i in range(N[0])],chunksize=4))
    P,T,_,_=marching_cubes(F,0,spacing=(st,)*3); P=P+lo; T=T[:,::-1]; out=[]
    for k,c in((n,big),(n+'_far',small)):
        if not c: continue
        p,t=decimate(P,T,c); p=p-grad(f,p,st*.5)*np.clip(f(p),-st*2,st*2)[:,None]; g=grad(f,p,st*.6); fn=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]); 
        if (fn*g[t].mean(1)).sum()<0: t=t[:,::-1]
        out.append((k,p,g,ao(f,p,g,.012 if n=='soldier' else .006),t))
    print(n,F.shape,len(T),[len(o[4]) for o in out],flush=True); return out
if __name__=='__main__':
    only=sys.argv[1].split(',') if len(sys.argv)>1 else list(SH_); os.makedirs('out/army',exist_ok=True)
    for n in only: np.save(f'out/army/{n}.npy',np.array(build(n),dtype=object),allow_pickle=True)
    BB=bytearray(); M=[]
    def add(a):
        while len(BB)%4: BB.append(0)
        o=len(BB); BB.extend(np.ascontiguousarray(a).tobytes()); return [str(a.dtype),o,a.size]
    for n in SH_:
        for k,p,g,o,t in np.load(f'out/army/{n}.npy',allow_pickle=True):
            lo,hi=p.min(0),p.max(0); e=dict(name=k,lo=lo.round(5).tolist(),size=(hi-lo).round(5).tolist(),p=add(np.round((p-lo)/(hi-lo)*65535).astype(np.uint16)),n=add(np.c_[np.round(g*127),np.round(o*127)].astype(np.int8)),i=add(t.astype(np.uint16).ravel()))
            if n=='soldier':
                G=parts(p); D=np.stack([G[b] for b in BN],1); D=D-D.min(1,keepdims=True); kk=np.array([.030 if b in('pelvis','spine','chest') else .022 if b[:2] in('th','ua') else .016 for b in BN]); w=np.exp(-D/kk); w[D>.09]=0; ix=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,ix,1); ww/=ww.sum(1,keepdims=True); wq=np.round(ww*255).astype(int); wq[:,0]+=255-wq.sum(1); e['si']=add(ix.astype(np.uint8)); e['sw']=add(wq.astype(np.uint8))
            M.append(e)
    hj=json.dumps(dict(bones=[[b,-1 if PAR[b] is None else BN.index(PAR[b]),*J[b].round(4).tolist()] for b in BN],meshes=M)).encode(); hj+=b' '*((4-len(hj)%4)%4); open('out/assets/army.bin','wb').write(struct.pack('<I',len(hj))+hj+bytes(BB)); print('army.bin',os.path.getsize('out/assets/army.bin'))
