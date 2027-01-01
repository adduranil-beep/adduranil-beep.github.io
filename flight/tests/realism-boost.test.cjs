'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),T=require('../../legenda/three.min.js'),B=require('../realism-boost.js'),R=require('../realism.js');
const source=fs.readFileSync(__dirname+'/../flight.js','utf8');
test('boost improves only selected aircraft materials and preserves livery, rubber and lights',()=>{
 const reflection=new T.CubeTexture(),map=new T.Texture(),skin=new T.MeshPhysicalMaterial({map,roughness:.45,metalness:.07,clearcoat:.3});
 const wingPaint=new T.MeshPhysicalMaterial({roughness:.4,metalness:.15}),metal=new T.MeshStandardMaterial({roughness:.28,metalness:.72}),rubber=new T.MeshStandardMaterial({roughness:.94,metalness:.03}),light=new T.MeshBasicMaterial();
 B.aircraft(T,{skin,wingPaint,metal},reflection,true);
 assert.equal(skin.map,map);assert.equal(skin.roughness,.19);assert.equal(skin.metalness,.07);assert.equal(skin.clearcoat,.80);assert.ok(Math.abs(skin.color.r-.63)<1e-9);
 assert.equal(metal.metalness,.92);assert.equal(metal.roughness,.22);
 assert.equal(rubber.roughness,.94);assert.equal(light.toneMapped,true);
 assert.ok(skin.bumpMap&&skin.bumpMap===wingPaint.bumpMap);assert.equal(skin.bumpMap.image.width,256);
 const skinAI=new T.MeshStandardMaterial({roughness:.4});B.aircraft(T,{skin:skinAI},reflection,false);assert.equal(skinAI.bumpMap,null);
 B.aircraftWeather([skin,wingPaint],R.lighting(1,0),1,0);const day=skin.envMapIntensity;
 B.aircraftWeather([skin,wingPaint],R.lighting(0,0),0,0);assert.ok(skin.envMapIntensity<day/3);
});
test('air and cloud shaders are enhanced with bounded Ultra ray marching and shared noise',()=>{
 const a={fragmentShader:'  col=mix(col,cl,alpha);'};B.atmosphere(a);assert.match(a.fragmentShader,/float rayleigh/);assert.match(a.fragmentShader,/float mie/);
 const c={T,color:v=>new T.Color(v),SkyRealismBoost:B,SkyProUltra:require('../pro-ultra.js')};
 vm.runInNewContext(source.slice(source.indexOf('function cloudVolumeMaterial('),source.indexOf('// A continuous weather-density estimate'))+';this.make=cloudVolumeMaterial;',c);
 const shader=c.make(new T.Texture(),0).fragmentShader;
 assert.match(shader,/const int STEPS=64/);assert.match(shader,/float powder/);assert.match(shader,/core\*\(1.0-transmission\)/);
 assert.equal((shader.match(/texture2D\(noiseMap/g)||[]).length,5);
});
test('terrain boost excludes photo mode, ocean and much of the airfield',()=>{
 const shader={fragmentShader:'   float photoCoverage=max(max(wideW,nearW),detailW);diffuseColor.rgb*=natural\n#include <normal_fragment_maps>'};
 B.terrain(shader);assert.match(shader.fragmentShader,/dryLand=\(1.-uPhoto\)\*\(1.-max\(sea,boostWater\)\)/);assert.match(shader.fragmentShader,/fine/);assert.match(shader.fragmentShader,/airfield\*\.75/);
 assert.match(shader.fragmentShader,/boostTerrainHeight=.*fine.*uPhoto.*boostWater.*photoCoverage/);assert.match(shader.fragmentShader,/dFdx\(boostTerrainHeight\)/);assert.ok(!shader.fragmentShader.includes('texture2D('));
 assert.match(source,/SkyRealismBoost\.terrain\(shader\)/);
 assert.throws(()=>B.terrain({fragmentShader:'broken anchor'}),/missing terrain shader anchor/);
});
test('boost is loaded after flight engine, before deferred startup, and packaged on Android',()=>{
 const html=fs.readFileSync(__dirname+'/../index.html','utf8');
 assert.ok(html.indexOf('flight.js?v=460')<html.indexOf('realism-boost.js?v=458'));
 assert.match(source,/DOMContentLoaded',startEngine,\{once:true\}/);assert.match(source,/SkyRealismBoost\.aircraft\(T,/);assert.match(source,/SkyRealismBoost\.atmosphere\(sm\)/);
 const p=fs.readFileSync(__dirname+'/../../android-app/prepare_assets.py','utf8'),java=fs.readFileSync(__dirname+'/../../android-app/src/id/sofiaali/games/MainActivity.java','utf8');
 assert.ok(p.includes('"realism-boost.js"'));assert.ok(java.includes('path.equals("/flight/realism-boost.js")'));
 const c={window:{}};vm.runInNewContext(fs.readFileSync(__dirname+'/../realism-boost.js','utf8'),c);
 assert.equal(typeof c.window.SkyRealismBoost.diagnostics,'function');
});

test('continuous directional environment has horizon and sky variation without cube edge seams',()=>{
 assert.deepEqual(B.faceDirection(0,1,.25),B.faceDirection(5,-1,.25));
 assert.deepEqual(B.faceDirection(0,-1,.25),B.faceDirection(4,1,.25));
 const top=B.reflectionSample(0,1,0),horizon=B.reflectionSample(1,0,0),earth=B.reflectionSample(0,-1,0);
 assert.notDeepEqual(top,horizon);assert.ok(top[2]>top[0]);assert.ok(horizon.reduce((a,b)=>a+b,0)>earth.reduce((a,b)=>a+b,0));
 for(let side=0;side<6;side++)for(const u of [-1,0,1])for(const v of [-1,0,1])assert.ok(B.reflectionSample(...B.faceDirection(side,u,v)).every(n=>Number.isInteger(n)&&n>=0&&n<=255));
 const cube=B.environment(T,()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})}));
 assert.equal(cube.image.length,6);assert.equal(cube.image[0].width,256);assert.equal(cube.encoding,T.sRGBEncoding);
 assert.match(source,/SkyRealismBoost.environment\(T,/);
});
test('gloss weather response retains paint, darkens at night and attenuates overcast',()=>{
 const m=new T.MeshPhysicalMaterial({roughness:.4,metalness:.07}),cube=new T.CubeTexture();
 B.aircraft(T,{skin:m},cube,true);
 B.aircraftWeather([m],R.lighting(1,0),1,0);const sunny=m.envMapIntensity;assert.ok(Math.abs(m.clearcoat-.80)<1e-9);
 B.aircraftWeather([m],R.lighting(1,1),1,1);assert.ok(m.envMapIntensity<sunny*.7);
 B.aircraftWeather([m],R.lighting(0,0),0,0);assert.ok(m.envMapIntensity<sunny*.2);assert.ok(m.clearcoat<=.40);
 assert.equal(m.metalness,.07);assert.ok(m.bumpScale<=.01);
});

