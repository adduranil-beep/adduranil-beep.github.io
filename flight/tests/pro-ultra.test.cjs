'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const T=require('../../legenda/three.min.js'),P=require('../pro-ultra.js'),B=require('../realism-boost.js');
const source=fs.readFileSync(__dirname+'/../flight.js','utf8'),html=fs.readFileSync(__dirname+'/../index.html','utf8');
test('Pro Ultra is highest quality with bounded render targets and readable fallback',()=>{
 assert.equal(P.preset('pro').cloudSteps,64);assert.equal(P.preset('pro').cloudVolumes,8);
 assert.equal(P.preset('pro').cruiseSegments,288);assert.equal(P.preset('pro').airframeSides,128);
 assert.equal(P.preset('pro').liverySize,2048);assert.equal(P.preset('pro').shadowSize,4096);
 assert.ok(P.preset('pro').cloudSteps>P.preset('ultra').cloudSteps);
 assert.equal(P.pixelRatio('pro',4,1920,1080,4096),4096/1920);
 assert.equal(P.pixelRatio('auto',3,900,450,4096),1.45);
 P.setMode('pro',2048);assert.equal(P.highResolution(),false);
 P.setMode('pro',4096);assert.equal(P.highResolution(),true);
 P.setMode('ultra',4096);assert.equal(P.highResolution(),false);
 assert.match(html,/<option value="pro" selected>/);
});
test('Pro volumetric clouds add light extinction, phase and detail without affecting old step counts',()=>{
 const c={T,color:v=>new T.Color(v),SkyRealismBoost:B,SkyProUltra:P};
 vm.runInNewContext(source.slice(source.indexOf('function cloudVolumeMaterial('),source.indexOf('// A continuous weather-density estimate'))+';this.material=cloudVolumeMaterial;',c);
 const m=c.material(new T.Texture(),0),s=m.fragmentShader;
 assert.match(s,/const int STEPS=64/);assert.match(s,/lightFar=field/);assert.match(s,/float hg=/);assert.match(s,/if\(proDetail>.5\)/);assert.ok(m.uniforms.proDetail);
 assert.match(source,/u.sampleSteps.value=SkyProUltra.preset\(graphicsMode\).cloudSteps/);
});
test('weather-driven terrain shadows exclude photo mode and use shared simulated geometry',()=>{
 const sh={uniforms:{},fragmentShader:'#include <common>\n   diffuseColor.rgb*=natural'};
 P.terrain(sh,T);assert.match(sh.fragmentShader,/proCloudShadow\(geo\),1.-uPhoto/);assert.match(sh.fragmentShader,/boostTerrainHeight\+=/);
 const cruise={uniforms:{},fragmentShader:'#include <common>\n  diffuseColor.rgb*=1.-uCityNight*.63;'};
 P.terrain(cruise,T,true);assert.match(cruise.fragmentShader,/proCloudShadow\(aGeo\),uHorizonFade/);
 P.update(T,'auto',{coverage:.7,day:1,storm:0,dusk:0,driftX:0,driftZ:0});assert.equal(sh.uniforms.uPro.value,0);assert.equal(cruise.uniforms.uPro.value,0);
});
test('4K online WMS request is bounded and native uses existing secure endpoint',()=>{
 const nav=fs.readFileSync(__dirname+'/../navigation.js','utf8');
 const context={window:{},location:{hostname:'example.com'},Image:class{},URL,URLSearchParams,setTimeout,clearTimeout};
 vm.runInNewContext(nav,context);
 const N=context.window.SkyNav,b=N.bounds(-7.84,112.72,.24);
 const u=new URL(N.url(b,4096));assert.equal(u.searchParams.get('WIDTH'),'4096');assert.equal(u.searchParams.get('HEIGHT'),'4096');assert.equal(u.searchParams.get('LAYERS'),'s2cloudless-2024');
 assert.match(nav,/!native&&window.SkyProUltra\?\.highResolution\(\)\?4096:2048/);
 assert.match(nav,/region.width>=4096/);assert.match(nav,/atlas.imageAt\(b,region\)/);
});
test('new module and optional named 4K assets are available to native packaging',()=>{
 const prep=fs.readFileSync(__dirname+'/../../android-app/prepare_assets.py','utf8'),java=fs.readFileSync(__dirname+'/../../android-app/src/id/sofiaali/games/MainActivity.java','utf8');
 assert.match(prep,/"pro-ultra.js"/);assert.match(java,/path.equals\("\/flight\/pro-ultra.js"\)/);assert.match(java,/jakarta-pro\|bandung-pro\|bromo-pro\|merapi-pro\|bali-pro/);
 assert.ok(html.indexOf('realism-boost.js?v=457')<html.indexOf('pro-ultra.js?v=457'));assert.match(html,/id="pro-atlas-files"/);
});
test('weather reflection regenerates on actual palette/direction changes and restores old environment in Ultra',()=>{
 const old=new T.CubeTexture(),m=new T.MeshPhysicalMaterial({envMap:old}),uniforms={zenith:{value:new T.Color(0x155d9b)},horizon:{value:new T.Color(0xb9c9d2)},sunDir:{value:new T.Vector3(0,1,0)},sunTint:{value:new T.Color(0xffecca)}};
 const factory=()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})});
 P.environment(T,[m],{uniforms},1,.2,'pro',factory);const first=m.envMap;assert.notEqual(first,old);assert.equal(first.image.length,6);
 P.environment(T,[m],{uniforms},1,.2,'pro',factory);assert.equal(m.envMap,first);
 P.environment(T,[m],{uniforms},.2,.8,'pro',factory);assert.notEqual(m.envMap,first);
 P.environment(T,[m],{uniforms},.2,.8,'ultra',factory);assert.equal(m.envMap,old);
});
test('ocean Pro shader adds multi-frequency normal waves and glint',()=>{
 const m=require('../realism.js').ocean(T);P.ocean(m);assert.match(m.fragmentShader,/float swell=/);assert.match(m.fragmentShader,/float glint=/);assert.ok(m.uniforms.proDetail);
});
