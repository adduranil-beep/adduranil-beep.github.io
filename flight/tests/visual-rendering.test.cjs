'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),T=require('../../legenda/three.min.js'),SkyRealism=require('../realism.js');
const s=fs.readFileSync(__dirname+'/../flight.js','utf8');

test('shared materials use updated defaults and retain explicit reflective overrides',()=>{
 const sky=new T.Texture(),c={T,reflectionSky:sky,SkyRealism};
 vm.runInNewContext(s.slice(s.indexOf('function material('),s.indexOf('const palette='))+';this.material=material;',c);
 const base=c.material(0xffffff),shiny=c.material(0xffffff,.3,.2);
 assert.equal(base.roughness,.38);assert.equal(base.metalness,.22);assert.equal(base.clearcoat,.35);
 assert.equal(shiny.roughness,.3);assert.equal(shiny.metalness,.2);assert.equal(shiny.envMap,sky);assert.equal(shiny.envMapIntensity,1.15);assert.equal(shiny.clearcoatRoughness,.12);const rubber=c.material(0x111111,.94,.03);assert.equal(rubber.roughness,.94);assert.equal(rubber.metalness,.03);assert.equal(rubber.isMeshPhysicalMaterial,undefined);
});

test('cloud volume uses finer marching, light absorption and a sun-facing silver lining',()=>{
 const c={T,color:v=>new T.Color(v)};
 vm.runInNewContext(s.slice(s.indexOf('function cloudVolumeMaterial('),s.indexOf('// A continuous weather-density estimate'))+';this.material=cloudVolumeMaterial;',c);
 const shader=c.material(new T.Texture(),0).fragmentShader;
 assert.match(shader,/const int STEPS=20/);assert.match(shader,/transmission=exp\(-lightDen\*2\.4\*thickness\)/);
 assert.match(shader,/dot\(rd,sunLocal\)/);assert.match(shader,/lit\+=cloudLight\*silver/);assert.match(shader,/exp\(-den\*stepLen\*6\.2\*thickness\)/);
});

test('clear daytime sky and exposure survive weather updates while night stays dark',()=>{
 assert.equal(SkyRealism.zenith,0x0c3d7a);
 assert.match(s,/zenith:\{value:color\(SkyRealism.zenith\)\}/);
 assert.match(s,/new T\.Color\(0x09142c\)\.lerp\(new T\.Color\(SkyRealism.zenith\),daylight\)/);
 assert.match(s,/renderer.toneMappingExposure=light.exposure/);
 assert.equal(SkyRealism.lighting(1,0).exposure,1.38);
 assert.equal(SkyRealism.lighting(0,0).exposure,.79);
 assert.ok(SkyRealism.lighting(1,1).sun<SkyRealism.lighting(1,0).sun);
 assert.equal(SkyRealism.lighting(0,1).sun,.035);
});
test('renderer and bounded aircraft shadow map are explicitly active',()=>{
 const r={shadowMap:{}};SkyRealism.configure(T,r);
 assert.equal(r.toneMappingExposure,1.38);assert.equal(r.physicallyCorrectLights,true);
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
 assert.ok(html.indexOf('src="realism.js?v=444"')>=0&&html.indexOf('src="realism.js?v=444"')<html.indexOf('src="flight.js?v=444"'));
});
