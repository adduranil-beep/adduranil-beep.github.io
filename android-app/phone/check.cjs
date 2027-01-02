const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const folder=process.argv[2],src=f=>fs.readFileSync(folder+'/'+f,'utf8');
const env={window:{},location:{hostname:'appassets.androidplatform.net'},setTimeout,clearTimeout,atob,
 Image:class {set src(url){assert.ok(!url.includes('://'));const b=fs.readFileSync(folder+'/'+url);if(this.onload){
  assert.equal(b.toString('ascii',8,12),'WEBP');
  this.naturalWidth=this.naturalHeight=url.endsWith('-pro.webp')?4096:2048;this.onload();
 }}},fetch(){throw new Error('unexpected download')}};
for(const js of fs.readdirSync(folder).filter(k=>k.endsWith('.js')))new vm.Script(src(js),{filename:js});
for(const name of ['ultra-manifest','ultra','navigation','elevation-offline','ultra-elevations','elevation','pro-ultra'])
 vm.runInNewContext(src(name+'.js'),env);
const {SkyUltra:U,SkyNav:N,SkyElevation:E,SkyProUltra:P}=env.window;
// Execute the actual packaged tables, wind model and route integrator.
for(const name of ['performance','routes'])vm.runInNewContext(src(name+'.js'),env);
const local=vm.runInNewContext('SkyLocal',env),perf=env.window.SkyPerformance,routes=env.window.SkyRoutes;
const flight=src('flight.js');
// Deterministic refresh opportunities, not a GPU speed measurement.
const frames=env.window.SkyPhoneFrames;
for(const hz of [60,90,120]){
 frames.due(0,'hidden');
 let draws=0;
 for(let i=0;i<hz;i++)if(frames.due(i*1000/hz,'flight'))draws++;
 assert.equal(draws,30);
 frames.due(1000,'flight');
 assert.equal(frames.stats().fps,30);
 assert.equal(frames.due(1001,'hidden'),false);
 assert.equal(frames.due(1002,'paused'),true);
 assert.equal(frames.due(1020,'paused'),false);
 assert.equal(frames.due(1021,'flight'),true);
}
// Check the policy with timestamps, including stalls that v4.62 discarded.
const pro=P.preset('pro'),load=(ms,n,photo=false)=>{
 for(let i=0;i<n;i++)frames.pressure(ms,photo);
 return frames.stats().level;
};
const startRatio=frames.ratio('pro',3,844,390,4096);
assert.ok(startRatio*startRatio*844*390<=940001);
assert.equal(load(33,2),1);
assert.equal(load(480,1),1);
assert.equal(load(33,1),1);
assert.equal(load(480,3),3);
assert.equal(load(60,9),4);
assert.equal(frames.volumeCount(pro,0),0);
assert.ok(frames.ratio('pro',3,844,390,4096)<startRatio);
assert.equal(load(33,240),4);
assert.equal(load(33,190,true),4);
frames.due(1030,'paused');
assert.equal(load(33,300),4);
frames.due(1100,'flight');
assert.equal(load(33,185),3);
assert.equal(load(33,560),0);
assert.equal(frames.samples(pro,0),64);
assert.equal(frames.samples(pro,1),32);
assert.equal(frames.volumeCount(pro,0),8);
assert.equal(frames.volumeCount(pro,1),3);
assert.equal(load(50,6),1);
assert.ok(flight.includes('phoneFrames.tune(renderer')&&!flight.includes('ms>350'));
assert.ok(flight.includes('Math.min(2048,SkyProUltra.preset'));
console.log('30 Hz pacing, resolution, slow frames, recovery and storm limits OK');
// Compare a complete PRO grid against the synchronous Three.js reference.
const T=require(require('node:path').resolve(folder,'../legenda/three.min.js'));
const seg=P.preset('pro').cruiseSegments,mesh=new T.PlaneGeometry(76000,76000,seg,seg);
const n=mesh.attributes.position.count;
assert.equal(n,83521);
mesh.setAttribute('cruiseElev',new T.BufferAttribute(new Float32Array(n),1));
const ref=mesh.clone(),height=(y,x)=>Math.sin(x*31)*125+Math.cos(y*15)*800;
const {position,uv,cruiseElev}=ref.attributes;
for(let i=0;i<n;i++){
 const z=height(uv.getY(i)-.5,uv.getX(i)-.5);
 cruiseElev.setX(i,z);position.setZ(i,Math.max(0,z)-800);
}
ref.computeVertexNormals();
let ticks=0,rounds=0,result=null;
env.performance={now:()=>++ticks};
const advance=center=>frames.stage(mesh,'local',center,0,0,1,1,76000,false,()=>height);
assert.equal(advance('old'),null);frames.cancel();
while(result===null&&rounds<1500){
 result=advance(rounds++?'moving':'first');
 if(result===null)assert.equal(mesh.attributes.position.version,0);
}
assert.equal(result,'first');assert.ok(rounds>1);
assert.equal(frames.stats().terrainSwaps,1);
for(const attr of ['position','cruiseElev','normal']){
 const output=mesh.attributes[attr].array,expected=ref.attributes[attr].array;
 for(let i=0;i<output.length;i++)assert.ok(Math.abs(output[i]-expected[i])<1e-5,attr);
}
console.log('Phone scheduling and staged terrain OK',n);

