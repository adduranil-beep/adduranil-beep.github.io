'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),T=require('../../legenda/three.min.js');
const s=fs.readFileSync(__dirname+'/../flight.js','utf8');

test('shared materials use updated defaults and retain explicit reflective overrides',()=>{
 const sky=new T.Texture(),c={T,reflectionSky:sky};
 vm.runInNewContext(s.slice(s.indexOf('function material('),s.indexOf('const palette='))+';this.material=material;',c);
 const base=c.material(0xffffff),shiny=c.material(0xffffff,.3,.2);
 assert.equal(base.roughness,.52);assert.equal(base.metalness,.12);
 assert.equal(shiny.roughness,.3);assert.equal(shiny.metalness,.2);assert.equal(shiny.envMap,sky);assert.equal(shiny.envMapIntensity,.85);
});

test('cloud volume uses finer marching, light absorption and a sun-facing silver lining',()=>{
 const c={T,color:v=>new T.Color(v)};
 vm.runInNewContext(s.slice(s.indexOf('function cloudVolumeMaterial('),s.indexOf('// A continuous weather-density estimate'))+';this.material=cloudVolumeMaterial;',c);
 const shader=c.material(new T.Texture(),0).fragmentShader;
 assert.match(shader,/const int STEPS=20/);assert.match(shader,/transmission=exp\(-lightDen\*2\.4\*thickness\)/);
 assert.match(shader,/dot\(rd,sunLocal\)/);assert.match(shader,/lit\+=cloudLight\*silver/);assert.match(shader,/exp\(-den\*stepLen\*6\.2\*thickness\)/);
});

test('clear daytime sky and exposure survive weather updates while night stays dark',()=>{
 assert.match(s,/zenith:\{value:color\(0x2f78c2\)\}/);
 assert.match(s,/new T\.Color\(0x09142c\)\.lerp\(new T\.Color\(0x0f4a8a\),daylight\)/);
 assert.match(s,/renderer\.toneMappingExposure=1\.15/);
 const exposure=s.match(/renderer\.toneMappingExposure=([^;]+);setSkyWeather/);
 assert.ok(exposure);assert.ok(Math.abs(vm.runInNewContext(exposure[1],{daylight:1})-1.35)<1e-9);
 assert.equal(vm.runInNewContext(exposure[1],{daylight:0}),.79);
});
