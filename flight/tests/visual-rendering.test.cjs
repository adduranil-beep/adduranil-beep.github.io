'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),T=require('../../legenda/three.min.js'),SkyRealism=require('../realism.js');
const s=fs.readFileSync(__dirname+'/../flight.js','utf8');

test('shared materials use updated defaults and retain explicit reflective overrides',()=>{
 const sky=new T.Texture(),c={T,reflectionSky:sky,SkyRealism};
 vm.runInNewContext(s.slice(s.indexOf('function material('),s.indexOf('const palette='))+';this.material=material;',c);
 const base=c.material(0xffffff),shiny=c.material(0xffffff,.3,.2);
 assert.equal(base.roughness,.34);assert.equal(base.metalness,.24);assert.equal(base.clearcoat,.50);
 assert.equal(shiny.roughness,.3);assert.equal(shiny.metalness,.2);assert.equal(shiny.envMap,sky);assert.equal(shiny.envMapIntensity,1.28);assert.equal(shiny.clearcoatRoughness,.07);const rubber=c.material(0x111111,.94,.03);assert.equal(rubber.roughness,.94);assert.equal(rubber.metalness,.03);assert.equal(rubber.isMeshPhysicalMaterial,undefined);
});

test('cloud volume uses finer marching, light absorption and a sun-facing silver lining',()=>{
 const c={T,color:v=>new T.Color(v)};
 vm.runInNewContext(s.slice(s.indexOf('function cloudVolumeMaterial('),s.indexOf('// A continuous weather-density estimate'))+';this.material=cloudVolumeMaterial;',c);
 const shader=c.material(new T.Texture(),0).fragmentShader;
 assert.match(shader,/const int STEPS=20/);assert.match(shader,/transmission=exp\(-lightDen\*2\.4\*thickness\)/);
 assert.match(shader,/dot\(rd,sunLocal\)/);assert.match(shader,/lit\+=cloudLight\*silver/);assert.match(shader,/exp\(-den\*stepLen\*6\.2\*thickness\)/);
});

test('clear daytime sky and exposure survive weather updates while night stays dark',()=>{
 assert.equal(SkyRealism.zenith,0x1c72b8);
 assert.match(s,/zenith:\{value:color\(SkyRealism.zenith\)\}/);
 assert.match(s,/SkyRealism.skyColors\(T,daylight,overcast,storm\)/);
 assert.match(s,/renderer.toneMappingExposure=light.exposure/);
 assert.equal(SkyRealism.lighting(1,0).exposure,1.32);
 assert.equal(SkyRealism.lighting(SkyRealism.twilight,0).exposure,1.52);
 assert.equal(SkyRealism.lighting(0,0).exposure,1.72);
 assert.ok(SkyRealism.lighting(1,1).sun<SkyRealism.lighting(1,0).sun);
 assert.equal(SkyRealism.lighting(0,1).sun,.035);
});
test('renderer and bounded aircraft shadow map are explicitly active',()=>{
 const r={shadowMap:{}};SkyRealism.configure(T,r);
 assert.equal(r.toneMappingExposure,1.32);assert.equal(r.physicallyCorrectLights,true);
 assert.equal(r.shadowMap.enabled,true);assert.equal(r.shadowMap.type,T.PCFSoftShadowMap);
 const sun=new T.DirectionalLight(),scene=new T.Scene(),jet=new T.Group(),hull=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());
 jet.add(hull);scene.add(sun,jet);SkyRealism.shadowLight(sun,scene);SkyRealism.aircraftShadows(jet);
 assert.equal(hull.castShadow,true);assert.equal(hull.receiveShadow,true);assert.equal(sun.shadow.mapSize.x,1024);
 const direction=new T.Vector3(0,1,0);SkyRealism.updateShadows(sun,jet,direction,1,true);assert.equal(sun.castShadow,true);
 SkyRealism.updateShadows(sun,jet,direction,0,true);assert.equal(sun.castShadow,false);
 SkyRealism.updateShadows(sun,jet,direction,1,false);assert.equal(sun.castShadow,false);
});
test('ocean is a weather-aware wave shader and realism loads before flight engine',()=>{
 const m=SkyRealism.ocean(T);assert.ok(m.uniforms.time&&m.uniforms.day&&m.uniforms.sunDir);
 assert.match(m.fragmentShader,/fresnel/);assert.match(m.fragmentShader,/reflect\(/);assert.match(s,/SkyRealism.ocean\(T\)/);
 const html=fs.readFileSync(__dirname+'/../index.html','utf8');
 assert.ok(html.indexOf('src="realism.js?v=445"')>=0&&html.indexOf('src="realism.js?v=445"')<html.indexOf('src="flight.js?v=445"'));
});

test('HDR solar phases are independent of cloud cover and interpolate without jumps',()=>{
 const d=SkyRealism.twilight;
 for(const cloud of [0,.5,1]){
  assert.equal(SkyRealism.lighting(0,cloud).exposure,1.72);
  assert.equal(SkyRealism.lighting(d,cloud).exposure,1.52);
  assert.equal(SkyRealism.lighting(1,cloud).exposure,1.32);
 }
 let previous=SkyRealism.lighting(0,0).exposure;
 for(let i=1;i<=1000;i++){
  const x=SkyRealism.lighting(i/1000,0);
  assert.ok(x.exposure<=previous&&previous-x.exposure<.002);previous=x.exposure;
  assert.ok(x.sun>=.035&&x.sun<=1.85&&x.hemi>=.24&&x.hemi<=1.45);
 }
 assert.equal(SkyRealism.lighting(1,0).reflection,1.28);
 assert.equal(SkyRealism.lighting(0,0).reflection,.75);
 assert.equal(SkyRealism.lighting(d,0).minFog,.000038);
 assert.ok(SkyRealism.lighting(0,0).hemi<SkyRealism.lighting(1,0).hemi/4);
});
test('sky palette uses all three HDR phases while storm weather still affects it',()=>{
 for(const [day,zen,hor] of [[0,0x081828,0x1a2838],[SkyRealism.twilight,0x4a2a50,0xe8a070],[1,0x1c72b8,0xd8e8f0]]){
  const p=SkyRealism.skyColors(T,day,0,false);
  assert.equal(p.zenith.getHex(),zen);assert.equal(p.horizon.getHex(),hor);
 }
 assert.notEqual(SkyRealism.skyColors(T,1,1,true).zenith.getHex(),SkyRealism.zenith);
 assert.match(s,/light.minFog/);assert.match(s,/light.reflection/);assert.match(s,/light.clearcoat/);
});
test('browser realism API is available without window renderer globals',()=>{
 const c={window:{}};vm.runInNewContext(fs.readFileSync(__dirname+'/../realism.js','utf8'),c);
 for(const name of ['configure','material','lighting','skyColors','ocean','shadowLight','aircraftShadows','groundShadows','updateShadows']){
  assert.equal(typeof c.window.SkyRealism[name],'function',name);
 }
});
