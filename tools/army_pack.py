"""Packs the guns, hands and soldiers made by guns.py, hands.py and army.py into assets/army/kit.bin (run from the working folder)."""
import numpy as np, json, glob, os, sys, subprocess
GUNS=['pistol','revolver','smg','tommy','double','shotgun','lever','garand','rifle','mosin','sniper','mg','minigun','flamer','launcher','bazooka','bits']
BB=bytearray(); J=[]
def put(a):
    while len(BB)%4: BB.append(0)
    o=len(BB); BB.extend(np.ascontiguousarray(a).tobytes()); return o
def mesh(name,P,N,C,I,skin=None,uv=None): # C: rgb, ao, rough, metal, edge, spare (all 0..1)
    lo,hi=P.min(0),P.max(0); sz=np.maximum(hi-lo,1e-6); n=len(P); v=np.zeros((n,20+(8 if skin else 0)+(4 if uv is not None else 0)),np.uint8); v[:,0:6]=np.round((P-lo)/sz*65535).astype('<u2').view(np.uint8).reshape(n,6)
    v[:,8:11]=np.round(np.clip(N,-1,1)*127).astype(np.int8).view(np.uint8); v[:,11]=np.round(C[:,3]*127); v[:,12:15]=np.round(C[:,:3]*255); v[:,15]=np.round(C[:,6]*255); v[:,16]=np.round(C[:,4]*255); v[:,17]=np.round(C[:,5]*255); v[:,18]=np.round(np.clip(C[:,7],0,1)*255)
    if skin: v[:,20:24]=skin[0]; v[:,24:28]=skin[1]
    if uv is not None: v[:,-4:]=np.round(np.clip(uv,0,1)*65535).astype('<u2').view(np.uint8).reshape(n,4)
    J.append(dict(name=name,lo=lo.round(6).tolist(),size=sz.round(6).tolist(),nv=n,ni=len(I),st=v.shape[1],sk=int(bool(skin)),uv=int(uv is not None),v=put(v),i=put(I.astype(np.uint32)))); return J[-1]
def main():
    meta=json.load(open('out/army2/meta.json')); 
    for g in GUNS:
        f=f'out/army2/{g}.npz'
        if not os.path.exists(f): continue
        Z=np.load(f); 
        for k in [k[:-2] for k in Z if k.endswith(':p')]: mesh(g+'.'+k,Z[k+':p'],Z[k+':n'],Z[k+':c'],Z[k+':i'])
    extra={}
    for f in ('hands','soldier'):
        p=f'out/army2/{f}.npy'
        if os.path.exists(p):
            D=np.load(p,allow_pickle=True).item(); extra[f]=D['meta']
            for m in D['meshes']: e=mesh(m['name'],m['p'],m['n'],m['c'],m['i'],m.get('skin'),m.get('uv')); e.update(m.get('info',{}))
    for f in sorted(glob.glob('out/army2/*_far.npz')): Z=np.load(f); mesh(os.path.basename(f)[:-4],Z['p'],Z['n'],Z['c'],Z['i'])
    open('out/army2/raw.bin','wb').write(BB); json.dump(dict(meta=meta,extra=extra,meshes=J),open('out/army2/raw.json','w')); print(len(J),'meshes',sum(j['ni']//3 for j in J),'triangles',len(BB)>>10,'KB')
    subprocess.check_call(['node',os.path.join(os.path.dirname(os.path.abspath(__file__)),'army_pack.mjs')])
main()
