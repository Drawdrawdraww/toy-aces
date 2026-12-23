"""Turns the house definition into a Blender scene for path-traced previews and lighting bakes."""
import sys,os; sys.path.insert(0,os.path.dirname(__file__))
import bpy, numpy as np, math, mathutils
def srgb(h): h=h.lstrip('#'); return [((int(h[i:i+2],16)/255+.055)/1.055)**2.4 if int(h[i:i+2],16)>10 else int(h[i:i+2],16)/255/12.92 for i in(0,2,4)]
LM={'great':2048,'hall':1024,'east':1024,'play':1024,'library':1536,'sun':1024,'out':128}
SUNDIR=np.array([-6,9,-17.]); SUNDIR/=np.linalg.norm(SUNDIR); SUN=13.0; SUNC=(1,.83,.62)
def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; s.render.engine='CYCLES'; c=s.cycles; c.device='CPU'; c.max_bounces=8; c.diffuse_bounces=7; c.glossy_bounces=2; c.transmission_bounces=2; c.transparent_max_bounces=8; c.sample_clamp_indirect=12; c.caustics_reflective=False; c.caustics_refractive=False; c.use_adaptive_sampling=True
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; nt=w.node_tree; bg=nt.nodes['Background']
    # soft blue sky, brighter toward the sun, green-brown ground below the horizon
    tc=nt.nodes.new('ShaderNodeTexCoord'); sx=nt.nodes.new('ShaderNodeSeparateXYZ'); rp=nt.nodes.new('ShaderNodeValToRGB'); mp=nt.nodes.new('ShaderNodeMapRange'); mp.inputs[1].default_value=-1; mp.inputs[2].default_value=1
    nt.links.new(tc.outputs['Generated'],sx.inputs[0]); nt.links.new(sx.outputs[2],mp.inputs[0]); nt.links.new(mp.outputs[0],rp.inputs[0]); nt.links.new(rp.outputs[0],bg.inputs[0]); e=rp.color_ramp.elements
    e[0].position=.0; e[0].color=(.12,.15,.06,1); e[1].position=1; e[1].color=(.28,.46,.86,1); a=e.new(.495); a.color=(.2,.24,.10,1); a=e.new(.505); a.color=(.95,.93,.88,1); a=e.new(.62); a.color=(.52,.68,.95,1); bg.inputs[1].default_value=2.6
    return s
def gmat(name,d,preview):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; out=nt.nodes['Material Output']; tint=srgb(d['tint']) if 'tint' in d else [1,1,1]
    if 'f' in d: tint=d['f']
    if d.get('glass'):
        t=nt.nodes.new('ShaderNodeBsdfTransparent'); nt.links.new(t.outputs[0],out.inputs[0]); return m
    if d.get('gltf') and not preview: b.inputs['Base Color'].default_value=(*[min(.9,x) for x in d['avg']],1); b.inputs['Roughness'].default_value=.9; b.inputs['Metallic'].default_value=0
    else:
        b.inputs['Base Color'].default_value=(*tint,1)
        if 'c' in d:
            uv=nt.nodes.new('ShaderNodeUVMap'); uv.uv_map='uv0'; im=nt.nodes.new('ShaderNodeTexImage'); im.image=bpy.data.images.load(os.path.abspath(f"tex/{d['c']}.webp"),check_existing=True); src=uv.outputs[0]
            if d.get('gltf'):
                mp=nt.nodes.new('ShaderNodeMapping'); mp.vector_type='POINT'; ct=d.get('ct') or [1,1,0,0,0]; mp.inputs['Scale'].default_value=(ct[0],-ct[1],1); mp.inputs['Location'].default_value=(ct[2],1-ct[3],0); nt.links.new(src,mp.inputs[0]); src=mp.outputs[0]
            nt.links.new(src,im.inputs[0]); mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; nt.links.new(im.outputs[0],mx.inputs[6]); mx.inputs[7].default_value=(*tint,1); nt.links.new(mx.outputs[2],b.inputs['Base Color'])
            if d.get('at'): nt.links.new(im.outputs[1],b.inputs['Alpha'])
        b.inputs['Roughness'].default_value=d.get('r',.4 if 'rt' in d else .6); b.inputs['Metallic'].default_value=d.get('m',0) if preview and not d.get('gltf') else 0
        if d.get('gltf'): b.inputs['Metallic'].default_value=0; b.inputs['Roughness'].default_value=.6
    if 'emi' in d: b.inputs['Emission Color'].default_value=(*srgb(d['emc']),1); b.inputs['Emission Strength'].default_value=d['emi']*(.5 if not preview else 1)
    return m
