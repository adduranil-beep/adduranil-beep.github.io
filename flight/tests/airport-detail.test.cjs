const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={window:{},location:{hostname:'localhost'},Image:class{},document:{getElementById(){}}};
for(const file of ['airports.js','runways.js','navigation.js','airport-detail-data.js','airport-detail.js','ground.js'])vm.runInNewContext(fs.readFileSync(__dirname+'/../'+file,'utf8'),ctx);
const {SkyAirfields:AF,SkyNav:N,SkyAirportDetail:A,SkyGround:G,SKY_AIRPORT_DETAIL:data}=ctx.window;
ctx.SkyAirportDetail=A;ctx.SkyGround=G;
const lo=AF.get('CGK'),m=A.project(data.CGK,N,lo),layout={mapped:m,side:1,offset:0,length:lo.length};
test('CGK data includes published terminal 1, 2, 3 and 286 mapped taxi polylines',()=>{
 assert.equal(m.taxi.length,286);assert.equal(m.apron.length,54);assert.equal(m.terminal.length,10);assert.equal(m.bridges.length,164);assert.ok(m.routes.length>10);
 for(const name of ['Terminal 1','Terminal 2','Terminal 3'])assert.ok(m.terminal.some(p=>p.name===name),name);
 const gate=N.geo(lo,m.gate.x,m.gate.z);assert.ok(gate.lat>-6.12&&gate.lat<-6.11&&gate.lon>106.66&&gate.lon<106.67)
});
test('mapped taxi route connects stopped aircraft to T3 stand for both runway headings',()=>{
 for(const h of [0,Math.PI])for(const z of [-1500,-400,0,700,1500]){const p={x:0,z,h},r=G.route(p,layout,h,13);
 const first=G.taxiPose(r,0),last=G.taxiPose(r,r.length);
 assert.ok(Math.hypot(first.x-p.x,first.z-p.z)<.01);assert.ok(Math.hypot(last.x-m.gate.x,last.z-m.gate.z)<.01);assert.ok(r.length>2000&&r.length<8500);
 assert.ok(Math.abs(Math.sin(last.h-m.h))<.001);
 // No center path point crosses the represented terminal footprints.
 let hits=0;for(const q of r.points)if(m.terminal.some(b=>A.contains(q,b.points)))hits++;
 assert.equal(hits,0,'path crosses terminal for '+h+' '+z)
 }
});
test('mapped gate coordinate transform, bridge anchors and pushback remain finite',()=>{
 const a=A.toWorld(m,340,100),b=A.toLocal(m,a);assert.ok(Math.hypot(b.x-340,b.z-100)<1e-6);
 const anchor=A.toLocal(m,m.bridge.at(-1)),door={forward:13.2,side:2.05,height:4.1},p=G.bridgeTargets(door,1,{...anchor,y:7.8});
 assert.equal(p.base.x,anchor.x);assert.equal(p.head.x,353.2);assert.ok(Math.abs(p.head.z-97.87)<.2);
 const g=G.create({x:0,z:700,h:0},layout,13);g.phase='taxi';
 for(let i=0;i<100000&&g.phase!=='parked';i++)G.advance(g,.2);
 assert.equal(g.phase,'parked');assert.equal(g.bridge,1);g.phase='retract';
 for(let i=0;i<13000&&g.phase!=='released';i++)G.advance(g,.2);
 assert.equal(g.phase,'released');assert.equal(g.bridge,0)
});
test('NAV and 3D use the same mapped geometry, preserve fallback for unlisted airports',()=>{
 assert.equal(A.project(undefined,N,lo),null);assert.match(fs.readFileSync(__dirname+'/../flight.js','utf8'),/if\(mapped\)\{buildMappedAirport/);assert.match(fs.readFileSync(__dirname+'/../navigation.js','utf8'),/s.airportMap.terminal/);
 assert.match(fs.readFileSync(__dirname+'/../flight.js','utf8'),/garbarata merapat/);
});
test('actual Three.js terminal scene geometry is finite with articulated mapped gate',()=>{
 const T=require('../../legenda/three.min.js'),src=fs.readFileSync(__dirname+'/../flight.js','utf8');
 const c={T,SkyAirportDetail:A,gateScene:null,makeAirport:{weatherSurfaces:{}},root:new T.Group(),m,opts:{footprint:()=>false,apronMat:new T.MeshStandardMaterial(),taxiMat:new T.MeshStandardMaterial(),groundAt:()=>0,primary:lo,west:-10000,runways:[]},terrainY:()=>0,mix:(a,b,t)=>a+(b-a)*t,material:(color)=>new T.MeshStandardMaterial({color}),tex:()=>new T.Texture(),
 mesh(g,geo,mat,x=0,y=0,z=0){const o=new T.Mesh(geo,mat);o.position.set(x,y,z);g.add(o);return o},
 box(g,x,y,z,w,h,d,mat){return c.mesh(g,new T.BoxGeometry(w,h,d),mat,x,y,z)},
 cyl(g,x,y,z,r1,r2,h,mat,n=12){return c.mesh(g,new T.CylinderGeometry(r1,r2,h,n),mat,x,y,z)},
 plane(g,x,y,z,w,d,mat){const o=c.mesh(g,new T.PlaneGeometry(w,d),mat,x,y,z);o.rotation.x=-Math.PI/2;return o},
 instanced(g,geo,mat,points){if(!points.length)return;const o=new T.InstancedMesh(geo,mat,points.length),dummy=new T.Object3D();for(const [i,p] of points.entries()){dummy.position.set(p[0],p[1],p[2]);dummy.scale.set(p[3],p[4],p[5]);dummy.rotation.y=p[6]||0;dummy.updateMatrix();o.setMatrixAt(i,dummy.matrix)}g.add(o);return o},
 makePushbackTug:()=>({}),poseBridge(){},poseTug(){},buildLandscape(){},batchStatic(){},buildAircraft(g,scale){const v=new T.Group();g.add(v);v.add(new T.Mesh(new T.BoxGeometry(2,2,8),new T.MeshStandardMaterial()));return v}};
 vm.runInNewContext(src.slice(src.indexOf('function buildMappedAirport('),src.indexOf('// Artist-built surroundings'))+'\nbuildMappedAirport(root,m,opts);',c);
 assert.equal(c.gateScene.label,'T3 SIM');assert.ok(c.gateScene.movable.children.length>4);assert.equal(c.root.userData.airportDetail,m);assert.ok(c.root.userData.mappedLife.counts.buildings>100);assert.ok(c.root.userData.mappedLife.counts.vehicles>=6);assert.ok(c.root.userData.mappedLife.counts.parkedAircraft>=3);
 let meshes=0,verts=0; c.root.traverse(o=>{if(o.geometry){meshes++;const pa=o.geometry.attributes.position;verts+=pa.count;assert.ok(pa.array.every(Number.isFinite));}if(o.isInstancedMesh)assert.ok(o.instanceMatrix.array.every(Number.isFinite))});
 assert.ok(meshes>40&&verts>10000);console.log('actual mapped geometry',meshes,'meshes',verts,'vertices');
});
test('flatten bounds contain mapped pavement, and apron test rejects partly uncovered taxi corridor',()=>{
 const b=A.airsideBounds(m);assert.ok(m.taxi.flat().every(p=>A.inBounds(b,p.x,p.z)));
 assert.equal(A.inBounds(b,b.x0-500,b.z0),false);
 const square={apron:[[{x:0,z:0},{x:100,z:0},{x:100,z:100},{x:0,z:100},{x:0,z:0}]]};
 assert.equal(A.apronCovers(square,{x:50,z:50},1,0,17),true);
 assert.equal(A.apronCovers(square,{x:8,z:50},1,0,17),false);
});
test('mapped arrival ribbon uses actual rendered ground and guarantees continuous paved geometry outside apron',()=>{
 const T=require('../../legenda/three.min.js'),src=fs.readFileSync(__dirname+'/../flight.js','utf8');
 const root=new T.Group(),ctx={T,SkyGround:G,SkyAirportDetail:A,airportRoot:root,taxiRibbon:null,gateScene:{mapped:{apron:[]},taxiMat:new T.MeshStandardMaterial()},terrainY:()=>-99,runwayAt:()=>false,
 material:color=>new T.MeshStandardMaterial({color}),mesh(parent,geo,mat){const o=new T.Mesh(geo,mat);parent.add(o);return o}};
 root.userData.groundAt=()=>2;
 const path={points:[{x:0,z:0},{x:0,z:-100}],lengths:[0,100],length:100,nose:0};
 vm.runInNewContext(src.slice(src.indexOf('function arrivalRibbon('),src.indexOf('function readyArrival('))+'\narrivalRibbon(path)',{...ctx,path});
 const [road,paint]=root.children[0].children;
 assert.equal(road.geometry.attributes.position.count,150);
 assert.ok(road.geometry.attributes.position.array.every((n,i)=>i%3!==1||Math.abs(n-2.37)<1e-5));
 assert.ok(paint.geometry.attributes.position.array.every((n,i)=>i%3!==1||n>2.4));
});

test('mapped civil airport scenery selects bounded public footprints, safe decorative stands and vehicles',()=>{
 const env=m.environment;assert.equal(env.buildings.length,175);assert.equal(env.roads.length,90);assert.equal(env.parking.length,25);
 const fp=(x,z,pad)=>[{...lo,x:0,z:0,angle:0},...lo.other].some(r=>{const dx=x-r.x,dz=z-r.z,c=Math.cos(r.angle),s=Math.sin(r.angle);return Math.abs(c*dx-s*dz)<r.width/2+pad&&Math.abs(s*dx+c*dz)<r.length/2+pad});
 const p=A.environmentPlan(m,fp);assert.ok(p.buildings.length>100&&p.stands.length>=6&&p.roadPaths.length>=6);
 for(const q of p.stands){assert.ok(!fp(q.x,q.z,25));assert.ok(Math.hypot(q.x-m.gate.x,q.z-m.gate.z)>105);assert.ok(m.apron.some(a=>A.contains(q,a)))}
 for(const path of [...p.apronPaths,...p.roadPaths])for(const x of path)assert.ok(!fp(x.x,x.z,5));
 const poses=Array.from({length:40},(_,i)=>A.shuttle(p.roadPaths[0],i*7));assert.ok(poses.every(p=>[p.x,p.z,p.h,p.length].every(Number.isFinite)));assert.ok(Math.hypot(poses[0].x-poses[10].x,poses[0].z-poses[10].z)>1)
});
