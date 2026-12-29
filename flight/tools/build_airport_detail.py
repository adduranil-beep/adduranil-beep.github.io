import xml.etree.ElementTree as E,math,collections,heapq,json,pathlib
r=E.parse(__import__('sys').argv[1]).getroot();nodes={x.get('id'):(float(x.get('lat')),float(x.get('lon'))) for x in r.findall('node')}
ways={}
for w in r.findall('way'):
 t={e.get('k'):e.get('v') for e in w.findall('tag')};ids=[e.get('ref') for e in w.findall('nd') if e.get('ref') in nodes]
 if len(ids)>1:ways[w.get('id')]=(t,ids)
origin=(-6.13,106.66)
def metric(p):return [(p[1]-origin[1])*110550,(p[0]-origin[0])*111195]
def Q(i):return [round(x) for x in metric(nodes[i])]
def dist(a,b):return math.hypot(*(x-y for x,y in zip(Q(a),Q(b))))
def simplify(p,tol=1.5):
 if len(p)<3:return p
 a,b=p[0],p[-1];dx=b[0]-a[0];dy=b[1]-a[1];dd=dx*dx+dy*dy;best=0;ii=0
 for i,q in enumerate(p[1:-1],1):
  f=max(0,min(1,((q[0]-a[0])*dx+(q[1]-a[1])*dy)/max(dd,1e-7)));d=math.hypot(q[0]-a[0]-f*dx,q[1]-a[1]-f*dy)
  if d>best:best=d;ii=i
 return simplify(p[:ii+1],tol)[:-1]+simplify(p[ii:],tol) if best>tol else [a,b]
def coords(ids,tol=1.5):return simplify([Q(i) for i in ids],tol)
def graph_add(a,b):
 if a==b:return
 graph[a].append((b,dist(a,b)));graph[b].append((a,dist(a,b)))
graph=collections.defaultdict(list)
tax=[];apron=[];terminal=[]
for id,(t,ids) in ways.items():
 k=t.get('aeroway')
 if k in ('taxiway','taxilane'):
  for a,b in zip(ids,ids[1:]):graph_add(a,b)
  tax.append(coords(ids,2.5))
 if k=='apron' and ids[0]==ids[-1] and len(ids)>=4:apron.append(coords(ids,2.5))
 if k in ('terminal','hangar') and ids[0]==ids[-1] and len(ids)>=4:terminal.append([t.get('name',''),coords(ids,1.5),22 if k=='terminal' else 14])
# stitch outer rings of T1/T2; omit holes in illustrative volumes
for re in r.findall('relation'):
 t={x.get('k'):x.get('v') for x in re.findall('tag')}
 if t.get('aeroway')!='terminal':continue
 segs=[ways[m.get('ref')][1][:] for m in re.findall('member') if m.get('role')=='outer' and m.get('ref') in ways]
 while segs:
  ids=segs.pop(0)
  while ids[0]!=ids[-1] and segs:
   for j,s in enumerate(segs):
    if ids[-1]==s[0]:ids+=s[1:];segs.pop(j);break
    if ids[-1]==s[-1]:ids+=s[-2::-1];segs.pop(j);break
   else:break
  if ids[0]==ids[-1] and len(ids)>=4:terminal.append([t.get('name',''),coords(ids,2),19])
stand=ways['1122478703'][1]; target=stand[0];assert target in graph
D={target:0};prev={};pq=[(0,target)]
while pq:
 d,i=heapq.heappop(pq)
 if d!=D[i]:continue
 for j,x in graph[i]:
  v=d+x
  if v<D.get(j,1e20):D[j]=v;prev[j]=i;heapq.heappush(pq,(v,j))
# Primary modeled runway frame (OurAirports endpoints)
a,b=(-6.1426,106.643997),(-6.13032,106.674004)
cx,cy=[(x+y)/2 for x,y in zip(metric(a),metric(b))];ax,ay=metric(a);bx,by=metric(b);h=math.atan2(bx-ax,by-ay)
def local(i):
 e,n=Q(i);e-=cx;n-=cy;return e*math.cos(h)-n*math.sin(h),-e*math.sin(h)-n*math.cos(h)
cand=[]
for i in D:
 x,z=local(i)
 if abs(x)<42 and abs(z)<1870:cand.append((z,abs(x),i))
print('candidates',len(cand))
chosen=[]
for z,x,i in sorted(cand,key=lambda a:a[1]):
 if all(abs(z-j[0])>100 for j in chosen):chosen.append((z,x,i))
routes=[]
for z,x,i in sorted(chosen):
 ids=[i]
 while ids[-1]!=target:ids.append(prev[ids[-1]])
 ids+=stand[1:]
 routes.append(coords(ids,1.5));print('exit',round(z),round(x),len(routes[-1]),round(D[i]))
assert len(routes)>=2
bridges=[]
for id,(t,ids) in ways.items():
 if t.get('aeroway')=='jet_bridge' and len(ids)<=16 and id!='1336394558':bridges.append(coords(ids,1.5))
# Gate model uses the last straight of the stand's lead-in; bridge anchor identified from map.
bridge=coords(ways['1336394558'][1],1)
data={'origin':origin,'taxi':tax,'apron':apron,'terminal':terminal,'bridges':bridges,'stand':coords(stand,1),'bridge':bridge,'routes':routes,'source':'OpenStreetMap contributors • 29 Dec 2026'}
s='/* OpenStreetMap contributors, ODbL 1.0. Simplified airport scenery, not navigation. */\nwindow.SKY_AIRPORT_DETAIL='+json.dumps({'CGK':data},separators=(',',':'),ensure_ascii=False)+';\n'
(pathlib.Path(__file__).resolve().parents[1]/'airport-detail-data.js').write_text(s);print('counts',len(tax),len(apron),len(terminal),len(bridges),len(s))
