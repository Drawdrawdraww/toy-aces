import bpy,json,struct,numpy as np,mathutils,math,os
bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; b=open('out/props_raw.glb','rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); bo=28+n
def acc(i): a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; dt={5126:np.float32,5123:np.uint16,5125:np.uint32,5121:np.uint8}[a['componentType']]; c={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]; return np.frombuffer(b,dt,a['count']*c,bo+v['byteOffset']).reshape(-1,c)
m=bpy.data.materials.new('v'); m.use_nodes=True; t=m.node_tree; p=t.nodes['Principled BSDF']; vc=t.nodes.new('ShaderNodeAttribute'); vc.attribute_name='c'; t.links.new(vc.outputs[0],p.inputs['Base Color']); vr=t.nodes.new('ShaderNodeAttribute'); vr.attribute_name='r'; sp=t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(vr.outputs[1],sp.inputs[0]); t.links.new(sp.outputs[0],p.inputs['Roughness']); t.links.new(sp.outputs[1],p.inputs['Metallic'])
kinds=[k for k in json.load(open('out/props.json'))['info']]; M={n['name']:j['meshes'][n['mesh']]['primitives'][0] for n in j['nodes']}
def add(nm,off,sc,ex=0):
    q=M[nm]; P=acc(q['attributes']['POSITION']).copy(); N=acc(q['attributes']['NORMAL']); T=acc(q['indices']).reshape(-1,3)
    if ex: c=P.mean(0); P=P+(c-[0,ex[1],0])*ex[0]
    P=P*sc+off; me=bpy.data.meshes.new(nm); me.from_pydata(np.stack([P[:,0],-P[:,2],P[:,1]],1),[],T.tolist()); 
    if 'COLOR_0' in q['attributes']:
        for a,A in(('c',acc(q['attributes']['COLOR_0'])[:,:3]/65535.),('r',acc(q['attributes']['_RM'])[:,:3]/255.)): z=me.attributes.new(a,'FLOAT_VECTOR','POINT'); z.data.foreach_set('vector',A.astype(np.float32).ravel())
    me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); me.materials.append(m); s.collection.objects.link(bpy.data.objects.new(nm,me))
info=json.load(open('out/props.json'))['info']
for i,kd in enumerate(kinds):
    r,c=divmod(i,9); I=info[kd]; sc=.42/max(I['r']*2,I['y1']-I['y0']); off=np.array([(c-4)*.52,(3-r)*1.05,0]); 
    for nm in M:
        if nm==kd or nm.startswith(kd+'@'): add(nm,off+[0,.5-I['y0']*sc,0],sc)
        if nm.startswith(kd+'~'): add(nm,off+[0,-.02,0],sc*.75,(.55,(I['y1']+I['y0'])/2))
w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; e=w.node_tree.nodes.new('ShaderNodeTexEnvironment'); e.image=bpy.data.images.load(os.path.abspath('raw/hdr/noon_grass_2k.hdr')); w.node_tree.links.new(e.outputs[0],w.node_tree.nodes['Background'].inputs[0])
s.render.engine='CYCLES'; s.cycles.samples=16; s.cycles.use_denoising=True; s.render.resolution_x=1500; s.render.resolution_y=1300; s.view_settings.view_transform='AgX'; s.view_settings.exposure=.4
c=bpy.data.objects.new('c',bpy.data.cameras.new('c')); s.collection.objects.link(c); s.camera=c; c.data.type='ORTHO'; c.data.ortho_scale=4.9; c.location=(0,-10,3.6); c.rotation_euler=(math.radians(80),0,0); c.location.z=2.0+10*math.tan(math.radians(10)); s.render.filepath=os.path.abspath('prev/props.jpg'); s.render.image_settings.file_format='JPEG'; bpy.ops.render.render(write_still=True)
