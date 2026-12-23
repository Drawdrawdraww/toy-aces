"""Builds the game's surface textures from CC0/MIT photo sources plus drawn patterns. Output: tex/*.webp"""
import numpy as np, cv2, cairocffi as cairo, math, sys
R='raw/tex/'; O='tex/'
rs=np.random.RandomState(7)
def save(n,im,q=88): cv2.imwrite(O+n+'.webp',np.clip(im,0,255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,q])
def load(n,s=None,g=False):
    im=cv2.imread(R+n,0 if g else 1).astype(np.float32)
    if s: im=cv2.resize(im,s if isinstance(s,tuple) else (s,s),interpolation=cv2.INTER_AREA)
    return im
def noise(h,w,beta=2.0,seed=0,ax=1,ay=1,lo=0):
    r=np.random.RandomState(seed); f=np.fft.rfft2(r.randn(h,w))
    fy=np.fft.fftfreq(h)[:,None]*h*ay; fx=np.fft.rfftfreq(w)[None]*w*ax
    k=np.sqrt(fx*fx+fy*fy); k[0,0]=1; a=k**(-beta/2); a[k<lo]=0; a[0,0]=0
    n=np.fft.irfft2(f*a,(h,w)); n-=n.mean(); return (n/n.std()).astype(np.float32)
def normal(h,s=1.0):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*s; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*s
    n=np.dstack([-dx,dy,np.ones_like(h)]); n/=np.linalg.norm(n,axis=2,keepdims=True); return (n*.5+.5)[:,:,::-1]*255
def lum(im): return im@np.array([.11,.59,.30],np.float32)
def retone(im,dark,light,sat=.35,gam=1.0,lo=2,hi=98):
    l=lum(im); a,b=np.percentile(l,[lo,hi]); t=np.clip((l-a)/(b-a),0,1.12)**gam
    base=np.array(dark,np.float32)[::-1]*(1-t[...,None])+np.array(light,np.float32)[::-1]*t[...,None]
    ch=im/(l[...,None]+1e-3); ch/=ch.mean((0,1),keepdims=True); return base*(1-sat+sat*ch)
