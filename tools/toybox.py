"""One texture sheet for everything on the army men's battlefield: wood, paint, cardboard, books, cards, dominoes, a ruler and signs drawn in crayon.
All artwork is drawn here from scratch. Writes out/assets/tex/toybox_c.webp and out/assets/army/toybox.json (where each piece sits, 0 to 1)."""
import cairocffi as C, numpy as np, cv2, json, math, os
W,H=4096,2048; rng=np.random.default_rng(7); img=np.zeros((H,W,3),np.float32); R={}
def noise(h,w,f,seed=0):
    r=np.random.default_rng(seed).random((max(2,int(h/f)+3),max(2,int(w/f)+3))).astype(np.float32); return cv2.resize(r,(int((r.shape[1])*f),int((r.shape[0])*f)),interpolation=cv2.INTER_CUBIC)[int(f):int(f)+h,int(f):int(f)+w]
def fbm(h,w,f,n=4,seed=0): return sum(noise(h,w,max(1.5,f/2**i),seed+i)*.5**i for i in range(n))/sum(.5**i for i in range(n))
def hexc(c): return np.array([int(c[i:i+2],16)/255 for i in(1,3,5)],np.float32)
def put(n,x,y,a): h,w=a.shape[:2]; img[y:y+h,x:x+w]=np.clip(a,0,1); R[n]=[round(v,6) for v in((x+1.5)/W,(y+1.5)/H,(x+w-1.5)/W,(y+h-1.5)/H)]
def canvas(w,h,bg=None):
    s=C.ImageSurface(C.FORMAT_ARGB32,w,h); c=C.Context(s)
    if bg: c.set_source_rgb(*hexc(bg)); c.paint()
    return s,c
