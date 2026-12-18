import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from common import *
for side in range(2):
 p=init(side)
 for j,(x,y) in enumerate([(-.205,.043),(.205,.043),(0,.131)]):
  o=soldier(p,(x,y,0),side,True)
  o.rotation_euler.z=[-.21,.21,0][j]
 group('muzzle',p,(.027,-.16,.224))
 for o in [a for a in p.children if a.name.startswith('scout')]:
  cyl(o,(0,-.068,.323),.089,.024,4,n=12,r2=.041)
  box(o,(.042,-.067,.187),(.024,.023,.162),0).rotation_euler.y=-.42
 export('militia',side)
