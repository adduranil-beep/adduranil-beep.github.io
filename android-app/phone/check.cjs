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
assert.ok(flight.includes('R.advance(r,s.gs,dt)')&&!flight.includes('r.speedup'));
assert.ok(!flight.includes('waktu dipercepat'));
for(const name of ['weather','radar','elevation','navigation','airport-layout','flight']){
 assert.ok(!/\bfetch\s*\(/.test(src(name+'.js')),name+' cannot fetch remote data');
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
console.log('Real-time distance, wind and climb checks',Object.keys(perf.rows).length,'types');
(async()=>{
 const entries=U.regions();
 assert.equal(entries.length,Number(process.argv[3]));
 for(const entry of entries)assert.ok(await U.imageAt({},entry));
 assert.ok(!src('index.html').includes('pro-atlas-files'));
 assert.ok(!src('flight.js').includes('SkyUltra.bind'));
 assert.equal(await N.imageAt(55,65,.1),null);
 assert.equal(await E.loadField(-6.1,106.6,1,true),null);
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
