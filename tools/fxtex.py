"""Packs effect sprites: explosion flipbook (R heat, G smoke light, B density), smoke puffs, decals, sparks."""
import numpy as np,cv2,sys
from scipy.ndimage import zoom,gaussian_filter
O='out/assets/fx/'; import os; os.makedirs(O,exist_ok=True); Q=cv2.IMWRITE_WEBP_QUALITY
R=256; a=np.fromfile('fire3.bin',np.uint16).reshape(-1,R,R,4)/65535.; A=np.zeros((R*8,R*8,3),np.float32)
for i in range(64): y,x=divmod(i,8); f=a[i]; A[y*R:y*R+R,x*R:x*R+R]=np.dstack([f[...,3],f[...,2],np.sqrt(f[...,0])]) # stored B,G,R
cv2.imwrite(O+'boom.webp',(A*255).astype(np.uint8),[Q,86])
# smoke puffs 4x4: R light from the left, G light from above, B from the right, A density
N=160; S=np.zeros((N*4,N*4,4),np.float32); rs=np.random.RandomState(5)
def n3(n,o=5):
    s=0; am=.5
    for i in range(o): g=rs.rand(*[3*2**i+3]*3); z=zoom(g,(n/(g.shape[0]-1.0),)*3,order=1)[:n,:n,:n]; s=s+am*z; am*=.55
    return s
M=80; g=np.stack(np.meshgrid(*[np.linspace(-1,1,M)]*3,indexing='ij'))
for i in range(16):
    r=np.sqrt((g**2).sum(0)); n=n3(M); n=(n-n.mean())/n.std(); d=np.clip((.80-r*1.05+n*.17)*4,0,1)*np.clip((1-r)*5,0,1); d=gaussian_filter(d,.6)
    def light(ax,sg): D=d if sg>0 else np.flip(d,ax); c=np.cumsum(D,ax); c=c if sg>0 else np.flip(c,ax); return np.exp(-c*.115)
    # axes: z depth, y down, x right
    tr=np.exp(-(np.cumsum(d,0)-d)*.16); ab=1-np.exp(-d*.16); al=1-np.exp(-d.sum(0)*.16); ch=[(tr*ab*light(ax,s)).sum(0)/np.maximum(al,1e-3) for ax,s in((2,1),(1,1),(2,-1))]
    y,x=divmod(i,4); im=cv2.resize(np.dstack(ch+[al]).astype(np.float32),(N,N),interpolation=cv2.INTER_CUBIC); S[y*N:y*N+N,x*N:x*N+N]=np.clip(im,0,1)
cv2.imwrite(O+'smoke.webp',(S[...,[2,1,0,3]]*255).astype(np.uint8),[Q,90])
# decals 4x4, multiplied over the surface (mid grey = no change): plaster, wood, metal, glass, stone, cloth, scorch, shadow ...
D=256; C=np.full((D*4,D*4,3),127.5,np.float32); y,x=np.mgrid[0:D,0:D].astype(np.float32); X=(x-D/2)/(D/2); Y=(y-D/2)/(D/2); rr=np.hypot(X,Y); th=np.arctan2(Y,X)
def fn(b,seed): r=np.random.RandomState(seed); f=np.fft.rfft2(r.randn(D,D)); q=np.hypot(np.fft.fftfreq(D)[:,None]*D,np.fft.rfftfreq(D)[None]*D); q[0,0]=1; k=q**(-b/2); k[0,0]=0; v=np.fft.irfft2(f*k,(D,D)); return v/v.std()
def ang(seed,o=9): r=np.random.RandomState(seed); return sum(r.randn()*np.cos(th*k+r.rand()*6.3)/k**.6 for k in range(1,o))
def put(i,g): yy,xx=divmod(i,4); g=np.asarray(g,np.float32); g=np.repeat(g[...,None],3,2) if g.ndim==2 else g; w=np.clip((1-rr)*6,0,1)[...,None]; C[yy*D:yy*D+D,xx*D:xx*D+D]=127.5+(np.clip(g,0,255)-127.5)*w
sm=lambda a,b,v:np.clip((v-a)/(b-a),0,1)**2*(3-2*np.clip((v-a)/(b-a),0,1))
for k in range(2): # plaster craters: pale chipped ring, dark hole
    rim=.38+.085*ang(10+k)+fn(2,20+k)*.02; hole=.13+.02*ang(30+k); g=127.5+95*(1-sm(rim-.03,rim+.02,rr))*(.75+.18*fn(1.6,40+k)); g-=60*np.exp(-((rr-rim)/.03)**2)*(Y<0)*.8; g*=sm(hole*.55,hole,rr)*.93+.07; g-=26*np.exp(-((rr-rim)/.16)**2)*(rr>rim)*(.5+.5*fn(1.5,k)); put(k,g)
for k in range(2): # wood: torn along the grain
    e=np.hypot(X*.62,Y*1.7); rim=.34+.05*ang(50+k)+.09*np.abs(fn(1.2,60+k))*np.abs(X); g=127.5+72*(1-sm(rim-.05,rim+.03,e))*(.8+.22*np.sin(Y*90+fn(2,61+k)*2)); g*=sm(.07,.13,rr)*.94+.06; put(2+k,g)
g=127.5+60*np.exp(-((rr-.2)/.035)**2)-110*(1-sm(.10,.17,rr))-18*np.exp(-((rr-.3)/.1)**2); put(4,g) # metal dent
cr=np.zeros((D,D),np.float32); r_=np.random.RandomState(8) # glass: star crack
for i in range(15):
    a0=i*2*np.pi/15+r_.randn()*.12; p=np.array([D/2,D/2]); L=r_.uniform(.45,.95)*D/2; m=12
    for j in range(m): a0+=r_.randn()*.10; q=p+np.array([np.cos(a0),np.sin(a0)])*L/m; cv2.line(cr,tuple(int(v*8) for v in p),tuple(int(v*8) for v in q),1.0*(1-j/m*.6),1,cv2.LINE_AA,3); p=q
for R_ in(.16,.3,.47): 
    pts=[(D/2+np.cos(t)*R_*D/2*(1+r_.randn()*.07),D/2+np.sin(t)*R_*D/2*(1+r_.randn()*.07)) for t in np.linspace(0,2*np.pi,16)]
    for j in range(15):
        if r_.rand()<.8: cv2.line(cr,tuple(int(v*8) for v in pts[j]),tuple(int(v*8) for v in pts[j+1]),.75,1,cv2.LINE_AA,3)
put(5,127.5+cr*128+70*np.exp(-(rr/.10)**2)); 
g=127.5+40*(1-sm(.2,.42+.1*ang(70),rr))*(.7+.4*fn(1.2,71)); g*=sm(.06,.16,rr)*.92+.08; put(6,g) # stone
g=127.5-100*(1-sm(.07,.13+.02*ang(73),rr))-22*np.exp(-(rr/.3)**2); put(7,g) # cloth
for k in range(2): s_=np.clip(1.05-rr*(1.25+.22*ang(80+k,14))+fn(2.2,90+k)*.10,0,1)**1.15; put(8+k,127.5*(1-.93*s_)) # scorch
put(10,127.5*(1-.80*np.exp(-(rr/.42)**2.2))) # soft contact shadow
s_=np.clip(.8-rr*1.0+fn(2,95)*.12,0,1); put(11,np.dstack([127.5*(1-s_*.75),127.5*(1-s_*.8),127.5*(1-s_*.45)])) # spill
cv2.imwrite(O+'decal.webp',np.clip(C,0,255).astype(np.uint8),[Q,92])
print({f:os.path.getsize(O+f) for f in os.listdir(O)})
