"""Re-lights one part of a room after a local change, keeping every other baked value as it was.
usage: rebake.py <spp> <room> <x0,x1,y0,y1,z0,z1 lightmap region> <vertex-lit materials,…>"""
import sys,os; sys.path.insert(0,os.path.dirname(__file__)); import scene,bpy,house,models,time,pickle,numpy as np
SPP=int(sys.argv[1]); room=sys.argv[2]; BX=[float(v) for v in sys.argv[3].split(',')]; MV={m for m in sys.argv[4].split(',') if m!='-'}; OUT='baked/'
s=scene.setup(); models.place(house.k,house.IMP); objs=scene.build(house.k); k=house.k; old=pickle.load(open(OUT+'geo.pkl','rb'))
for q,b in k.lm.items(): assert np.array_equal(b.L,old['lm'][q][3]),('lightmap layout moved',q)
for q,b in k.vl.items():
    if q not in old['vl'] or len(b.P)!=len(old['vl'][q][0]) or not np.allclose(b.P,old['vl'][q][0]):
        assert q[0]==room,('another room changed',q)
        if q[1]!='bulb': MV.add(q[1])
print('vertex light for',sorted(MV))
c=s.cycles; c.use_denoising=False; c.max_bounces=7; s.render.bake.margin=0
PASSES=[('sun',dict(sun=True,lamps=False,sky=False),{'INDIRECT'}),('sky',dict(sun=False,lamps=True,sky=True),{'DIRECT','INDIRECT'})]
def ghost(q): q.visible_shadow=q.visible_diffuse=q.visible_glossy=q.visible_transmission=False
def sel(L): bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in L]; bpy.context.view_layer.objects.active=L[0]
S=scene.LM[room]; part=[]
for (r,m),b in k.lm.items():
    if r!=room or k.M[m].get('glass'): continue
    lo=b.P[b.T].min(1); hi=b.P[b.T].max(1); use=np.all((hi>=[BX[0],BX[2],BX[4]])&(lo<=[BX[1],BX[3],BX[5]]),1)
    if not use.any(): continue
    T=b.T[use]; ids,inv=np.unique(T,return_inverse=True); T=inv.reshape(-1,3); P,N,L=b.P[ids]+b.N[ids]*.004,b.N[ids],b.L[ids] # just off the surface, or rays slip out through the matching face
    me=bpy.data.meshes.new('part'); me.from_pydata(np.stack([P[:,0],-P[:,2],P[:,1]],1),[],T.tolist()); me.normals_split_custom_set_from_vertices(np.stack([N[:,0],-N[:,2],N[:,1]],1)); u=me.uv_layers.new(name='lm'); u.data.foreach_set('uv',L[T.ravel()].ravel()); mt=bpy.data.materials.new('pt'); mt.use_nodes=True; me.materials.append(mt); q=bpy.data.objects.new('part',me); s.collection.objects.link(q); ghost(q); part.append(q); print('lightmap part',m,len(T),'faces')
PXM=bpy.data.materials.new('px'); PXM.use_nodes=True
for pn,li,filt in PASSES:
    scene.lights(house.LAMPS,**li); t=time.time(); n=f'lm_{room}_{pn}'
    im=bpy.data.images.new(n,S,S,alpha=True,float_buffer=True); im.generated_color=(0,0,0,0)
    for q in part: nt=q.material_slots[0].material.node_tree; nd=nt.nodes.get('BK') or nt.nodes.new('ShaderNodeTexImage'); nd.name='BK'; nd.image=im; nt.nodes.active=nd
    sel(part); c.samples=SPP; bpy.ops.object.bake(type='DIFFUSE',pass_filter=filt,target='IMAGE_TEXTURES',margin=0,use_clear=True); a=np.zeros(S*S*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(S,S,4); A=np.load(OUT+n+'.npy'); g=a[...,3]>.5; print(n,int(g.sum()),'texels, was',A[g][:,:3].mean().round(3),'now',a[g][:,:3].mean().round(3)); A[g]=a[g]; np.save(OUT+n,A.astype(np.float16)); bpy.data.images.remove(im); print('BAKED',n,round(time.time()-t),'s',flush=True)
    if not MV: continue
    t=time.time(); px=[]; n=f'vl_{room}_{pn}'
    for m in sorted(MV):
        b=k.vl[(room,m)]; cen=b.P[b.T].mean(1); acc=np.zeros_like(b.P); cnt=np.zeros(len(b.P)); [np.add.at(acc,b.T[:,q],cen) for q in range(3)]; [np.add.at(cnt,b.T[:,q],1) for q in range(3)]; C=acc/np.maximum(cnt,1)[:,None]; P=b.P+(C-b.P)*.3+b.N*.008
        me=bpy.data.meshes.new('px'); me.from_pydata(np.stack([P[:,0],-P[:,2],P[:,1]],1),[],b.T.tolist()); me.normals_split_custom_set_from_vertices(np.stack([b.N[:,0],-b.N[:,2],b.N[:,1]],1)); at=me.color_attributes.new('irr','FLOAT_COLOR','POINT'); me.color_attributes.active_color=at; me.uv_layers.new(name='lm'); me.materials.append(PXM); q=bpy.data.objects.new('px',me); s.collection.objects.link(q); ghost(q); px.append((m,q))
    sel([q for _,q in px]); c.samples=SPP*2; bpy.ops.object.bake(type='DIFFUSE',pass_filter=filt,target='VERTEX_COLORS'); R=np.load(OUT+n+'.npy',allow_pickle=True).item()
    for m,o in px: a=np.zeros(len(o.data.vertices)*4,np.float32); o.data.color_attributes['irr'].data.foreach_get('color',a); R[m]=a.reshape(-1,4)[:,:3]; print(' ',m,R[m].mean().round(3)); d=o.data; bpy.data.objects.remove(o,do_unlink=True); bpy.data.meshes.remove(d)
    np.save(OUT+n,R,allow_pickle=True); print('BAKED',n,round(time.time()-t),'s',flush=True)
pickle.dump(dict(lm={q:(b.P,b.N,b.UV,b.L,b.T) for q,b in k.lm.items()},vl={q:(b.P,b.N,b.UV,b.T) for q,b in k.vl.items()},mats=k.M,dens=k.dens,col=k.col),open(OUT+'geo.pkl','wb')); print('ALL DONE')
