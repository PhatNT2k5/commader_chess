import bpy as B, numpy as np, math, os
from mathutils import Vector
from math import sin,cos,pi
from pathlib import Path
root=Path(__file__).resolve().parents[2]
def attach(o,name,parent,loc):
 o.name=name
 o.parent=parent
 o.location=loc
 return o
def group(name,parent=None,loc=(0,0,0)):
 o=B.data.objects.new(name,None)
 B.context.collection.objects.link(o)
 return attach(o,name,parent,loc)
def texture(name,img):
 h,w=img.shape[:2]
 t=B.data.images.new(name,w,h,alpha=False)
 t.colorspace_settings.name='sRGB' if name=='paint' else 'Non-Color'
 t.pixels.foreach_set(np.dstack([img,np.ones((h,w))]).astype('f').ravel())
 t.pack()
 return t
def paint(name,col,metal=.32,rough=.43):
 m=B.data.materials.new(name);m.use_nodes=True
 n=m.node_tree.nodes;link=m.node_tree.links.new
 bs=next(v for v in n if v.type=='BSDF_PRINCIPLED')
 bs.inputs['Base Color'].default_value=(*col,1)
 bs.inputs['Roughness'].default_value=rough
 bs.inputs['Metallic'].default_value=metal
 m.diffuse_color=(*col,1)
 if name=='faction':
  # Bake repeating lacquer wear and pitting into UV space.
  rng=np.random.default_rng(132)
  a=rng.random((256,256))
  y,x=np.mgrid[:256,:256]
  edge=np.minimum.reduce([x,y,255-x,255-y])
  chip=(edge<4)*(a>.56)
  wear=np.clip(.88+a*.12-chip*.53,0,1)
  height=(a-.5)*.04-chip*.13
  def node(label,arr):
   t=n.new('ShaderNodeTexImage');t.image=texture(label,arr)
   return t.outputs[0]
  link(node('paint',wear[:,:,None]*np.array(col)),bs.inputs['Base Color'])
  normal=n.new('ShaderNodeNormalMap')
  link(node('normal',np.stack([.5+height,.5-height,np.ones_like(a)],2)),normal.inputs[1])
  link(normal.outputs[0],bs.inputs['Normal'])
  orm=node('AO_roughness_metallic',np.stack([.91+.09*a,.36+.18*a,.23+.6*chip],2))
  sep=n.new('ShaderNodeSeparateColor');link(orm,sep.inputs[0])
  link(sep.outputs[1],bs.inputs['Roughness']);link(sep.outputs[2],bs.inputs['Metallic'])
  tree=B.data.node_groups.new('glTF Material Output','ShaderNodeTree')
  tree.interface.new_socket(name='Occlusion',in_out='INPUT',socket_type='NodeSocketFloat')
  gn=n.new('ShaderNodeGroup');gn.node_tree=tree;link(sep.outputs[0],gn.inputs[0])
 return m
def init(side):
 global M
 B.ops.wm.read_factory_settings(use_empty=True)
 M=[paint('faction',(.019,.47,.4) if side else (.94,.31,.021)),paint('graphite',(.048,.055,.061),.65),paint('steel',(.19,.23,.24),.75),paint('glass',(.026,.104,.18),.68,.14),paint('ivory',(.86,.78,.52)),paint('earth',(.18,.115,.065)),paint('beacon',(.98,.09,.025))]
 return group('chassis')
def mesh(name,parent,loc,v,f,m=0,bevel=.002):
 data=B.data.meshes.new(name)
 data.from_pydata(v,[],f);data.update()
 uv=data.uv_layers.new()
 for face in data.polygons:
  axes=sorted(range(3),key=lambda j:abs(face.normal[j]))[:2]
  for j in axes:
   values=[v[i][j] for i in face.vertices]
   for l,value in zip(face.loop_indices,values):
    uv.data[l].uv[axes.index(j)]=(value-min(values))/max(1e-6,max(values)-min(values))
 o=B.data.objects.new(name,data);B.context.collection.objects.link(o)
 attach(o,name,parent,loc)
 data.materials.append(M[m])
 if bevel:
  # Wider two-step chamfer so edges catch the light at board scale.
  mod=o.modifiers.new('Chamfer','BEVEL');mod.width=bevel*2.2;mod.segments=2
  mod.limit_method='ANGLE';mod.angle_limit=math.radians(35)
 return o
