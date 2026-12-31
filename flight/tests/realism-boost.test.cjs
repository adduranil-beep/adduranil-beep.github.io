'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),T=require('../../legenda/three.min.js'),B=require('../realism-boost.js'),R=require('../realism.js');
const source=fs.readFileSync(__dirname+'/../flight.js','utf8');
test('boost improves only selected aircraft materials and preserves livery, rubber and lights',()=>{
 const reflection=new T.CubeTexture(),map=new T.Texture(),skin=new T.MeshPhysicalMaterial({map,roughness:.45,metalness:.07,clearcoat:.3});
 const wingPaint=new T.MeshPhysicalMaterial({roughness:.4,metalness:.15}),metal=new T.MeshStandardMaterial({roughness:.28,metalness:.72}),rubber=new T.MeshStandardMaterial({roughness:.94,metalness:.03}),light=new T.MeshBasicMaterial();
 B.aircraft(T,{skin,wingPaint,metal},reflection,true);
 assert.equal(skin.map,map);assert.equal(skin.roughness,.30);assert.equal(skin.metalness,.07);assert.equal(skin.clearcoat,.56);
 assert.equal(metal.metalness,.72);assert.equal(metal.roughness,.24);
 assert.equal(rubber.roughness,.94);assert.equal(light.toneMapped,true);
 assert.ok(skin.bumpMap&&skin.bumpMap===wingPaint.bumpMap);assert.equal(skin.bumpMap.image.width,128);
 const skinAI=new T.MeshStandardMaterial({roughness:.4});B.aircraft(T,{skin:skinAI},reflection,false);assert.equal(skinAI.bumpMap,null);
 B.aircraftWeather([skin,wingPaint],R.lighting(1,0),1,0);const day=skin.envMapIntensity;
 B.aircraftWeather([skin,wingPaint],R.lighting(0,0),0,0);assert.ok(skin.envMapIntensity<day/3);
});
test('air and cloud shaders are enhanced without extra ray-march steps or texture samples',()=>{
 const a={fragmentShader:'  col=mix(col,cl,alpha);'};B.atmosphere(a);assert.match(a.fragmentShader,/float rayleigh/);assert.match(a.fragmentShader,/float mie/);
 const c={T,color:v=>new T.Color(v),SkyRealismBoost:B};
 vm.runInNewContext(source.slice(source.indexOf('function cloudVolumeMaterial('),source.indexOf('// A continuous weather-density estimate'))+';this.make=cloudVolumeMaterial;',c);
 const shader=c.make(new T.Texture(),0).fragmentShader;
 assert.match(shader,/const int STEPS=20/);assert.match(shader,/float powder/);assert.match(shader,/core\*\(1.0-transmission\)/);
 assert.equal((shader.match(/texture2D\(noiseMap/g)||[]).length,3);
});
test('terrain boost excludes photo mode, ocean and much of the airfield',()=>{
 const shader={fragmentShader:'   float photoCoverage=max(max(wideW,nearW),detailW);diffuseColor.rgb*=natural'};
 B.terrain(shader);assert.match(shader.fragmentShader,/dryLand=\(1.-uPhoto\)\*\(1.-sea\)/);assert.match(shader.fragmentShader,/fine/);assert.match(shader.fragmentShader,/airfield\*\.75/);
 assert.match(source,/SkyRealismBoost\.terrain\(shader\)/);
 assert.throws(()=>B.terrain({fragmentShader:'broken anchor'}),/missing terrain shader anchor/);
});
test('boost is loaded after flight engine, before deferred startup, and packaged on Android',()=>{
 const html=fs.readFileSync(__dirname+'/../index.html','utf8');
 assert.ok(html.indexOf('flight.js?v=446')<html.indexOf('realism-boost.js?v=446'));
 assert.match(source,/DOMContentLoaded',startEngine,\{once:true\}/);assert.match(source,/SkyRealismBoost\.aircraft\(T,/);assert.match(source,/SkyRealismBoost\.atmosphere\(sm\)/);
 const p=fs.readFileSync(__dirname+'/../../android-app/prepare_assets.py','utf8'),java=fs.readFileSync(__dirname+'/../../android-app/src/id/sofiaali/games/MainActivity.java','utf8');
 assert.ok(p.includes('"realism-boost.js"'));assert.ok(java.includes('path.equals("/flight/realism-boost.js")'));
 const c={window:{}};vm.runInNewContext(fs.readFileSync(__dirname+'/../realism-boost.js','utf8'),c);
 assert.equal(typeof c.window.SkyRealismBoost.diagnostics,'function');
});
