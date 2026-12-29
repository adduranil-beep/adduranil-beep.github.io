'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),T=require('../../legenda/three.min.js');
const source=fs.readFileSync(__dirname+'/../flight.js','utf8');
const mesh=(parent,g,m,x=0,y=0,z=0)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o};
const cyl=(p,x,y,z,r1,r2,l,m,n)=>mesh(p,new T.CylinderGeometry(r1,r2,l,n),m,x,y,z);
const ctx={T,Math,clamp:(n,a,b)=>Math.min(b,Math.max(a,n)),mesh,cyl};
vm.runInNewContext(source.slice(source.indexOf('function addForwardLamp('),source.indexOf('function buildAircraft('))+'\nthis.make=addForwardLamp;',ctx);
vm.runInNewContext(source.slice(source.indexOf('function updateForwardLampEffects('),source.indexOf('function updateAircraftLights('))+'\nthis.update=updateForwardLampEffects;',ctx);
function rig(){
 const n={landing:[],taxi:[],forward:[]},wing=new T.Group(),wheels=new T.Group(),root=new T.Group(),material=[new T.MeshBasicMaterial(),new T.MeshBasicMaterial(),new T.MeshBasicMaterial(),new T.SpriteMaterial(),new T.MeshBasicMaterial()];
 root.add(wing,wheels);wing.scale.set(.72,.68,.71);
 for(const side of [-1,1]){ctx.make(wing,[side*3.65,2.06,-4.72],[.72,.68,.71],'landing',material,n);ctx.make(wheels,[side*.22,-2,-9.7],[1,1,1],'taxi',material,n)}
 return {n,root,wing,wheels}
}
test('two landing and two taxi rigs protrude forward; unscaled lens and bloom stay visible on small ATR',()=>{
 const {n,root}=rig();root.updateMatrixWorld(true);assert.equal(n.forward.length,4);assert.equal(n.landing.length,2);assert.equal(n.taxi.length,2);
 for(const q of n.forward){const start=q.fixture.getWorldPosition(new T.Vector3()),lens=q.lens.getWorldPosition(new T.Vector3()),glare=q.glare.getWorldPosition(new T.Vector3()),beam=q.cone.getWorldPosition(new T.Vector3()),scale=q.fixture.getWorldScale(new T.Vector3());assert.ok(lens.z<start.z&&glare.z<lens.z&&beam.z<glare.z);assert.ok(scale.distanceTo(new T.Vector3(1,1,1))<1e-6);assert.ok(q.glare.isSprite&&q.glow>1)}
});
test('front lights honor independent switches and taxi does not leak through retracted gear',()=>{
 const {n,wheels}=rig();ctx.update(n,{landing:true,taxi:false},{sun:0,mist:0});assert.ok(n.landing.every(g=>g.visible));assert.ok(n.taxi.every(g=>!g.visible));
 wheels.visible=false;ctx.update(n,{landing:false,taxi:true},{sun:0,mist:0});assert.ok(n.landing.every(g=>!g.visible));assert.equal(wheels.visible,false);
 assert.match(source,/addForwardLamp\(wheels/);assert.match(source,/jet\.userData\.wheels\.visible=s\.gear/);
});
test('beam disappears in clear air/off and fades in cloud; nighttime glare brightens without affecting flight state',()=>{
 const {n}=rig(),on={landing:true,taxi:true};ctx.update(n,on,{sun:1,mist:0});const day=n.forward[0].glare.material.opacity;assert.ok(n.forward.every(x=>!x.cone.visible));
 ctx.update(n,on,{sun:0,mist:.7});assert.ok(n.forward.every(x=>x.cone.visible));assert.ok(n.forward[0].glare.material.opacity>day);assert.ok(n.forward[0].cone.material.opacity>0&&n.forward[0].cone.material.opacity<.1);
 ctx.update(n,{landing:false,taxi:false},{sun:0,mist:1});assert.ok(n.forward.every(x=>!x.emit.visible&&!x.cone.visible));
});
test('all ATR and jet models use player rig with high/low wing leading-edge locations',()=>{
 assert.match(source,/side\*3\.65,F\.prop\?2\.06:-\.61,F\.prop\?-4\.72:-5\.12/);assert.match(source,/if\(isPlayer\).*addForwardLamp\(wheels/);
});
