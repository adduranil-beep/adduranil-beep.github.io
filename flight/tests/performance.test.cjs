'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),P=require('../performance.js');
const ref=require('../airlines.js'),fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../flight.js'),'utf8');
test('all 17 civilian aircraft have explicit separate performance profiles',()=>{
 assert.equal(Object.keys(P.rows).length,17);
 assert.deepEqual(Object.keys(P.rows).sort(),Object.keys(ref.names).sort());
 assert.notEqual(P.get('ATR42-300').groundAccel,P.get('ATR42-500').groundAccel);
 assert.notEqual(P.get('B737-MAX').groundAccel,P.get('B737-800').groundAccel);
});
test('ATR and jet reference speeds and cruise Mach match public indicative data ranges',()=>{
 for(const [id,k] of [['ATR42-300',255],['ATR42-500',300],['ATR42-600',289],['ATR72-200',275],['ATR72-500',280],['ATR72-600',270]])assert.ok(Math.abs(P.cruiseTAS(P.get(id))/P.KT-k)<.01);
 for(const id of Object.keys(P.rows).filter(i=>!i.startsWith('ATR'))){
  const p=P.get(id),tas=P.cruiseTAS(p);
  assert.ok(tas/P.KT>440&&tas/P.KT<505,id);
  assert.ok(Math.abs(P.mach(tas,p.cruiseAlt)-p.reference)<1e-9);
 }
});
test('indicated speed and Mach are distinct from true speed; inverse remains finite',()=>{
 for(const id of Object.keys(P.rows)){const p=P.get(id),v=P.cruiseTAS(p),ias=P.indicated(p,v,p.cruiseAlt);
  assert.ok(ias<v&&ias>0,id);assert.ok(Math.abs(P.toTAS(ias,p.cruiseAlt)-v)<1e-6);
  for(const h of [0,6000,11000,14000])assert.ok(P.atmosphere(h).factor>0&&P.atmosphere(h).sound>0)
 }
});
test('route throttle reaches type-specific cruise speed, engine loss and gear/flaps reduce target',()=>{
 for(const id of Object.keys(P.rows)){const p=P.get(id),h=p.cruiseAlt,target=P.target(p,h,.76);let v=40;
  for(let i=0;i<60*300;i++)v=P.airStep(p,v,h,.76,0,false,0,1/60);
  assert.ok(Math.abs(v-target)<.1,id);assert.ok(Math.abs(target/P.cruiseTAS(p)-1)<.05,id);assert.ok(P.target(p,h,.38)<target,id);assert.ok(P.target(p,h,.76,2,true,1)<target,id);
 }
});
test('take-off acceleration and landing deceleration remain playable for all model families',()=>{
 for(const id of Object.keys(P.rows)){const p=P.get(id);let v=0,x=0;for(let i=0;i<60*70&&v<p.rotation*1.08;i++){v=P.groundStep(p,v,1,false,0,1/60);x+=v/60}
  assert.ok(v>=p.rotation*1.08,id);assert.ok(x<3300,id+' '+x);let stop=0;for(let i=0;i<60*80&&v>0;i++){v=P.groundStep(p,v,0,true,0,1/60);stop+=v/60}assert.equal(v,0,id);assert.ok(stop<1500,id);
  const h=167,thr=P.landingThrottle(p,h);assert.ok(Math.abs(P.indicated(p,P.target(p,h,thr,2,true),h)-p.approach)<.01,id);
 }
});
test('air speed, wind projection and movement agree with geographic game units',()=>{
 const v=P.groundVector(200,0,0,{x:10,z:-15},1);assert.ok(Math.abs(v.speed-Math.hypot(10,215))<1e-8);assert.equal(P.trackSpeed(200,0,0,{x:10,z:-15}),215);
 assert.equal(P.trackSpeed(200,0,0,{x:0,z:15}),185);
 assert.ok(P.routeAltitude(P.get('A320'),50)<P.get('A320').cruiseAlt);
 assert.match(source,/R\.advance\(r,s\.gs/);assert.match(source,/s\.x\+=motion\.x\*dt/);assert.match(source,/s\.apSpeed-speedIAS\(s\)/);assert.match(source,/speedIAS\(s\),safeSpeed:prof\.approach/);
});
