import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from common import *
for side in range(2):
 p=init(side)
 truck(p,side)
 for s in [-1,1]:
  deck=group('bridge',p,(s*.106,.014,.318))
  for h in [-.045,.045]:box(deck,(0,0,h),(.155,.647,.023),0,cut=.017)
  for j in range(8):
   box(deck,(s*.067,j*.076-.268,0),(.017,.02,.109),2).rotation_euler.x=(-1)**j*.76
  soldier(p,(s*.293,.089,0),side,False,.65)
 group('muzzle',p,(0,-.34,.12))
 for j in range(13):
  for s in [-1,1]:box(p,(s*.106,j*.049-.29,.378),(.131,.009,.012),2)
 for s in [-1,1]:
  for j in range(5):
   box(p,(s*.187,j*.112-.218,.315),(.014,.091,.053),2,cut=.006)
  box(p,(s*.117,.337,.151),(.032,.018,.021),6)
 export('engineer',side)