assert.ok(flight.includes('R.advance(r,s.gs,dt)')&&!flight.includes('r.speedup'));
assert.ok(!flight.includes('waktu dipercepat'));
for(const name of ['elevation','navigation','airport-layout','flight']){
 assert.ok(!/\bfetch\s*\(/.test(src(name+'.js')),name+' cannot fetch remote data');
}
for(const name of ['weather','radar']){
 const js=src(name+'.js');
 assert.ok(js.includes('window.skyHybrid')&&js.includes('fetch('));
 assert.ok(!js.includes('https://api.open-meteo.com')&&!js.includes('workers.dev'));
}
assert.ok(flight.includes('SkyLocal.frameSeconds(t-last,!started||paused||document.hidden)'));
assert.equal(local.frameSeconds(10000,true),0);
assert.equal(local.frameSeconds(5100,false),1);
assert.equal(local.frameSeconds(250,false),.25);
assert.equal(local.frameSeconds(-1,false),0);
const jet=perf.get('A320'),atr=perf.get('ATR72-600');
assert.ok(local.eta(atr,850)>local.eta(jet,850));
assert.equal(local.track(120,0,0,{x:0,z:-10}).gs,130);
assert.equal(local.track(120,0,0,{x:0,z:10}).gs,110);
assert.equal(local.track(100,0,0,{x:60,z:0}).gs,80);
const throttle=local.response({spool:0},1,1/60,false);
assert.ok(throttle>0&&throttle<.05);
assert.ok(Math.abs(local.turnRate(.3,200))<Math.abs(local.turnRate(.3,100)));
for(const id of Object.keys(perf.rows)){
 const p=perf.get(id),v=perf.normalTAS(p,p.cruiseAlt);
 const leg=routes.route(['CGK',0,0,0,-6.12,106.65],['DPS',0,0,0,-8.74,115.17]);
 assert.equal(leg.speedup,1);
 for(let i=0;i<3600;i++)routes.advance(leg,v,1/60);
 assert.ok(Math.abs(leg.km*leg.progress*1000-v*60)<.01,id);
 const low=local.profile(p,500,700,p.cruiseAlt,0);
 assert.ok(low.vs>0&&low.goal<v,id);
 assert.ok(local.profile(p,p.cruiseAlt,60,p.cruiseAlt,0).vs<0,id);
}
// Run the packaged airborne equations, including the stall term and spool
// delay. Reproduce a low-speed climb with the stick centred and held aft.
const airborne=flight.slice(flight.indexOf('s.airTime+=dt;const pitchTrim='),flight.indexOf('if(stall>.25)say'));
assert.ok(airborne.includes('integrateAltitude(s,dt)'));
const step=vm.runInNewContext(`(s,prof,dt,pitch,command)=>{
 const incident={},roll=0,yaw=0,mission='takeoff',rad=x=>x*Math.PI/180;
 const clamp=(x,l,h)=>Math.max(l,Math.min(x,h)),mix=(a,b,q)=>a+(b-a)*q,wrap=x=>x;
 const speedAltitude=s=>s.y-3.31,speedIAS=s=>SkyPerformance.indicated(prof,s.v,speedAltitude(s));
 const SIM_CEILING=14000;
 ${flight.slice(flight.indexOf('function integrateAltitude('),flight.indexOf('function poseBridge('))}
 const availableThr=SkyLocal.response(s,command,dt,prof.prop);
 ${airborne}
 return stall;
}`,env);
function recovery(power,pull,seconds=10,assist=true){
 const s={v:108*perf.KT,vs:-156/197,y:3978*.3048+3.31,r:0,p:10*Math.PI/180,h:0,
  gear:true,flaps:1,spoiler:0,ap:false,assist,thr:.84,trim:0,airTime:0};
 let stall;
 for(let i=0;i<seconds*60;i++)stall=step(s,jet,1/60,pull,power);
 return {tas:s.v/perf.KT,pitch:s.p*180/Math.PI,stall};
}
const normal=recovery(.84,0),full=recovery(1,0),held=recovery(.84,1),heldFull=recovery(1,1);
console.log('A320 recovery after 10s, centred 84/100 and held 84/100 (kt)',...[normal,full,held,heldFull].map(x=>x.tas.toFixed(1)));
assert.ok(full.tas>normal.tas+4&&normal.tas>135);
assert.ok(heldFull.tas>held.tas+4&&held.tas>125&&held.stall===0);
assert.ok(recovery(.84,1,10,false).pitch>21);
assert.ok(flight.includes('SkyLocal.driveStep(p,s,h,availableThr,dt,command.goal)'));
for(const id of Object.keys(perf.rows)){
 const p=perf.get(id),h=1200,dt=1/60;
 const s={v:p.approach*.78,vs:0,r:0,gear:true,flaps:1,spoiler:0};
 const dv=(power,patch={})=>local.driveStep(p,{...s,...patch},h,power,dt);
 assert.ok(dv(1)>dv(.84)&&dv(.84)>dv(.61)&&dv(.61)>0,id);
 assert.ok(dv(.84,{gear:false})>dv(.84)&&dv(.84,{flaps:2})<dv(.84),id);
 assert.ok(dv(.84,{spoiler:2})<dv(.84)&&dv(0)<=0,id);
 assert.ok(local.airStep(p,{...s,vs:6},h,.84,dt)<local.airStep(p,s,h,.84,dt),id);
 assert.equal(local.airStep(p,{...s,v:0},h,0,dt),0);
 const level=perf.toTAS(p.approach,h);
 assert.ok(Math.abs(dv(perf.landingThrottle(p,h),{v:level,flaps:2}))<.00001,id);
 assert.equal(local.assistPitch(p,{assist:true,p:.4},s.v,-.05,dt),-.05);
 assert.equal(local.assistPitch(p,{assist:true,ap:true,p:.4},s.v,.35,dt),.35);
 const powered={...s};
 for(let i=0;i<3600;i++)powered.v=local.airStep(p,powered,h,1,dt);
 assert.ok(powered.v<=perf.toTAS(p.gearIAS,h)+1e-6,id);
}
console.log('Real-time distance, wind and climb checks',Object.keys(perf.rows).length,'types');
(async()=>{
 const entries=U.regions();
 assert.equal(entries.length,Number(process.argv[3]));
 for(const entry of entries)assert.ok(await U.imageAt({},entry));
 assert.ok(!src('index.html').includes('pro-atlas-files'));
 assert.ok(!src('flight.js').includes('SkyUltra.bind'));
 assert.equal(await N.imageAt(55,65,.1),null);
 assert.equal(await E.loadField(-6.1,106.6,1,true),null);
 // The first local detail request at CGK overlaps the airport's near tile.
 const near=await N.imageAt(-6.13,106.65,.12),detail=await N.imageAt(-6.13,106.65,.06);
 assert.ok(near&&detail);
 let created=0,disposed=0;
 const create=im=>{created++;return {image:im.image,dispose(){disposed++}}};
 const a=frames.borrow(near,create),b=frames.borrow(detail,create);
 if(entries.length===31)assert.equal(near.region,detail.region);
 if(near.region===detail.region){
  assert.equal(a,b);assert.equal(created,1);
  frames.release(a);assert.equal(disposed,0);
 }else frames.release(a);
 const c=frames.borrow(detail,create);
 frames.release(b);assert.equal(c,b);
 frames.release(c);assert.equal(disposed,created);
 assert.equal(frames.stats().tiles,0);
 assert.equal(flight.split('phoneFrames.borrow(im,satelliteTexture)').length,3);
 console.log('CGK near/detail texture allocations',created,near.region,detail.region);
 if(entries.length===31){
  const pro=entries.filter(e=>e.width===4096);assert.equal(pro.length,5);
  for(const e of pro){
   const [w,s,east,n]=e.bounds;
   let tile=await N.imageAt((s+n)/2,(w+east)/2,.035);
   assert.equal(tile.region,e.id);
  }
  P.setMode('auto',2048);
  assert.ok((await N.imageAt(-6.13,106.65,.035)).image.naturalWidth===2048);
  assert.equal(Object.keys(env.window.SKY_ELEVATION.proDetails).length,2);
  for(const info of Object.values(env.window.SKY_ELEVATION.proDetails)){
   const [s,w,n,e]=info.bounds;
   assert.equal(info.n,641);assert.ok(E.scenery((n+s)/2,(w+e)/2)>100);
  }
 }
 console.log('Local assets OK',entries.length);
})().catch(e=>{console.error(e);process.exitCode=1});

// Inject deterministic snapshots into the packaged modules. Never contact a
// provider from these tests. Exercise expiry, loss and restoration of signal.
async function testDataMode(hybrid){
 let now=Date.now(),connected=true;
 const requests=[],nodes={},listeners={};
 const mock=()=>new Proxy(()=>{},{get:()=>mock()});
 const node=id=>nodes[id]??=( {dataset:{},classList:{toggle(){}},addEventListener(k,f){this[k]=f},
  setAttribute(){},replaceChildren(){},append(){},getContext:mock,getBoundingClientRect:()=>({width:240,height:240})} );
 const window={skyHybrid:hybrid,addEventListener(k,f){listeners[k]=f}};
 const sim={window,performance:{now:()=>now},devicePixelRatio:1,AbortController,setTimeout,clearTimeout,
  Date:class extends Date{static now(){return now}},setInterval(){},document:{getElementById:node,addEventListener(){},
  querySelectorAll:()=>[],createElement:()=>node(Math.random())},
  async fetch(url){
   requests.push(url);
   if(!connected)throw Error('Offline');
   const body=url.includes('metar-live')?[{icaoId:'WIII',obsTime:now/1000,temp:29,cover:'SCT',wdir:45,wspd:7,visib:'6+'}]:
    url.includes('traffic-live')?{now,ac:[{flight:'GIA123',t:'A320',hex:'abcdef',lat:-6.15,lon:106.65,seen_pos:3}]}:
    {timezone:'Asia/Jakarta',current:{time:now/1000,weather_code:2,wind_speed_10m:8}};
   return {ok:true,status:200,json:async()=>body,text:async()=>JSON.stringify(body)};
  }};
 for(const file of ['weather.js','radar.js'])vm.runInNewContext(src(file),sim);
 const W=window.SkyWeather,R=window.SkyRadar,point={lat:-6.13,lon:106.65,icao:'WIII',key:'airport:WIII',started:true,heading:0};
 W.init({location:()=>point,started:()=>true,apply(){}});R.init();
 const settle=()=>new Promise(resolve=>setImmediate(resolve));
 if(!hybrid){
  assert.equal(R.mapSnapshot(point).rows.length,0);
  W.manual('scattered');W.live();node('radar-live').click();R.toggle(true);R.tick(now,point);
  await settle();assert.equal(requests.length,0);assert.equal(W.mode,'scattered');assert.equal(R.status().mode,'sim');return;
 }
 await W.request(point);assert.equal(W.status,'live');assert.equal(W.current.source,'METAR');
 assert.deepEqual(requests,['/flight/weather-live?lat=-6.13&lon=106.65','/flight/metar-live?icao=WIII']);
 assert.equal(R.status().open,false);
 assert.equal(R.mapSnapshot(point).rows.length,0);
 assert.equal(R.status().loading,true);
 await settle();
 const nav=R.mapSnapshot(point);
 assert.equal(nav.rows[0].call,'GIA123');assert.equal(nav.age,0);
 assert.equal(nav.rows[0].lat,-6.15);assert.equal(nav.rows[0].lon,106.65);
 assert.equal(R.mapSnapshot({...point,lon:130}).rows.length,0);
 assert.equal(R.mapSnapshot({...point,started:false}).rows.length,0);
 R.toggle(true);R.tick(now,point);await settle();R.tick(++now,point);
 assert.equal(requests.length,3,'NAV and radar must share the request');
 node('radar-sim').click();
 assert.equal(R.mapSnapshot(point).rows[0].call,'GIA123');
 node('radar-live').click();
 assert.equal(requests.length,3);
 assert.equal(requests[2],'/flight/traffic-live?lat=-6.13&lon=106.65');
 assert.equal(R.report(point).count,1);assert.equal(R.report(point).sim,false);
 connected=false;now+=2*3600000;
 await W.request(point);R.tick(now,point);await settle();R.tick(++now,point);
 assert.equal(W.status,'offline');assert.equal(R.report(point).sim,true);
 assert.match(node('radar-state').textContent,/^SIM/);
 assert.equal(R.mapSnapshot(point).age,null);
 assert.equal(R.mapSnapshot(point).rows.length,0,'No expired or simulated markers on NAV');
 connected=true;now+=31000;point.icao='';point.key='area';
 await W.request(point);assert.equal(W.current.source,'model');
 now+=191000;R.tick(now,point);await settle();R.tick(++now,point);
 assert.equal(R.report(point).sim,false);
 assert.equal(R.mapSnapshot(point).rows.length,1);
 W.manual('rain');R.toggle(false);const before=requests.length;
 now+=360000;await W.request(point);R.tick(now,point);assert.equal(requests.length,before);
 console.log('Hybrid fixtures OK: METAR, model, ADS-B, SIM fallback, recovery and offline isolation');
}
// Execute the real cabin queue offline with a deterministic clock and speech sink.
async function checkCaptain(){
 // The weather reminder must not play the landing-only crew command.
 const source=src('audio.js'),start=source.indexOf(' async function clip(name,id){');
 const clip=vm.runInNewContext('('+source.slice(start,source.indexOf(' // Pause after a clip',start))+')',
  {clipCache:new Map([['cabin/seats',{length:6.2}],['cabin-id/seats',{length:8.5}]])});
 assert.equal((await clip('cabin','weatherSeats')).length,4.16);
 assert.equal((await clip('cabin-id','weatherSeats')).length,5.80);
 assert.equal((await clip('cabin-id','seats')).length,8.5);

 let t=0,tts=true,belts=0,chimes=0,held=null;
 const nodes={},lines=[],clips=[];
 const el=()=>({children:[],classList:{toggle(){}},append(){},prepend(){},replaceChildren(){},setAttribute(){},
  addEventListener(k,f){this[k]=f}});
 const node=k=>nodes[k]??=el();
 const audio={status:()=>({active:true,enabled:true,volume:1,context:'running'}),
  stopVoice(){},cabinChime(){chimes++},async say(ids,pack){clips.push(pack+'/'+ids.join(','));return true},
  async speak(line,lang,role){if(role==='cabin')lines.push({line,lang});return held||tts}};
 const c={window:{addEventListener(){}},SkyAudio:audio,performance:{now:()=>t},
  setTimeout:f=>queueMicrotask(f),document:{getElementById:node,createElement:el,querySelectorAll:()=>[],addEventListener(){}}};
 vm.runInNewContext(src('systems.js'),c);
 const S=c.window.SkySystems;
 S.init();S.configure({setBelts:()=>belts++});
 const s={active:true,ground:false,mission:'free',pilotName:'Raka Putra',altitude:16000,
  weather:{mode:'clear',data:{kind:'none',code:0}}};
 const tick=async ms=>{t+=ms;S.update(s);await new Promise(resolve=>setImmediate(resolve))};
 const wx=(kind,code)=>s.weather={mode:kind,data:{kind,code}};
 await tick(0);await tick(12500);
 assert.match(lines[0].line,/Kapten Raka Putra/);
 assert.match(lines[1].line,/Captain Raka Putra/);
 wx('rain',63);await tick(1);await tick(2100);
 assert.equal(belts,1);assert.equal(lines[2].lang,'id');
 assert.match(lines[2].line,/Kapten Raka Putra.*hujan.*kembali ke tempat duduk.*sabuk pengaman/);
 assert.match(lines[3].line,/captain, Raka Putra.*rain.*return to your seats.*seat belts/);
 assert.ok(lines.every(x=>x.line.length<420));
 await tick(40000);assert.equal(belts,1);
 wx('storm',95);await tick(10);await tick(2100);assert.equal(belts,2);
 assert.match(lines.at(-2).line,/badai petir/);
 wx('none',0);await tick(1);await tick(60100);
 s.weather={mode:'live',distance:1,data:{source:'model',time:Date.now()-3600000,kind:'rain',code:63}};
 await tick(10);await tick(3000);assert.equal(belts,2);
 s.weather.data.time=Date.now();s.weather.distance=200;await tick(5000);assert.equal(belts,2);
 s.weather.distance=2;await tick(5);await tick(2100);assert.equal(belts,3);
 S.reset();s.ground=true;await tick(100);await tick(3500);assert.equal(belts,3);
 S.reset();s.ground=false;s.incident='turbulensi CB';await tick(100);await tick(1000);
 assert.equal(belts,4);assert.match(lines.at(-2).line,/turbulensi/);
 s.incident=null;S.reset();wx('snow',73);tts=false;
 await tick(10);await tick(2400);
 assert.equal(belts,5);assert.ok(clips.includes('atc-id/snow')&&clips.includes('cabin-id/weatherSeats')&&clips.includes('cabin/weatherSeats'));
 assert.ok(S.status().heard.some(x=>x.line.includes('Kapten Raka Putra')&&x.line.includes('salju')));
 for(const id of ['cabin-enable','radio-enable','radio-auto']){
  S.reset();node(id).click();await tick(10);await tick(3000);node(id).click();
  assert.equal(belts,5);
 }
 S.reset();s.active=false;await tick(100);await tick(3000);assert.equal(belts,5);
 s.active=true;tts=true;let release;held=new Promise(resolve=>release=resolve);
 await tick(1);await tick(3000);assert.equal(belts,5,'Wait for radio before PA');
 s.ground=true;release(true);held=null;await tick(50);await tick(3000);
 assert.equal(belts,5,'No obsolete weather PA after touchdown');
 assert.ok(chimes>=6);
 assert.ok(flight.includes("if(!panelState.flags.seatbelt)SkyPanels.toggle(panelState,'seatbelt')"));
 console.log('Captain PA OK: name, ID/EN, rain, escalation, LIVE validity, CB, ground, switches and fallback');
}
testDataMode(false).then(()=>testDataMode(true)).then(checkCaptain).catch(e=>{console.error(e);process.exitCode=1});
