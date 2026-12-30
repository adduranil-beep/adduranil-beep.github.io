'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),test=require('node:test');
const context={window:{},localStorage:{getItem:()=>null}};vm.createContext(context);vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../audio.js'),'utf8'),context);
const mix=context.window.SkyAudio.mix;
const parked={thr:0,v:0,ground:true,view:0};
test('engine, rolling noise and wind grow with throttle and speed',()=>{const a=mix(parked),b=mix({...parked,thr:1,v:75});assert(b.jet>a.jet);assert(b.pitch>a.pitch);assert(b.wind>a.wind);assert(b.roll>a.roll);assert(a.airport>b.airport)});
test('camera muffles sound inside cockpit',()=>{const a=mix({thr:.9,v:110,view:0}),b=mix({thr:.9,v:110,view:1});assert(b.jet>a.jet);assert(b.wind>a.wind)});
test('rain and thunder only under weather conditions',()=>{const a=mix({rain:false,storm:false}),b=mix({rain:true,storm:true,precip:4});assert.equal(a.rain,0);assert.equal(a.storm,0);assert(b.rain>0);assert(b.storm>0)});
test('airborne gear, rollout and warning do not share false states',()=>{assert(mix({ground:false,gear:true,v:100}).gear>0);assert.equal(mix({ground:true,gear:true,v:100}).gear,0);assert.equal(mix({ground:false,v:100}).roll,0);assert(mix({ground:false,v:40,flaps:0}).warning);assert(!mix({ground:true,v:40,flaps:0}).warning);assert(!mix({ground:false,v:40,done:true}).warning)});
test('mixer remains finite under extremes and missing data',()=>{for(const thr of [-10,0,.5,1,100,NaN])for(const v of [-20,0,40,140,1000,NaN]){const m=mix({thr,v,precip:1000,wind:1000,cloud:1,rain:true,storm:true,view:1});assert(Object.values(m).filter(x=>typeof x==='number').every(Number.isFinite));for(const k of ['jet','fan','wind','roll','gear','rain','storm','airport'])assert(m[k]>=0&&m[k]<=.5,k)}});
test('audio graph is never constructed by loading the script',()=>assert.equal(context.window.SkyAudio.status().context,'none'));

test('original turboprop mix has stronger blade-frequency tone and quieter jet noise',()=>{const j=mix({thr:.8,v:80,view:1}),p=mix({thr:.8,v:80,view:1,turboprop:true});assert(p.fan>j.fan&&p.jet<j.jet&&p.engineCut<j.engineCut)});

test('male voice metadata preferred, local locale, distinct lower pitch speech profiles',()=>{
 const a=context.window.SkyAudio;assert(a.maleScore({name:'Daniel Male',lang:'en-US'},'en')>a.maleScore({name:'Female',lang:'en-US'},'en'));assert(a.maleScore({name:'Bima',lang:'id-ID'},'id')>a.maleScore({name:'Unnamed',lang:'id-ID'},'id'));
 assert(a.voiceProfile('pilot').pitch<a.voiceProfile('atc').pitch);assert(a.voiceProfile('cabin').pitch<1);assert.match(a.speechText('CGK → DPS • 240°','id'),/CGK ke DPS . 240 derajat/);
});
