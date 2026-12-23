"""The house: every room, piece of furniture, light, breakable prop, zone, door and bot waypoint. Units are real metres."""
import math, random, json, numpy as np
from geo import Kit, V
pi=math.pi; R=random.Random(4)
MATS={
 'oak':dict(c='oak_c',n='oak_n',ns=.35,rt='oak_r',tile=(2.4,2.4),floor=1),
 'darkfloor':dict(c='dark_c',n='oak_n',ns=.35,rt='oak_r',tile=(2.2,2.2),floor=1),
 'pine':dict(c='pine_c',n='pine_n',ns=.4,rt='pine_r',tile=(2.6,1.3),floor=1),
 'check':dict(c='check_c',n='check_n',ns=.5,rt='check_r',tile=(2.4,2.4),floor=1,surf='stone'),
 'wall_cream':dict(tint='#e9dfcd',n='plaster_n',ns=.55,r=.88,tile=(1.6,1.6),surf='plaster'),
 'wall_green':dict(tint='#4b6455',n='plaster_n',ns=.55,r=.8,tile=(1.6,1.6),surf='plaster'),
 'wall_hall':dict(tint='#e4d6bd',n='plaster_n',ns=.55,r=.86,tile=(1.6,1.6),surf='plaster'),
 'wall_white':dict(tint='#efebe2',n='plaster_n',ns=.55,r=.88,tile=(1.6,1.6),surf='plaster'),
 'paper':dict(c='paper_c',n='plaster_n',ns=.3,r=.72,tile=(.62,.93),surf='plaster'),
 'paperkids':dict(c='paperkids_c',n='plaster_n',ns=.4,r=.85,tile=(1.5,1.5),surf='plaster'),
 'ceiling':dict(tint='#f3efe6',n='plaster_n',ns=.4,r=.93,tile=(1.6,1.6),surf='plaster'),
 'trim':dict(tint='#f1ede3',r=.60),'sage':dict(tint='#7d8d78',r=.55),'navy':dict(tint='#2c3a48',r=.42),
 'cabinet':dict(tint='#4f5f45',r=.42),'beam':dict(c='beam_c',n='beam_n',ns=.8,r=.7,tile=(2.4,1.2)),
 'walnut':dict(c='walnut_c',n='oak_n',ns=.25,rt='oak_r',rk=.85,tile=(1.5,1.5)),'darkwood':dict(c='dark_c',n='oak_n',ns=.25,rt='oak_r',rk=.8,tile=(1.5,1.5)),
 'oakwood':dict(c='oak_c',n='oak_n',ns=.25,rt='oak_r',rk=1.0,tile=(1.5,1.5)),
 'marble':dict(c='marble_c',r=.16,tile=(1.7,1.7),surf='stone'),'marbleb':dict(c='marbleb_c',r=.14,tile=(1.4,1.4),surf='stone'),
 'brick':dict(fixed=1,c='brick_c',n='brick_n',ns=1.0,r=.9,tile=(1.7,1.7),surf='stone'),'tile':dict(fixed=1,c='tile_c',n='tile_n',ns=.7,rt='tile_r',rk=.7,tile=(1.0,1.0),surf='stone'),
 'soot':dict(tint='#15110e',r=.95,surf='stone'),'stone':dict(tint='#b9ad9a',n='plaster_n',ns=1.0,r=.85,tile=(1.2,1.2),surf='stone'),
 'brass':dict(tint='#d0a354',m=1,rt='smudge_r',rk=.55,tile=(.6,.6),surf='metal'),'steel':dict(tint='#c6c5c1',m=1,rt='smudge_r',rk=.85,tile=(.6,.6),surf='metal'),
 'copper':dict(tint='#c9764c',m=1,rt='smudge_r',rk=.5,tile=(.6,.6),surf='metal'),'iron':dict(tint='#22201f',m=.6,r=.5,surf='metal'),'gloss':dict(tint='#0c0c0d',r=.08,surf='glass'),
 'glass':dict(glass=1,tint='#ffffff',r=.03,surf='glass'),
 'linen':dict(c='weave_c',tint='#e6dac3',n='weave_n',ns=.6,r=1,tile=(.35,.35),surf='cloth'),'cloth_red':dict(c='weave_c',tint='#a33c2c',n='weave_n',ns=.6,r=1,tile=(.35,.35),surf='cloth'),
 'cloth_blue':dict(c='weave_c',tint='#3d607c',n='weave_n',ns=.6,r=1,tile=(.35,.35),surf='cloth'),'cloth_mustard':dict(c='weave_c',tint='#c4923c',n='weave_n',ns=.6,r=1,tile=(.35,.35),surf='cloth'),
 'curtain':dict(c='weave_c',tint='#e9dfcb',n='weave_n',ns=.4,r=1,tile=(.35,.35),surf='cloth',ghost=1),'shade':dict(c='weave_c',tint='#f0e2c4',r=1,tile=(.35,.35),emi=.9,emc='#ffc27a',surf='cloth'),
 'rug':dict(c='rug_c',n='pile_n',ns=.9,r=1,tile=(1,1),surf='cloth'),'rug2':dict(c='rug2_c',n='pile_n',ns=.9,r=1,tile=(1,1),surf='cloth'),'runner':dict(c='runner_c',n='pile_n',ns=.9,r=1,tile=(1,1),surf='cloth'),'rugkids':dict(c='rugkids_c',n='pile_n',ns=.9,r=1,tile=(1,1),surf='cloth'),
 'books':dict(c='books_c',r=.62,surf='paper'),'pages':dict(tint='#e6dcc6',r=.95,surf='paper'),'art':dict(c='art_c',r=.55,surf='paper'),'portrait':dict(c='portrait_c',full=1,r=.7,env=.35,surf='paper'),'gilt':dict(tint='#ffd98a',m=1,rt='smudge_r',rk=.8,tile=(.6,.6),env=1.5,surf='wood'),
 'terracotta':dict(tint='#b5663f',n='plaster_n',ns=.8,r=.82,tile=(.5,.5),surf='stone'),'soil':dict(tint='#2e2118',r=1,surf='cloth'),'ceramic':dict(tint='#eee8dc',r=.14,surf='stone'),
 'leaf':dict(c='leaf_c',r=.42,tile=(1,1),surf='leaf',double=1,ghost=1),'bark':dict(tint='#6b5138',n='plaster_n',ns=1.4,r=.95,tile=(.3,.3)),
 'red':dict(tint='#c8392c',r=.35),'blue':dict(tint='#2d6fb0',r=.35),'yellow':dict(tint='#e8b22e',r=.35),'green':dict(tint='#3d9158',r=.35),'cream':dict(tint='#efe6d2',r=.4),'card':dict(tint='#b98f5f',n='weave_n',ns=.15,r=.95,tile=(1.2,1.2),surf='paper'),
 'ember':dict(tint='#ff6a1c',emi=9,emc='#ff5a14',r=1,surf='stone'),'bulb':dict(tint='#fff0d2',emi=16,emc='#ffc98a',r=.4,surf='glass',ghost=1),
 'poolcloth':dict(c='weave_c',tint='#1f6a4a',n='weave_n',ns=.2,r=1,tile=(.2,.2),surf='cloth'),
 'patio':dict(tint='#b9ab93',n='plaster_n',ns=1,r=.92,tile=(1.2,1.2),surf='stone'),
}
ROOMS={ # x0,x1,z0,z1,height
 'great':(-8,8,-5.5,5.5,4.6),'hall':(-8,10.5,5.75,8.0,3.0),'east':(8.25,10.5,-5.5,5.75,3.0),
 'play':(-8,.25,8.25,13.75,3.4),'library':(.5,8,8.25,13.75,3.4),'sun':(10.75,17,-5.5,2.5,3.5)}
# doors: axis of the wall normal, wall planes, opening span, height, rooms on each side
DOORS=[('z',5.5,5.75,-5.9,-4.4,2.35,'great','hall'),('z',5.5,5.75,-.4,1.5,2.55,'great','hall'),('x',8,8.25,-4.5,-2.7,2.55,'great','east'),
 ('z',8,8.25,-6.8,-5.5,2.3,'hall','play'),('z',8,8.25,-2.4,-1.1,2.3,'hall','play'),('z',8,8.25,2.3,4.0,2.4,'hall','library'),('z',8,8.25,6.2,7.4,2.3,'hall','library'),
 ('x',.25,.5,10.1,11.8,2.35,'play','library'),('x',10.5,10.75,-4.3,-2.7,2.4,'east','sun'),('x',10.5,10.75,-.2,1.4,2.4,'east','sun')]
WIN=[('great','n',-6.2,-3.4,.8,3.15,4,3),('great','n',-1.4,1.4,.8,3.15,4,3),('great','n',3.4,6.2,.8,3.15,4,3),('east','n',8.7,10.05,.65,2.6,2,3),
 ('hall','w',6.15,7.6,.75,2.5,2,3),('play','w',9.4,12.4,.8,2.75,4,3),('play','s',-5.6,-2.6,.8,2.75,4,3),('library','s',2.6,5.9,.75,2.8,4,3)]
k=Kit(MATS); PROPS=[]; LAMPS=[]; IMP=[]
def prop(kind,x,y,z,ry=0,s=1): PROPS.append(dict(k=kind,p=[round(x,3),round(y,3),round(z,3)],r=round(ry,3),s=round(s,3)))
def lamp(x,y,z,w,c=(1,.72,.42),r=.05): LAMPS.append((x,y,z,w,c,r))
def imp(name,x,y,z,ry=0,s=1,ratio=1,only=None,remap=None): IMP.append(dict(room=k.room,name=name,x=x,y=y,z=z,ry=ry,s=s,ratio=ratio,only=only,remap=remap or {}))
def deg(a): return a*pi/180

# ================= shell =================
SKIRT=[(0,.14),(.012,.14),(.02,.125),(.02,.0)]; CROWN=[(0,-.15),(.018,-.145),(.03,-.11),(.075,-.05),(.105,-.03),(.11,0)]
def side(room,s):
    x0,x1,z0,z1,H=ROOMS[room]
    return {'n':((x0,0,z0),(1,0,0),x1-x0,lambda a,b:(a-x0,b-x0)),'s':((x1,0,z1),(-1,0,0),x1-x0,lambda a,b:(x1-b,x1-a)),
            'w':((x0,0,z1),(0,0,-1),z1-z0,lambda a,b:(z1-b,z1-a)),'e':((x1,0,z0),(0,0,1),z1-z0,lambda a,b:(a-z0,b-z0))}[s]
def holes(room,s):
    o=[]; x0,x1,z0,z1,H=ROOMS[room]
    for ax,p0,p1,a,b,h,ra,rb in DOORS:
        if ax=='z' and ((room==ra and s=='s') or (room==rb and s=='n')) or ax=='x' and ((room==ra and s=='e') or (room==rb and s=='w')): o.append((a,b,0,h,'d'))
    for r,ss,a,b,y0,y1,*_ in WIN:
        if r==room and ss==s: o.append((a,b,y0,y1,'w'))
    if room=='hall' and s=='n': o.append((8.25,10.5,0,3.0,'o'))
    return o