def slab(parent,loc,points,h,m=0,taper=1,name='armor',bevel=.002):
 n=len(points)
 v=[(x*s,y*s,z) for z,s in [(-h/2,1),(h/2,taper)] for x,y in points]
 f=[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
 return mesh(name,parent,loc,v,f,m,bevel)
def box(p,loc,size,m=0,name='plate',cut=.001,taper=1):
 a,b,h=size[0]/2,size[1]/2,size[2]
 c=min(cut,a*.9,b*.9)
 return slab(p,loc,[(-a+c,-b),(a-c,-b),(a,-b+c),(a,b-c),(a-c,b),(-a+c,b),(-a,b-c),(-a,-b+c)],h,m,taper,name,min(.002,h*.16))
def cyl(p,loc,r,h,m=1,axis=2,name='hub',n=12,r2=None):
 v=[(cos(i*2*pi/n)*r,sin(i*2*pi/n)*r) for i in range(n)]
 o=slab(p,loc,v,h,m,(r2/r if r2 is not None else 1),name,0)
 if axis!=2:o.rotation_euler[1-axis]=(1 if axis==0 else -1)*pi/2
 return o
def export(name,side):
 sc=B.context.scene;vl=B.context.view_layer
 vl.update()
 for o in list(sc.objects):
  if o.type=='MESH' and o.modifiers:
   evaluated=o.evaluated_get(B.context.evaluated_depsgraph_get())
   data=B.data.meshes.new_from_object(evaluated)
   o.modifiers.clear();o.data=data
 vl.update()
 tag=name+str(side)
 print(tag,'tris',sum(len(f.vertices)-2 for o in sc.objects if o.type=='MESH' for f in o.data.polygons))
 B.ops.export_scene.gltf(filepath=str(root/'public/models'/(tag+'.glb')),export_format='GLB',export_yup=True,export_animations=name in ['infantry','militia','engineer'],export_animation_mode='NLA_TRACKS')
 sc.render.engine='CYCLES';sc.cycles.samples=3;sc.cycles.use_denoising=True
 sc.render.resolution_x=360;sc.render.resolution_y=300;sc.render.resolution_percentage=100
 sc.world=B.data.worlds.new('Studio');sc.world.color=(.31,.35,.4)
 for loc,power in [((1,-2,3),180),((-1,1,1.6),80)]:
  B.ops.object.light_add(type='AREA',location=loc)
  l=B.context.object;l.data.energy=power;l.data.size=2;l.rotation_euler=(-Vector(loc)).to_track_quat('-Z','Y').to_euler()
 B.ops.object.camera_add();cam=sc.camera=B.context.object;cam.data.type='ORTHO';cam.data.ortho_scale=1.17 if name not in ['tank','jet'] else 1.02
 for j,loc in enumerate([(0,-3,.42),(3,0,.42),(0,0,3),(1.6,-2,2.5)]):
  cam.location=loc;cam.rotation_euler=(Vector((0,0,.115))-Vector(loc)).to_track_quat('-Z','Y').to_euler()
  sc.render.filepath=str(root/'art/renders'/(tag+'-'+str(j)+'.png'))
  B.ops.render.render(write_still=True)
 B.context.preferences.filepaths.save_version=0
 B.ops.wm.save_as_mainfile(filepath=str(root/'art/source'/(tag+'.blend')))


def wheels(p,axles,w=.153,r=.061):
 for s,l in [(-1,'L'),(1,'R')]:
  for j,y in enumerate(axles):
   o=group('wheel_'+l+str(j+1),p,(s*w,y,r))
   cyl(o,(0,0,0),r,.074,1,0,n=14)
   cyl(o,(s*.039,0,0),r*.73,.009,2,0,n=12)
   cyl(o,(s*.044,0,0),r*.42,.012,0,0,n=8)
def truck(p,side):
 box(p,(0,0,.103),(.29,.624,.086),1,cut=.037)
 box(p,(0,-.205,.191),(.31,.203,.165),0,cut=.054 if side else .021,taper=.96)
 box(p,(0,-.212,.234),(.317,.202,.073),3,cut=.04,taper=.94)
 box(p,(0,-.21,.278),(.317,.209,.026),0,cut=.038)
 box(p,(0,-.311,.232),(.012,.015,.076))
 box(p,(0,-.311,.16),(.159,.016,.065),1)
 box(p,(0,-.322,.101),(.355,.039,.044),2)
 for s in [-1,1]:box(p,(s*.114,-.314,.161),(.049,.019,.029),4)
 box(p,(0,.111,.157),(.338,.441,.039),0,cut=.027)
 wheels(p,[-.218,-.062,.127,.259],.153,.067)
def radar(p,loc):
 o=group('radar',p,loc)
 cyl(o,(0,0,.047),.012,.104,2)
 d=group('dish',o,(0,0,.104));d.rotation_euler.x=-.41
 cyl(d,(0,0,0),.044,.043,2,1,n=20,r2=.105)
 cyl(d,(0,.023,0),.101,.005,1,1,n=20)
 cyl(d,(0,.053,0),.007,.072,4,1)
 for j in range(8):
  a=j*pi/4
  o=box(d,(.047*cos(a),.028,.047*sin(a)),(.095,.006,.004),2)
  o.rotation_euler.y=-a
def armature(parent):
 data=B.data.armatures.new('Skeleton')
 o=B.data.objects.new('Soldier',data);B.context.collection.objects.link(o)
 o.parent=parent;B.context.view_layer.objects.active=o;o.select_set(True)
 B.ops.object.mode_set(mode='EDIT')
 for n,a,b in [('body',(0,0,.13),(0,0,.26)),('left',(-.034,0,.14),(-.034,0,.017)),('right',(.034,0,.14),(.034,0,.017)),('arms',(0,0,.227),(0,-.14,.212))]:
  bone=data.edit_bones.new(n);bone.head=a;bone.tail=b
  if n=='arms':bone.parent=data.edit_bones['body']
 B.ops.object.mode_set(mode='OBJECT')
 o.animation_data_create()
 for n in ['run','fire','idle']:
  action=B.data.actions.get(n) or B.data.actions.new(n)
  action.use_fake_user=True;o.animation_data.action=action
  if len(action.slots):o.animation_data.action_slot=action.slots[0];continue
  for j in range(5):
   t=sin(j*pi/2)
   for bone in o.pose.bones:
    bone.rotation_mode='XYZ'
    amp={'body':.08,'left':.68,'right':-.68,'arms':.11}[bone.name] if n=='run' else (.19 if n=='fire' and bone.name=='arms' else .022)
    bone.rotation_euler.x=t*amp
    bone.keyframe_insert(data_path='rotation_euler',frame=j*5+1)
 o.animation_data.action=None
 for name in ['run','fire','idle']:
  track=o.animation_data.nla_tracks.new();track.name=name
  track.strips.new(name,1,B.data.actions[name]);track.mute=name!='idle'
 o.select_set(False)
 return o
def soldier(p,loc,side,scout=False,scale=1):
 root=group('scout' if scout else 'rifleman',p,loc)
 rig=armature(root)
 def bone(n,z):
  o=group(n+'_pivot',rig,(0,0,0));o.parent_type='BONE';o.parent_bone=n
  B.context.view_layer.update()
  o.matrix_world=root.matrix_world.copy()
  return o
 body=bone('body',0);arms=bone('arms',0)
 for s,l in [(-1,'left'),(1,'right')]:
  leg=bone(l,0)
  box(leg,(s*.034,-s*.026,.027),(.048,.09,.044),1,cut=.012)
  cyl(leg,(s*.034,-s*.017,.096),.029,.127,5 if scout else 2,n=8).rotation_euler.x=-s*.23
  cyl(arms,(s*.061,-.033,.209),.024,.101,0,1,n=8)
  cyl(arms,(s*.042,-.076,.198),.019,.095,5,1,n=8).rotation_euler.z=-s*.36
  cyl(arms,(s*.03,-.12,.204),.021,.032,1,n=8)
 box(body,(0,0,.191),(.119,.087,.125),5 if scout else 0,cut=.032,taper=1.06)
 box(body,(0,.059,.203),(.094,.049,.108),5,cut=.015)
 box(body,(0,-.038,.185),(.105,.031,.061),2,cut=.013)
 cyl(body,(0,-.018,.285),.047,.084,5,n=10)
 cyl(body,(0,-.017,.327),.061,.05,4 if scout else 0,n=10 if side else 8,r2=.77*.061)
 cyl(body,(0,-.018,.314),.069,.011,1 if scout else 0,n=12)
 box(body,(0,-.059,.294),(.079,.029,.023),3,cut=.012)
 box(arms,(.027,-.118,.221),(.03,.194,.037),1 if not scout else 5)
 cyl(arms,(.027,-.241,.224),.009,.101,2,1,n=8)
 box(arms,(.027,-.117,.189),(.022,.033,.049),1)
 for s in [-1,1]:
  box(body,(s*.044,-.051,.179),(.029,.036,.055),5 if scout else 0,cut=.006)
  cyl(body,(s*.048,-.019,.286),.018,.018,1,0,n=8)
 if scout:
  cyl(body,(0,-.017,.255),.067,.033,0,n=9)
  box(body,(0,-.073,.305),(.124,.079,.011),0)
 else:
  cyl(body,(0,-.017,.346),.047,.028,0,n=10,r2=.032)
  box(arms,(.027,-.124,.251),(.026,.072,.018),2)
  box(body,(0,.088,.207),(.081,.027,.043),0)
 root.rotation_euler.x=.16
 root.scale=(scale,)*3
 return root
