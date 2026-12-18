import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from common import *
for side in range(2):
 p=init(side)
 truck(p,side)
 radar(p,(0,-.271,.291))
 t=group('turret',p,(0,.123,.194))
 cyl(t,(0,0,.019),.133,.044,2)
 b=group('launcher',t,(0,.016,.132));b.rotation_euler.x=-.41
 for s in [-1,1]:
  box(t,(s*.107,.025,.071),(.041,.154,.143),0,cut=.012,taper=.67)
  for z in [-.055,.055]:
   cyl(b,(s*.063,0,z),.047,.376,0,1)
   cyl(b,(s*.063,-.241,z),.006,.12,2,1,r2=.047)
   for j in [-.156,.106,.177]:cyl(b,(s*.063,j,z),.049,.022,1,1)
 group('muzzle',b,(.063,-.299,.055))
 B.data.objects['radar'].scale=(.56,)*3
 for s in [-1,1]:
  box(p,(s*.134,-.204,.295),(.033,.136,.011),2)
  for j in range(3):box(p,(s*.179,.042+j*.073,.176),(.021,.064,.043),5)
 for s in [-1,1]:
  for h in [-.055,.055]:
   cyl(b,(s*.063,-.28,h),.022,.012,4,1)
   cyl(b,(s*.063,.189,h),.035,.011,2,1)
  box(p,(s*.13,-.312,.19),(.041,.022,.018),6)
 export('rocket',side)