def wall(room,s,upper,lower=None,wh=0,skirt=True,crown=True):
    k.room=room; o,u,L,f=side(room,s); H=ROOMS[room][4]; u=V(*u); hs=[(*f(a,b),y0,y1,t) for a,b,y0,y1,t in holes(room,s)]; n=np.cross(u,V(0,1,0)); o=V(*o)
    if lower:
        k.panel(lower,o,u,(0,1,0),L,wh,[(a,b,y0,min(y1,wh+.01)) for a,b,y0,y1,t in hs]); k.panel(upper,o+V(0,wh,0),u,(0,1,0),L,H-wh,[(a,b,y0-wh,y1-wh) for a,b,y0,y1,t in hs])
    else: k.panel(upper,o,u,(0,1,0),L,H,hs)
    def runs(y): # stretches of wall not cut at height y
        c=[0]; [c.extend((a,b)) for a,b,y0,y1,t in sorted(hs) if y0<=y<=y1]; c.append(L); return [(c[i],c[i+1]) for i in range(0,len(c),2) if c[i+1]-c[i]>.02]
    if skirt:
        for a,b in runs(.05): 
            a+=.1*(a>0); b-=.1*(b<L); 
            if b-a>.05: k.molding('trim',SKIRT,o+u*a,o+u*b,n)
    if crown:
        for a,b in runs(H-.02): k.molding('trim',[(d,H+y) for d,y in CROWN],o+u*a,o+u*b,n,step=.8)
    if lower: # dado rail and raised panel frames
        for a,b in runs(wh): k.molding('trim' if lower!='sage' else 'sage',[(0,wh+.035),(.03,wh+.03),(.036,wh+.01),(.02,wh-.02),(0,wh-.03)],o+u*(a+.1*(a>0)),o+u*(b-.1*(b<L)),n)
        cuts=[]
        for a,b in runs(.4):
            lows=sorted((p_,q_,y0) for p_,q_,y0,y1,t in hs if t=='w' and y0<wh+.05 and a<=p_ and q_<=b); c=a
            for p_,q_,y0 in lows: cuts+=[(c,p_-.06,wh),(p_-.06,q_+.06,y0-.1)]; c=q_+.06
            cuts.append((c,b,wh))
        for a,b,top in cuts:
            a+=.12; b-=.12; m=max(1,round((b-a)/.85))
            if b-a<.3 or top<.5: continue
            w=(b-a)/m; wh_=wh; wh=top
            for i in range(m):
                p,q=a+i*w+.06,a+(i+1)*w-.06
                for (pa,pb,ya,yb) in [(p,q,.24,.265),(p,q,wh-.16,wh-.135),(p,p+.025,.265,wh-.16),(q-.025,q,.265,wh-.16)]:
                    c0=o+u*pa+V(0,ya,0); c1=o+u*pb+V(0,yb,0)+n*.014; k.solid=False
                    k.box(lower,*sorted((c0[0],c1[0])),ya,yb,*sorted((c0[2],c1[2])),b=.006,skip={'n':'-z','s':'+z','w':'-x','e':'+x'}[s],lit='v'); k.solid=True
            wh=wh_
def shell(room,floor,ceil='ceiling'):
    k.room=room; x0,x1,z0,z1,H=ROOMS[room]; k.panel(floor,(x0,0,z1),(1,0,0),(0,0,-1),x1-x0,z1-z0,uvrot=room in('east','great'))
    if ceil: k.panel(ceil,(x0,H,z0),(1,0,0),(0,0,1),x1-x0,z1-z0)
FL={'great':'oak','hall':'oak','east':'oak','play':'pine','library':'darkfloor','sun':'check'}
for r in ROOMS: shell(r,FL[r],None if r=='sun' else 'ceiling')
for s in 'nsw': wall('great',s,'wall_cream')
wall('great','e','wall_green')
for s in 'nsew': wall('hall',s,'wall_hall','sage',1.05)
for s in 'new': wall('east',s,'wall_hall','sage',1.05)
for s in 'nsew': wall('play',s,'paperkids','trim',.9); wall('library',s,'paper','navy',1.05)
wall('sun','w','wall_white',crown=False)
for d in DOORS:
    ax,p0,p1,a,b,h,ra,rb=d; k.room=rb; cs=.1; t=.024
    if ax=='z':
        k.panel(FL[ra] if ra!='hall' else 'oak',(a,0,p1),(1,0,0),(0,0,-1),b-a,p1-p0,uvrot=True)
        k.panel('trim',(a,0,p1),(0,0,-1),(0,1,0),p1-p0,h); k.panel('trim',(b,0,p0),(0,0,1),(0,1,0),p1-p0,h); k.panel('trim',(a,h,p0),(1,0,0),(0,0,1),b-a,p1-p0)
        for r,z,sg in ((ra,p0,-1),(rb,p1,1)):
            k.room=r; z2=z+sg*t; sk='+z' if sg<0 else '-z'
            k.box('trim',a-cs,a,0,h,z,z2,b=.007,skip=sk); k.box('trim',b,b+cs,0,h,z,z2,b=.007,skip=sk); k.box('trim',a-cs-.02,b+cs+.02,h,h+.13,z,z+sg*(t+.012),b=.007,skip=sk); k.box('trim',a-cs-.04,b+cs+.04,h+.13,h+.155,z,z+sg*(t+.035),b=.006,skip=sk)
    else:
        k.panel('oak',(p0,0,b),(1,0,0),(0,0,-1),p1-p0,b-a)
        k.panel('trim',(p0,0,a),(1,0,0),(0,1,0),p1-p0,h); k.panel('trim',(p1,0,b),(-1,0,0),(0,1,0),p1-p0,h); k.panel('trim',(p0,h,a),(1,0,0),(0,0,1),p1-p0,b-a)
        for r,x,sg in ((ra,p0,-1),(rb,p1,1)):
            k.room=r; x2=x+sg*t; sk='+x' if sg<0 else '-x'
            k.box('trim',x,x2,0,h,a-cs,a,b=.007,skip=sk); k.box('trim',x,x2,0,h,b,b+cs,b=.007,skip=sk); k.box('trim',x,x+sg*(t+.012),h,h+.13,a-cs-.02,b+cs+.02,b=.007,skip=sk); k.box('trim',x,x+sg*(t+.035),h+.13,h+.155,a-cs-.04,b+cs+.04,b=.006,skip=sk)
def curtain(x,y0,y1,z,w,ry,seed):
    k.at(x,0,z,ry); u=np.linspace(0,1,64); vv=np.linspace(0,1,9); P=np.zeros((9,64,3))
    for j,v in enumerate(vv):
        g=1+.10*math.sin(v*3); P[j,:,0]=(u-.5)*w*g; P[j,:,1]=y0+(y1-y0)*v; P[j,:,2]=np.sin(u*2*pi*w*8.5+seed+math.sin(v*2)*.5)*.036*(1.15-.35*v)+np.sin(u*17+seed*2)*.013+.02*math.sin(v*4+seed)
    k.grid('curtain',P,double=True); k.off()
for (r,s,a,b,y0,y1,nx,ny) in WIN:
    k.room=r; o,u,L,f=side(r,s); x0,x1,z0,z1,H=ROOMS[r]; ry={'n':0,'s':pi,'w':pi/2,'e':-pi/2}[s]; mid=(a+b)/2; w=b-a
    k.at(*( (mid,0,z0) if s=='n' else (mid,0,z1) if s=='s' else (x0,0,mid) if s=='w' else (x1,0,mid)),ry); D=.22
    k.panel('trim',(-w/2,y0,0),(0,0,-1),(0,1,0),D,y1-y0); k.panel('trim',(w/2,y0,-D),(0,0,1),(0,1,0),D,y1-y0); k.panel('trim',(-w/2,y1,-D),(1,0,0),(0,0,1),w,D); k.panel('trim',(-w/2,y0,0),(1,0,0),(0,0,-1),w,D)
    ft=.065; zf=-.15
    k.box('trim',-w/2,w/2,y0,y0+ft,zf,zf+.07); k.box('trim',-w/2,w/2,y1-ft,y1,zf,zf+.07); k.box('trim',-w/2,-w/2+ft,y0,y1,zf,zf+.07); k.box('trim',w/2-ft,w/2,y0,y1,zf,zf+.07)
    for i in range(1,nx): q=-w/2+w*i/nx; t=.028 if i==nx/2 else .014; k.box('trim',q-t,q+t,y0+ft,y1-ft,zf+.012,zf+.055,b=.008,lit='v')
    for j in range(1,ny): q=y0+(y1-y0)*(j/ny); k.box('trim',-w/2+ft,w/2-ft,q-.014,q+.014,zf+.016,zf+.05,b=.008,lit='v')
    k.panel('glass',(-w/2+ft,y0+ft,zf+.033),(1,0,0),(0,1,0),w-2*ft,y1-y0-2*ft,lit='v')
    k.box('trim',-w/2-.12,w/2+.12,y0-.035,y0,0,.14,b=.01); k.box('trim',-w/2-.08,w/2+.08,y0-.12,y0-.035,0,.02,skip='-z')
    for sg in(-1,1): k.box('trim',sg*w/2,sg*(w/2+.09),y0,y1+.09,0,.022,skip='-z')
    k.box('trim',-w/2-.1,w/2+.1,y1,y1+.1,0,.03,skip='-z')
    if r in('great','library','play'):
        ct=y1+.3; k.cyl('brass',ct,.13,-w/2-.62,w/2+.62,.013,axis='x',seg=10)
        for sg in(-1,1): k.ball('brass',sg*(w/2+.64),ct,.13,.028,12); k.box('brass',sg*(w/2+.5)-.008,sg*(w/2+.5)+.008,ct-.02,ct+.02,0,.13,b=.003,lit='v')
    k.off()
    if r in('great','library','play'):
        for sg in(-1,1):
            q=mid+sg*(w/2+.3); cx,cz={'n':(q,z0+.13),'s':(q,z1-.13),'w':(x0+.13,q),'e':(x1-.13,q)}[s]; curtain(cx,.03,y1+.29,cz,.62 if r=='great' else .5,ry,q*3)

