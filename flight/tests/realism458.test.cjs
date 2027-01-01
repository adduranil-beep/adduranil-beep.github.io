'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(){
 const ctx={window:{},location:{hostname:'appassets.androidplatform.net'},Image:class{},atob,setTimeout,clearTimeout,Blob,TextDecoder,crypto:require('node:crypto').webcrypto};
 for(const f of ['ultra-manifest','ultra','elevation-offline','ultra-elevations','elevation','navigation'])vm.runInNewContext(fs.readFileSync(__dirname+'/../'+f+'.js','utf8'),ctx);
 return ctx.window;
}
test('invalid or truncated ZIP cannot install assets',async()=>{
 const {SkyUltra:U}=setup();
 await assert.rejects(U.readPack(new Blob(['invalid'])));
 await assert.rejects(U.readPack(new Blob([new Uint8Array(1200)])));
 assert.equal(U.hasLocal('jakarta-pro'),false);
});
test('cruise grid culling preserves elevations, including international date line',()=>{
 const {SkyElevation:E}=setup();
 for(const [lat,lon] of [[-6.12,106.65],[-7.84,112.72],[-6.9,107.58],[0,179.98],[43,-105]]){
  const f=E.sampler(lat,lon,.7,.8);
  for(let i=-10;i<=10;i++)for(let j=-10;j<=10;j++){
   const a=lat+i*.035,b=lon+j*.04;
   assert.equal(f(a,b),E.scenery(a,b));
  }
 }
});
test('installed regional assets are returned before a network fetch',async()=>{
 const w=setup(),calls=[];
 w.SkyUltra={select:b=>({id:'my-tile'}),hasLocal:()=>true,imageAt:async(b,r)=>{calls.push(r.id);return {source:'local'}}};
 const v=await w.SkyNav.imageAt(-6.1,106.65,.035);
 assert.equal(v.source,'local');assert.deepEqual(calls,['my-tile']);
});
test('dynamic pixel density respects the GPU cap and recovers gradually',()=>{
 const P=require('../pro-ultra.js');
 assert.equal(P.adjustRatio(3,3,66),2.75);assert.equal(P.adjustRatio(1,3,70),1);
 assert.equal(P.adjustRatio(1.5,3,33),1.625);assert.equal(P.adjustRatio(2,3,41),2);
 assert.equal(P.adjustRatio(2,1.45,33),1.45);
});
test('sky shader still composes after Android strips standalone comments',()=>{
 const T=require('../../legenda/three.min.js'),SkyRealism=require('../realism.js'),SkyRealismBoost=require('../realism-boost.js'),SkyProUltra=require('../pro-ultra.js');
 const src=fs.readFileSync(__dirname+'/../flight.js','utf8').replace(/^[ \t]*\/\/[^\n]*/gm,'');
 const c={T,SkyRealism,SkyRealismBoost,SkyProUltra,color:n=>new T.Color(n),cloudMap:new T.Texture()};
 vm.runInNewContext(src.slice(src.indexOf('const sm=new T.ShaderMaterial({side:T.BackSide'),src.indexOf(' sky=mesh(scene,new T.SphereGeometry(26000'))+';this.shader=sm.fragmentShader',c);
 assert.match(c.shader,/float veilHigh=/);assert.equal(c.shader.split('float moon=').length,2);
});

test('CITRA covers the full landscape diagonal at 10,500 m and low flight keeps fine detail',()=>{
 const {SkyNav:N}=setup();
 const diagonal=2*10600*Math.tan(42*Math.PI/180)*Math.hypot(1,844/390);
 assert.ok(N.sceneExtent(-6.315,true,diagonal*1.06).width>diagonal);
 assert.equal(N.sceneExtent(-6.315,true,4500).width,32000);
});
