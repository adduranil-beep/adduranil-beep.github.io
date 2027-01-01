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
