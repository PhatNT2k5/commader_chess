from pathlib import Path
import bpy as B
from mathutils import Vector
root=Path(__file__).resolve().parents[2]
B.ops.wm.open_mainfile(filepath=str(root/'art/source/tank0.blend'))
s=B.context.scene
s.camera.location=(1.2,-1.95,1.11)
s.camera.rotation_euler=(Vector((0,0,.137))-s.camera.location).to_track_quat('-Z','Y').to_euler()
s.camera.data.ortho_scale=1.17
B.data.objects['turret'].rotation_euler.z=-.49
s.render.resolution_x=1300;s.render.resolution_y=900
s.render.film_transparent=True
s.cycles.samples=16
s.view_settings.exposure=-.42
for o in s.objects:
 if o.type=='LIGHT':
  o.data.color=(1,.72,.34) if o.location.x>0 else (.2,.73,1)
s.render.filepath=str(root/'public/cover.png')
B.ops.render.render(write_still=True)