test('wet paint changes roughness and clearcoat reversibly without changing untagged materials',()=>{
 const cube=new T.CubeTexture(),skin=new T.MeshPhysicalMaterial({roughness:.45,metalness:.07}),rubber=new T.MeshStandardMaterial({roughness:.94,envMap:cube});
 B.aircraft(T,{skin},cube,true);const dry=skin.roughness;
 B.aircraftWeather([skin,rubber],R.lighting(1,0),1,0,1);
 assert.ok(skin.roughness<dry);assert.ok(skin.clearcoat>.80);assert.equal(rubber.roughness,.94);
 B.aircraftWeather([skin,rubber],R.lighting(1,0),1,0,0);
 assert.equal(skin.roughness,dry);assert.ok(Math.abs(skin.clearcoat-.80)<1e-9);assert.equal(skin.clearcoatRoughness,.07);
 assert.match(source,/aircraftWeather\(parts,light,daylight,overcast,weatherWet\)/);
});

test('calibrated PBR paint, satin wings, brushed metal and glazing retain distinct responses',()=>{
 const cube=new T.CubeTexture(),skin=new T.MeshPhysicalMaterial({roughness:.55,metalness:.06}),wingPaint=new T.MeshPhysicalMaterial({roughness:.5}),enginePaint=new T.MeshPhysicalMaterial({roughness:.5}),metal=new T.MeshStandardMaterial({roughness:.45,metalness:.7}),glass=new T.MeshPhysicalMaterial({roughness:.19,metalness:.18,clearcoat:.62,envMap:cube});
 glass.userData.skyBoostReflection=.52;B.aircraft(T,{skin,wingPaint,enginePaint,metal},cube,true);
 B.aircraftWeather([skin,wingPaint,enginePaint,metal,glass],R.lighting(1,0),1,0);
 assert.ok(skin.roughness<enginePaint.roughness&&enginePaint.roughness<wingPaint.roughness);
 assert.ok(skin.clearcoat>wingPaint.clearcoat&&skin.envMapIntensity>wingPaint.envMapIntensity);
 assert.ok(glass.envMapIntensity<skin.envMapIntensity&&glass.metalness===.18&&glass.roughness===.19);
 assert.equal(metal.metalness,.92);
});
