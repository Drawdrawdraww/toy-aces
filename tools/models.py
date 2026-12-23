"""Loads the CC-BY / CC0 furniture models: geometry through Blender (with decimation), materials straight from the GLB."""
import bpy, json, struct, io, os, numpy as np, math
from PIL import Image
RAW='raw/models/'; TEX='tex/'
MINP=2500
BIG={'SheenWoodLeatherSofa':1024,'SheenChair':512,'CommercialRefrigerator':1024,'DiffuseTransmissionPlant':1024,'AntiqueCamera':1024,'ToyCar':512,'GlassVaseFlowers':512}
def tf(t):
    e=t.get('extensions',{}).get('KHR_texture_transform'); 
    return [*(e.get('scale') or [1,1]),*(e.get('offset') or [0,0]),e.get('rotation') or 0] if e and (e.get('scale') or e.get('offset')) else None
def materials(name):
    b=open(RAW+name+'.glb','rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); bo=20+n+8; out={}
    def img(t,kind):
        if t is None: return None
        tx=j['textures'][t['index']]; i=tx.get('source',tx.get('extensions',{}).get('EXT_texture_webp',{}).get('source')); fn=f'm_{name}_{i}'; p=TEX+fn+'.webp'
        im=j['images'][i]; bv=j['bufferViews'][im['bufferView']]; I=Image.open(io.BytesIO(b[bo+bv.get('byteOffset',0):bo+bv.get('byteOffset',0)+bv['byteLength']]))
        s=BIG.get(name,512); s=s//2 if kind!='c' and s>512 else s; keep=I.mode in('RGBA','LA','P'); I=I.convert('RGBA' if keep else 'RGB')
        if max(I.size)>s: I=I.resize((s*I.size[0]//max(I.size),s*I.size[1]//max(I.size)),Image.LANCZOS)
        if keep and np.asarray(I)[...,3].min()>250: I=I.convert('RGB')
        if name=='AntiqueCamera' and i in(2,3,5): # the maker's logo is a trademark, so plain wood covers it
            W,H=I.size; z=(int(.505*W),int(.36*H),int(.575*W),int(.53*H)); I.paste(I.crop((z[0]-int(.0885*W),z[1],z[2]-int(.0885*W),z[3])),z[:2])
        if not os.path.exists(p): I.save(p,quality=86 if kind=='c' else 88)
        a=np.asarray(I.convert('RGBA')).astype(float)/255; w=a[...,3:]; av=((a[...,:3]**2.2)*w).sum((0,1))/max(w.sum(),1e-6)
        return fn,av
    for m in j['materials']:
        p=m.get('pbrMetallicRoughness',{}); ex=m.get('extensions',{}); d=dict(gltf=1,surf='wood'); f=list(p.get('baseColorFactor',[1,1,1,1])); ct=p.get('baseColorTexture'); mt=p.get('metallicRoughnessTexture'); nt=m.get('normalTexture')
        if 'KHR_materials_pbrSpecularGlossiness' in ex: s=ex['KHR_materials_pbrSpecularGlossiness']; ct=s.get('diffuseTexture'); f=s.get('diffuseFactor',f); p=dict(metallicFactor=0,roughnessFactor=.75)
        d['f']=f[:3]; d['m']=p.get('metallicFactor',1); d['r']=p.get('roughnessFactor',1); av=np.array(f[:3])
        if ct: fn,a=img(ct,'c'); d['c']=fn; av=av*a; t=tf(ct); d.update(ct=t) if t else None
        if mt: fn,a=img(mt,'mr'); d['mr']=fn; t=tf(mt); d.update(mt=t) if t else None; d['avm']=d['m']*a[2]**(1/2.2)
        if nt: fn,a=img(nt,'n'); d['n']=fn; d['ns']=nt.get('scale',1); t=tf(nt); d.update(nt=t) if t else None
        if m.get('alphaMode') in('MASK','BLEND'): d['at']=.45
        if m.get('doubleSided'): d['double']=1
        if 'KHR_materials_transmission' in ex: d=dict(glass=1,tint='#ffffff',r=.03,surf='glass',gltf=1)
        if 'KHR_materials_sheen' in ex: s=ex['KHR_materials_sheen']; d['sheen']=[*s.get('sheenColorFactor',[0,0,0]),s.get('sheenRoughnessFactor',.5)]; d['surf']='cloth'
        nm=m.get('name','')
        if 'fabric' in nm and not mt: d['m']=0
        if nm=='GlamVelvetSofa_fabric_navy': d['f']=[.028,.075,.17]; av=np.array(d['f']); d['sheen']=[.10,.22,.5,.35]
        if 'Peacock' in nm: d['f']=[0,.2,.21]; av=np.array([0,.1,.1])
        if nm=='shot silk': d['f']=[.22,.05,.12]; av=np.array(d['f']); d['sheen']=[.5,.1,.25,.4]
        if 'emissiveTexture' in m: d['et']=img(m['emissiveTexture'],'e')[0]
        if any(w in nm.lower() for w in('metal','steel','fridge','feet')): d['surf']='metal'
        if 'leaves' in nm or 'Flowers' in nm: d['surf']='leaf'; d['ghost']=1
        d['avg']=[float(x) for x in av]; out[nm]=d
    return out
_geo={}
def geometry(name,ratio):
    """{material: (pos, normal, uv(gltf), tris)} in game axes"""
    if (name,ratio) in _geo: return _geo[(name,ratio)]
    before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.abspath(RAW+name+'.glb')); new=[o for o in bpy.data.objects if o not in before]; out={}
    bpy.context.view_layer.update()
    for o in [o for o in new if o.type=='MESH']:
        if ratio<1 and len(o.data.polygons)>MINP:
            w=o.modifiers.new('w','WELD'); w.merge_threshold=1e-5*max(o.dimensions); d=o.modifiers.new('d','DECIMATE'); d.ratio=ratio
        dg=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(dg); me=e.to_mesh(); 
        if ratio<1 and len(o.data.polygons)>MINP:
            me=bpy.data.meshes.new_from_object(e); 
            if me.has_custom_normals:
                bpy.context.view_layer.objects.active=o; me.attributes.remove(me.attributes['custom_normal']) if 'custom_normal' in me.attributes else None
            me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(38))
        me.calc_loop_triangles(); L=len(me.loops); n=np.zeros(L*3); me.corner_normals.foreach_get('vector',n); n=n.reshape(-1,3); vi=np.zeros(L,int); me.loops.foreach_get('vertex_index',vi); co=np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co',co); co=co.reshape(-1,3)
        M=np.array(o.matrix_world); P=co@M[:3,:3].T+M[:3,3]; Ni=np.linalg.inv(M[:3,:3]).T; n=n@Ni.T; n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12
        uv=np.zeros(L*2); (me.uv_layers[0].data.foreach_get('uv',uv) if me.uv_layers else None); uv=uv.reshape(-1,2); uv[:,1]=1-uv[:,1]
        T=len(me.loop_triangles); lt=np.zeros(T*3,int); me.loop_triangles.foreach_get('loops',lt); lt=lt.reshape(-1,3); mi=np.zeros(T,int); me.loop_triangles.foreach_get('material_index',mi)
        if np.linalg.det(M[:3,:3])<0: lt=lt[:,::-1]
        for s in np.unique(mi):
            t=lt[mi==s]; mat=o.material_slots[s].material.name if o.material_slots else 'none'; mat=mat.rsplit('.0',1)[0] if mat[-4:-3]=='.' else mat
            K=np.concatenate([np.round(P[vi[t.ravel()]]/max(o.dimensions)*2e4),np.round(n[t.ravel()]*60),np.round(uv[t.ravel()]*4096)],1).astype(np.int64); _,ix,inv=np.unique(K,axis=0,return_index=True,return_inverse=True); r=t.ravel()[ix]
            q=P[vi[r]]; q=np.stack([q[:,0],q[:,2],-q[:,1]],1); m=n[r]; m=np.stack([m[:,0],m[:,2],-m[:,1]],1); g=out.setdefault(mat,[]); g.append((q,m,uv[r],inv.reshape(-1,3)))
    for o in new: bpy.data.objects.remove(o,do_unlink=True)
    res={}
    for mat,g in out.items():
        c=0; tt=[]
        for a in g: tt.append(a[3]+c); c+=len(a[0])
        res[mat]=(np.vstack([a[0] for a in g]),np.vstack([a[1] for a in g]),np.vstack([a[2] for a in g]),np.vstack(tt))
    _geo[(name,ratio)]=res; return res
def place(kit,imps):
    mats={}
    for i in imps:
        nm=i['name']; 
        if nm not in mats:
            mats[nm]=materials(nm)
            for m,d in mats[nm].items(): kit.M[f'{nm}:{m}']=d
        for mat,(p,n,uv,t) in geometry(nm,i['ratio']).items():
            if i['only'] and mat not in i['only']: continue
            if mat=='label' or mat=='firefly': continue
            key=f"{nm}:{i['remap'].get(mat,mat)}"; c,s=math.cos(i['ry']),math.sin(i['ry']); Rm=np.array([[c,0,s],[0,1,0],[-s,0,c]])
            kit.room=i['room']; kit.xf=None; d=kit.M[key]; kit.buf(kit.vl,key).add(p@Rm.T*i['s']+[i['x'],i['y'],i['z']],n@Rm.T,uv,t)
            if not d.get('ghost') : kit.col.append(((p@Rm.T*i['s']+[i['x'],i['y'],i['z']])[t],d['surf']))