def build(kit,preview=False):
    """returns {(room,kind,mat): object} with the source buffers kept alongside"""
    from geo import pack
    objs={}; gm={}; col=bpy.context.scene.collection
    for kind,D in(('lm',kit.lm),('vl',kit.vl)):
        for (room,mat),b in D.items():
            b.P=np.vstack(b.p); b.N=np.vstack(b.n); b.UV=np.vstack(b.uv); b.T=np.vstack(b.t); b.L=np.zeros((len(b.P),2)); b.V=np.full((len(b.P),3),.2)
    for room,ch in kit.charts.items():
        S=LM[room]; d,pl=pack(ch,S); kit.dens={**getattr(kit,'dens',{}),room:d}
        for i,(mat,k,c,G,w,h) in enumerate(ch):
            x,y,W,H,r=pl[i]; g=G/[max(w,1e-9),max(h,1e-9)]
            if r: g=g[:,::-1]
            kit.lm[(room,mat)].L[k:k+c]=(np.array([x,y])+g*[W,H])/S
    for kind,D in(('lm',kit.lm),('vl',kit.vl)):
        for (room,mat),b in D.items():
            me=bpy.data.meshes.new(f'{room}|{kind}|{mat}'); P=np.stack([b.P[:,0],-b.P[:,2],b.P[:,1]],1); me.vertices.add(len(P)); me.vertices.foreach_set('co',P.ravel()); nt=len(b.T); me.loops.add(nt*3); me.polygons.add(nt); me.loops.foreach_set('vertex_index',b.T.ravel()); me.polygons.foreach_set('loop_start',np.arange(nt)*3); me.polygons.foreach_set('loop_total',np.full(nt,3))
            for nm,U in(('uv0',b.UV),('lm',b.L)): l=me.uv_layers.new(name=nm); l.data.foreach_set('uv',U[b.T.ravel()].ravel())
            me.update(); N=np.stack([b.N[:,0],-b.N[:,2],b.N[:,1]],1); me.polygons.foreach_set('use_smooth',np.ones(nt,bool)); me.normals_split_custom_set_from_vertices(N)
            if kind=='vl': a=me.color_attributes.new('irr','FLOAT_COLOR','POINT'); me.color_attributes.active_color=a
            if mat not in gm: gm[mat]=gmat(mat,kit.M[mat],preview)
            o=bpy.data.objects.new(me.name,me); m=gm[mat]
            if kind=='lm' and not preview: m=m.copy(); 
            me.materials.append(m); col.objects.link(o); objs[(room,kind,mat)]=o
            if kit.M[mat].get('glass') or mat=='bulb': o.visible_shadow=False; o.visible_diffuse=False
    return objs
def lights(kit_lamps,sun=True,lamps=True,sky=True):
    s=bpy.context.scene
    for o in [o for o in s.collection.objects if o.type=='LIGHT']: bpy.data.objects.remove(o,do_unlink=True)
    s.world.node_tree.nodes['Background'].inputs[1].default_value=2.6 if sky else 0
    if sun:
        l=bpy.data.lights.new('sun','SUN'); l.energy=SUN; l.color=SUNC; l.angle=.012; o=bpy.data.objects.new('sun',l); d=mathutils.Vector((SUNDIR[0],-SUNDIR[2],SUNDIR[1])); o.rotation_euler=d.to_track_quat('Z','Y').to_euler(); s.collection.objects.link(o)
    if lamps:
        for i,(x,y,z,w,c,r) in enumerate(kit_lamps): l=bpy.data.lights.new(f'l{i}','POINT'); l.energy=w*1.5; l.color=c; l.shadow_soft_size=max(r,.04); o=bpy.data.objects.new(f'l{i}',l); o.location=(x,-z,y); s.collection.objects.link(o)
