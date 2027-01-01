'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(__dirname+'/../'+f,'utf8');
const env={window:{},location:{hostname:'appassets.androidplatform.net'},atob,Image:class{},setTimeout,clearTimeout};
vm.runInNewContext(read('ultra-manifest.js'),env);
vm.runInNewContext(read('ultra.js'),env);
vm.runInNewContext(read('navigation.js'),env);
const U=env.window.SkyUltra,N=env.window.SkyNav;
test('regional atlas contains declared WebP tiles and optional 4K pack; prefers finer covering images',()=>{
 assert.ok(U.regions().length>=26&&U.regions().length<=31);assert.equal(U.regions().filter(r=>r.width===2048).length,26);
 for(const r of U.regions()){
   const b=fs.readFileSync(__dirname+'/../'+r.path);
   assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');
 }
 const close=U.select(N.bounds(-6.12,106.65,.035));
 assert.ok(['jakarta-close','jakarta-pro'].includes(close.id));
 assert.ok(U.pixels(close,N.bounds(-6.12,106.65,.035))>100);
 assert.equal(U.select(N.bounds(50,0,.12)),null);
});
test('offline fine DEM grids are decoded and yield actual adjacent elevation variation',()=>{
 vm.runInNewContext(read('elevation-offline.js'),env);vm.runInNewContext(read('ultra-elevations.js'),env);vm.runInNewContext(read('elevation.js'),env);
 const E=env.window.SkyElevation;
 assert.equal(Object.keys(env.window.SKY_ELEVATION.details).length,4);
 const sample=[];for(let i=0;i<30;i++)for(let j=0;j<30;j++)sample.push(E.scenery(-8.16+i*.018,112.48+j*.018));
 assert.ok(sample.every(Number.isFinite));assert.ok(Math.max(...sample)-Math.min(...sample)>2200);
});
test('2K atlas, terrain mipmaps and bounded quality options are integrated',()=>{
 const s=read('flight.js'),html=read('index.html');
 assert.ok(html.indexOf('ultra-manifest.js?v=457')<html.indexOf('ultra.js?v=457'));
 assert.ok(html.indexOf('ultra-elevations.js?v=456')<html.indexOf('elevation.js?v=456'));
 assert.match(s,/sampleSteps.value=SkyProUltra\.preset\(graphicsMode\)\.cloudSteps/);
 assert.match(s,/t.generateMipmaps=pot/);assert.match(s,/getMaxAnisotropy/);
 assert.match(s,/SkyProUltra\.pixelRatio/);
 assert.match(html,/id="graphics-quality"/);
 assert.match(N.url(N.bounds(-6.12,106.65,.035)),/satellite-live/);
});
