"""Path-traces the light in the house: lightmaps, per-vertex light and a 3D probe grid. Sunlight's first hit is left to the game (real-time shadows)."""
import sys,os; sys.path.insert(0,os.path.dirname(__file__)); import scene,bpy,house,models,time,pickle,numpy as np
SPP=int(sys.argv[1]) if len(sys.argv)>1 else 96; only=sys.argv[2].split(',') if len(sys.argv)>2 else None; OUT='baked/'; os.makedirs(OUT,exist_ok=True)
s=scene.setup(); models.place(house.k,house.IMP); objs=scene.build(house.k); k=house.k
pickle.dump(dict(lm={q:(b.P,b.N,b.UV,b.L,b.T) for q,b in k.lm.items()},vl={q:(b.P,b.N,b.UV,b.T) for q,b in k.vl.items()},mats=k.M,dens=k.dens,col=k.col),open(OUT+'geo.pkl','wb'))
# probe grid
G0=np.array([-8.0,0.0,-5.5]); ST=.5; DIM=(51,10,40)
if not only or 'probe' in only:
    e=.004; P=[];T=[]; fd=[(1,0,0),(-1,0,0),(0,1,0),(0,-1,0),(0,0,1),(0,0,-1)]; c=0
    for iz in range(DIM[2]):
        for iy in range(DIM[1]):
            for ix in range(DIM[0]):
                o=G0+np.array([ix+.0,iy+.0,iz+.0])*ST+[.02 if ix==0 else 0,.08 if iy==0 else 0,.02 if iz==0 else 0]
                for f in fd:
                    f=np.array(f,float); u=np.roll(f,1); v=np.cross(f,u); P+=[o+f*e-u*e-v*e,o+f*e+u*e-v*e,o+f*e+u*e+v*e,o+f*e-u*e+v*e]; T+=[[c,c+1,c+2],[c,c+2,c+3]]; c+=4
    P=np.array(P); T=np.array(T); me=bpy.data.meshes.new('probe'); me.from_pydata(np.stack([P[:,0],-P[:,2],P[:,1]],1),[],T.tolist()); a=me.color_attributes.new('irr','FLOAT_COLOR','POINT'); me.color_attributes.active_color=a; me.uv_layers.new(name='lm')
    po=bpy.data.objects.new('probe',me); m=bpy.data.materials.new('p'); m.use_nodes=True; me.materials.append(m); s.collection.objects.link(po); po.visible_shadow=po.visible_diffuse=po.visible_glossy=False; po.hide_render=True
c=s.cycles; c.samples=SPP; c.use_denoising=False; c.max_bounces=7; s.render.bake.margin=0; s.render.bake.use_clear=True
PASSES=[('sun',dict(sun=True,lamps=False,sky=False),{'INDIRECT'}),('sky',dict(sun=False,lamps=True,sky=True),{'DIRECT','INDIRECT'})]
def sel(L):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in L]; bpy.context.view_layer.objects.active=L[0]
PXM=bpy.data.materials.new('px'); PXM.use_nodes=True
def done(n): return os.path.exists(OUT+n+'.npy')
for pn,li,filt in PASSES:
    scene.lights(house.LAMPS,**li)
    for room,S in scene.LM.items():
        n=f'lm_{room}_{pn}'
        if (only and room not in only) or done(n): continue
        L=[o for (r,kd,m),o in objs.items() if r==room and kd=='lm' and not k.M[m].get('glass')]; t=time.time()
        im=bpy.data.images.new(n,S,S,alpha=True,float_buffer=True); im.generated_color=(0,0,0,0)
        for o in L:
            nt=o.material_slots[0].material.node_tree; nd=nt.nodes.get('BK') or nt.nodes.new('ShaderNodeTexImage'); nd.name='BK'; nd.image=im; nt.nodes.active=nd; o.data.uv_layers.active=o.data.uv_layers['lm']
        sel(L); c.samples=SPP; bpy.ops.object.bake(type='DIFFUSE',pass_filter=filt,target='IMAGE_TEXTURES',margin=0,use_clear=True); a=np.zeros(S*S*4,np.float32); im.pixels.foreach_get(a); np.save(OUT+n,a.reshape(S,S,4).astype(np.float16)); bpy.data.images.remove(im); print('BAKED',n,round(time.time()-t),'s',flush=True)
    for room in scene.LM:
        n=f'vl_{room}_{pn}'
        if (only and room not in only) or done(n): continue
        L=[(m,o) for (r,kd,m),o in objs.items() if r==room and kd=='vl' and not k.M[m].get('glass') and m!='bulb']; t=time.time()
        if not L: continue
        # light is gathered just off the surface and a little toward the middle of each face, so vertices touching walls don't bake black
        px=[]
        for m,o in L:
            b=k.vl[(room,m)]; cen=b.P[b.T].mean(1); acc=np.zeros_like(b.P); cnt=np.zeros(len(b.P)); [np.add.at(acc,b.T[:,q],cen) for q in range(3)]; [np.add.at(cnt,b.T[:,q],1) for q in range(3)]; C=acc/np.maximum(cnt,1)[:,None]; P=b.P+(C-b.P)*.3+b.N*.008
            me=bpy.data.meshes.new('px'); me.from_pydata(np.stack([P[:,0],-P[:,2],P[:,1]],1),[],b.T.tolist()); me.normals_split_custom_set_from_vertices(np.stack([b.N[:,0],-b.N[:,2],b.N[:,1]],1)); at=me.color_attributes.new('irr','FLOAT_COLOR','POINT'); me.color_attributes.active_color=at; me.uv_layers.new(name='lm'); me.materials.append(PXM); q=bpy.data.objects.new('px',me); s.collection.objects.link(q); q.visible_shadow=q.visible_diffuse=q.visible_glossy=q.visible_transmission=False; px.append((m,q))
        sel([q for _,q in px]); c.samples=SPP*2; bpy.ops.object.bake(type='DIFFUSE',pass_filter=filt,target='VERTEX_COLORS'); R={}
        for m,o in px: a=np.zeros(len(o.data.vertices)*4,np.float32); o.data.color_attributes['irr'].data.foreach_get('color',a); R[m]=a.reshape(-1,4)[:,:3]; d=o.data; bpy.data.objects.remove(o,do_unlink=True); bpy.data.meshes.remove(d)
        np.save(OUT+n,R,allow_pickle=True); print('BAKED',n,round(time.time()-t),'s',flush=True)
    n='probe_'+pn
    if (not only or 'probe' in only) and not done(n):
        t=time.time(); po.hide_render=False; sel([po]); c.samples=max(24,SPP//3); bpy.ops.object.bake(type='DIFFUSE',pass_filter=filt,target='VERTEX_COLORS'); a=np.zeros(len(po.data.vertices)*4,np.float32); po.data.color_attributes['irr'].data.foreach_get('color',a); np.save(OUT+n,a.reshape(DIM[2],DIM[1],DIM[0],6,4,4)[...,:3].mean(4)); po.hide_render=True; print('BAKED',n,round(time.time()-t),'s',flush=True)
print('ALL DONE')
