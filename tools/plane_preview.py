import sys,os; sys.path.insert(0,os.path.dirname(__file__)); import bpy,json,struct,numpy as np,mathutils,math
bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; b=open(f'out/{sys.argv[1] if len(sys.argv)>1 else "plane"}_raw.glb','rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); bo=28+n
def acc(i): a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; dt={5126:np.float32,5123:np.uint16,5125:np.uint32}[a['componentType']]; c={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]; return np.frombuffer(b,dt,a['count']*c,bo+v['byteOffset']).reshape(-1,c)
def mat(n):
    m=bpy.data.materials.new(n); m.use_nodes=True; t=m.node_tree; p=t.nodes['Principled BSDF']; S=lambda k,v: p.inputs[k].__setattr__('default_value',v)
    if n=='paint':
        im=[]
        for f,nc in(('plane_c',0),('plane_mrt',1),('plane_n',1)): x=t.nodes.new('ShaderNodeTexImage'); x.image=bpy.data.images.load(os.path.abspath(f'out/assets/plane/{f}.webp')); x.image.colorspace_settings.name='Non-Color' if nc else 'sRGB'; im.append(x)
        sp=t.nodes.new('ShaderNodeSeparateColor'); t.links.new(im[1].outputs[0],sp.inputs[0]); mx=t.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; t.links.new(sp.outputs[0],mx.inputs[0]); t.links.new(im[0].outputs[0],mx.inputs[6]); mx.inputs[7].default_value=(.70,.045,.03,1); t.links.new(mx.outputs[2],p.inputs['Base Color']); t.links.new(sp.outputs[1],p.inputs['Roughness']); t.links.new(sp.outputs[2],p.inputs['Metallic']); nm=t.nodes.new('ShaderNodeNormalMap'); nm.inputs[0].default_value=.8; t.links.new(im[2].outputs[0],nm.inputs[1]); t.links.new(nm.outputs[0],p.inputs['Normal']); S('Coat Weight',.6); S('Coat Roughness',.1)
    else:
        c,r,me={'chrome':((.62,.62,.62),.28,1),'dark':((.03,.03,.033),.45,.6),'rubber':((.015,.015,.015),.75,0),'glass':((.8,.9,1),.02,0),'skin':((.75,.5,.36),.5,0),'brass':((.8,.55,.2),.25,1),'leather':((.12,.055,.025),.55,0),'prop':((.05,.05,.055),.35,.4)}[n]; S('Base Color',(*c,1)); S('Roughness',r); S('Metallic',me)
        if n=='glass': S('Transmission Weight',1); S('IOR',1.05); S('Alpha',.25)
    return m
MM={}
for nd in j['nodes']:
    if 'mesh' not in nd: continue
    p=j['meshes'][nd['mesh']]['primitives'][0]; P=acc(p['attributes']['POSITION']); N=acc(p['attributes']['NORMAL']); U=acc(p['attributes']['TEXCOORD_0']); T=acc(p['indices']).reshape(-1,3); r,m=nd['name'].split('|'); off=np.array({'prop':(0,0,-1.45),'key':(0,.33,.86)}.get(r,(0,0,0))); P=P+off
    me=bpy.data.meshes.new(nd['name']); me.from_pydata(np.stack([P[:,0],-P[:,2],P[:,1]],1),[],T.tolist()); l=me.uv_layers.new(name='uv'); l.data.foreach_set('uv',U[T.ravel()].ravel().astype(np.float32)); me.polygons.foreach_set('use_smooth',[True]*len(T)); me.normals_split_custom_set_from_vertices(np.stack([N[:,0],-N[:,2],N[:,1]],1)); MM.setdefault(m,None) or MM.__setitem__(m,mat(m)); me.materials.append(MM[m]); s.collection.objects.link(bpy.data.objects.new(nd['name'],me))
w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; e=w.node_tree.nodes.new('ShaderNodeTexEnvironment'); e.image=bpy.data.images.load(os.path.abspath('raw/hdr/noon_grass_2k.hdr')); w.node_tree.links.new(e.outputs[0],w.node_tree.nodes['Background'].inputs[0]); w.node_tree.nodes['Background'].inputs[1].default_value=.8
s.render.engine='CYCLES'; s.cycles.samples=24; s.cycles.use_denoising=True; s.render.resolution_x=900; s.render.resolution_y=560; s.view_settings.view_transform='AgX'
c=bpy.data.objects.new('c',bpy.data.cameras.new('c')); s.collection.objects.link(c); s.camera=c; c.data.lens=55
for i,(x,y,z) in enumerate(((-3.4,1.7,-4.6),(2.4,1.5,5.2),(0,6.6,.6),(-3.6,-1.6,-3.4))):
    v=mathutils.Vector((x,-z,y)); c.location=v; c.rotation_euler=(mathutils.Vector((0,0,0))-v).to_track_quat('-Z','Y').to_euler(); s.render.filepath=os.path.abspath(f'prev/{sys.argv[1] if len(sys.argv)>1 else "pl"}{i}.jpg'); s.render.image_settings.file_format='JPEG'; bpy.ops.render.render(write_still=True)
