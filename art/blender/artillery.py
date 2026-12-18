import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from common import *
for side in range(2):
 p=init(side)
 wheels(p,[.033],.151,.12)
 box(p,(0,.044,.125),(.291,.173,.063),2)
 for s in [-1,1]:
  o=group('trail',p,(s*.065,.077,.13));o.rotation_euler.z=-s*.397
  box(o,(0,.135,-.048),(.057,.291,.061),0).rotation_euler.x=-.35
  box(o,(0,.265,-.092),(.1,.052,.062),1)
 t=group('turret',p,(0,.017,.162))
 for s in [-1,1]:
  box(t,(s*.092,-.053,.086),(.081,.062,.186),0,cut=.023 if side else .009,taper=.72).rotation_euler.x=-.21
 b=group('barrel',t,(0,0,.111));b.rotation_euler.x=-.37
 for y,r,h,m in [(0,.055,.223,2),(-.17,.039,.181,0),(-.285,.029,.144,2),(-.37,.04,.061,1)]:
  cyl(b,(0,y,0),r,h,m,1)
 group('muzzle',b,(0,-.402,0))
 for s in [-1,1]:
  cyl(t,(s*.137,-.053,.102),.041,.024,1,0)
  cyl(t,(s*.152,-.053,.102),.027,.011,0,0)
  cyl(b,(s*.037,-.116,-.049),.019,.291,2,1)
  box(t,(s*.091,-.082,.1),(.062,.028,.083),2)
 for j in range(3):cyl(b,(0,-.214-j*.029,0),.041,.012,1,1)
 for s in [-1,1]:
  box(t,(s*.092,-.08,.146),(.089,.012,.082),0,cut=.009)
  for j in [-1,1]:cyl(t,(s*.092+j*.031,-.089,.169),.006,.011,1,1,n=8)
  box(p,(s*.125,.219,.086),(.057,.036,.079),2)
 cyl(b,(0,-.401,0),.024,.004,1,1)
 export('artillery',side)
