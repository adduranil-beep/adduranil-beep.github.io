const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),T=require('../../legenda/three.min.js');
const s=fs.readFileSync(__dirname+'/../flight.js','utf8');
test('manufacturer reference dimensions are mapped to all 17 original visual profiles',()=>{
 const c={Math};vm.runInNewContext(s.slice(s.indexOf('const aircraftReference='),s.indexOf('function buildAircraft('))+'\nthis.refs=aircraftReference;this.profile=visualAircraftProfile;',c);
 assert.equal(Object.keys(c.refs).length,17);
 for(const [name,[l,w,h]] of Object.entries(c.refs)){
  const p=c.profile(name,{l:1,w:1,h:1.4,tail:1,tip:'curved'});assert.ok(Math.abs(p.l*38-l)<1e-9);assert.ok(Math.abs(p.w*37.34-w)<1e-9);assert.ok(Math.abs(3.31+3.04*.4+7.4*1.4*p.tail-h)<1e-9)
 }
});
test('projected shadows follow solar vector and are absent at night',()=>{
 const c={T,Math,clamp:(v,a,b)=>Math.max(a,Math.min(b,v))};
 vm.runInNewContext(s.slice(s.indexOf('function updateProjectedShadows('),s.indexOf('function updateMappedEnvironment('))+'\nthis.update=updateProjectedShadows;',c);
 const geometry=new T.BufferGeometry(),a={object:{geometry,visible:false},mat:{opacity:0},polygons:[{height:20,points:[{x:0,z:0},{x:20,z:0},{x:20,z:20},{x:0,z:20},{x:0,z:0}]}],groundAt:()=>0,key:''};
 c.update({sunShadows:a},{x:1,y:.5,z:0},1,0);
 assert.ok(a.object.visible&&a.mat.opacity>0);assert.ok(Math.min(...geometry.attributes.position.array.filter((_,i)=>i%3===0))<0);
 c.update({sunShadows:a},{x:0,y:-.5,z:0},0,0);assert.equal(a.object.visible,false)
});
test('exterior animation updates only visual rig, separate from control state',()=>{
 const c={Math,T,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),mix:(a,b,t)=>a+(b-a)*t,paused:false,lastAirframeVisual:1000,jetShadow:null,lastShadowModel:null,jet:{userData:{variant:'A320',wheelSpin:[{spin:{rotation:{x:0}},r:.48}],spoilers:[{rotation:{x:0}}],wingRig:[{rig:{rotation:{z:0}},side:1,flex:1}]}}};
 vm.runInNewContext(s.slice(s.indexOf('function updateAirframeVisual('),s.indexOf('function init(){renderer='))+'\nthis.update=updateAirframeVisual;',c);
 const state={ground:true,gear:true,v:7,spoiler:2};c.update(state,1050);assert.ok(c.jet.userData.wheelSpin[0].spin.rotation.x<0);assert.equal(c.jet.userData.spoilers[0].rotation.x,-.78);assert.equal(state.v,7);assert.equal(state.spoiler,2);
 state.ground=false;c.update(state,1100);assert.ok(c.jet.userData.wingRig[0].rig.rotation.z>0);
});
test('all instance batches have initialized colors so shared WebGL material never reads null instanceColor',()=>{
 const c={T};vm.runInNewContext(s.slice(s.indexOf('function instanced('),s.indexOf('// Representative passenger variants'))+'\nthis.make=instanced;',c);
 const group=new T.Group(),m=c.make(group,new T.BoxGeometry(),new T.MeshStandardMaterial(),[[0,0,0,1,1,1],[1,1,1,1,1,1]]);
 assert.equal(m.instanceColor.count,2);assert.ok(m.instanceColor.array.every(v=>v===1))
});

test('ATR references have compact span, length and high tail, propeller specific rig',()=>{const c={Math};vm.runInNewContext(s.slice(s.indexOf('const aircraftReference='),s.indexOf('function buildAircraft('))+'\nthis.profile=visualAircraftProfile;',c);for(const id of ['ATR42-500','ATR42-600','ATR72-500','ATR72-600']){const p=c.profile(id,{h:.68,tip:'plain',prop:true});assert.ok(p.span>24&&p.span<28&&p.length<28);assert.ok(Math.abs(3.31-.92+7.4*.68*p.tail-p.height)<1e-9)}assert.match(s,/propellers.push\(rotor\)/);assert.match(s,/const nBlades=F.blades\|\|6/);});