# --- wood ---
p=load('Parquet_flooring_05_Color.png'); 
# per-plank variation is kept from the photo; low contrast is stretched to look like real oak
save('oak_c',cv2.resize(retone(p,(118,78,46),(214,168,118),.5,.85),(2048,2048)),86)
save('dark_c',cv2.resize(retone(p,(38,22,14),(118,74,46),.5,.9),(1024,1024)),88)
save('walnut_c',cv2.resize(retone(p,(62,36,22),(158,104,66),.55,.9),(1024,1024)),88)
save('oak_n',load('Parquet_flooring_05_Normal.png',1024),88)
r=load('Parquet_flooring_05_Roughness.png',1024,True); r=(r-r.mean())/r.std()
sm=noise(1024,1024,2.4,3); save('oak_r',95+r*13+sm*9+np.clip(noise(1024,1024,1.2,4,1,6),0,9)*4,86)
h=load('hardwood2_diffuse.jpg'); save('pine_c',retone(h,(120,82,50),(236,200,152),.6,1.0),84)
hb=load('hardwood2_bump.jpg',(1024,512),True)/255; save('pine_n',normal(cv2.GaussianBlur(hb,(0,0),.6)+lum(load('hardwood2_diffuse.jpg',(1024,512)))/255*.25,2.2),88)
hr=load('hardwood2_roughness.jpg',(1024,512),True); save('pine_r',90+(hr-hr.mean())*.6+noise(512,1024,2.2,8)*8,86)
b=load('WoodFloor043_1K_Color.jpg'); save('beam_c',retone(b,(52,32,20),(150,104,68),.5,.95),86); save('beam_n',load('WoodFloor043_1K_Normal.jpg'),86)
# --- brick, tile, marble ---
save('brick_c',load('brick_diffuse.jpg')*np.array([.86,.9,.93],np.float32),82); bb=load('brick_bump.jpg',None,True)/255; save('brick_n',normal(cv2.GaussianBlur(bb,(0,0),1.0),3.0),84)
save('tile_c',load('Tiles036_1K_Color.jpg',512)*1.12,86); save('tile_n',load('Tiles036_1K_Normal.jpg',512),88); save('tile_r',load('Tiles036_1K_Roughness.jpg',512,True),86)
N=1024
# leaf: midrib along V, side veins, darker toward the base
yy,xx=np.mgrid[0:512,0:256].astype(np.float32); u=np.abs(xx/255-.5)*2; v=1-yy/511
vein=np.exp(-(u/.035)**2)+.55*np.exp(-((((v*9-u*2.2)%1)-.5)/.07)**2)*(1-u*.6); base=np.array([44,104,56],np.float32)*(.72+.35*v[...,None])
save('leaf_c',(base*(1+noise(512,256,1.8,90)*.07)[...,None])*(1-vein[...,None]*.0)+vein[...,None]*np.array([40,58,48],np.float32),88)
def marble(seed,base=(238,236,232)):
    w1=noise(N,N,3.2,seed)*46; w2=noise(N,N,3.0,seed+1)*46; y,x=np.mgrid[0:N,0:N].astype(np.float32); out=np.zeros((N,N),np.float32)
    for i,(a,sc,wd) in enumerate([(1,1,.030),(2,3,.018),(3,5,.010)]):
        n=noise(N,N,2.7,seed+5+i,1,1); n=cv2.remap(n,(x+w1)%N,(y+w2)%N,cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
        m=np.clip(noise(N,N,3.2,seed+20+i)*.5+.5,0,1.3); out+=np.exp(-np.abs(n)/(wd*2.6))*m*(.62/a)
    cloud=np.clip(noise(N,N,3.0,seed+40),-2,2)*3.2
    im=np.array(base,np.float32)[::-1]+cloud[...,None]; v=np.clip(out,0,1)[...,None]; return im*(1-v*.62)+np.array([118,112,108],np.float32)*v*.62
mb=load('Marble006_1K_Color.jpg'); save('marbleb_c',mb,86)
l=np.clip((mb.mean(2)/255-.04)/.5,0,1)**.8; save('marble_c',np.array([228,234,238],np.float32)*(1-l[...,None]*.75)+np.array([120,124,130],np.float32)*l[...,None]*.75,88)
# checkerboard conservatory floor: 4x4 tiles, grout lines, tiny tilt per tile
T=4; ts=N//T; ck=np.zeros((N,N,3),np.float32); hh=np.zeros((N,N),np.float32); rr=np.full((N,N),46,np.float32)
mb2=np.clip(mb*1.05+6,0,255); mw2=marble(77,(226,219,206))
for j in range(T):
    for i in range(T):
        src=(mw2 if (i+j)%2 else mb2); ox,oy=rs.randint(0,N-ts,2); s=np.rot90(src[oy:oy+ts,ox:ox+ts],rs.randint(4)); ck[j*ts:(j+1)*ts,i*ts:(i+1)*ts]=s*(1+rs.uniform(-.05,.05))
        gx,gy=np.meshgrid(np.linspace(-1,1,ts),np.linspace(-1,1,ts)); hh[j*ts:(j+1)*ts,i*ts:(i+1)*ts]=gx*rs.uniform(-1,1)*.4+gy*rs.uniform(-1,1)*.4
d=np.minimum(np.arange(N)%ts,ts-1-np.arange(N)%ts); g=(np.minimum(d[None],d[:,None])<2.5); e=np.clip(np.minimum(d[None],d[:,None])/7,0,1)
ck[g]=(112,120,128); hh=hh*.5+e*2; rr[g]=200; rr+=np.clip(noise(N,N,2.2,5),-2,3)*9
save('check_c',ck,88); save('check_n',normal(hh+noise(N,N,2.6,9)*.05,.5),88); save('check_r',rr,86)
# --- walls and cloth ---
pn=noise(512,512,1.1,2,lo=14)*.5+noise(512,512,1.6,3,lo=30)*.6; save('plaster_n',normal(cv2.GaussianBlur(pn,(0,0),1.1),.10),90)
save('smudge_r',118+noise(512,512,2.3,31)*20+np.abs(noise(512,512,1.4,32,1,14))*12,86)
y,x=np.mgrid[0:512,0:512].astype(np.float32); th=64
wv=np.where(((np.floor(x/8)+np.floor(y/8))%2)==0,np.abs(np.sin(x/8*np.pi))*.9+np.abs(np.sin(y/8*np.pi))**.5*.2,np.abs(np.sin(y/8*np.pi))*.9+np.abs(np.sin(x/8*np.pi))**.5*.2)
wv+=noise(512,512,1.0,5,1,5)*.05+noise(512,512,1.0,6,5,1)*.05; save('weave_n',normal(wv,1.0),90)
save('weave_c',np.repeat((214+wv*32+noise(512,512,1.2,8,1,12)*5+noise(512,512,1.2,9,12,1)*5)[...,None],3,2),86)
pile=noise(512,512,.7,12)*.5+noise(512,512,2,13)*.2; save('pile_n',normal(cv2.GaussianBlur(pile,(0,0),.9),.9),86)
save('grass_c',load('Grass001_1K_Color.jpg')*np.array([1.1,1.25,1.2],np.float32),84)
# --- drawing helpers ---
def surf(w,h): s=cairo.ImageSurface(cairo.FORMAT_ARGB32,w,h); return s,cairo.Context(s)
def arr(s): s.flush(); return np.frombuffer(s.get_data(),np.uint8).reshape(s.get_height(),s.get_stride()//4,4)[:,:s.get_width(),:3].astype(np.float32).copy()
def hx(c): c=c.lstrip('#'); return [int(c[i:i+2],16)/255 for i in (0,2,4)]
def fill(c,col,a=1): c.set_source_rgba(*hx(col),a); c.fill()
def wool(im,seed=1,k=.12,knots=0):
    h,w=im.shape[:2]; f=1+noise(h,w,.8,seed)*k*.5+noise(h,w,2.4,seed+1)*k*.6; stripe=1+(np.sin(np.arange(h)/h*2*np.pi*h/4)*.04)[:,None]; return im*(f*stripe)[...,None]
def persian(w,h,field,dark,light,acc,seed):
    s,c=surf(w,h); r=np.random.RandomState(seed); c.rectangle(0,0,w,h); fill(c,dark)
    bands=[(.0,light),(.012,dark),(.035,acc),(.05,light),(.056,dark),(.15,light),(.156,acc),(.17,light),(.176,field)]
    m=min(w,h)
    for t,col in bands: c.rectangle(m*t,m*t,w-2*m*t,h-2*m*t); fill(c,col)
    def flower(x,y,rad,c1,c2,n=8):
        for i in range(n):
            a=i*2*math.pi/n; c.save(); c.translate(x+math.cos(a)*rad*.55,y+math.sin(a)*rad*.55); c.rotate(a); c.scale(rad*.42,rad*.2); c.arc(0,0,1,0,7); c.restore(); fill(c,c1)
        c.arc(x,y,rad*.3,0,7); fill(c,c2)
    def ring(off,step,fn):
        x0,y0,x1,y1=off,off,w-off,h-off; nx=max(1,round((x1-x0)/step)); ny=max(1,round((y1-y0)/step))
        for i in range(nx+1): fn(x0+(x1-x0)*i/nx,y0,i); fn(x0+(x1-x0)*i/nx,y1,i)
        for j in range(1,ny): fn(x0,y0+(y1-y0)*j/ny,j); fn(x1,y0+(y1-y0)*j/ny,j)
    ring(m*.103,m*.085,lambda x,y,i:flower(x,y,m*.036,[light,acc][i%2],[field,light][i%2]))
    ring(m*.024,m*.03,lambda x,y,i:(c.arc(x,y,m*.006,0,7),fill(c,light)))
    # field: mirrored vine scrolls
    c.save(); q=m*.185; c.rectangle(q,q,w-2*q,h-2*q); c.clip()
    pts=[(r.uniform(0,.5),r.uniform(0,.5),r.randint(3)) for _ in range(46)]
    c.set_line_width(m*.004)
    for (px,py,k) in pts:
        for sx in(-1,1):
            for sy in(-1,1):
                X=w/2+sx*px*w; Y=h/2+sy*py*h
                c.move_to(X,Y); c.curve_to(X+sx*m*.05,Y-sy*m*.04,X+sx*m*.09,Y+sy*m*.03,X+sx*m*.05,Y+sy*m*.07); c.set_source_rgba(*hx(acc),.8); c.stroke()
                flower(X,Y,m*(.016+.008*k),[light,acc,dark][k],[acc,dark,light][k],6+k)
    c.restore()
    for k,(sc,col) in enumerate([(.30,dark),(.275,light),(.265,acc),(.21,field),(.2,light),(.19,dark),(.11,acc),(.1,light)]):
        c.save(); c.translate(w/2,h/2); n=16
        for i in range(n*2+1):
            a=i*math.pi/n; rr=m*sc*(1 if i%2==0 else .86); (c.move_to if i==0 else c.line_to)(math.cos(a)*rr*(1 if w<=h else 1.25),math.sin(a)*rr*(1.25 if h>w else 1))
        c.restore(); fill(c,col)
    flower(w/2,h/2,m*.085,field,dark,12)
    return wool(arr(s),seed,.16)
save('rug_c',persian(1024,768,'#7c2320','#1d2a44','#d9c39a','#b0793a',3),84)
save('rug2_c',persian(1024,768,'#22384a','#5d1f1e','#d2c2a0','#a8814a',9),84)
save('runner_c',persian(1536,384,'#5e2420','#20293b','#d4bf98','#a9743c',5),84)
# kids rug: town roads
s,c=surf(1024,1024); c.rectangle(0,0,1024,1024); fill(c,'#6fa65a')
for a,b,w_,h_,col in [(60,60,250,200,'#8cc06f'),(400,60,240,260,'#e9c46a'),(720,60,240,200,'#7fb7d6'),(60,390,220,240,'#d98c5f'),(400,440,250,230,'#7fc0a0'),(730,390,230,250,'#c7a3cf'),(60,740,260,220,'#e5d27a'),(420,780,230,180,'#e07a6a'),(740,760,220,200,'#8cc06f')]: c.rectangle(a,b,w_,h_); fill(c,col)
for ww,col,dash in [(70,'#4b4f57',None),(62,'#5a5f68',None),(5,'#f3efe0',[24,18])]:
    c.set_line_width(ww); c.set_source_rgb(*hx(col)); c.set_dash(dash or [])
    for path in ([(355,0),(355,1024)],[(690,0),(690,1024)],[(0,345),(1024,345)],[(0,705),(1024,705)]): c.move_to(*path[0]); c.line_to(*path[1]); c.stroke()
c.set_dash([])
for x_,y_,col in [(120,120,'#c0392b'),(200,160,'#2c5f8a'),(470,140,'#b5533c'),(560,230,'#355c4b'),(800,150,'#f1f1f1'),(130,480,'#fff3d6'),(500,540,'#d64933'),(820,500,'#31597a'),(170,840,'#a8483a'),(520,860,'#f4e4b8'),(840,850,'#2f7fc1')]:
    c.rectangle(x_,y_,70,56); fill(c,'#f4ead2'); c.move_to(x_-8,y_); c.line_to(x_+35,y_-38); c.line_to(x_+78,y_); fill(c,col); c.rectangle(x_+28,y_+26,16,30); fill(c,'#5d4030')
for i in range(40): 
    x_,y_=rs.randint(30,1000,2); 
    if min(abs(x_-355),abs(x_-690),abs(y_-345),abs(y_-705))>60: c.arc(x_,y_,11,0,7); fill(c,'#2f6b3a'); c.arc(x_-3,y_-3,7,0,7); fill(c,'#4c8f4d')
save('rugkids_c',wool(arr(s),40,.14),84)
# --- books atlas: 32 spines, 2 rows of 16 ---
pal=['#6e2622','#1c3f50','#c79a48','#2c3a2a','#ddd2b8','#4a3258','#8f4425','#212c40','#6f7d47','#b7b1a3','#1a1a1c','#7d5a3a','#8c2f3a','#2f5a4a','#d8cbb0','#38485a']
words='ATLAS HARBOUR WINTER MOON RIVER GARDEN LETTERS NORTH AMBER SAILS ECHO STONE FABLES HORIZON CEDAR LANTERN VOYAGE TIDES ORCHARD SPARROW MERIDIAN EMBER QUIET SHORE THISTLE COMPASS MARBLE VALLEY FALCON SILVER MAPLE STORM'.split()
W,H=1024,1024; s,c=surf(W,H)
c.select_font_face('Lora',cairo.FONT_SLANT_NORMAL,cairo.FONT_WEIGHT_BOLD)
for i in range(32):
    x_=(i%16)*64; y_=(i//16)*512; col=pal[(i*7+i//16)%16]; light=sum(hx(col))>1.6; ink='#3a2a1a' if light else ['#d9b66a','#e8dcc0','#c9a14e'][i%3]
    c.rectangle(x_,y_,64,512); fill(c,col); 
    g_=cairo.LinearGradient(x_,0,x_+64,0); [g_.add_color_stop_rgba(t,0,0,0,a) for t,a in [(0,.55),(.16,.08),(.5,0),(.84,.08),(1,.55)]]; c.set_source(g_); c.rectangle(x_,y_,64,512); c.fill()
    st=i%5
    for k in ([40,52,455,467] if st in(0,3) else [30,110,400,480] if st==1 else [60,440] if st==2 else [24,36,48,470]): c.rectangle(x_,y_+k,64,3 if st else 6); fill(c,ink,.85)
    if st in (1,4): c.rectangle(x_+7,y_+125,50,250); fill(c,['#2a1512','#101820'][i%2] if not light else '#7d2a22',.85); ink='#e6cf96'
    c.save(); c.translate(x_+32,y_+250); c.rotate(-math.pi/2); c.set_font_size(26 if len(words[i])<7 else 21); e_=c.text_extents(words[i]); c.move_to(-e_[2]/2-e_[0],-e_[1]/2); c.set_source_rgb(*hx(ink)); c.show_text(words[i]); c.restore()
    c.arc(x_+32,y_+(488 if st!=3 else 430),7,0,7); fill(c,ink,.8)
bk=arr(s); bk*=(1+noise(H,W,1.3,60)*.035+np.clip(noise(H,W,1.0,61,1,20),0,4)*.02)[...,None]; save('books_c',bk,88)
# --- wallpapers ---
def damask(bg,fg):
    s,c=surf(512,768); c.rectangle(0,0,512,768); fill(c,bg)
    def motif(x,y,k):
        c.save(); c.translate(x,y); c.scale(k,k); 
        def leaf(a,l,w): c.save(); c.rotate(a); c.move_to(0,0); c.curve_to(w,-l*.3,w*.8,-l*.75,0,-l); c.curve_to(-w*.8,-l*.75,-w,-l*.3,0,0); c.restore()
        for a,l,w in [(0,150,34),(.62,118,26),(-.62,118,26),(1.25,96,22),(-1.25,96,22),(1.95,80,18),(-1.95,80,18),(math.pi,130,22)]: leaf(a,l,w); fill(c,fg,.9)
        for a,l,w in [(0,110,14),(.62,86,10),(-.62,86,10),(math.pi,90,9)]: leaf(a,l,w); fill(c,bg,.9)
        for sx in (-1,1):
            c.set_line_width(9); c.set_source_rgba(*hx(fg),.9); c.set_line_cap(cairo.LINE_CAP_ROUND); c.move_to(sx*16,120); c.curve_to(sx*90,110,sx*120,30,sx*88,-10); c.curve_to(sx*66,-34,sx*44,0,sx*66,12); c.stroke()
            c.move_to(sx*20,-140); c.curve_to(sx*70,-170,sx*110,-130,sx*92,-96); c.stroke(); c.arc(sx*92,-92,10,0,7); fill(c,fg,.9)
        c.arc(0,-168,11,0,7); fill(c,fg,.9); c.arc(0,0,17,0,7); fill(c,fg); c.arc(0,0,8,0,7); fill(c,bg); c.restore()
    for (x,y) in [(256,384),(0,0),(512,0),(0,768),(512,768)]: motif(x,y,1.0)
    a=arr(s); return a*(1+noise(768,512,1.4,70)*.025)[...,None]
save('paper_c',damask('#243b33','#365347'),88)
s,c=surf(512,512); c.rectangle(0,0,512,512); fill(c,'#bcd3dc')
for k in range(9):
    x_,y_=[(80,90),(300,60),(430,220),(170,250),(60,400),(330,360),(480,440),(230,470),(250,150)][k]
    if k%3==0:
        for dx,dy,r_ in [(-26,0,18),(0,-10,26),(28,0,19),(4,6,24)]: c.arc(x_+dx,y_+dy,r_,0,7); fill(c,'#eef5f6')
    elif k%3==1: 
        for i in range(10): a=i*math.pi/5-math.pi/2; rr_=(20 if i%2==0 else 9); (c.move_to if i==0 else c.line_to)(x_+math.cos(a)*rr_,y_+math.sin(a)*rr_)
        fill(c,'#f0cf7a')
    else: c.save(); c.translate(x_,y_); c.rotate(-.4+k*.3); c.move_to(-26,8); c.line_to(28,0); c.line_to(-26,-10); c.line_to(-14,-1); fill(c,'#f7f7f2'); c.restore()
save('paperkids_c',arr(s)*(1+noise(512,512,1.4,71)*.015)[...,None],88)
# --- art atlas 4x2 portrait cells 512x640 ---
s,c=surf(2048,1280)
def cell(i): c.save(); c.translate((i%4)*512,(i//4)*640); c.rectangle(0,0,512,640); c.clip()
def grad(stops,h=640): g=cairo.LinearGradient(0,0,0,h); [g.add_color_stop_rgb(t,*hx(k)) for t,k in stops]; c.set_source(g); c.rectangle(0,0,512,h); c.fill()
cell(0); grad([(0,'#f2c48a'),(.5,'#e59262'),(1,'#7b4a56')]); c.arc(330,250,58,0,7); fill(c,'#fff0cf')
for col,y0,k in [('#a2605a',400,1),('#74434f',460,2),('#432c40',530,3)]:
    c.move_to(0,640); [c.line_to(i*16,y0+math.sin(i*.35*k+k)*26+math.sin(i*.9+k*3)*9) for i in range(33)]; c.line_to(512,640); fill(c,col)
c.restore()
cell(1); grad([(0,'#efe6d3'),(1,'#e6dac2')]); 
for x_,y_,r_,col in [(210,250,130,'#c8553d'),(330,360,100,'#2d4a5c'),(180,430,70,'#e0a84c')]: c.arc(x_,y_,r_,0,7); fill(c,col,.92)
c.set_line_width(5); c.set_source_rgb(*hx('#20242a')); c.move_to(90,560); c.curve_to(200,420,300,620,430,120); c.stroke(); c.restore()
cell(2); grad([(0,'#cfdde0'),(.55,'#e8ddc8'),(.56,'#5f8791'),(1,'#274b58')])
for i in range(60): y_=365+i*4.6; c.set_line_width(1.5+i*.05); c.set_source_rgba(.9,.95,.95,.10+.10*rs.rand()); x_=rs.uniform(-60,460); c.move_to(x_,y_); c.line_to(x_+rs.uniform(40,220),y_); c.stroke()
c.move_to(230,350); c.line_to(300,350); c.line_to(286,372); c.line_to(242,372); fill(c,'#4a2f22'); c.move_to(264,346); c.line_to(264,190); c.line_to(330,336); fill(c,'#f6f0e2'); c.move_to(258,340); c.line_to(258,215); c.line_to(208,336); fill(c,'#e7dcc4'); c.restore()
cell(3); grad([(0,'#22302b'),(1,'#141c1a')]); 
for i in range(9): 
    a=-1.2+i*.3; c.save(); c.translate(256,520); c.rotate(a); c.move_to(0,0); c.curve_to(34,-120,26,-260,0,-340-20*(i%2)); c.curve_to(-26,-260,-34,-120,0,0); c.restore(); fill(c,['#5c7d5a','#86a070','#3f6148'][i%3])
c.rectangle(206,510,100,90); fill(c,'#b9693f'); c.restore()
cell(4); grad([(0,'#f3eee2'),(1,'#f3eee2')]); c.set_source_rgb(*hx('#25313c')); c.set_line_width(4)
for (x0_,y0_,x1_,y1_) in [(256,110,256,470),(90,250,422,250),(190,440,322,440)]: c.set_line_width(26 if x0_!=190 else 16); c.move_to(x0_,y0_); c.line_to(x1_,y1_); c.stroke()
c.set_line_width(7); c.move_to(196,104); c.line_to(316,104); c.stroke(); c.arc(256,112,14,0,7); fill(c,'#b5452f')
c.select_font_face('Lora'); c.set_font_size(34); c.set_source_rgb(*hx('#25313c')); t_='MODEL AEROPLANE'; e_=c.text_extents(t_); c.move_to(256-e_[2]/2,540); c.show_text(t_); c.set_font_size(19); t_='wing span 165 mm'; e_=c.text_extents(t_); c.move_to(256-e_[2]/2,574); c.show_text(t_); c.restore()
cell(5); grad([(0,'#3d5a80'),(.6,'#98b6c8'),(1,'#e9d8a6')]); 
for x_,k in [(60,1.2),(190,.9),(330,1.4),(450,1.0)]:
    for l in range(5): c.move_to(x_,640-l*80*k-150*k); c.line_to(x_+(90-l*13)*k,640-l*70*k); c.line_to(x_-(90-l*13)*k,640-l*70*k); fill(c,['#1b3a34','#21463d'][l%2])
c.restore()
cell(6); grad([(0,'#d8c7a8'),(1,'#c9b48e')])
for x_,y_,a_,b_,col in [(150,220,95,70,'#7d8f63'),(330,180,80,95,'#8a9b6b'),(300,400,70,90,'#6f8358'),(120,430,48,60,'#8a9b6b'),(420,480,50,30,'#7d8f63')]:
    c.save(); c.translate(x_,y_); c.scale(a_,b_); c.move_to(1,0); [c.line_to((1+.18*math.sin(i*1.9)+.12*math.sin(i*.7))*math.cos(i*.2),(1+.18*math.sin(i*1.9)+.12*math.sin(i*.7))*math.sin(i*.2)) for i in range(32)]; c.restore(); fill(c,col)
c.set_line_width(1.4); c.set_source_rgba(.25,.18,.1,.5)
for i in range(1,8): c.move_to(i*64,30); c.line_to(i*64,610); c.move_to(20,i*78); c.line_to(492,i*78)
c.stroke(); c.rectangle(18,18,476,604); c.set_line_width(5); c.stroke(); c.restore()
cell(7); grad([(0,'#f4efe4'),(1,'#f4efe4')])
for i in range(7): c.rectangle(70+i*2,90+i*64,372-i*4,50); fill(c,['#d64933','#e58b3a','#f2c14e','#7fb069','#3c91a6','#3d5a80','#6d4c7d'][i])
c.restore()
art=arr(s); cv_=1+noise(1280,2048,.9,81)*.03; save('art_c',art*cv_[...,None],88)
import os; print(sum(os.path.getsize(O+f) for f in os.listdir(O))/1e6,'MB')
