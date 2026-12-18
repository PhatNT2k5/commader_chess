import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from common import *
for side in range(2):
 p=init(side)
 for j,(x,y) in enumerate([(-.177,.114),(.177,.114),(0,-.087)]):
  o=soldier(p,(x,y,0),side)
  o.rotation_euler.z=(j-1)*.12
 group('muzzle',p,(.027,-.378,.224))
 for o in [a for a in p.children if a.name.startswith('rifleman')]:
  if o.location.y>0:o.rotation_euler.z=o.location.x*1.43
  else:o.scale.z=.78
  box(o,(0,.071,.251),(.092,.041,.043),2,cut=.012)
 export('infantry',side)
