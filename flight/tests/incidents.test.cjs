const test=require('node:test'),assert=require('node:assert/strict'),I=require('../incidents.js'),A=require('../alerts.js');
const p={ground:false,speed:100,brake:false,cbDensity:0};
function step(s,seconds,info=p){let ev=[];for(let i=0;i<seconds*60;i++)ev.push(...I.advance(s,1/60,info));return ev}
test('normal long flight never creates arbitrary malfunction',()=>{const s=I.create();assert.equal(step(s,600).length,0);assert.equal(s.result,null);assert.equal(s.fault,null)});
test('engine, control and brake scenarios trigger once and only under game conditions',()=>{
 for(const [mode,seconds] of [['engine',10],['control',13]]){const s=I.create(mode);assert.equal(step(s,2).length,0);assert.equal(step(s,seconds).filter(x=>x.id===mode).length,1);assert.equal(step(s,20).length,0);assert.equal(s.fault,mode)}
 const s=I.create('brake');assert.equal(step(s,10).length,0);assert.equal(step(s,4,{...p,ground:true,brake:true}).filter(e=>e.id==='brake').length,1);
});
test('random mode selects a single scenario, normal is default',()=>{assert.equal(I.create('random',()=>0).selected,'engine');assert.equal(I.create('random',()=>.99).selected,'cb');assert.equal(I.create('invalid').selected,'normal')});
test('CB encounters enter, shake, and recover only from actual cloud density',()=>{const s=I.create();assert.equal(step(s,2,{...p,cbDensity:.9,ground:true}).length,0);assert.equal(step(s,2,{...p,cbDensity:.8}).filter(e=>e.id==='cb').length,1);assert(s.cb&&s.shake>.6);assert.equal(step(s,2).filter(e=>e.id==='cb-clear').length,1);assert(!s.cb&&s.shake<.2)});
test('landing keeps prior safe limits, and distinguishes four incident types',()=>{const b={onRunway:true,speed:65,vertical:-2,bank:4,gear:true};assert.equal(I.contact(b),'safe');assert.equal(I.contact({...b,vertical:-13}),'impact');assert.equal(I.contact({...b,onRunway:false}),'off-field');assert.equal(I.contact({...b,gear:false}),'gear-up');assert.equal(I.contact({...b,vertical:-6}),'hard')});
test('runway departures distinguish longitudinal and lateral, including rotated secondary runway',()=>{const r={x:100,z:200,length:3000,width:50,angle:Math.PI/2};assert.equal(I.excursion(r,100,200,60),null);assert.equal(I.excursion(r,1700,200,60),'overrun');assert.equal(I.excursion(r,100,250,60),'excursion');assert.equal(I.excursion(r,1700,200,2),null)});
test('terminal report is idempotent and freezes later incident progression',()=>{const s=I.create('engine');const r=I.finish(s,'impact',{speed:50});assert.equal(r.score,0);assert.equal(I.finish(s,'overrun'),r);assert.equal(step(s,20).length,0);assert.equal(s.log.length,1);assert.equal(I.finish(I.create(),'recovered',{score:81}).score,81)});
test('incident warning has priority and alarm throttle remains intact',()=>{const s={active:true,incidentEnd:true,cb:true,fault:true};assert.equal(A.classify(s),'impact');assert.equal(A.classify({...s,incidentEnd:false}),'cb');assert.equal(A.classify({...s,incidentEnd:false,cb:false}),'fault');const a=A.create();assert.equal(A.tick(a,s,0).play,'impact');assert.equal(A.tick(a,s,100).play,null)});
test('sustained low speed is logged once per episode but not an automatic crash',()=>{const s=I.create();assert.equal(step(s,3,{...p,speed:35}).filter(e=>e.id==='low-speed').length,1);assert.equal(step(s,2,{...p,speed:35}).length,0);step(s,2);assert.equal(step(s,2,{...p,speed:35}).filter(e=>e.id==='low-speed').length,1);assert.equal(s.result,null)});
const fs=require('node:fs'),vm=require('node:vm'),SkyPanels=require('../panels.js'),SkyDeck=require('../deck.js'),SkyPerformance=require('../performance.js');
const source=fs.readFileSync(require.resolve('../flight.js'),'utf8');
const simCode=source.slice(source.indexOf('function sim(dt){'),source.indexOf('const c=$(\'cockpit\');'));
function actualSim(state){
 const r={x:0,z:0,length:1000,width:50,angle:0},stops=[],incident=I.create();incident.runway=r;
 const ctx={state,started:true,paused:false,groundArrival:null,incident,cbHaptics:{touchdown(){}},performance:{now:()=>1000},SkyIncidents:I,SkyPerformance,variant:"A320",speedAltitude:s=>Math.max(0,s.y-3.31),speedIAS:s=>SkyPerformance.indicated(SkyPerformance.get("A320"),s.v,Math.max(0,s.y-3.31)),incidentTick(){},active:()=>false,SkyPanels,panelState:SkyPanels.create(SkyDeck.get('A320'),state.thr||0),
 routeSession:null,freeSector:false,mission:'free',pilotAxes:()=>({pitch:0,roll:0,yaw:0}),apControls:(s,a)=>a,terrainY:()=>0,runwayAt:(x,z)=>Math.abs(x)<=25&&Math.abs(z)<=500?r:null,
 rad:x=>x*Math.PI/180,deg:x=>x*180/Math.PI,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),mix:(a,b,t)=>a+(b-a)*t,wrap:x=>x,integrateAltitude:(s,dt)=>{s.y+=s.vs*dt},say(){},apOff(){},sync(){},updateFreeGeo(){},wxData:null,showMsg:0,stopIncident:(kind,s)=>{stops.push(kind);s.done=true},incidentReport(){}};
 vm.runInNewContext(simCode,ctx);return {ctx,stops};
}
test('production low-altitude contact calls incident stop, rather than silently continuing',()=>{
 const {ctx,stops}=actualSim({x:75,z:0,y:3.4,v:65,vs:-15,ground:false,gear:true,flaps:0,thr:.3,p:-.3,r:0,h:0,airTime:0,spoiler:0,stage:0});
 ctx.sim(1/60);assert.deepEqual(stops,['impact']);assert.equal(ctx.state.done,true);
});
test('production ground movement beyond runway end triggers overrun',()=>{
 const {ctx,stops}=actualSim({x:0,z:-509,y:3.31,v:40,vs:0,ground:true,gear:true,flaps:0,thr:.1,p:0,r:0,h:0,airTime:0,spoiler:0,stage:0});
 for(let i=0;i<10&&!ctx.state.done;i++)ctx.sim(1/60);assert.deepEqual(stops,['overrun']);
});
test('visual plans are distinct and never alter the incident state',()=>{
 const cases=[['engine','engine'],['control','control'],['brake','brake']];
 for(const [fault,mode] of cases){const s=I.create();s.fault=fault;const before=JSON.stringify(s),fx=I.visualPlan(s,{ground:true,brake:true,speed:45});assert.equal(fx.mode,mode);assert.equal(fx.engine,fault==='engine');assert.equal(fx.movingBrake,fault==='brake');assert.equal(JSON.stringify(s),before)}
 const s=I.create();s.cb=true;s.shake=.7;assert.equal(I.visualPlan(s,{ground:false}).mode,'cb');assert.equal(I.visualPlan(s,{ground:true}).cb,false);
});
test('terminal effects differentiate dust, scrape, duration and reduced motion',()=>{
 const s=I.create();I.finish(s,'overrun',{speed:45});const a=I.visualPlan(s,{age:.5});assert(a.dirt&&a.burst&&a.smoke&&!a.spark);assert(!I.visualPlan(s,{age:12.1}).smoke);
 const crash=I.create();I.finish(crash,'gear-up',{speed:60});assert(I.visualPlan(crash,{age:.5}).spark);assert(!I.visualPlan(crash,{age:1.4}).spark);assert(!I.visualPlan(crash,{age:.3,reduce:true}).spark);assert.equal(I.visualPlan(crash,{age:.1,reduce:true}).shake,0);
});
test('successful landing and healthy flight do not emit terminal smoke or sparks',()=>{const s=I.create();assert.equal(I.visualPlan(s,{age:0}).mode,'normal');I.finish(s,'recovered',{score:91});const p=I.visualPlan(s,{age:0});assert(!p.ended&&!p.smoke&&!p.spark)});

