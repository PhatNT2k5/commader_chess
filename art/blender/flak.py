import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from common import *
for side in range(2):
 p=init(side)
 wheels(p,[.091,-.122],.164,.068)
 box(p,(0,0,.093),(.336,.421,.062),2,cut=.045)
 cyl(p,(0,0,.144),.197,.069,0,n=16 if side else 8)
 t=group('turret',p,(0,0,.171))
 cyl(t,(0,0,.017),.161,.041,1)
 box(t,(0,0,.079),(.267,.204,.143),0,cut=.048,taper=.77)
 b=group('barrel',t,(0,-.02,.136));b.rotation_euler.x=-.67
 for s in [-1,1]:
  box(t,(s*.131,-.02,.079),(.066,.168,.095),2)
  cyl(b,(s*.055,-.12,0),.029,.197,1,1)
  cyl(b,(s*.055,-.254,0),.014,.195,2,1)
  cyl(b,(s*.055,-.353,0),.022,.044,1,1)
 group('muzzle',b,(.055,-.376,0))
 box(t,(0,.076,.179),(.092,.043,.069),3)
 for s in [-1,1]:
  for j in range(5):cyl(b,(s*.055,-.168-j*.014,0),.025,.007,0,1)
  box(t,(s*.14,-.021,.131),(.058,.129,.016),0)
  box(t,(s*.169,-.021,.085),(.012,.102,.039),1)
 for s in [-1,1]:
  for j in range(6):cyl(t,(s*.139,j*.019-.064,.148),.007,.046,4,0,n=6)
  box(t,(s*.045,.078,.18),(.024,.059,.078),0)
 cyl(t,(0,.114,.214),.011,.087,1)
 export('flak',side)
