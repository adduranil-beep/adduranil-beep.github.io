'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),test=require('node:test');
const SkyPanels=require("../panels.js"),SkyDeck=require("../deck.js");
const source=fs.readFileSync(require('node:path').join(__dirname,'../flight.js'),'utf8');
const controls=source.slice(source.indexOf('function manualControl(){'),source.indexOf('function pilotInput(){'));
const simHead=source.slice(source.indexOf('function sim(dt){'),source.indexOf(' let {pitch,roll,yaw}=apControls(s,pilotAxes());'))+'}';
function setup(route=false){
 const state={x:0,z:0,h:.8,y:2600,v:120,vs:1,ap:!route,assist:true,apHeading:.8,apAlt:2600,thr:.73,stage:2,done:false};
 const routeSession=route?{phase:'cruise',lat:-6.3,lon:110.4,progress:.4}:null;
 let syncCalls=0,routeCleared=false,weatherCalls=0,cruiseCalls=0,msg='';
 const c={AP_CEILING:13900,state,routeSession,started:true,paused:false,mission:route?'takeoff':'free',freeGeo:null,freeSector:false,
  SkyPanels,panelState:SkyPanels.create(SkyDeck.get("A320"),state.thr),SkySystems:{notify:()=>{}},R:{setFlight:r=>{assert.equal(r,null);routeCleared=true}},WX:{locationChanged:()=>weatherCalls++},$:()=>({hidden:false}),sync:()=>syncCalls++,say:t=>msg=t,
  apAvailable:()=>true,apOff:()=>{state.ap=false},releasePilot:()=>{},updateFCU:()=>{},clamp:(x,a,b)=>Math.max(a,Math.min(b,x)),wrap:x=>(x+Math.PI*2)%(Math.PI*2),rad:n=>n*Math.PI/180,Math,active:()=>false,pilotAxes:()=>({pitch:0,roll:0,yaw:0}),cruiseSim:()=>cruiseCalls++};
 vm.createContext(c);vm.runInContext(controls+simHead,c);
 return {c,metrics:()=>({syncCalls,routeCleared,weatherCalls,cruiseCalls,msg})};
}
test('manual button disables AP and assistance without changing flight state',()=>{const {c}=setup();const before={...c.state};c.manualControl();assert(!c.state.ap&&!c.state.assist);for(const k of ['x','z','h','y','v','vs','thr'])assert.equal(c.state[k],before[k])});
test('manual release of auto-route keeps geographic position without awarding completion',()=>{const {c,metrics}=setup(true);const before={...c.state};c.manualControl();assert.equal(c.routeSession,null);assert.equal(c.freeGeo.lat,-6.3);assert.equal(c.freeGeo.lon,110.4);assert(c.freeSector);assert.equal(c.mission,'free');assert.equal(c.state.stage,0);assert(!c.state.ap&&!c.state.assist);for(const k of ['h','y','v','vs','thr'])assert.equal(c.state[k],before[k]);assert(metrics().routeCleared);assert.equal(metrics().weatherCalls,1)});
test('control deflection releases AP, neutral leaves it engaged',()=>{const {c}=setup();c.apControls(c.state,{pitch:0,roll:0,yaw:0});assert(c.state.ap);const a={pitch:.4,roll:0,yaw:0};assert.equal(c.apControls(c.state,a),a);assert(!c.state.ap&&!c.state.assist)});
test('route neutral continues cruise; manual steering releases route',()=>{const {c,metrics}=setup(true);c.sim(1/60);assert.equal(metrics().cruiseCalls,1);assert(c.routeSession);c.pilotAxes=()=>({pitch:0,roll:.6,yaw:0});c.sim(1/60);assert.equal(c.routeSession,null);assert.equal(metrics().cruiseCalls,1);assert(!c.state.assist)});
test('AP switch disengages and can also engage again in free flight',()=>{const {c}=setup();c.apToggle();assert(!c.state.ap);c.apToggle();assert(c.state.ap);assert.equal(c.state.apHeading,c.state.h);assert.equal(c.state.apAlt,c.state.y)});
test('paused or done flight cannot accidentally transition via simulation',()=>{const {c}=setup(true);c.paused=true;c.pilotAxes=()=>({pitch:1,roll:1,yaw:1});c.sim(1/60);assert(c.routeSession);c.paused=false;c.state.done=true;c.sim(1/60);assert(c.routeSession)});

test('adjust AP targets in manual, then resume without changing position or speed',()=>{const {c}=setup();c.manualControl();const old={...c.state};assert(c.adjustAP('heading',.2));assert(c.adjustAP('alt',300));assert(c.adjustAP('speed',5));assert(c.adjustAP('vs',1));const targets=[c.state.apHeading,c.state.apAlt,c.state.apSpeed,c.state.apVS];assert(c.apEngage(true));assert(c.state.ap);assert.equal(c.state.apResumeMode,'RESUME');assert.deepEqual([c.state.apHeading,c.state.apAlt,c.state.apSpeed,c.state.apVS],targets);for(const k of ['x','y','z','h','v','thr'])assert.equal(c.state[k],old[k]);c.manualControl();assert(!c.state.ap);assert(c.apEngage(true));assert.deepEqual([c.state.apHeading,c.state.apAlt],targets.slice(0,2))});
test('current auto mode captures position without resetting and VS mode is selectable',()=>{const {c}=setup();c.manualControl();c.adjustAP('alt',300);assert(c.apEngage(false));assert.equal(c.state.apResumeMode,'CURRENT');assert.equal(c.state.apAlt,c.state.y);assert(c.adjustAP('vs-mode'));assert.equal(c.state.apMode,'VS');c.adjustAP('vs',99);assert.equal(c.state.apVS,7);assert(c.adjustAP('alt-mode'));assert.equal(c.state.apMode,'ALT');c.adjustAP('speed-hold');assert(c.state.apSpeedHold);c.pilotAxes=()=>({pitch:1,roll:0,yaw:0});c.apControls(c.state,c.pilotAxes());assert(!c.state.ap)});
