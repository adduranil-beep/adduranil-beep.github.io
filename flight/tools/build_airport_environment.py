"""Add OSM scenery to existing CGK visual data (ODbL); no flight procedures."""
import json, math, pathlib, sys, xml.etree.ElementTree as ET
p=pathlib.Path(__file__).resolve().parents[1]/'airport-detail-data.js'
raw=p.read_text(); data=json.loads(raw.split('window.SKY_AIRPORT_DETAIL=',1)[1].rstrip().rstrip(';')); cgk=data['CGK']; origin=cgk['origin']
r=ET.parse(sys.argv[1]).getroot()
nodes={n.get('id'):[round((float(n.get('lon'))-origin[1])*110550),round((float(n.get('lat'))-origin[0])*111195)] for n in r.findall('node')}
def length(a):return sum(math.dist(x,y) for x,y in zip(a,a[1:]))
def area(a):return abs(sum(x[0]*y[1]-x[1]*y[0] for x,y in zip(a,a[1:])))/2
def clean(a,tol=3):
 if len(a)<3:return a
 x,y=a[0],a[-1];dx,dy=y[0]-x[0],y[1]-x[1];dd=dx*dx+dy*dy
 d=[]
 for q in a[1:-1]:
  f=max(0,min(1,((q[0]-x[0])*dx+(q[1]-x[1])*dy)/max(1,dd)))
  d.append(math.hypot(q[0]-x[0]-f*dx,q[1]-x[1]-f*dy))
 i=1+max(range(len(d)),key=d.__getitem__)
 return clean(a[:i+1],tol)[:-1]+clean(a[i:],tol) if max(d)>tol else [x,y]
b=[]; roads=[];park=[];water=[];trees=[];stands=[]
for w in r.findall('way'):
 t={x.get('k'):x.get('v') for x in w.findall('tag')};ids=[x.get('ref') for x in w.findall('nd')]
 if len(ids)<2 or any(x not in nodes for x in ids):continue
 a=[nodes[x] for x in ids]; closed=ids[0]==ids[-1] and len(a)>=4; ar=area(a) if closed else 0; le=length(a)
 q=clean(a,2.4 if closed else 4.0)
 if closed and len(q)<4:continue
 if len(q)>180:continue
 k=t.get('building','')
 if closed and k and k not in ('roof','gasometer','storage_tank') and t.get('aeroway') not in ('terminal','hangar') and ar>100:
  ty=2 if k in ('warehouse','hangar','industrial','fire_station') else 1 if k in ('office','hotel','transportation','train_station','parking') or ar>1000 else 0
  try:h=max(3,min(70,round(float(t['height'].split()[0]))))
  except (KeyError,ValueError):h=13 if ty==1 else 9 if ty==2 else 5
  b.append((ar,[ty,h,q]))
 highway=t.get('highway','')
 if highway in ('motorway','trunk','primary','secondary','tertiary','service','unclassified','residential') and le>45 and not t.get('tunnel')=='yes':
  ty=3 if highway in ('motorway','trunk','primary') else 2 if highway in ('secondary','tertiary') else 1
  roads.append((le*(1+ty*.65),[ty,q]))
 if closed and t.get('amenity')=='parking' and ar>200:park.append((ar,q))
 if closed and t.get('natural')=='water' and ar>100:water.append((ar,q))
 if t.get('natural')=='tree_row' and le>40:trees.append((le,q))
 if t.get('aeroway')=='parking_position' and not closed and le>12 and le<220:stands.append((le,q))
def take(a,n):return [v for _,v in sorted(a,key=lambda x:x[0],reverse=True)[:n]]
# Small offline budget; retain largest/most prominent shapes, not full cadastral inventory.
cgk['environment']={'buildings':take(b,175),'roads':take(roads,90),'parking':take(park,25),'water':take(water,18),'trees':take(trees,24),'stands':take(stands,55)}
p.write_text(raw.split('window.SKY_AIRPORT_DETAIL=',1)[0]+'window.SKY_AIRPORT_DETAIL='+json.dumps(data,separators=(',',':'),ensure_ascii=False)+';\n')
print({k:len(v) for k,v in cgk['environment'].items()})
