"""Minimal GLB writer: meshes = [(name, {ATTR: array}, indices, extras)]"""
import json,struct,numpy as np
CT={np.dtype('float32'):5126,np.dtype('uint8'):5121,np.dtype('uint16'):5123,np.dtype('uint32'):5125}
def write(path,meshes):
    B=bytearray(); bv=[];ac=[];nd=[];ms=[]
    def acc(a,tgt,norm=False,mm=False):
        while len(B)%4: B.append(0)
        o=len(B); 
        if a.ndim>1 and a.dtype==np.uint8 and a.shape[1]==3: a=np.concatenate([a,np.full((len(a),1),255,np.uint8)],1)
        B.extend(a.tobytes()); bv.append(dict(buffer=0,byteOffset=o,byteLength=a.nbytes,target=tgt)); d=dict(bufferView=len(bv)-1,componentType=CT[a.dtype],count=len(a),type='SCALAR' if a.ndim==1 else f'VEC{a.shape[1]}')
        if norm: d['normalized']=True
        if mm: d['min']=a.min(0).tolist(); d['max']=a.max(0).tolist()
        ac.append(d); return len(ac)-1
    for name,at,idx,ex in meshes:
        A={}
        for k,a in at.items(): a=np.ascontiguousarray(a); a=a.astype(np.float32) if a.dtype==np.float64 else a; A[k]=acc(a,34962,a.dtype!=np.float32,k=='POSITION')
        i=np.asarray(idx).ravel(); i=i.astype(np.uint16 if i.max(initial=0)<65535 else np.uint32); ms.append(dict(name=name,primitives=[dict(attributes=A,indices=acc(i,34963),mode=4)])); n=dict(name=name,mesh=len(ms)-1); 
        if ex: n['extras']=ex
        nd.append(n)
    while len(B)%4: B.append(0)
    j=json.dumps(dict(asset=dict(version='2.0',generator='toy-aces'),scene=0,scenes=[dict(nodes=list(range(len(nd))))],nodes=nd,meshes=ms,accessors=ac,bufferViews=bv,buffers=[dict(byteLength=len(B))]),separators=(',',':')).encode(); j+=b' '*((4-len(j)%4)%4)
    open(path,'wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(B))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(B),0x004E4942)+bytes(B))
