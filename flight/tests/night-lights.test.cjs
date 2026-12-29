'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const s=fs.readFileSync(__dirname+'/../flight.js','utf8'),ctx={clamp:(x,a,b)=>Math.min(b,Math.max(a,x))};
vm.runInNewContext(s.slice(s.indexOf('function cityNight('),s.indexOf('const cityShader='))+';this.cityNight=cityNight;',ctx);
test('city lights turn off by day and fade continuously toward night',()=>{
 assert.equal(ctx.cityNight(1),0);assert.equal(ctx.cityNight(0),1);let prev=0;
 for(let i=100;i>=0;i--){const v=ctx.cityNight(i/100);assert.ok(v>=prev&&v<=1);prev=v}
});
test('historical geographic atlas is a compact local WebP with safe fallback and both terrain paths',()=>{
 const b=fs.readFileSync(__dirname+'/../night-lights.webp');
 assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');assert.ok(b.length<40000);
 assert.match(s,/uCityReady:\{value:0\}/);assert.match(s,/u\.uCityReady\.value=1/);
 assert.match(s,/cityEmission\(geo,density,blocked,airfield,uWet\)/);assert.match(s,/cityEmission\(aGeo,nightDensity\(aGeo\),blueSea,0\.,0\.\)/);
 assert.match(s,/cityUniforms\.uCityNight\.value=cityNight\(daylight\)/);
});
test('local city lights mask mapped water and airfield rather than blanket landscape illumination',()=>{
 assert.match(s,/float d=density\*\(1\.-waterMask\)/);
 assert.match(s,/mix\(detail,spread,distant\)\*\(1\.-airfield\)/);assert.match(s,/knownWater=mapW\*step\(7\.5,cc\)\*step\(cc,10\.\)/);
 assert.match(s,/streetLamps\.length<1200/);assert.match(s,/life\.street\.object\.visible=darkness>\.015/);
});
