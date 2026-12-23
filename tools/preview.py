import sys,os; sys.path.insert(0,os.path.dirname(__file__)); import scene,bpy,mathutils,house,models,time
s=scene.setup(); models.place(house.k,house.IMP); objs=scene.build(house.k,True); scene.lights(house.LAMPS)
print('tris',sum(len(o.data.polygons) for o in objs.values()))
cams={'great1':((-6.5,1.9,4.2),(3,1.0,-2.5)),'great2':((6.9,2.4,-4.6),(-3,1.0,2)),'living':((1.4,1.5,4.2),(6.6,.9,.3)),'kitchen':((-2.6,1.7,2.9),(-7.2,.9,-1.8)),'hall':((-7.2,1.6,6.9),(4,1.3,6.9)),'east':((9.4,1.7,7.2),(9.38,1.2,-4)),'library':((1.1,1.8,13.1),(6.2,.9,9.4)),'play':((-1.0,1.9,8.9),(-5.6,.6,12.6)),'sun':((11.3,1.8,1.6),(15.6,1.0,-4)),'kit2':((-3.0,2.6,-4.9),(-7.0,.8,2.6)),'liv2':((7.6,2.3,4.9),(1.5,.7,-1.5)),'lib2':((7.4,2.1,8.7),(2.0,.7,13)),'play2':((-7.6,2.1,13.3),(-1.0,.7,9.0)),'sun2':((16.6,2.0,2.1),(11.5,.9,-3)),'east2':((9.38,1.5,-5.2),(9.3,1.2,4)),'door':((-1.9,1.9,1.2),(1.0,1.3,5.6)),'hall2':((10.1,1.7,6.9),(2,1.3,6.9))}
want=sys.argv[1].split(',') if len(sys.argv)>1 and sys.argv[1]!='all' else cams; spp=int(sys.argv[2]) if len(sys.argv)>2 else 40
c=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',c); s.collection.objects.link(co); s.camera=co; c.lens=20; c.clip_start=.02
s.render.resolution_x=800; s.render.resolution_y=450; s.cycles.samples=spp; s.cycles.use_denoising=True; s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'; s.view_settings.exposure=.55; s.render.use_persistent_data=True
B=lambda p: mathutils.Vector((p[0],-p[2],p[1]))
for n in want:
    a,b=cams[n]; co.location=B(a); co.rotation_euler=(B(b)-B(a)).to_track_quat('-Z','Y').to_euler(); s.render.filepath=os.path.abspath(f'prev/{n}.jpg'); s.render.image_settings.file_format='JPEG'; t=time.time(); bpy.ops.render.render(write_still=True); print(n,round(time.time()-t,1),'s',flush=True)
