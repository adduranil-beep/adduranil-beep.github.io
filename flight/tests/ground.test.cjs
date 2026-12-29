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
  for(let i=0;i<181;i++){G.advance(a,.05);assert.equal(a.back||0,0)}
  assert.equal(a.phase,'pushback');assert.equal(a.bridge,0);
  for(let i=0;i<602;i++)last=G.advance(a,.05);
  assert.equal(a.phase,'released');assert.equal(last.x,a.path.gate.x-side*105);assert.equal(last.z,a.path.gate.z);assert.equal(last.v,0)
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
 assert.match(src,/if\(gentle\).*s.stage=2/);assert.match(src,/else \{stopIncident\(result,s\);return\}/);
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
 const c={groundArrival:null,gateScene:g,taxiRibbon:null,jet:{userData:{gateDoor:door}},SkyGround:G,SkyPanels:S,panelState:S.create(D.get('A320'),.2),T,freeSector:false,freeGeo:null,state,incident:{result:null},routeSession:{phase:'arrival'},R:{setFlight(){}},view:1,sync(){},say(){},releasePilot(){},terrainY:()=>0,wrap:x=>(x+2*Math.PI)%(2*Math.PI),clamp:(x,a,b)=>Math.max(a,Math.min(b,x)),N:{},layout:{},airportRoot:new T.Group(),material:()=>new T.MeshStandardMaterial(),mesh:(r,geo,m)=>r.add(new T.Mesh(geo,m)),runwayAt:()=>null,togglePause(){}};
 vm.runInNewContext(body,c);assert(c.readyArrival(state));assert.equal(c.routeSession.phase,'taxi-ready');
 assert(c.startGroundArrival());assert.equal(c.routeSession.phase,'taxi');assert.equal(state.done,false);
 for(let i=0;i<20000&&c.groundArrival.phase!=='parked';i++)c.simGroundArrival(.1,state);
 assert.equal(c.groundArrival.phase,'parked');assert.equal(c.routeSession.phase,'complete');assert.equal(c.routeSession.score,84);assert.equal(state.v,0);assert(state.brake&&state.done&&state.gear);assert(c.panelState.engines.every(e=>!e.on));
 assert.equal(state.x,340);assert.equal(state.z,100);assert.ok(Math.abs(g.hood.position.x-(340+door.forward))<.001);
 // The hood's forward edge matches the modeled passenger-door side.
 assert.ok(Math.abs(g.hood.position.z+.45-(100-door.side))<.1);
});