test('CB haptic profiles scale with aircraft cloud density and stop immediately outside cloud',()=>{
 const i=I.create('cb');const env={active:true,hidden:false,ground:false,density:.8};
 assert.equal(I.hapticPlan(i,{...env,density:0}),null,'selected scenario is not a collision');assert.equal(I.hapticPlan(i,env).kind,'strong','actual contact triggers before sustained incident warning');step(i,2,{...p,cbDensity:.8});assert.equal(I.hapticPlan(i,env).kind,'strong');
 i.shake=.4;assert.equal(I.hapticPlan(i,{...env,density:.4}).kind,'medium');
 i.shake=.15;assert.equal(I.hapticPlan(i,{...env,density:.15}).kind,'light');
 for(const x of [{density:0},{ground:true},{hidden:true},{active:false}])assert.equal(I.hapticPlan(i,{...env,...x}),null);
 I.finish(i,'impact');assert.equal(I.hapticPlan(i,env),null);
});
test('continuous CB pulses use proven test duration, end naturally and cancel on pause',()=>{
 const i=I.create();i.cb=true;i.shake=.85;const env={active:true,hidden:false,ground:false,density:.85};
 const sent=[],c=I.hapticController(x=>sent.push(x));for(let t=0;t<=4400;t+=10)c.update(i,env,t);assert.deepEqual(sent,['strong','strong','strong']);
 c.update(i,{...env,density:0},4410);c.update(i,{...env,density:0},4420);assert.equal(sent.at(-1),'strong','let final pulse complete');
 c.update(i,{...env,active:false},4430);assert.equal(sent.at(-1),'stop','pause cancels ongoing pulse');
 c.setEnabled(false);c.update(i,env,9999);assert.equal(sent.at(-1),'stop');c.setEnabled(true);c.update(i,{...env,density:.15},10000);c.stop();assert.equal(sent.at(-1),'stop');
 for(const pattern of Object.values(I.hapticPatterns))assert(pattern.length===1&&pattern[0]>=1200&&pattern[0]<=2200);
});
test('production render takes new raw aircraft intersection after weather, pause/reset cancel',()=>{
 assert.match(source,/updateSky\(t\);updateFlightHaptics\(s,t\)/);
 assert.match(source,/density=Math.max\(skyArt.cbRaw\|\|0,skyArt.profile\?\.cb/);
 assert.match(source,/ad=cloudProximity\(air,a,airCenter\)/);
 assert.match(source,/function reset\(m,keepRadio=false\)\{cbHaptics\?\.stop\(\)/);
 assert.match(source,/if\(paused\)\{SkyAudio\.silence\(\);cbHaptics\?\.stop\(\)\}/);
});
test('touchdown has priority and natural incident completion does not cancel the queued pulse',()=>{
 const i=I.create(),sent=[],c=I.hapticController(k=>sent.push(k));i.cb=true;i.shake=.8;c.update(i,{active:true,ground:false,density:.8},1000);
 assert.equal(I.touchdownKind(-.5,'safe'),'touch-soft');assert.equal(I.touchdownKind(-2.8,'safe'),'touch-firm');assert.equal(I.touchdownKind(-5,'hard'),'touch-hard');
 c.touchdown(-2.5,'safe',1100);c.finish();assert.deepEqual(sent,['strong','touch-firm']);c.touchdown(-2.5,'safe',1130);
 c.update(i,{active:true,ground:true,density:0},1180);assert.equal(sent.at(-1),'touch-firm');c.update(i,{active:true,ground:true,density:0},2000);assert.equal(sent.filter(v=>v.startsWith('touch-')).length,1);
 c.touchdown(-6,'hard',2200);c.update(i,{active:false,ground:true,done:true},4420);assert.equal(sent.at(-1),'stop');
});

test('actual simulator contact sends touchdown on gentle or hard landing only',()=>{
 const {ctx}=actualSim({x:0,z:0,y:3.311,v:65,vs:-2.5,ground:false,gear:true,flaps:1,thr:.3,p:-.02,r:0,h:0,airTime:1,spoiler:0,stage:0});
 const contact=[];ctx.cbHaptics={touchdown:(v,k)=>contact.push([v,k])};ctx.sim(1/60);if(!ctx.state.ground)ctx.sim(1/60);assert.equal(ctx.state.ground,true);assert.equal(contact.length,1);assert.equal(contact[0][1],'safe');for(let j=0;j<15;j++)ctx.sim(1/60);assert.equal(contact.length,1);
});

test('explicit haptic preview works in the menu, is bounded and cancels on hide',()=>{const sent=[],i=I.create(),c=I.hapticController(k=>sent.push(k));c.preview(1000);c.update(i,{active:false},1100);c.preview(1110);assert.deepEqual(sent,['test']);c.update(i,{active:false,hidden:true},1200);assert.deepEqual(sent,['test','stop']);c.setEnabled(false);c.preview(2000);assert.equal(sent.length,2)});
test('test button directly exercises browser vibration and reports denial rather than success',()=>{
 const handlers={},status={},button={addEventListener:(k,f)=>handlers[k]=f};
 const calls=[],ctx={document:{hidden:false,getElementById:id=>id==='cb-haptic-test'?button:id==='cb-haptic-status'?status:null,addEventListener(){}},window:{addEventListener(){}},location:{hostname:'example.test'},navigator:{vibrate:p=>{calls.push(p);return false}},performance:{now:()=>1000},localStorage:{getItem:()=>null},module:{exports:{}}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../incidents.js'),'utf8'),ctx);ctx.module.exports.deviceHaptics();handlers.click();assert.deepEqual(Array.from(calls[0]),[1200]);assert.match(status.textContent,/menolak/);
});
test('test button sends the fixed Android local event and distinguishes successful request from error',async()=>{
 const handlers={},status={},button={addEventListener:(k,f)=>handlers[k]=f};const calls=[];
 const ctx={document:{hidden:false,getElementById:id=>id==='cb-haptic-test'?button:id==='cb-haptic-status'?status:null,addEventListener(){}},window:{addEventListener(){}},location:{hostname:'appassets.androidplatform.net'},fetch:async url=>{calls.push(url);return {status:503}},performance:{now:()=>1000},localStorage:{getItem:()=>null},module:{exports:{}}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../incidents.js'),'utf8'),ctx);ctx.module.exports.deviceHaptics();handlers.click();await new Promise(r=>setImmediate(r));assert.deepEqual(calls,['/flight/cb-haptic?kind=test']);assert.match(status.textContent,/503/);
});

test('actual aircraft volume geometry and latest weather feed the real haptic controller',()=>{
 const sent=[],i=I.create(),c=I.hapticController(k=>sent.push(k)),skyArt={cbRaw:0,airRaw:0,profile:{cb:{}}};
 const ctx={skyArt,wxData:{kind:'storm'},started:true,paused:false,document:{hidden:false},incident:i,cbHaptics:c,clamp:(v,a,b)=>Math.max(a,Math.min(b,v))};
 vm.runInNewContext(source.slice(source.indexOf('function cloudProximity('),source.indexOf('function setSkyWeather('))+';'+source.slice(source.indexOf('function updateFlightHaptics('),source.indexOf('function render(t)')),ctx);
 const volume={volume:{position:{x:0,y:2000,z:0},scale:{x:1500,y:2500,z:1500}},cb:true},s={ground:false,done:false};
 skyArt.cbRaw=ctx.cloudProximity({x:4000,y:2000,z:0},volume);ctx.updateFlightHaptics(s,1000);assert.deepEqual(sent,[]);
 assert.equal(ctx.cloudProximity({x:26000,y:2000,z:0},volume,{x:26000,y:2000,z:0}),1,'correct tiled copy for aircraft instead of camera');
 skyArt.cbRaw=ctx.cloudProximity({x:0,y:2000,z:0},volume);ctx.updateFlightHaptics(s,1100);assert.equal(sent[0],'strong');
 skyArt.cbRaw=0;ctx.updateFlightHaptics(s,1200);assert.deepEqual(sent,['strong']);
 c.touchdown(-.5,'safe',1400);ctx.updateFlightHaptics({ground:true,done:true},1450);assert.deepEqual(sent,['strong','touch-soft']);
});
test('short cloud encounter cannot discard the delayed Android request',async()=>{
 const calls=[],ctx={document:{hidden:false,getElementById:()=>null,addEventListener(){}},window:{addEventListener(){}},location:{hostname:'appassets.androidplatform.net'},fetch:async url=>{calls.push(url);return {status:200}},performance:{now:()=>1000},localStorage:{getItem:()=>null},module:{exports:{}}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../incidents.js'),'utf8'),ctx);const h=ctx.module.exports.deviceHaptics(),i=I.create();
 h.update(i,{active:true,ground:false,density:.8},1000);h.update(i,{active:true,ground:false,density:0},1010);h.touchdown(-.5,'safe',1020);h.finish();h.update(i,{active:true,ground:true,done:true,density:0},1030);
 await new Promise(r=>setImmediate(r));assert.deepEqual(calls,['/flight/cb-haptic?kind=strong','/flight/cb-haptic?kind=touch-soft']);
});

test('extended vibration durations preserve 350ms CB gaps and one landing per contact',()=>{
 const expected={light:1200,medium:1500,strong:1800,'touch-soft':1400,'touch-firm':1800,'touch-hard':2200,test:1200};
 for(const [k,v] of Object.entries(expected))assert.deepEqual(I.hapticPatterns[k],[v]);
 const i=I.create();for(const density of [.2,.5,.9]){const plan=I.hapticPlan(i,{active:true,density});assert.equal(plan.interval-expected[plan.kind],350)}
 const java=fs.readFileSync(require.resolve('../../android-app/src/id/sofiaali/games/MainActivity.java'),'utf8');assert.match(java,/"touch-hard"\.equals\(kind\)\?2200:"strong"\.equals\(kind\)\?1800/);assert.match(java,/"touch-firm"\.equals\(kind\)\?1800:"touch-soft"\.equals\(kind\)\?1400:"medium"\.equals\(kind\)\?1500:1200/);
});
test('portrait status and toolbar share a normal-flow stack with measured offsets',()=>{
 const html=fs.readFileSync(require.resolve('../index.html'),'utf8');assert.match(html,/<div id="flight-header-stack"><div id="top">/);assert.match(html,/<div id="flight-detail" hidden><\/div><\/div><\/div><div id="message"/);
 assert.match(html,/#flight-header-stack\{position:absolute;[^}]*display:flex;flex-direction:column/);
 assert.match(source,/new ResizeObserver\(reserveFlightHeader\)/);
 assert.match(source,/getBoundingClientRect\(\)\.bottom/);
});
