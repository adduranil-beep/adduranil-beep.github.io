'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const G=require('../ground.js');
test('taxi route starts at exact stopped position and ends on empty G6 on both orientations',()=>{
 for(const side of [-1,1])for(const offset of [0,side*1320]){
  const p={x:3,z:850,h:0},r=G.route(p,{side,offset,length:3400},p.h);
  assert.deepEqual(r.points[0],{x:p.x,z:p.z});assert.deepEqual(G.at(r,r.length),{x:offset+side*340,z:side*100,h:side*Math.PI/2});
  assert.ok(r.length>300&&r.length<4000);assert.ok(r.lengths.every((x,i)=>!i||x>r.lengths[i-1]));
 }
});
test('outer runway uses route around the terminal, not through terminal buildings',()=>{
 const r=G.route({x:1100,z:250,h:0},{side:1,offset:0,length:3400});
 assert.ok(r.points.some(q=>q.z>800));
 assert.ok(!r.points.some(q=>q.x>450&&q.x<590&&Math.abs(q.z)<470));
});
test('arrival proceeds continuously, brake and dock only after reaching gate, then retract before pushback',()=>{
 for(const side of [1,-1]){
  const a=G.create({x:0,z:-400,h:0},{side,offset:0,length:3400});assert.equal(a.phase,'ready');a.phase='taxi';
  let last=G.at(a.path,0),steps=0;
  while(a.phase==='taxi'&&steps++<100000){let p=G.advance(a,.05);assert.ok(Math.hypot(p.x-last.x,p.z-last.z)<=.501);last=p;assert.equal(a.bridge,0)}
  assert.equal(a.phase,'docking');assert.equal(a.v,0);assert.deepEqual({x:last.x,z:last.z},a.path.gate);
  for(let i=0;i<241;i++){G.advance(a,.05);assert.equal(a.v,0)}
  assert.equal(a.phase,'parked');assert.equal(a.bridge,1);a.phase='retract';
  const phases=[];let prior=a.phase;
  for(let i=0;i<12000&&a.phase!=='released';i++){last=G.advance(a,.05);const t=G.tugPose(a,last,13);
   if(a.phase!==prior){phases.push(a.phase);prior=a.phase}
   if(['retract','tug-approach','couple'].includes(a.phase)){assert.equal(a.back,0);assert.equal(last.v,0)}
   if(a.phase==='pushback'){assert.equal(a.bridge,0);assert.equal(t.bar,1);assert.ok(Math.abs(Math.hypot(t.hitch.x-t.hook.x,t.hitch.z-t.hook.z)-4.2)<.0001)}
   if(a.phase==='tug-away')assert.equal(t.bar,0);
  }
  assert.deepEqual(phases,['tug-approach','couple','pushback','tug-away','released']);
  assert.equal(a.phase,'released');assert.equal(last.x,side*225);assert.equal(last.z,side*185);assert.equal(last.v,0)
 }
});
test('bridge adapts to the modeled left door and remains retracted for approaching aircraft',()=>{
 for(const door of [{forward:13.2,side:2.05,height:4.11},{forward:25.344,side:3.608,height:6.04}]){
  const start=G.bridgeTargets(door,0),end=G.bridgeTargets(door,1);
  assert.equal(start.head.x,386);assert.equal(start.head.y,7.8);
  assert.equal(end.head.x,340+door.forward);assert.equal(end.head.y,door.height);
  assert.ok(Math.abs(end.head.z-(100-door.side))<.1)
 }
});
test('safe landing attaches arrival without bypassing unsafe landing or runway excursion logic',()=>{
 const src=fs.readFileSync(require.resolve('../flight.js'),'utf8'),html=fs.readFileSync(require.resolve('../index.html'),'utf8');
 assert.match(src,/if\(gentle\).*s.stage=2/);assert.match(src,/else \{stopIncident\(result,s\);cbHaptics\?\.touchdown\(s.lastLanding,result,performance.now\(\)\);return\}/);
 assert.ok(src.indexOf('SkyIncidents.excursion')<src.indexOf('s.stage===2&&s.ground&&s.v<2&&!readyArrival'));
 assert.match(src,/gateScene\?\.movable/);assert.match(src,/if\(i===5\)/);
 assert.match(src,/if\(startGroundArrival\(\)\|\|continueSuccessfulLanding\(\)\)/);
 assert.match(html,/ground\.js/);
});