# ================= reusable furniture =================
def bookcase(x,z,ry,w,h,n,mat='walnut',fill=.86,d=.32,seed=1,props=(),y0=0,arch=False):
    q=random.Random(seed); k.at(x,0,z,ry); t=.03
    k.box(mat,-w/2,-w/2+t,y0,h,0,d); k.box(mat,w/2-t,w/2,y0,h,0,d); k.box(mat,-w/2-.02,w/2+.02,h,h+.035,0,d+.02); k.box(mat,-w/2+t,w/2-t,y0+.0,y0+.09,0,d-.015); k.panel(mat,(-w/2+t,y0+.09,.006),(1,0,0),(0,1,0),w-2*t,h-.09-y0)
    k.molding(mat,[(0,h+.035),(.05,h+.09),(.055,h+.1),(0,h+.1)],(-w/2-.02,0,d+.02),(w/2+.02,0,d+.02),(0,0,1))
    sh=(h-y0-.09)/n; bays=max(1,round(w/1.0)); bw=(w-2*t)/bays
    for b in range(1,bays): k.box(mat,-w/2+t+b*bw-.012,-w/2+t+b*bw+.012,y0+.09,h,0,d-.012)
    for i in range(n):
        y=y0+.09+i*sh
        if i: k.box(mat,-w/2+t,w/2-t,y-.022,y,0.0,d-.012)
        for b in range(bays):
            xa=-w/2+t+b*bw+.02; xe=xa+bw-.045; mode=q.random()
            if (i,b) in props: 
                yield_=((xa+xe)/2,y); c,s_=math.cos(ry),math.sin(ry); PROPSL.append((x+c*yield_[0]+s_*(d*.5),y,z-s_*yield_[0]+c*(d*.5))); continue
            xx=xa
            stop=xa+(xe-xa)*(fill if mode<.75 else .62)
            while xx<stop:
                bwid=q.uniform(.022,.052); bh=min(sh-.05,q.uniform(.19,.31)); bd=q.uniform(.15,min(.23,d-.05)); c=q.randrange(32); u0=(c%16)/16; v0=1-(c//16+1)*.5
                if xx+bwid>xe: break
                zf=d-.03-q.uniform(0,.025); k.solid=False
                k.panel('books',(xx,y,zf),(1,0,0),(0,1,0),bwid-.001,bh,lit='v',uvs=(u0+.001,u0+.0615,v0+.004,v0+.496)); k.panel('books',(xx,y,zf-bd),(0,0,1),(0,1,0),bd,bh,lit='v',uvs=(u0+.004,u0+.008,v0+.2,v0+.3)) if xx==xa else None
                k.panel('books',(xx+bwid-.001,y,zf),(0,0,-1),(0,1,0),bd,bh,lit='v',uvs=(u0+.050,u0+.056,v0+.2,v0+.3)); k.panel('pages',(xx,y+bh-.004,zf-.004),(1,0,0),(0,0,-1),bwid-.001,bd-.004,lit='v'); k.solid=True
                xx+=bwid
            if mode>=.75 and xe-xx>.22: # a flat stack
                yy=y; 
                for _ in range(q.randint(2,4)):
                    c=q.randrange(32); u0=(c%16)/16; v0=1-(c//16+1)*.5; th=q.uniform(.025,.045); L=q.uniform(.2,min(.26,xe-xx-.01)); k.solid=False
                    k.panel('books',(xx+.01,yy+th,d-.05),(0,-1,0),(1,0,0),th,L,lit='v',uvs=(u0,u0+.0615,v0+.004,v0+.496)); k.panel('books',(xx+.01,yy+th,d-.05),(1,0,0),(0,0,-1),L,.17,lit='v',uvs=(u0+.028,u0+.034,v0+.2,v0+.3)); k.solid=True; yy+=th+.001
    k.solid=False; k.solid=True
    # one simple collision slab where the books stand
    S=k.X(np.array([[-w/2+t,y0+.09,d-.05],[w/2-t,y0+.09,d-.05],[w/2-t,h,d-.05],[-w/2+t,h,d-.05]]),np.zeros((4,3)))[0]; k.col.append((np.array([[S[0],S[1],S[2]],[S[0],S[2],S[3]]]),'paper')); k.off()
PROPSL=[]
def frame(cell,x,y,z,ry,w,h,mat='iron',mt=.05,fw=.025):
    k.at(x,0,z,ry); u0=(cell%4)/4; v0=1-(cell//4+1)*.5; k.solid=False
    for (a,b,c,d) in [(-w/2,w/2,-h/2,-h/2+fw),(-w/2,w/2,h/2-fw,h/2),(-w/2,-w/2+fw,-h/2+fw,h/2-fw),(w/2-fw,w/2,-h/2+fw,h/2-fw)]: k.box(mat,a,b,y+c,y+d,0,.03,b=.005,skip='-z',lit='v')
    k.panel('cream',(-w/2+fw,y-h/2+fw,.012),(1,0,0),(0,1,0),w-2*fw,h-2*fw,lit='v'); k.panel('art',(-w/2+fw+mt,y-h/2+fw+mt,.0135),(1,0,0),(0,1,0),w-2*(fw+mt),h-2*(fw+mt),lit='v',uvs=(u0+.002,u0+.248,v0+.003,v0+.497)); k.solid=True; k.off()
def portrait(x,y,z,ry,w,h):
    # the big painting: canvas, carved gilt frame with a beaded inner edge, and a brass picture light
    k.at(x,0,z,ry); k.solid=False; a,b=w/2,h/2; k.panel('portrait',(-a-.004,y-b-.004,.040),(1,0,0),(0,1,0),w+.008,h+.008,lit='v',uvs=(0,1,0,1),step=.22)
    prof=[(-.002,.041),(.006,.058),(.014,.060),(.022,.058),(.030,.050),(.040,.056),(.062,.090),(.084,.104),(.100,.106),(.112,.098),(.118,.082),(.128,.078),(.134,.060),(.134,.0)]
    for p0,p1,d in (((-a,-b),(a,-b),(0,-1)),((a,-b),(a,b),(1,0)),((a,b),(-a,b),(0,1)),((-a,b),(-a,-b),(-1,0))):
        p0,p1,d=np.array(p0),np.array(p1),np.array(d); L=np.linalg.norm(p1-p0); t=(p1-p0)/L
        for rows,st in((range(0,6),.0085),(range(5,14),.03)): # fine steps only where the beads are
            n=int(round(L/st)); G=[]
            for r_ in rows:
                o,dz=prof[r_]; u=np.linspace(-o,L+o,n+1); q=p0+u[:,None]*t+d*o; bead=.0045*np.cos(2*pi*u/.034) if r_ in(1,2,3) else 0*u
                G.append(np.stack([q[:,0],y+q[:,1],np.full(n+1,dz)+bead],1))
            k.grid('gilt',np.array(G),flip=True)
    P=k.X(np.array([[-a-.13,y-b-.13,.06],[a+.13,y-b-.13,.06],[a+.13,y+b+.13,.06],[-a-.13,y+b+.13,.06]]),np.zeros((4,3)))[0]; k.col.append((np.array([[P[0],P[1],P[2]],[P[0],P[2],P[3]]]),'paper'))
    ty=y+b+.20; r=.045 # half-round shade, open at the bottom
    for sx in(-.34,.34): k.tube('iron',[(sx,ty-.03,.0),(sx,ty+.03,.07),(sx,ty+.055,.20),(sx,ty+.043,.285)],.008,8); k.cyl('brass',sx,ty-.03,.0,.012,.022,seg=16,axis='z')
    q=np.linspace(-.1*pi,1.1*pi,15)
    for rr,fl in((r,False),(r-.003,not False)): k.grid('iron' if rr==r else 'brass',np.array([[(sx,ty+rr*math.sin(e),.30+rr*math.cos(e)) for sx in np.linspace(-.55,.55,9)] for e in q]),flip=fl)
    k.cyl('bulb',ty+.004,.30,-.53,.53,.011,seg=10,axis='x'); k.solid=True; k.off()
    for sx in(-.35,0,.35): lamp(x+sx*math.cos(ry)+.30*math.sin(ry),ty-.004,z-sx*math.sin(ry)+.30*math.cos(ry),1.6,(1,.74,.46),.012)
def table(x,z,ry,w,d,h,top='walnut',leg='walnut',th=.035,lg=.05,inset=.06,taper=True,apron=True):
    k.at(x,0,z,ry); k.box(top,-w/2,w/2,h-th,h,-d/2,d/2,b=.008)
    if apron:
        for sg in(-1,1): k.box(leg,-w/2+inset,w/2-inset,h-th-.075,h-th,sg*(d/2-inset)-.01,sg*(d/2-inset)+.01,b=.003); k.box(leg,sg*(w/2-inset)-.01,sg*(w/2-inset)+.01,h-th-.075,h-th,-d/2+inset,d/2-inset,b=.003)
    for sx in(-1,1):
        for sz in(-1,1): k.cyl(leg,sx*(w/2-inset),sz*(d/2-inset),0,h-th,lg*.32 if taper else lg*.5,lg*.55 if taper else lg*.5,12,hs=3)
    k.off()
def dchair(x,z,ry,mat='darkwood',seat='cloth_mustard'):
    k.at(x,0,z,ry)
    for sx in(-1,1): k.tube(mat,[(sx*.2,0,.21),(sx*.195,.25,.195),(sx*.19,.44,.18)],[.011,.015,.017],8,smooth=2); k.tube(mat,[(sx*.2,0,-.24),(sx*.195,.42,-.19),(sx*.2,.62,-.2),(sx*.195,.84,-.26)],[.011,.017,.016,.012],8,smooth=3)
    for zz,w in((.18,.19),(-.185,.19)): k.box(mat,-w,w,.39,.435,zz-.011,zz+.011,b=.004)
    for sx in(-1,1): k.box(mat,sx*.19-.011,sx*.19+.011,.39,.435,-.18,.18,b=.004)
    a=np.linspace(0,2*pi,29); P=[[(1e-4*np.cos(t),.485,-1e-4*np.sin(t)) for t in a]]
    se=lambda t,r:(np.sign(np.cos(t))*abs(np.cos(t))**.45*.225*r,-np.sign(np.sin(t))*abs(np.sin(t))**.45*.215*r)
    for r,y in[(.6,.484),(.9,.476),(1,.455),(.98,.436)]: P.append([(se(t,r)[0],y,se(t,r)[1]) for t in a])
    k.grid(seat,np.array(P)[::-1],closeu=True)
    P=[]; 
    for y,o in((.70,0),(.71,.012),(.83,.012),(.84,0),(.83,-.012),(.71,-.012),(.70,0)): P.append([(u*.205,y+.012*(1-u*u),-.225-(y-.7)*.25-.03*(1-u*u)+o) for u in np.linspace(-1,1,13)])
    k.grid(mat,np.array(P)); k.off()
def pot(x,y,z,r,h,mat='terracotta'):
    k.lathe(mat,x,y,z,[(1e-4,0),(r*.68,0),(r*.7,.01),(r*.92,h*.8),(r*.93,h*.8),(r*1.02,h*.82),(r*1.04,h*.97),(r*1.0,h),(r*.9,h),(r*.87,h*.9)],28); k.lathe('soil',x,y,z,[(r*.89,h*.9),(r*.4,h*.915),(1e-4,h*.92)],16)
def leafsheet(o,d,up,L,w,curl,n=6,m=4):
    d=np.asarray(d,float);d/=np.linalg.norm(d); sd=np.cross(d,up); sd/=np.linalg.norm(sd)+1e-9; nn=np.cross(sd,d); P=np.zeros((n+1,m+1,3)); uv=np.zeros((n+1,m+1,2))
    for i in range(n+1):
        t=i/n; c=np.asarray(o)+d*L*t*(1-.12*curl*t)+nn*(-curl*L*.5*t*t+.1*L*math.sin(t*pi)); wd=w*(math.sin(pi*min(1,t**.75*1.0))**.8+.02)
        for j in range(m+1): s=j/m*2-1; P[i,j]=c+sd*s*wd*.5+nn*(abs(s)**1.5*wd*.22); uv[i,j]=(j/m,t)
    k.solid=False; k.grid('leaf',P,uv=uv); k.solid=True
def ficus(x,z,h,seed,y=0,pr=.2,ph=.36,mat='ceramic'):
    q=random.Random(seed); pot(x,y,z,pr,ph,mat); st=[]
    for b in range(3):
        a=b*2.1+q.random(); pts=[V(x+math.cos(a)*.03,y+ph*.9,z+math.sin(a)*.03)]
        for i in range(1,6): t=i/5; pts.append(V(x+math.cos(a+t*.8)*(.03+t*.16*h*.6),y+ph*.9+(h-ph)*t*(.8+.1*b),z+math.sin(a+t*.8)*(.03+t*.16*h*.6)))
        k.tube('bark',pts,[.017,.015,.013,.011,.009,.005],7,smooth=2); st.append(pts)
    for pts in st:
        for i in range(17):
            t=.28+.72*i/16; f=t*5; i0=min(4,int(f)); p=pts[i0]+(pts[i0+1]-pts[i0])*(f-i0); a=i*2.399+q.random()*.5; el=.25+.75*t+q.uniform(-.2,.2)
            leafsheet(p,(math.cos(a),el*.8,math.sin(a)),V(0,1,0),h*q.uniform(.15,.21),h*q.uniform(.085,.12),q.uniform(.25,.8))
def palm(x,z,h,seed,y=0,pr=.22,ph=.34,mat='terracotta',fr=13):
    q=random.Random(seed); pot(x,y,z,pr,ph,mat)
    for f in range(fr):
        a=f*2.399+q.random()*.4; up=.55+.45*(1-f/fr); L=(h-ph)*q.uniform(.9,1.15); pts=[]
        for i in range(9): t=i/8; r=L*.62*(t**1.25)*(1.35-up*.55); yy=y+ph*.9+L*(t*up*1.35-t*t*.62*(1.25-up*.45)); pts.append(V(x+math.cos(a)*(r+.02),yy,z+math.sin(a)*(r+.02)))
        k.solid=False; k.tube('leaf',pts,[.008-.0008*i for i in range(9)],5); k.solid=True
        for i in range(20):
            t=.26+.72*i/20; g=t*8; i0=min(7,int(g)); p=pts[i0]+(pts[i0+1]-pts[i0])*(g-i0); d=pts[i0+1]-pts[i0]; d/=np.linalg.norm(d); sd=np.cross(d,V(0,1,0)); sd/=np.linalg.norm(sd)
            for sg in(-1,1): leafsheet(p,sd*sg+d*.75+V(0,-.12,0),V(0,1,0),L*.36*math.sin(pi*(t*.8+.12))+.02,L*.035,.5,3,2)
def fern(x,y,z,s,seed,mat='terracotta',hang=False):
    q=random.Random(seed); pot(x,y,z,.13*s,.2*s,mat)
    for f in range(34):
        a=f*2.399; el=q.uniform(-.1,1.2) if not hang else q.uniform(-.5,.7); L=.34*s*q.uniform(.7,1.2); leafsheet(V(x,y+.18*s,z),(math.cos(a),el,math.sin(a)),V(0,1,0),L,L*.24,q.uniform(.9,1.7),6,2)
def sconce(x,y,z,ry): imp('AnisotropyBarnLamp',x,y,z,ry,1.35,.55); lamp(x+math.sin(ry)*.26,y-.17,z+math.cos(ry)*.26,9,r=.03)
def dome(x,z,y,H,mat='brass',r=.21,w=22):
    k.cyl('iron',x,z,y+.2,H,.004,seg=6,cap=''); k.cyl('brass',x,z,H-.025,H,.055,seg=20); k.solid=False
    pr=[(r,0),(r*.99,.02),(r*.8,.1),(r*.45,.17),(r*.2,.2),(r*.17,.25),(1e-4,.25)]; k.solid=True; k.lathe(mat,x,y,z,pr,32); k.solid=False
    k.lathe('trim',x,y,z,[(r-.004,.001),(r*.97,.02),(r*.78,.098),(r*.42,.165),(1e-4,.19)][::-1],32); k.ball('bulb',x,y+.07,z,.04,14); k.solid=True; lamp(x,y+.02,z,w)
def globe(x,y,z,H,r=.13,w=16):
    k.cyl('iron',x,z,y+r,H,.007,seg=8,cap=''); k.cyl('brass',x,z,H-.03,H,.07,seg=20); k.cyl('brass',x,z,y+r-.02,y+r+.05,.045,seg=16); k.ball('shade',x,y,z,r,24); lamp(x,y,z,w,r=r)
def cushion(x,y,z,s,ry,tilt,mat):
    n=13; k.at(x,y,z,ry); g=np.linspace(-1,1,n); c,sn=math.cos(tilt),math.sin(tilt)
    for sg in(-1,1):
        P=np.zeros((n,n,3))
        for j,v in enumerate(g):
            for i,u in enumerate(g):
                e=(1-u**4)*(1-v**4); pin=1-.08*(u*u+v*v)*(1-abs(u*v)*0); X=u*s/2*(1-.07*(1-v*v)*0-.06*(1-abs(v))*0)*pin; Y=v*s/2*pin; Z=sg*.075*(max(e,0)**.55); P[j,i]=(X,Y*c-Z*sn,Y*sn+Z*c)
        k.grid(mat,P,flip=sg<0)
    k.off()
def rug(mat,x0,x1,z0,z1,rot=False,y=.012):
    uv=(0,1,0,1)
    if rot: k.panel(mat,(x1,y,z1),(0,0,-1),(-1,0,0),z1-z0,x1-x0,uvs=uv)
    else: k.panel(mat,(x0,y,z1),(1,0,0),(0,0,-1),x1-x0,z1-z0,uvs=uv)
    for (a,b,c,d) in((x0,x1,z0,z0),(x0,x1,z1,z1)): pass
    k.solid=False; k.box('linen',x0,x1,0,y-.001,z0,z1,b=0,skip='+y,-y',lit='v'); k.solid=True

# ================= GREAT ROOM =================
k.room='great'; H=4.6
for bx in(-6,-3,0,3,6): k.box('beam',bx-.12,bx+.12,H-.28,H,-5.5,5.5,b=.012,skip='+y,-z,+z')
for zz in(-5.42,5.42): k.box('beam',-8,8,H-.2,H,zz-.08,zz+.08,b=.01,skip='+y')
# kitchen run
cx0,cx1=-8,-7.38; k.box('cabinet',cx0,cx1,.1,.87,-5.35,1.25,skip='-x,-y'); k.box('soot',cx0,cx1-.06,0,.1,-5.35,1.25,b=0,skip='-x,-y,+y')
k.box('marble',cx0,cx1+.035,.87,.91,-5.38,1.28,b=.006,skip='-x')
z=-5.33; i=0
while z<1.2:
    w=.545; stove=-3.0<z+.27<-2.15; 
    if stove and i>=0:
        if z<-2.75: 
            k.box('steel',cx1,cx1+.03,.12,.84,-2.98,-2.2,b=.01,skip='-x'); k.box('gloss',cx1+.03,cx1+.034,.26,.62,-2.9,-2.28,b=.002,skip='-x'); k.tube('steel',[(cx1+.03,.69,-2.86),(cx1+.075,.69,-2.86),(cx1+.075,.69,-2.32),(cx1+.03,.69,-2.32)],.01,8)
            for q in range(5): k.cyl('iron',.785,-2.85+q*.13,cx1+.03,cx1+.055,.02,axis='x',seg=14)
        z+=w+.005; i+=1; continue
    dr=i%4==3
    for (y0,y1) in([(.13,.36),(.375,.605),(.62,.845)] if dr else [(.13,.845)]):
        k.solid=False
        for (a,b,c,d) in((z,z+w,y0,y0+.06),(z,z+w,y1-.06,y1),(z,z+.06,y0+.06,y1-.06),(z+w-.06,z+w,y0+.06,y1-.06)): k.box('cabinet',cx1,cx1+.022,c,d,a,b,b=.004,skip='-x',lit='v')
        k.panel('cabinet',(cx1+.008,y0+.06,z+w-.06),(0,0,-1),(0,1,0),w-.12,y1-y0-.12); k.solid=True
        zz=z+w/2 if dr else z+(w-.05 if i%2 else .05); 
        if dr: k.tube('brass',[(cx1+.022,(y0+y1)/2,zz-.06),(cx1+.045,(y0+y1)/2,zz-.055),(cx1+.045,(y0+y1)/2,zz+.055),(cx1+.022,(y0+y1)/2,zz+.06)],.0055,8)
        else: k.cyl('brass',.72,zz,cx1+.022,cx1+.05,.012,.016,axis='x',seg=12)
    z+=w+.005; i+=1
k.panel('tile',(-7.996,.91,1.25),(0,0,-1),(0,1,0),6.6,.72)
k.box('gloss',-7.95,-7.42,.91,.918,-2.98,-2.2,b=.003)
for dz in(-.2,.2):
    for dx in(-.13,.13): k.lathe('iron',-7.68+dx,.918,-2.59+dz,[(.085,0),(.085,.012),(.07,.02),(.02,.02),(1e-4,.02)],20)
P=[];
for y,wx,wz in((1.72,.56,.86),(1.78,.56,.86),(1.80,.54,.83),(2.35,.3,.36),(4.6,.3,.36)): P.append([(-7.99+(0 if a<2 else wx),y,-2.59+(-1 if a in(0,3) else 1)*wz/2*(-1)) for a in(1,2,3,0)])
P=np.array(P)
for j in range(4):
    for i in range(3): 
        q=np.array([[P[j,i],P[j,i+1]],[P[j+1,i],P[j+1,i+1]]]); k.grid('steel',q,flip=True)
k.panel('iron',(-7.99,1.72,-3.02),(1,0,0),(0,0,1),.56,.86,lit='v')
# sink and tap
k.box('steel',-7.86,-7.5,.905,.914,-.75,-.05,b=.004); k.box('soot',-7.83,-7.53,.912,.9145,-.72,-.08,b=0); k.tube('brass',[(-7.88,.91,-.4),(-7.88,1.16,-.4),(-7.85,1.24,-.4),(-7.76,1.26,-.4),(-7.70,1.2,-.4),(-7.69,1.14,-.4)],.012,10,smooth=4); k.cyl('brass',-7.88,-.4,.91,.94,.026,seg=16)
for sg in(-1,1): k.tube('brass',[(-7.88,.92,-.4+sg*.12),(-7.88,.97,-.4+sg*.12),(-7.85,.98,-.4+sg*.17)],.009,8)
for (za,zb) in((-5.3,-3.15),(-2.0,1.2)):
    for sy in(1.68,2.12):
        k.box('oakwood',-8,-7.72,sy,sy+.035,za,zb,skip='-x')
        for q in range(int((zb-za)/.9)+1): zz=za+.12+q*(zb-za-.24)/max(1,int((zb-za)/.9)); k.box('brass',-7.99,-7.8,sy-.012,sy,zz-.012,zz+.012,b=.002,lit='v'); k.box('brass',-7.995,-7.985,sy-.14,sy,zz-.012,zz+.012,b=.002,lit='v')
        z=za+.16; q=0
        while z<zb-.1: 
            kd=R.choice(['jar','mug','bowl','plate','mug','jar','bottle']) ; prop(kd,-7.86,sy+.035,z,R.uniform(-.4,.4)+pi/2,1); z+=R.uniform(.24,.36); q+=1
prop('toaster',-7.72,.91,.55,pi/2); prop('bottle',-7.82,.91,-3.35); prop('bottle',-7.75,.91,-3.5); prop('utensils',-7.8,.91,-1.8); prop('bowl',-7.7,.91,-4.2,0,1.5); prop('jar',-7.84,.91,-4.75,0,1.25); prop('jar',-7.84,.91,-4.95,0,1.0)
imp('CommercialRefrigerator',-7.45,0,1.95,pi/2,1,.13)
# island
k.box('cabinet',-5.4,-4.4,.08,.88,-1.3,1.3,skip='-y'); k.box('soot',-5.35,-4.45,0,.08,-1.25,1.25,b=0,skip='-y,+y'); k.box('marble',-5.5,-4.18,.88,.925,-1.4,1.4,b=.008)
for zz in(-1.285,-.42,.445):
    for xs,sx in((-5.4,-1),(-4.4,1)):
        k.solid=False
        for (a,b,c,d) in((zz,zz+.84,.12,.19),(zz,zz+.84,.78,.85),(zz,zz+.07,.19,.78),(zz+.77,zz+.84,.19,.78)): k.box('cabinet',xs,xs+sx*.02,c,d,a,b,b=.004,skip='+x' if sx<0 else '-x',lit='v')
        k.solid=True
for zz in(-.9,0,.9):
    dome(-4.85,zz,2.35,H)
    k.lathe('walnut',-3.85,0,zz,[(1e-4,.655),(.15,.655),(.17,.67),(.172,.69),(.16,.70),(.1,.693),(1e-4,.69)],28)
    for a in range(4): t=a*pi/2+pi/4; k.tube('iron',[(-3.85+math.cos(t)*.09,.66,zz+math.sin(t)*.09),(-3.85+math.cos(t)*.17,0,zz+math.sin(t)*.17)],.009,8)
    k.tube('iron',[(-3.85+math.cos(t)*.147,.22,zz+math.sin(t)*.147) for t in np.linspace(0,2*pi,25)],.006,6)
imp('IridescentDishWithOlives',-4.95,.925,-.75,.4,.62,.4)
prop('fruitbowl',-4.85,.925,.35); prop('mug',-4.5,.925,-.15,.5); prop('mug',-4.6,.925,.85,2.); prop('teapot',-5.1,.925,1.0,.7); prop('plate',-4.5,.925,-1.1); imp('WaterBottle',-5.25,1.095,-1.15,.3,1.3,.5)
# dining
tx,tz=-.8,-2.5; table(tx,tz,0,2.4,1.05,.75,'oakwood','oakwood',.04,.08,.1)
for dx in(-.75,0,.75): dchair(tx+dx,tz-.72,0+R.uniform(-.1,.1)); dchair(tx+dx,tz+.72,pi+R.uniform(-.1,.1))
k.box('linen',tx-1.0,tx+1.0,.75,.753,tz-.16,tz+.16,b=0,skip='-y')
imp('GlassVaseFlowers',tx+.05,.753,tz,.5,1.35,1,only=['Flowers','GlassTransmission'])
for dx in(-.75,0,.75):
    for sg in(-1,1): prop('plate',tx+dx,.75,tz+sg*.36); prop('glass',tx+dx+.17,.75,tz+sg*.24)
prop('candle',tx-.5,.753,tz); prop('candle',tx+.55,.753,tz); prop('bottle',tx+.32,.753,tz+.05)
# drum shade over the table
k.cyl('iron',tx,tz,2.3,H,.005,seg=6,cap=''); k.cyl('brass',tx,tz,H-.03,H,.07,seg=20); k.cyl('shade',tx,tz,1.98,2.28,.4,seg=48,cap='',hs=2); k.solid=False; k.lathe('shade',tx,0,tz,[(.396,2.28),(.396,1.98)],48); k.solid=True; k.cyl('trim',tx,tz,2.005,2.01,.385,seg=40); lamp(tx,1.92,tz,30,r=.2)
# living corner
rug('rug',2.75,6.85,-.55,2.6)
imp('GlamVelvetSofa',2.75,0,1.0,pi/2,1.08,1,remap={'GlamVelvetSofa_fabric_champagne':'GlamVelvetSofa_fabric_navy'})
cushion(2.72,.62,.45,.42,1.4,-.3,'cloth_mustard'); cushion(2.7,.62,1.55,.4,1.75,-.3,'linen')
table(4.6,1.0,0,1.25,.68,.42,'marble','walnut',.028,.06,.09)
k.box('walnut',4.06,5.14,.15,.17,.74,1.26,b=.004)
prop('book',4.35,.42,.92,.3); prop('book',4.36,.452,.93,.55); prop('mug',4.95,.42,1.15,1.); prop('bowl',4.72,.42,.85,0,1.2); prop('camera',4.45,.17,1.0)
fx=8-.36; fz=.9; k.box('brick',8-.7,8,0,H,fz-1.25,fz-.55,b=.0,skip='+x,-y,+y'); k.box('brick',8-.7,8,0,H,fz+.55,fz+1.25,b=0,skip='+x,-y,+y'); k.box('brick',8-.7,8,1.0,H,fz-.55,fz+.55,b=0,skip='+x,+y,-z,+z')
k.panel('soot',(7.98,0,fz-.55),(0,0,1),(0,1,0),1.1,1.0); k.box('brick',7.3,7.33,1.0,1.06,fz-.55,fz+.55,b=.002,lit='v')
k.box('stone',6.98,8,0,.07,fz-1.35,fz+1.35,b=.012,skip='-y,+x'); k.box('beam',7.12,8,1.28,1.45,fz-1.42,fz+1.42,b=.014,skip='+x')
for sg in(-1,1): k.box('beam',7.22,7.32,1.08,1.28,fz+sg*1.05-.05,fz+sg*1.05+.05,b=.01)
for q,(dz,dy,ry) in enumerate(((-.1,.14,.2),(.1,.14,-.15),(0,.25,.5))): a=.3; k.tube('bark',[(7.62-math.sin(ry)*a,.05+dy,fz+dz-math.cos(ry)*a),(7.62,.055+dy,fz+dz),(7.62+math.sin(ry)*a,.05+dy,fz+dz+math.cos(ry)*a)],.055,10,smooth=2)
k.lathe('ember',7.62,.075,fz,[(.3,0),(.24,.03),(.1,.05),(1e-4,.055)],14); 
for dz in(-.33,.33): k.box('iron',7.42,7.82,.13,.155,fz+dz-.012,fz+dz+.012,b=.003,lit='v'); k.box('iron',7.41,7.44,.07,.38,fz+dz-.014,fz+dz+.014,b=.004,lit='v'); k.ball('brass',7.425,.4,fz+dz,.025,12)
lamp(7.45,.35,fz,26,(1,.42,.13),.12)
frame(0,7.3,2.15,fz,-pi/2,1.0,1.2,'brass',.0,.05)
for dz in(-1.15,-1.0,1.12): prop('candle',7.32,1.45,fz+dz,0,1+.25*(dz<-1.1))
prop('vase_blue',7.38,1.45,fz+.85); prop('clock',7.4,1.45,fz-.72,-pi/2); prop('vase_white',7.36,1.45,fz+.98,0,.7)
imp('SheenChair',5.55,0,3.35,deg(205),1.05,.28,remap={'fabric Mystere Mango Velvet':'fabric Mystere Peacock Velvet'}); imp('SheenChair',4.35,0,3.45,deg(160),1.05,.28,remap={'fabric Mystere Mango Velvet':'fabric Mystere Peacock Velvet'})
bookcase(4.4,5.5,pi,4.4,2.35,5,'walnut',seed=5,props=((2,0),(3,2),(1,3),(4,1),(2,2)))
for q,(a,b,c) in enumerate(PROPSL): prop(['vase_white','globe','vase_blue','trophy','robot'][q%5],a,b,c,pi)
PROPSL.clear()
def floorlamp(x,z,h=1.65):
    k.lathe('iron',x,0,z,[(1e-4,0),(.15,0),(.155,.012),(.14,.022),(.02,.03),(1e-4,.03)],28); k.cyl('brass',x,z,.02,h,.011,seg=12,hs=4); k.cyl('shade',x,z,h-.08,h+.24,.23,.16,seg=36,cap='',hs=2); k.solid=False; k.lathe('shade',x,0,z,[(.156,h+.24),(.226,h-.08)],36); k.ball('bulb',x,h+.06,z,.035,12); k.solid=True; lamp(x,h+.06,z,18,r=.06)
floorlamp(7.2,3.7)
# console behind the sofa, a round side table and a big ottoman
table(1.75,1.0,pi/2,1.7,.36,.78,'walnut','iron',.03,.03,.05,apron=False); k.box('walnut',1.62,1.88,.2,.222,.2,1.8,b=.004)
prop('vase_tall',1.75,.78,.35); prop('vase_blue',1.72,.78,.62,0,.9); prop('book',1.76,.78,1.0,1.2); prop('book',1.76,.812,1.0,1.5); prop('candle',1.75,.78,1.3); prop('vase_white',1.74,.78,1.62); prop('jar',1.75,.222,.6,0,1.5); prop('blocks_s',1.75,.222,1.4)
k.lathe('marbleb',6.6,0,4.35,[(1e-4,.53),(.25,.53),(.262,.54),(.262,.555),(.255,.56),(1e-4,.56)],36); k.cyl('brass',6.6,4.35,.02,.53,.018,seg=14,hs=3); k.lathe('brass',6.6,0,4.35,[(1e-4,0),(.16,0),(.165,.01),(.03,.03),(1e-4,.03)],28); prop('teacup',6.65,.56,4.3); prop('radio',6.52,.56,4.45,2.6)
imp('SpecularSilkPouf',5.6,0,.0,0,1.35,.07)
rug('rug2',-2.45,.85,-3.75,-1.25)
# sideboard with pictures
k.box('walnut',-3.5,-1.4,.16,.78,5.04,5.49,skip='+z'); 
for i in range(4): k.solid=False; k.box('walnut',-3.48+i*.52,-3.48+i*.52+.5,.18,.76,5.025,5.04,b=.004,skip='+z'); k.solid=True; k.tube('brass',[(-3.48+i*.52+(.44 if i%2==0 else .06),.40,5.025),(-3.48+i*.52+(.44 if i%2==0 else .06),.41,5.005),(-3.48+i*.52+(.44 if i%2==0 else .06),.53,5.005),(-3.48+i*.52+(.44 if i%2==0 else .06),.54,5.025)],.005,6)
for sx in(-3.4,-1.5):
    for sz in(5.1,5.42): k.cyl('walnut',sx,sz,0,.16,.014,.022,10)
portrait(-2.45,2.62,5.5,pi,1.96,1.96*1124/944)
prop('vase_tall',-3.2,.78,5.25); prop('radio',-2.4,.78,5.26,pi); prop('vase_white',-1.75,.78,5.27); prop('book',-2.0,.78,5.24,pi)
palm(-7.25,4.75,2.1,3); ficus(7.35,-1.9,1.9,5); ficus(2.0,-4.95,1.55,8,mat='terracotta'); palm(-2.35,-4.95,1.7,9,mat='ceramic')
for q,(a,b) in enumerate(((-6.2,-3.4),(-1.4,1.4),(3.4,6.2))): fern((a+b)/2+(-.8 if q%2 else .8),.8,-5.42,.62,q); prop('flowerpot',(a+b)/2+(.5 if q%2 else -.5),.8,-5.4); prop('vase_blue' if q==1 else 'jar',(a+b)/2+(.95 if q%2 else -1.0),.8,-5.4)
k.cyl('brass',4.6,1.0,3.25,H,.018,seg=12,cap=''); k.cyl('brass',4.6,1.0,H-.05,H,.08,seg=24) # fan stem; the fan itself spins in the game
prop('blocks',5.75,.012,2.15)

# pool table in the middle of the room, with space to fly underneath
px,pz=-1.35,1.75; pw,pd=2.5,1.4
k.box('darkwood',px-pw/2,px+pw/2,.60,.76,pz-pd/2,pz+pd/2,b=.012); k.box('poolcloth',px-pw/2+.1,px+pw/2-.1,.76,.785,pz-pd/2+.1,pz+pd/2-.1,b=0,skip='-y')
for sg in(-1,1): k.box('walnut',px-pw/2-.02,px+pw/2+.02,.76,.835,pz+sg*(pd/2-.05)-.055,pz+sg*(pd/2-.05)+.055,b=.014); k.box('walnut',px+sg*(pw/2-.05)-.055,px+sg*(pw/2-.05)+.055,.76,.835,pz-pd/2+.105,pz+pd/2-.105,b=.014)
for sx in(-1,0,1):
    for sg in(-1,1): k.lathe('soot',px+sx*(pw/2-.115),0,pz+sg*(pd/2-.115),[(.058,.8365),(1e-4,.8366)],18); k.lathe('brass',px+sx*(pw/2-.115),0,pz+sg*(pd/2-.115),[(.068,.836),(.068,.842),(.058,.842),(.056,.82)],18)
for sx in(-1,1):
    for sg in(-1,1): k.lathe('darkwood',px+sx*(pw/2-.2),0,pz+sg*(pd/2-.2),[(1e-4,0),(.045,0),(.05,.03),(.035,.06),(.06,.2),(.075,.34),(.05,.4),(.07,.43),(.075,.6)],20)
q=0
for i in range(5):
    for j in range(i+1): prop('poolball',px+.55+i*.052,.785,pz+(j-i/2)*.06,q,1); q+=1
prop('poolball',px-.6,.785,pz+.05,0,1); k.solid=False; k.tube('oakwood',[(px-1.0,.86,pz+.35),(px+.35,.80,pz-.32)],[.013,.006],8); k.solid=True
k.cyl('iron',px,pz,2.3,H,.006,seg=6,cap=''); 
for dx in(-.55,.55): k.lathe('green',px+dx,2.06,pz,[(.24,0),(.23,.03),(.12,.16),(.05,.2),(1e-4,.2)],30); k.solid=False; k.lathe('trim',px+dx,2.06,pz,[(1e-4,.18),(.11,.15),(.225,.03),(.236,.001)],30); k.ball('bulb',px+dx,2.12,pz,.035,12); k.solid=True; lamp(px+dx,2.08,pz,18)
k.tube('brass',[(px-.55,2.26,pz),(px-.55,2.32,pz),(px+.55,2.32,pz),(px+.55,2.26,pz)],.01,8)
# big pictures on the tall walls
frame(6,-8,3.35,3.9,pi/2,1.5,1.0,'walnut',.03,.05); frame(2,3.1,3.45,5.5,pi,1.05,1.3,'brass',.08); frame(5,5.7,3.45,5.5,pi,1.05,1.3,'brass',.08); frame(3,-7.0,2.3,5.5,pi,.7,.9,'walnut')
frame(0,8,2.2,-1.2,-pi/2,.7,.9,'brass'); frame(1,8,2.3,3.2,-pi/2,.8,1.0,'brass')

# ================= SOUTH HALL =================
k.room='hall'; H=3.0
def arch_x(x,room='hall'): # shallow arch across a corridor that runs along x
    x0,x1,z0,z1,H=ROOMS[room]
    for z,sg in((z0,1),(z1,-1)): k.box('trim',x-.14,x+.14,0,2.15,z,z+sg*.13,b=.01,skip='-y,+y,'+('-z' if sg>0 else '+z')); k.box('trim',x-.165,x+.165,2.12,2.18,z,z+sg*.155,b=.008); k.box('trim',x-.16,x+.16,0,.16,z,z+sg*.15,b=.008)
    n=20; hw=(z1-z0)/2-.13; zc=(z0+z1)/2; yb,rise=2.18,.52
    for sx in(-1,1):
        P=np.array([[(x+sx*.14,yb+rise*math.sin(pi*i/n),zc-hw*math.cos(pi*i/n)) for i in range(n+1)],[(x+sx*.14,H,zc-hw*math.cos(pi*i/n)) for i in range(n+1)]]); k.grid('trim',P,flip=sx>0)
    P=np.array([[(x-.14,yb+rise*math.sin(pi*i/n),zc-hw*math.cos(pi*i/n)) for i in range(n+1)],[(x+.14,yb+rise*math.sin(pi*i/n),zc-hw*math.cos(pi*i/n)) for i in range(n+1)]]); k.grid('trim',P,flip=False)
    for z,sg in((z0,1),(z1,-1)): k.box('trim',x-.14,x+.14,2.18,H,z,z+sg*.13,b=0,skip='+y,-y,'+('-z' if sg>0 else '+z'),lit='v')
def arch_z(z,room='east'):
    x0,x1,z0,z1,H=ROOMS[room]; n=20; hw=(x1-x0)/2-.13; xc=(x0+x1)/2; yb,rise=2.18,.52
    for x,sg in((x0,1),(x1,-1)): sk='-x' if sg>0 else '+x'; k.box('trim',x,x+sg*.13,0,2.15,z-.14,z+.14,b=.01,skip='-y,+y,'+sk); k.box('trim',x,x+sg*.155,2.12,2.18,z-.165,z+.165,b=.008); k.box('trim',x,x+sg*.15,0,.16,z-.16,z+.16,b=.008); k.box('trim',x,x+sg*.13,2.18,H,z-.14,z+.14,b=0,skip='+y,-y,'+sk,lit='v')
    for sz in(-1,1): P=np.array([[(xc-hw*math.cos(pi*i/n),yb+rise*math.sin(pi*i/n),z+sz*.14) for i in range(n+1)],[(xc-hw*math.cos(pi*i/n),H,z+sz*.14) for i in range(n+1)]]); k.grid('trim',P,flip=sz<0)
    P=np.array([[(xc-hw*math.cos(pi*i/n),yb+rise*math.sin(pi*i/n),z-.14) for i in range(n+1)],[(xc-hw*math.cos(pi*i/n),yb+rise*math.sin(pi*i/n),z+.14) for i in range(n+1)]]); k.grid('trim',P,flip=True)
for x in(-3.6,1.95,8.25): arch_x(x)
rug('runner',-7.4,-1.9,6.35,7.45); rug('runner',2.4,7.9,6.35,7.45)
for x in(-6.0,-.9,4.9,9.4): globe(x,2.32,6.875,H)
def console(x,z,ry,w=1.3):
    table(x,z,ry,w,.36,.8,'walnut','walnut',.03,.05,.05); k.at(x,0,z,ry); k.box('walnut',-w/2+.06,w/2-.06,.16,.18,-.13,.13,b=.004); k.off()
console(4.9,5.96,0); prop('vase_blue',4.45,.8,5.95); prop('vase_tall',4.75,.8,5.96); prop('clock',5.1,.8,5.97); prop('vase_white',5.4,.8,5.95); prop('jar',4.7,.18,5.96,0,1.4); prop('vase_blue',5.15,.18,5.96,0,.9)
console(-2.45,5.96,0); prop('vase_white',-2.9,.8,5.95); prop('robot',-2.45,.8,5.97); prop('candle',-2.15,.8,5.95); prop('vase_tall',-1.98,.8,5.97,0,.85)
console(.6,7.8,pi); prop('radio',.55,.8,7.8,pi); prop('vase_blue',1.0,.8,7.82); prop('book',.2,.8,7.8,.4); 
imp('pc_bench_wooden_01',-4.4,0,7.72,0,1.15,1); prop('ball',-7.2,.0,7.6,0,1)
frame(4,-3.0,1.75,5.75,0,.55,.68,'brass'); frame(5,-2.2,1.75,5.75,0,.55,.68,'brass'); frame(6,4.4,1.85,5.75,0,.7,.85,'walnut'); frame(2,5.4,1.85,5.75,0,.7,.85,'walnut'); frame(7,-4.4,1.75,8,pi,.9,1.0,'iron'); frame(1,.6,1.8,8,pi,.75,.92,'brass'); frame(0,5.1,1.75,8,pi,.62,.78,'iron'); frame(3,7.95,1.75,8,pi,.62,.78,'iron')
for x,z,ry in((-7.0,5.75,0),(-3.95,8,pi),(2.9,5.75,0),(6.6,5.75,0),(-.35,8,pi),(4.55,8,pi)): sconce(x,2.05,z,ry)
ficus(9.95,7.45,1.7,21); palm(-7.6,6.05,1.35,23,pr=.16,ph=.26)
# coat stand
k.cyl('darkwood',2.05,7.78,.03,1.75,.022,.018,12,hs=4); 
for a in range(4): t=a*pi/2+.4; k.tube('darkwood',[(2.05,.1,7.78),(2.05+math.cos(t)*.12,.09,7.78+math.sin(t)*.12),(2.05+math.cos(t)*.2,.0,7.78+math.sin(t)*.2)],.013,8,smooth=3); k.tube('brass',[(2.05,1.62,7.78),(2.05+math.cos(t)*.09,1.6,7.78+math.sin(t)*.09),(2.05+math.cos(t)*.13,1.69,7.78+math.sin(t)*.13)],.007,6,smooth=3)

# ================= EAST HALL =================
k.room='east'
for z in(-1.45,3.1): arch_z(z)
rug('runner',8.85,9.9,-4.9,-1.7,True); rug('runner',8.85,9.9,-.9,4.6,True)
for z in(-3.4,.9,4.6): globe(9.375,2.32,z,H)
def plinth(x,z,h=.95,mat='marbleb'):
    k.box('trim',x-.16,x+.16,0,.07,z-.16,z+.16,b=.008,skip='-y'); k.box('trim',x-.13,x+.13,.07,h-.05,z-.13,z+.13,b=.008); k.box(mat,x-.165,x+.165,h-.05,h,z-.165,z+.165,b=.008)
for q,(x,z,kd) in enumerate(((8.47,-.6,'vase_blue'),(10.28,-2.05,'vase_tall'),(8.47,.5,'vase_white'),(8.47,1.9,'vase_tall'),(10.28,2.2,'vase_blue'),(8.47,4.0,'statue'),(10.28,4.1,'vase_white'),(10.28,-5.15,'vase_blue'))): plinth(x,z,.95+.08*(q%3)); prop(kd,x,.95+.08*(q%3),z,q,1.35)
frame(2,8.25,1.8,1.2,pi/2,.6,.75,'brass'); frame(0,8.25,1.8,-.05,pi/2,.6,.75,'brass'); frame(6,10.5,1.8,3.7,-pi/2,.95,1.15,'walnut'); frame(3,8.25,1.8,4.7,pi/2,.6,.75,'brass'); frame(5,10.5,1.8,-2.05,-pi/2,.55,.7,'iron')
for x,z,ry in((8.25,2.55,pi/2),(10.5,2.7,-pi/2),(8.25,-5.0,pi/2),(8.25,-1.0,pi/2),(10.5,5.1,-pi/2)): sconce(x,2.05,z,ry)
# ================= LIBRARY =================
k.room='library'; H=3.4
bookcase(.5,9.12,pi/2,1.55,2.75,6,'darkwood',seed=11,props=((2,0),(4,1))); bookcase(.5,12.75,pi/2,1.7,2.75,6,'darkwood',seed=12,props=((3,0),(1,1)))
bookcase(8,11.0,-pi/2,5.2,2.75,6,'darkwood',seed=13,props=((1,1),(2,3),(3,0),(4,4),(2,2),(5,3)))
bookcase(5.1,8.25,0,1.7,2.75,6,'darkwood',seed=14,props=((2,1),(3,0))); bookcase(1.4,8.25,0,1.5,2.75,6,'darkwood',seed=15,props=((2,0),(4,0)))
bookcase(1.55,13.75,pi,1.5,2.75,6,'darkwood',seed=16,props=((3,0),)); bookcase(7.0,13.75,pi,1.4,2.75,6,'darkwood',seed=17,props=((2,0),))
for q,(a,b,c) in enumerate(PROPSL): prop(['globe','vase_blue','trophy','candle','clock','vase_white','statue','jar'][q%8],a,b,c,R.uniform(0,6),.9)
PROPSL.clear()
rug('rug2',2.0,6.6,9.7,12.9)
imp('SheenWoodLeatherSofa',4.25,0,9.55,0,.98,.3)
table(4.25,11.0,0,1.15,.62,.44,'darkwood','darkwood',.035,.06,.07); prop('globe',4.6,.44,11.0,.4,1.2); prop('book',4.0,.44,11.05,.2); prop('book',4.0,.472,11.05,.6); prop('teacup',4.2,.44,10.85)
# desk by the window
k.box('darkwood',3.4,5.2,.72,.765,12.55,13.35,b=.01); k.box('cloth_red',3.5,5.1,.765,.767,12.63,13.27,b=0,skip='-y')
for sx in(3.45,4.75): k.box('darkwood',sx,sx+.4,.06,.72,12.62,13.28,skip='+y,-y'); [ (k.box('darkwood',sx+.02,sx+.38,.1+j*.205,.29+j*.205,13.28,13.294,b=.003,skip='-z',lit='v'),k.ball('brass',sx+.2,.2+j*.205,13.305,.013,10)) for j in range(3)]
imp('IridescenceLamp',4.95,.765,12.85,0,.95,.5); lamp(4.95,1.12,12.85,14,r=.06); prop('book',3.75,.767,12.9,.3); prop('teacup',4.3,.767,12.8,.5); prop('typewriter',4.25,.767,13.05,pi)
dchair(4.3,12.3,0,'darkwood','cloth_red')
imp('AntiqueCamera',6.75,0,12.75,deg(215),.235,.45)
imp('SheenChair',2.25,0,12.2,deg(120),1.05,.28,remap={'fabric Mystere Mango Velvet':'fabric Mystere Peacock Velvet'}); imp('ChairDamaskPurplegold',6.55,0,10.4,deg(-90),1.05,1)
dome(4.25,11.0,2.25,H,'copper',.26,46); dome(2.4,9.4,2.45,H,'copper',.17,20); dome(6.3,9.4,2.45,H,'copper',.17,20); dome(6.5,12.3,2.45,H,'copper',.17,18)
floorlamp(1.5,12.0,1.55)
# rolling ladder
for dz in(-.2,.2): k.box('oakwood',7.2,7.24,0,.01,10+dz,10+dz+.01,b=0,lit='v'); k.tube('oakwood',[(7.12,0,11.6+dz),(7.60,2.68,11.6+dz)],.018,8)
for j in range(1,9): t=j/9; k.tube('oakwood',[(7.12+.48*t,2.68*t,11.4),(7.12+.48*t,2.68*t,11.8)],.012,8)
k.cyl('brass',7.63,2.62,8.6,13.4,.012,axis='z',seg=10)
fern(6.9,2.88,13.6,.8,31,'copper'); 

# ================= PLAYROOM =================
k.room='play'
rug('rugkids',-5.8,-2.6,9.6,12.8)
# teepee you can fly through
tx,tz=-6.75,12.55; ap=V(tx,2.0,tz); base=[V(tx+math.cos(a)*.95,0,tz+math.sin(a)*.95) for a in np.linspace(0,2*pi,7)[:-1]+.52]
for b in base: k.tube('oakwood',[b,b+(ap-b)*1.18],.016,8)
for i in range(6):
    if i in(5,2): continue # two open sides
    a,b=base[i],base[(i+1)%6]; n=8
    P=np.array([[ (a+(ap-a)*t*.96)*(1-u)+(b+(ap-b)*t*.96)*u + (ap*V(1,0,1)-(a+b)/2*V(1,0,1))*(.06*math.sin(pi*u)*math.sin(pi*t)) for u in np.linspace(0,1,n)] for t in np.linspace(0,1,n)]); k.grid('linen' if i%2 else 'cloth_mustard',P,double=True)
# block castle with a gate
def castle(cx,cz):
    c=['red','blue','yellow','green','cream']; q=0
    for sx in(-1,1):
        for j in range(5): k.box(c[(j+sx)%5],cx+sx*.52-.13,cx+sx*.52+.13,j*.2,j*.2+.198,cz-.13,cz+.13,b=.012)
        k.lathe('red',cx+sx*.52,1.0,cz,[(.17,0),(1e-4,.26)],4)
    k.box('yellow',cx-.39,cx+.39,.72,.86,cz-.1,cz+.1,b=.012); k.box('blue',cx-.13,cx+.13,.86,1.0,cz-.1,cz+.1,b=.012)
    k.lathe('green',cx,1.0,cz,[(.16,0),(1e-4,.24)],4)
castle(-1.35,12.6)
# cardboard tunnel
n=28; a=np.linspace(0,2*pi,n+1)
for r,fl in((.36,True),(.35,False)): P=np.array([[(-4.6+1.9*t,.362+math.sin(b)*r,13.05+math.cos(b)*r) for b in a] for t in np.linspace(0,1,6)]); k.solid=(r==.36); k.grid('card',P,closeu=True,flip=fl); k.solid=True
# bed
k.box('trim',-.95,.2,.18,.36,8.35,9.95,b=.012); k.box('trim',.13,.22,0,1.05,8.33,9.97,b=.014); k.box('trim',-.99,-.92,0,.58,8.33,9.97,b=.014)
P=[]; 
for y,o in((.36,0),(.5,.0),(.545,.03),(.55,.1)): P.append([(np.sign(math.cos(t))*abs(math.cos(t))**.3*(.565-o)-.37,y,-np.sign(math.sin(t))*abs(math.sin(t))**.3*(.79-o)+9.15) for t in np.linspace(0,2*pi,49)])
k.grid('cloth_blue',np.array(P),closeu=True); k.panel('cloth_blue',(-.85,.55,9.85),(1,0,0),(0,0,-1),.97,1.4); cushion(-.06,.68,9.15,.5,pi/2,-1.15,'linen'); 
# shelf with toys
for sy,sx in((.45,0),(.9,0)): k.box('oakwood',-4.9,-2.9,sy,sy+.03,8.27,8.6,skip='-z'); 
for sx in(-4.93,-3.9,-2.9): k.box('oakwood',sx,sx+.03,0,.93,8.27,8.6)
for q,(kd,x,y) in enumerate((('robot',-4.6,.93),('globe',-4.2,.93),('ball',-3.7,.93),('radio',-3.2,.93),('car',-4.6,.48),('robot',-4.15,.48),('blocks_s',-3.5,.48),('car',-3.15,.48),('ball',-4.5,0),('blocks_s',-3.3,0))): prop(kd,x,y,8.44,0,.8 if kd=='ball' else 1)
table(-6.6,9.4,0,.95,.6,.5,'pine','pine',.03,.05,.07); prop('mug',-6.9,.5,9.45); prop('robot',-6.4,.5,9.35,.6); prop('book',-6.65,.5,9.3,.3); imp('SpecularSilkPouf',-6.6,0,10.25,0,1.0,.07); imp('SpecularSilkPouf',-2.1,0,10.0,0,1.05,.07)
imp('ToyCar',-3.6,.10,10.9,.6,6.5,.10,only=['ToyCar','Glass']); imp('SheenChair',-.75,0,11.1,deg(-60),.95,.28)
for x,z in((-5.1,12.1),(-3.2,9.95),(-5.35,10.2)): prop('cone',x,.012,z)
for x,z,q in((-2.9,12.2,0),(-5.5,11.2,1)): prop('blocks',x,.012,z)
for q,(x,y,z,c) in enumerate(((-7.4,2.35,9.0,'red'),(-7.2,2.6,9.2,'yellow'),(-7.5,2.7,9.3,'blue'),(-.4,2.5,13.2,'green'),(-.25,2.75,13.0,'red'),(-.6,2.72,13.3,'yellow'))): prop('balloon_'+c,x,y,z)
# planets hung from the ceiling
for x,z,y,r,m in((-4.2,11.2,2.55,.17,'yellow'),(-3.75,11.45,2.45,.07,'blue'),(-4.75,10.9,2.6,.06,'red'),(-4.0,10.65,2.35,.09,'copper'),(-4.6,11.75,2.4,.085,'green'),(-3.4,10.85,2.6,.05,'cream')): k.ball(m,x,y,z,r,20); k.cyl('iron',x,z,y+r,3.4,.0025,seg=4,cap='')
globe(-6.2,2.5,9.6,3.4,.17,20); globe(-1.8,2.5,12.4,3.4,.17,20)
frame(4,-7.1,1.7,8.25,0,.7,.88,'cream'); frame(7,-3.9,1.75,8.25,0,.8,.95,'red'); frame(5,.25,1.8,9.15,-pi/2,.75,.9,'blue')
# toy railway (the train is moved by the game)
TR=(-4.2,11.2,2.25,1.95)
for r,m in((.055,'iron'),(-.055,'iron')): k.solid=False; k.tube(m,[(TR[0]+math.cos(t)*(TR[2]+r),.028,TR[1]+math.sin(t)*(TR[3]+r)) for t in np.linspace(0,2*pi,97)],.006,5); k.solid=True
for i in range(120): t=i*2*pi/120; k.solid=False; k.at(TR[0]+math.cos(t)*TR[2],0,TR[1]+math.sin(t)*TR[3],-t); k.box('oakwood',-.095,.095,.012,.022,-.013,.013,b=0,skip='-y',lit='v'); k.off(); k.solid=True

# ================= CONSERVATORY =================
k.room='sun'; x0,x1,z0,z1,H=ROOMS['sun']; h1=2.75 # roof falls from H at the house wall to h1 at the far side
ry=lambda x:H-(H-h1)*(x-x0)/(x1-x0)
def glaze(o,u,L,hf,n,trans=2.15,plinth=.55):
    o=V(*o);u=V(*u); nn=np.cross(u,V(0,1,0)); k.panel('brick',o,u,(0,1,0),L,plinth-.05)
    a=o+V(0,plinth-.05,0)-nn*.04; b=o+u*L+V(0,plinth,0)+nn*.1; k.box('stone',a[0],b[0],plinth-.05,plinth,a[2],b[2],b=.01)
    for i in range(n+1):
        c=o+u*(L*i/n); h=hf(c[0]); t=.035 if i%2==0 else .022; k.box('trim',c[0]-t,c[0]+t,plinth,h,c[2]-t,c[2]+t,b=.008,lit='v')
    for y in(plinth,trans):
        a=o+V(0,y,0)-nn*.025; b=o+u*L+V(0,y+.05,0)+nn*.025; k.box('trim',a[0],b[0],y,y+.05,a[2],b[2],b=.008,lit='v')
    hA,hB=hf(o[0]),hf((o+u*L)[0]); P=np.array([[o+V(0,plinth,0),o+u*L+V(0,plinth,0)],[o+V(0,hA,0),o+u*L+V(0,hB,0)]]); k.grid('glass',P,flip=(np.cross(u,V(0,1,0))@np.cross(P[0,1]-P[0,0],P[1,0]-P[0,0]))<0)
glaze((x0,0,z0),(1,0,0),x1-x0,ry,8); glaze((x1,0,z0),(0,0,1),z1-z0,ry,10); glaze((x1,0,z1),(-1,0,0),x1-x0,ry,8)
for i in range(11):
    z=z0+(z1-z0)*i/10; t=.03; P=np.array([[(x0,H,z-t),(x0,H,z+t),(x0,H-.09,z+t),(x0,H-.09,z-t),(x0,H,z-t)],[(x1,h1,z-t),(x1,h1,z+t),(x1,h1-.09,z+t),(x1,h1-.09,z-t),(x1,h1,z-t)]])
    for a in range(4): k.grid('trim',np.linspace(P[0,a:a+2],P[1,a:a+2],9))
for i in range(5): x=x0+(x1-x0)*i/4; k.box('trim',min(max(x-.03,x0),x1-.06),min(max(x+.03,x0+.06),x1),ry(x)-.07,ry(x),z0,z1,b=.006,lit='v')
P=np.array([[(x0,H,z0),(x0,H,z1)],[(x1,h1,z0),(x1,h1,z1)]]); k.grid('glass',P,flip=True)
for (x,z,h,sd,f) in((16.3,-4.8,2.3,41,palm),(11.4,-5.0,2.2,42,ficus),(16.4,1.9,2.2,43,ficus),(11.35,2.0,2.4,44,palm),(16.45,-1.6,1.7,45,palm),(13.9,-5.05,1.5,46,ficus),(13.8,2.05,1.6,47,palm)): f(x,z,h,sd,pr=.24,ph=.38,mat=['terracotta','ceramic','stone'][sd%3])
imp('DiffuseTransmissionPlant',12.6,0,-5.0,.5,1.0,.16,only=['base','leaves']); imp('DiffuseTransmissionPlant',15.1,0,-5.0,2.2,1.15,.16,only=['base','leaves']); imp('DiffuseTransmissionPlant',16.5,0,.3,3.4,1.1,.16,only=['base','leaves']); imp('DiffuseTransmissionPlant',12.6,0,2.05,1.2,.95,.16,only=['base','leaves']); imp('DiffuseTransmissionPlant',15.2,0,2.0,4,1.1,.16,only=['base','leaves'])
for i,(x,z) in enumerate(((12.3,-3.6),(14.6,-3.4),(12.4,.6),(15.2,.4),(13.8,-1.4))):
    y=1.95+.12*(i%3); [k.tube('iron',[(x+math.cos(a)*.12,y+.18,z+math.sin(a)*.12),(x,y+.75,z)],.003,4) for a in(0,2.1,4.2)]; k.cyl('iron',x,z,y+.75,ry(x)-.04,.003,seg=4,cap=''); fern(x,y,z,1.05,60+i,['terracotta','copper'][i%2],True)
table(13.7,-1.3,0,1.0,1.0,.72,'marbleb','iron',.03,.035,.1,apron=False)
for a in(.4,2.4,4.6): imp('SheenChair',13.7+math.sin(a)*1.05,0,-1.3+math.cos(a)*1.05,a+pi,.95,.28)
imp('GlassVaseFlowers',13.7,.72,-1.3,2,1.3,1,only=['Flowers','GlassTransmission']); prop('teapot',13.45,.72,-1.15,.5); prop('teacup',13.4,.72,-1.5); prop('teacup',14.0,.72,-1.05); prop('plate',13.95,.72,-1.55)
imp('pc_bench_wooden_01',16.35,0,-3.2,pi/2,1.25,1)
for i,(x,z) in enumerate(((12.0,-4.95),(13.2,-5.15),(14.5,-5.1),(15.7,-5.1),(16.55,-3.95),(16.55,-.6),(16.5,1.1),(14.5,2.2),(12.1,2.2))): prop('flowerpot',x,0,z,i,1.25+.2*(i%2))
for i in range(6): prop(['flowerpot','jar','vase_blue'][i%3],11.35+i*.9,.55,-5.42 if i%2 else 2.42,0,.8)
# patio outside the windows
k.room='out'; k.solid=False; k.panel('patio',(-12,-.12,-5.75),(1,0,0),(0,0,-1),32,2.6); k.solid=True

# ================= game data =================
SPAWN=[(-6,2.3,3.8),(6,2.4,-3.5),(-1,2.5,4.0),(0,2.6,-4.2),(2.5,2.6,-1.2),(-7.2,1.7,6.9),(6.8,1.7,6.9),(9.375,1.6,-4.6),(9.375,1.6,3.6),(-5.2,2.0,10.0),(-1.6,2.1,11.3),(2.6,2.1,10.8),(6.2,2.1,11.9),(12.0,1.6,-2.2),(15.6,1.6,.9)]
NODES=[(-6,2.2,3.2),(-6.2,2.4,-3.8),(-2.6,2.3,-4.1),(-2.6,2.2,.6),(-2.6,2.0,3.9),(.6,2.4,1.6),(1.6,2.3,-3.8),(4.6,2.2,-3.6),(4.8,1.9,2.6),(6.9,1.8,-3.6),(6.6,2.4,-.9),(-5.15,1.5,4.9),(.55,1.6,4.9),
 (-5.15,1.5,6.4),(.55,1.6,6.6),(-6.15,1.45,7.2),(-1.75,1.45,7.2),(3.15,1.5,7.2),(6.8,1.5,7.2),(9.375,1.5,6.9),(9.375,1.5,4.4),(9.375,1.5,1.6),(9.375,1.5,.6),(9.375,1.5,-1.4),(9.375,1.5,-3.5),(8.6,1.6,-3.6),(10.1,1.5,-3.5),(10.1,1.5,.6),
 (-6.15,1.5,8.9),(-1.75,1.5,8.9),(-6.0,1.8,11.1),(-3.6,1.7,9.8),(-3.0,1.8,12.3),(-.8,1.6,10.95),(1.3,1.6,10.95),(3.15,1.6,8.9),(6.8,1.6,8.9),(2.6,1.7,11.0),(5.6,1.75,11.7),(6.8,1.7,11.0),
 (11.5,1.5,-3.5),(11.5,1.5,.6),(13.6,1.7,-3.4),(15.4,1.7,-2.6),(15.3,1.6,.6),(13.3,1.7,.9)]
PICK=[('repair',(-4.85,1.45,-2.6)),('rocket',(9.375,1.35,6.875)),('boost',(9.375,1.35,-.4)),('repair',(4.25,1.35,10.2)),('boost',(-3.65,.36,13.05)),('rocket',(-1.35,.4,12.6)),('boost',(-.8,.38,-2.5)),('repair',(13.7,1.6,-1.3)),('boost',(-6.75,.7,12.55)),('rocket',(1.95,1.4,6.875)),('repair',(4.6,2.1,1.0))]
PICK+=[('power',p) for p in ((-6,2.15,3.0),(1.6,2.2,-3.6),(2.9,2.3,2.4),(-1.75,1.5,7.2),(9.375,1.5,-2.9),(-3.6,1.75,9.9),(5.6,1.8,11.7),(15.0,1.7,-2.6))] # parcels
FIX=dict(fan=[4.6,3.25,1.0,.85],train=list(TR),fire=[7.55,.2,.9],sun=[-6,9,-17],clock=[8.47,0,.5])