def arr(s): a=np.frombuffer(s.get_data(),np.uint8).reshape(s.get_height(),s.get_stride()//4,4)[:,:s.get_width(),:3][...,::-1].astype(np.float32)/255; return a.copy()
def text(c,t,x,y,size,font='sans-serif',bold=True,align=.5,col='#000000',it=False): c.select_font_face(font,C.FONT_SLANT_ITALIC if it else C.FONT_SLANT_NORMAL,C.FONT_WEIGHT_BOLD if bold else C.FONT_WEIGHT_NORMAL); c.set_font_size(size); e=c.text_extents(t); c.set_source_rgb(*hexc(col)); c.move_to(x-e[2]*align-e[0],y); c.show_text(t)
def wear(a,k=.05,seed=0): h,w=a.shape[:2]; n=fbm(h,w,90,5,seed); f=noise(h,w,2.2,seed+9); return a*(1-k*.8+k*1.6*n[...,None])*(1-k*.35+k*.7*f[...,None])
# ---------- wood: long grain along x, about 3000 dots a metre ----------
def wood(w,h,a,b,seed,ringf=26):
    y,x=np.mgrid[0:h,0:w].astype(np.float32); warp=noise(h,w,420,seed)*70+noise(h,w,130,seed+1)*16; r=(y+warp+x*.012)/ringf; g=.5+.5*np.sin(r*2*math.pi+np.sin(r*.7)*2); g=g**1.6; fib=cv2.resize(np.random.default_rng(seed+2).random((h,w//46+2)).astype(np.float32),(w,h),interpolation=cv2.INTER_LINEAR); fib=cv2.GaussianBlur(fib,(0,0),.7); big=fbm(h,w,500,3,seed+3)
    t=np.clip(g*.62+(fib-.5)*.55+(big-.5)*.5,0,1)[...,None]; o=hexc(a)*(1-t)+hexc(b)*t; pores=(cv2.resize(np.random.default_rng(seed+5).random((h,w//22+2)).astype(np.float32),(w,h),interpolation=cv2.INTER_LINEAR)>.955)[...,None]; return o*(1-.22*pores)
put('beech',0,0,wood(2048,700,'#d9b184','#b98653',3)); put('dark',0,704,wood(1400,420,'#8a5a35','#5a351d',21,20))
a=np.ones((420,1100,3),np.float32)*.93; g=wood(1100,420,'#ffffff','#e2e2e2',33); s=noise(420,1100,3,5); ch=(fbm(420,1100,60,5,91)>.735)[...,None]; put('paint',1404,704,np.where(ch,a*g*.80,a*g)*(.97+.05*s[...,None]))
# ---------- corrugated cardboard ----------
def card(w,h,seed=0):
    x=np.arange(w,dtype=np.float32); fl=.5+.5*np.sin(x*2*math.pi/17); a=np.tile(hexc('#b98c5c'),(h,w,1)); n=fbm(h,w,200,5,seed); f=noise(h,w,1.8,seed+4); return a*(.90+.10*n+.05*fl[None]+.10*(f-.5))[...,None]
put('card',2052,0,card(1000,700,3))
# crayon lettering
LET={'K':[[(0,0),(0,1)],[(.8,0),(.05,.55),(.85,1)]],'E':[[(.8,0),(0,.02),(0,1),(.85,.97)],[(0,.5),(.65,.47)]],'P':[[(0,1),(0,0),(.7,.05),(.8,.28),(.6,.5),(0,.52)]],'O':[[(.45,0),(.08,.2),(0,.55),(.2,.95),(.6,1),(.88,.7),(.85,.25),(.5,0)]],'U':[[(0,0),(.03,.75),(.3,1),(.65,.95),(.82,.6),(.82,0)]],'T':[[(0,.02),(.9,0)],[(.45,0),(.47,1)]],'N':[[(0,1),(.02,0),(.75,1),(.78,0)]],'C':[[(.8,.12),(.45,0),(.08,.25),(0,.6),(.25,.97),(.8,.88)]],'A':[[(0,1),(.4,0),(.85,1)],[(.15,.65),(.68,.62)]],'S':[[(.8,.1),(.4,0),(.08,.2),(.25,.45),(.65,.55),(.8,.8),(.45,1),(0,.88)]],'R':[[(0,1),(0,0),(.68,.05),(.75,.3),(.5,.5),(0,.52)],[(.35,.52),(.82,1)]],'M':[[(0,1),(.05,0),(.42,.6),(.82,0),(.9,1)]],'Y':[[(0,0),(.4,.5),(.85,0)],[(.4,.5),(.35,1)]],'L':[[(0,0),(.02,1),(.75,.97)]],'!':[[(.2,0),(.22,.68)],[(.2,.92),(.24,.98)]],'B':[[(0,1),(0,0),(.6,.05),(.65,.35),(0,.48)],[(0,.48),(.75,.58),(.72,.95),(0,1)]],'I':[[(.3,0),(.3,1)]],'G':[[(.8,.15),(.4,0),(.03,.35),(.1,.85),(.5,1),(.82,.8),(.8,.55),(.5,.55)]],'H':[[(0,0),(.02,1)],[(.78,0),(.8,1)],[(0,.5),(.8,.48)]],'Q':[[(.45,0),(.08,.2),(0,.55),(.2,.95),(.6,1),(.88,.7),(.85,.25),(.5,0)],[(.55,.7),(.95,1.08)]]}
def crayon(a,strokes,col,wd=20,seed=0,k=.9):
    h,w=a.shape[:2]; s,c=canvas(w,h); r=np.random.default_rng(seed); c.set_line_cap(C.LINE_CAP_ROUND); c.set_line_join(C.LINE_JOIN_ROUND)
    for _ in range(3):
        for st in strokes:
            c.set_line_width(wd*r.uniform(.45,.75)); c.set_source_rgba(1,1,1,.62); p=[(x+r.normal(0,wd*.13),y+r.normal(0,wd*.13)) for x,y in st]; c.move_to(*p[0])
            for i in range(1,len(p)): q=p[i-1]; m=((q[0]+p[i][0])/2,(q[1]+p[i][1])/2); c.curve_to(q[0]*.5+m[0]*.5,q[1]*.5+m[1]*.5,m[0]*.5+p[i][0]*.5,m[1]*.5+p[i][1]*.5,*p[i])
            c.stroke()
    m=np.frombuffer(s.get_data(),np.uint8).reshape(h,s.get_stride()//4,4)[:,:w,3].astype(np.float32)/255; tex=noise(h,w,2.6,seed+3)*.6+noise(h,w,7,seed+4)*.4; m=np.clip(m*1.5-np.clip((tex-.42)*3.2,0,1)*.75,0,1)[...,None]*k; return a*(1-m)+hexc(col)*m
def word(t,x,y,h,seed=0,tilt=0):
    r=np.random.default_rng(seed); L=[]
    for ch in t:
        if ch==' ': x+=h*.45; continue
        sc=h*r.uniform(.9,1.08); dy=r.normal(0,h*.04); L+=[[(x+p*sc*.68,y+dy+q*sc+tilt*x) for p,q in st] for st in LET[ch]]; x+=sc*(.36 if ch in'!I' else .82)
    return L
def sign(n,x,y,lines,extra=None,seed=0):
    a=card(1040,264,seed+20)
    for t,px,py,h,col in lines: a=crayon(a,word(t,px,py,h,seed),col,21,seed); seed+=1
    if extra: a=extra(a)
    put(n,x,y,a)
def catno(a): # a cat's face with a line through it
    cx,cy=880,136; face=[[(cx-70,cy-20),(cx-72,cy-88),(cx-34,cy-58),(cx+30,cy-58),(cx+70,cy-90),(cx+70,cy-18),(cx+48,cy+48),(cx,cy+66),(cx-50,cy+46),(cx-70,cy-20)],[(cx-30,cy-10),(cx-29,cy-4)],[(cx+30,cy-10),(cx+31,cy-4)],[(cx-10,cy+18),(cx+10,cy+18),(cx,cy+28),(cx,cy+38)],[(cx-34,cy+20),(cx-100,cy+10)],[(cx+34,cy+20),(cx+100,cy+8)]]; a=crayon(a,face,'#d9741c',13,8); t=np.linspace(0,2*math.pi,22); return crayon(a,[[(cx+math.cos(q)*112,cy-6+math.sin(q)*112) for q in t],[(cx-78,cy-84),(cx+80,cy+74)]],'#c4201a',17,9)
def star(a): cx,cy=952,132; p=[(cx+math.sin(i*math.pi*.8)*78,cy-math.cos(i*math.pi*.8)*78) for i in range(6)]; return crayon(a,[p],'#2d6b2f',18,12)
sign('sign0',3056,0,[('NO CATS',50,62,140,'#1f3f9a')],catno,1); sign('sign1',3056,268,[('ARMY ONLY',34,74,116,'#2f6b2c')],star,4); sign('sign2',3056,536,[('KEEP OUT!',70,58,150,'#b3241c')],None,7)
# ---------- ruler ----------
s,c=canvas(2044,200); r=arr(s)*0+wood(2044,200,'#ecd3a0','#d9b777',61,40); s,c=canvas(2044,200); c.set_source_surface(C.ImageSurface.create_for_data(bytearray(np.dstack([np.clip(r[...,::-1]*255,0,255).astype(np.uint8),np.full((200,2044),255,np.uint8)]).tobytes()),C.FORMAT_ARGB32,2044,200)); c.paint()
px=2044/31; c.set_source_rgb(.12,.09,.07)
for i in range(301): x=px*.5+i*px/10; L=78 if i%10==0 else 56 if i%5==0 else 36; c.rectangle(x-(1.7 if i%10==0 else 1.1),0,3.4 if i%10==0 else 2.2,L); c.fill()
for i in range(31): text(c,str(i),px*.5+i*px,122,38)
text(c,'PROPELLER & SONS   SCHOOL RULE   30 cm',1022,178,30,'serif',False,col='#5a2f1a'); put('ruler',0,1128,wear(arr(s),.06,3))
# ---------- playing cards (own designs): 252 x 352 dots each ----------
def suit(c,k,x,y,z,flip=False):
    c.save(); c.translate(x,y); c.scale(z,-z if flip else z); c.set_source_rgb(*hexc('#b8201c' if k in'hd' else '#1a1a1e')); c.new_path()
    if k=='d': c.move_to(0,-1); c.curve_to(.25,-.5,.45,-.25,.72,0); c.curve_to(.45,.25,.25,.5,0,1); c.curve_to(-.25,.5,-.45,.25,-.72,0); c.curve_to(-.45,-.25,-.25,-.5,0,-1); c.fill()
    elif k=='h': c.move_to(0,.95); c.curve_to(-.3,.45,-1,.1,-.92,-.42); c.curve_to(-.85,-.95,-.2,-1,0,-.45); c.curve_to(.2,-1,.85,-.95,.92,-.42); c.curve_to(1,.1,.3,.45,0,.95); c.fill()
    elif k=='s': c.move_to(0,-1); c.curve_to(.3,-.5,1,-.1,.88,.38); c.curve_to(.78,.75,.25,.75,.1,.42); c.line_to(.28,1); c.line_to(-.28,1); c.line_to(-.1,.42); c.curve_to(-.25,.75,-.78,.75,-.88,.38); c.curve_to(-1,-.1,-.3,-.5,0,-1); c.fill()
    else:
        for q,w in((0,-.5),(-.48,.2),(.48,.2)): c.arc(q,w,.43,0,7); c.fill()
        c.move_to(0,-.1); c.line_to(.26,1); c.line_to(-.26,1); c.close_path(); c.fill()
    c.restore()
PIP={7:[(-1,-1),(-1,0),(-1,1),(1,-1),(1,0),(1,1),(0,-.5)],5:[(-1,-1),(-1,1),(1,-1),(1,1),(0,0)],9:[(-1,-1),(-1,-.33),(-1,.33),(-1,1),(1,-1),(1,-.33),(1,.33),(1,1),(0,0)],3:[(0,-1),(0,0),(0,1)]}
def pcard(k,v):
    s,c=canvas(252,352,'#f3eee2')
    for f in(0,1): c.save(); c.translate(252*f,352*f); c.rotate(math.pi*f); text(c,v,24,44,38,'serif'); suit(c,k,24,66,13); c.restore()
    if v=='A': suit(c,k,126,176,62)
    else:
        for x,y in PIP[int(v)]: suit(c,k,126+x*48,176+y*92,24,y>0)
    return wear(arr(s),.05,ord(k))
for i,(k,v) in enumerate((('h','A'),('s','7'),('d','9'),('c','5'),('s','A'),('h','3'))): put(f'pc{i}',2052+i*256,1128,pcard(k,v))
s,c=canvas(252,352,'#f3eee2'); c.rectangle(16,16,220,320); c.set_source_rgb(*hexc('#8c1f24')); c.fill(); c.set_source_rgb(*hexc('#e9c9a6')); c.set_line_width(2.4)
for i in range(-20,40): c.move_to(16+i*18,16); c.line_to(16+i*18+320,336); c.move_to(236-i*18,16); c.line_to(236-i*18-320,336)
c.save(); c.rectangle(24,24,204,304); c.clip(); c.stroke(); c.restore(); c.arc(126,176,46,0,7); c.set_source_rgb(*hexc('#8c1f24')); c.fill_preserve(); c.set_source_rgb(*hexc('#e9c9a6')); c.set_line_width(4); c.stroke(); text(c,'T',126,200,68,'serif',col='#e9c9a6'); put('pcb',2052+6*256,1128,wear(arr(s),.05,77))
# ---------- dominoes 124 x 248 ----------
def dom(a,b):
    s,c=canvas(124,248,'#17181b')
    for q,n in enumerate((a,b)):
        cy=62+124*q
        for x,y in {0:[],1:[(0,0)],2:[(-1,-1),(1,1)],3:[(-1,-1),(0,0),(1,1)],4:[(-1,-1),(1,1),(-1,1),(1,-1)],5:[(-1,-1),(1,1),(-1,1),(1,-1),(0,0)],6:[(-1,-1),(1,1),(-1,1),(1,-1),(-1,0),(1,0)]}[n]: c.arc(62+x*32,cy+y*34,10.5,0,7); c.set_source_rgb(*hexc('#f2efe6')); c.fill()
    c.rectangle(12,122,100,4); c.set_source_rgb(*hexc('#c9a24b')); c.fill(); return wear(arr(s),.05,a*7+b)
for i,(a,b) in enumerate(((6,4),(3,5),(1,2),(5,5),(2,6),(4,0),(3,3),(6,1))): put(f'do{i}',i*128,1332,dom(a,b))
# ---------- alphabet blocks 200 x 200 ----------
def abc(t,col,seed):
    a=wood(200,200,'#e2bd8f','#c79a66',seed,18); s,c=canvas(200,200); c.set_line_width(11); c.rectangle(17,17,166,166); c.set_source_rgba(1,1,1,1); c.stroke(); c.set_line_width(4); c.rectangle(30,30,140,140); c.stroke(); c.select_font_face('serif',C.FONT_SLANT_NORMAL,C.FONT_WEIGHT_BOLD); c.set_font_size(148); e=c.text_extents(t); c.move_to(100-e[2]/2-e[0],100-e[3]/2-e[1]); c.show_text(t); m=np.frombuffer(s.get_data(),np.uint8).reshape(200,s.get_stride()//4,4)[:,:200,3].astype(np.float32)/255; m=(m*(fbm(200,200,26,4,seed)<.70))[...,None]*.93; return a*(1-m)+hexc(col)*m
for i,(t,k) in enumerate(zip('ACTRWPBZ','#b3241c #1f5aa6 #2d7a3a #d08a18 #1f5aa6 #b3241c #2d7a3a #7a3a94'.split())): put(f'ab{i}',1028+i*204 if i<5 else 1028+(i-5)*204,1332 if i<5 else 1536,abc(t,k,200+i))
# ---------- book covers 340 x 480, spines 80 x 480 ----------
def cover(bg,ttl,sub,fn,seed):
    s,c=canvas(340,480,bg); c.set_source_rgba(1,.92,.7,.85); c.set_line_width(3); c.rectangle(14,14,312,452); c.stroke(); fn(c); y=74
    for w in ttl: text(c,w,170,y,min(50,262/max(1,len(w))*1.42),'serif',col='#f6e7c2'); y+=50
    text(c,sub,170,446,20,'serif',False,col='#f6e7c2',it=True); return wear(arr(s),.13,seed)
def moon(c): c.arc(170,300,76,0,7); c.set_source_rgb(*hexc('#f0dca0')); c.fill(); c.arc(200,282,66,0,7); c.set_source_rgb(*hexc('#1d3557')); c.fill(); [ (c.arc(x,y,3.4,0,7),c.set_source_rgb(1,1,.9),c.fill()) for x,y in((70,220),(270,250),(90,370),(255,380),(150,205),(290,330))]
def boat(c): c.set_source_rgb(*hexc('#f6e7c2')); c.move_to(165,200); c.line_to(165,330); c.line_to(80,330); c.close_path(); c.fill(); c.move_to(177,225); c.line_to(177,330); c.line_to(250,330); c.close_path(); c.fill(); c.move_to(60,345); c.line_to(280,345); c.line_to(245,390); c.line_to(95,390); c.close_path(); c.fill()
def snail(c): c.set_source_rgb(*hexc('#f6e7c2')); c.set_line_width(12); c.set_line_cap(C.LINE_CAP_ROUND); [c.line_to(170+math.cos(t)*t*5.6,290+math.sin(t)*t*5.6) for t in np.linspace(.4,12.5,90)]; c.stroke(); c.move_to(80,368); c.line_to(270,368); c.curve_to(300,360,296,320,300,300); c.stroke()
def bee(c): c.set_source_rgb(*hexc('#f0c33c')); c.save(); c.translate(170,300); c.scale(1.4,1); c.arc(0,0,58,0,7); c.restore(); c.fill(); c.set_source_rgb(*hexc('#2a1c10')); [ (c.rectangle(x,246,18,108),c.fill()) for x in(118,158,198)]; c.set_source_rgba(1,1,1,.8); c.arc(140,226,34,0,7); c.fill(); c.arc(200,226,34,0,7); c.fill()
def king(c): c.set_source_rgb(*hexc('#e8bb55')); c.move_to(90,350); [c.line_to(*q) for q in((80,230),(130,290),(170,205),(210,290),(260,230),(250,350))]; c.close_path(); c.fill()
def tree(c): c.set_source_rgb(*hexc('#e9dcae')); [ (c.move_to(170,190+i*46),c.line_to(170+50+i*22,270+i*46),c.line_to(170-50-i*22,270+i*46),c.close_path(),c.fill()) for i in range(3)]; c.rectangle(158,360,24,40); c.fill()
BK=[('#1d3557',('THE MOON','UNDER','THE BED'),'bedtime stories',moon),('#7a2320',('THE','PAPER BOAT'),'a tale of the bath',boat),('#2f5d3a',('SNAIL','GOES FIRST'),'a very slow race',snail),('#c07a1c',('A BEE','IN MY SOUP'),'poems for lunch',bee),('#4a2a5e',('KING OF','CRUMBS'),'the great picnic war',king),('#23585c',('THE LAST','TALL TREE'),'an adventure',tree)]
for i,b in enumerate(BK): put(f'bk{i}',1716+i*344,1540,cover(*b,40+i)); s,c=canvas(70,480,b[0]); c.save(); c.translate(35,240); c.rotate(math.pi/2); text(c,' '.join(b[1]),0,11,28 if len(' '.join(b[1]))<18 else 22,'serif',col='#f6e7c2'); c.restore(); [ (c.rectangle(0,y,70,5),c.set_source_rgb(*hexc('#d9b96a')),c.fill()) for y in(22,34,440,452)]; put(f'sp{i}',[3782,3854,3926,3998,1640,3900][i],1540 if i<5 else 820,wear(arr(s),.12,50+i))
y=np.arange(160,dtype=np.float32); pg=np.tile((.86+.10*np.sin(y*1.9)+.06*np.random.default_rng(5).random(160).astype(np.float32))[:,None,None],(1,420,1))*hexc('#efe3c6'); put('pages',0,1584,pg)
# an open page of "text"
s,c=canvas(300,420,'#efe6d0'); c.set_source_rgba(.2,.17,.14,.75); r=np.random.default_rng(3)
for i in range(24):
    x=26; yy=48+i*14.5
    while x<262: w=r.uniform(9,30); c.rectangle(x,yy,min(w,270-x),4.2); x+=w+6
c.fill(); put('page',424,1584,wear(arr(s),.05,8))
# dice, coin, button and label bits
s,c=canvas(384,128,'#f1ece0')
for f,L in enumerate(([(0,0)],[(-1,-1),(0,0),(1,1)],[(-1,-1),(1,1),(-1,1),(1,-1),(-1,0),(1,0)])): [ (c.arc(64+128*f+x*34,64+y*34,12,0,7),c.set_source_rgb(*hexc('#b3241c' if len(L)==1 else '#1b1b1f')),c.fill()) for x,y in L]
put('dice',0,1750,arr(s)); R.pop('dice'); [R.__setitem__(f'di{f}',[(f*128+2)/W,1752/H,(f*128+126)/W,1876/H]) for f in range(3)]
s,c=canvas(200,200,'#b08d4a'); c.arc(100,100,96,0,7); c.set_source_rgb(*hexc('#c9a55c')); c.fill(); c.arc(100,100,84,0,7); c.set_source_rgb(*hexc('#8c6a30')); c.set_line_width(5); c.stroke(); text(c,'5',100,140,112,'serif',col='#8c6a30'); put('coin',728,1584,wear(arr(s),.16,4))
s,c=canvas(300,120,'#f0e9da'); c.rectangle(0,0,300,14); c.set_source_rgb(*hexc('#1a1a1e')); c.fill(); c.rectangle(0,106,300,14); c.fill(); text(c,'SCRIBBLE',150,62,44); text(c,'wax crayon',150,90,24,bold=False); put('crlab',728,1790,wear(arr(s),.05,4))
s,c=canvas(420,150,'#e9e2d2'); c.set_source_rgb(*hexc('#b3241c')); c.rectangle(0,0,420,34); c.fill(); text(c,"LITTLE STOMPERS",210,82,38,'serif',col='#2a2320'); text(c,"children's boots   size 27",210,120,24,bold=False,col='#2a2320'); put('shoe',0,1882,wear(arr(s),.05,6))
put('white',1040,1790,np.ones((120,120,3),np.float32)*(.96+.04*noise(120,120,3,2))[...,None]); put('felt',1170,1790,np.ones((240,240,3),np.float32)*(.72+.36*noise(240,240,2.2,12)*.6+.2*noise(240,240,9,13))[...,None])
print('used',sorted(R)); os.makedirs('out/assets/tex',exist_ok=True); os.makedirs('out/assets/army',exist_ok=True); cv2.imwrite('out/assets/tex/toybox_c.webp',(np.clip(img,0,1)[...,::-1]*255).round().astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,86]); json.dump(R,open('out/assets/army/toybox.json','w'),separators=(',',':')); cv2.imwrite('prev/tb.jpg',cv2.resize((np.clip(img,0,1)[...,::-1]*255).astype(np.uint8),(2048,1024),interpolation=cv2.INTER_AREA),[1,86])