test('production arrival hooks park with brakes and engines off, finish route only when bridge contacts model',()=>{
 const vm=require('node:vm'),T=require('../../legenda/three.min.js'),S=require('../panels.js'),D=require('../deck.js');
 const src=fs.readFileSync(require.resolve('../flight.js'),'utf8'),body=src.slice(src.indexOf('function poseBridge('),src.indexOf('function continueSuccessfulLanding('));
 const g={side:1,offset:0,length:3400,tunnel:new T.Group(),head:new T.Group(),hood:new T.Group(),support:new T.Group(),bogie:new T.Group()};
 const state={x:0,z:0,h:0,v:1,ground:true,stage:2,score:84},door={forward:13.2,side:2.05,height:4.1};
 const c={groundArrival:null,gateScene:g,taxiRibbon:null,jet:{userData:{gateDoor:door,noseGear:13}},SkyGround:G,SkyPanels:S,panelState:S.create(D.get('A320'),.2),T,freeSector:false,freeGeo:null,state,incident:{result:null},routeSession:{phase:'arrival'},R:{setFlight(){}},view:1,sync(){},say(){},releasePilot(){},terrainY:()=>0,wrap:x=>(x+2*Math.PI)%(2*Math.PI),clamp:(x,a,b)=>Math.max(a,Math.min(b,x)),N:{},layout:{},airportRoot:new T.Group(),material:()=>new T.MeshStandardMaterial(),mesh:(r,geo,m)=>r.add(new T.Mesh(geo,m)),runwayAt:()=>null,togglePause(){}};
 vm.runInNewContext(body,c);assert(c.readyArrival(state));assert.equal(c.routeSession.phase,'taxi-ready');
 assert(c.startGroundArrival());assert.equal(c.routeSession.phase,'taxi');assert.equal(state.done,false);
 for(let i=0;i<20000&&c.groundArrival.phase!=='parked';i++)c.simGroundArrival(.1,state);
 assert.equal(c.groundArrival.phase,'parked');assert.equal(c.routeSession.phase,'complete');assert.equal(c.routeSession.score,84);assert.equal(state.v,0);assert(state.brake&&state.done&&state.gear);assert(c.panelState.engines.every(e=>!e.on));
 assert.ok(Math.abs(state.x-340)<.001);assert.ok(Math.abs(state.z-100)<.001);assert.ok(Math.abs(g.hood.position.x-(340+door.forward))<.001);
 // The hood's forward edge matches the modeled passenger-door side.
 assert.ok(Math.abs(g.hood.position.z+.45-(100-door.side))<.1);
});

test('taxi follows the nose wheel rather than sliding across the stripe, with finite continuous pose',()=>{
 for(const side of [-1,1])for(const nose of [12.2,13,25]){
  const p={x:0,z:500,h:0},r=G.route(p,{side,offset:0,length:3400},p.h,nose);
  const start=G.taxiPose(r,0);assert.ok(Math.hypot(start.x-p.x,start.z-p.z)<.001);
  for(let d=0;d<=r.length;d+=.75){const c=G.taxiPose(r,d),q=G.at(r,d);
   assert.ok(Math.hypot(c.x+Math.sin(c.h)*nose-q.x,c.z-Math.cos(c.h)*nose-q.z)<1e-6);
   assert.ok(Number.isFinite(c.h))
  }
  const end=G.taxiPose(r,r.length);assert.ok(Math.hypot(end.x-r.gate.x,end.z-r.gate.z)<.001)
 }
});
test('existing taxiway/apron coverage is recognized and not paved again',()=>{
 for(const side of [-1,1]){const l={side,offset:side*350,length:3400};
  assert(G.paved(l,G.world(l,177,400)));assert(G.paved(l,G.world(l,325,100)));assert(G.paved(l,G.world(l,100,700)));
  assert(!G.paved(l,G.world(l,100,580)));assert(!G.paved(l,G.world(l,600,0)))
 }
});
test('3D towbar contacts the nose hook during pushback and detaches before tug drives away',()=>{
 const T=require('../../legenda/three.min.js'),vm=require('node:vm'),src=fs.readFileSync(require.resolve('../flight.js'),'utf8');
 const g=new T.Group(),t={body:new T.Group(),wheels:[new T.Group()],towbar:new T.Group(),fork:new T.Group(),beacon:new T.Group(),last:null};g.add(t.body,t.towbar,t.fork);
 const a=G.create({x:0,z:0,h:0},{side:-1,offset:-200,length:3400},25);a.phase='pushback';a.back=40;const s=G.advance(a,.1);
 const c={T,SkyGround:G,gateScene:{tug:t,...a.layout},jet:{userData:{noseGear:25}},state:s,terrainY:()=>0};
 vm.runInNewContext(src.slice(src.indexOf('function poseTug('),src.indexOf('function clearArrival(')),c);c.poseTug(a,s);
 assert(t.towbar.visible&&t.fork.visible);const expected=G.tugPose(a,s,25);
 assert.ok(Math.hypot(t.fork.position.x-expected.hook.x,t.fork.position.z-expected.hook.z)<.001);
 assert.ok(Math.abs(t.towbar.scale.y-4.2)<.01);
 a.phase='tug-away';a.tugTime=.5;c.poseTug(a,s);assert(!t.towbar.visible&&!t.fork.visible);
});
