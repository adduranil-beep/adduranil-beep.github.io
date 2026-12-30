'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),test=require('node:test');
const src=fs.readFileSync(require('node:path').join(__dirname,'../systems.js'),'utf8');
function setup(){
 const el=new Map(),calls=[],events={};
 function element(){return {children:[],hidden:false,textContent:'',dataset:{},setAttribute(){},classList:{toggle(){}},querySelector:()=>element(),addEventListener(k,f){this[k]=f},prepend(n){this.children.unshift(n)},append(...n){this.children.push(...n)},replaceChildren(){this.children=[]},get lastChild(){return {remove:()=>this.children.pop()}}}}
 const doc={hidden:false,getElementById:id=>{if(!el.has(id))el.set(id,element());return el.get(id)},querySelectorAll:()=>[],createElement:element,addEventListener:(k,f)=>events[k]=f};
 let timer=0;
 const c={window:{addEventListener(){}},document:doc,localStorage:{getItem:()=>null,setItem(){}},performance:{now:()=>timer},setTimeout:(f,ms)=>{if(ms<2000)f()},SkyAudio:{stopVoice(){},status:()=>({enabled:true,volume:.6,active:true,context:'running'}),voice:async p=>{calls.push(p);return true},speak:async p=>{calls.push(p);return true}}};vm.createContext(c);vm.runInContext(src,c);c.window.SkySystems.init();return {c,s:c.window.SkySystems,calls,doc,el,setTime:t=>timer=t};
}
const flush=()=>new Promise(r=>setImmediate(r));
const now=Date.now(),loc='CGK • Jakarta',base={active:true,mission:'free',location:loc,speed:205,altitude:8200,heading:90,ground:false};
const model={mode:'live',status:'live',distance:2,data:{source:'model',time:now,code:61,wind:12,windDir:240,vis:3400,temp:28,cloud:95},flightWind:{from:260,speed:24,source:'MODEL INTERP'}};
test('six individual lighting switches, gear-dependent taxi and flash cycle',()=>{const {s}=setup();assert.equal(Object.keys(s.lights).length,6);assert(s.flags(0,{gear:true}).beacon);assert(!s.flags(500,{gear:true}).beacon);assert(s.flags(0,{gear:true}).taxi);assert(!s.flags(0,{gear:false}).taxi);assert(!s.flags(0,{gear:true}).strobe);s.setLight('strobe',true);assert(s.flags(0,{gear:true}).strobe);assert(s.flags(200,{gear:true}).strobe);assert(!s.flags(500,{gear:true}).strobe);for(const k of Object.keys(s.lights)){s.setLight(k,false);assert(!s.flags(0,{gear:true})[k])}assert(!s.setLight('unknown',true))});
test('phase classification includes taxi, gate and incident',()=>{const {s}=setup();for(const [state,expected] of [[{ground:true,mission:'takeoff'},'ready'],[{ground:false,mission:'takeoff'},'climb'],[{phase:'cruise'},'cruise'],[{phase:'arrival'},'approach'],[{mission:'landing'},'approach'],[{ground:true,stage:2},'landed'],[{mission:'free'},'free'],[{groundPhase:'taxi'},'taxi'],[{groundPhase:'parked'},'parked'],[{incident:'CB'},'incident']])assert.equal(s.phase(state),expected)});
test('automatic dialogue uses actual phase, no duplicate, updated speed and altitude',async()=>{const {s,calls,setTime}=setup();s.update({active:true,ground:true,mission:'takeoff',speed:20,runway:'07L/25R'});await flush();assert.match(calls[0],/Ready for simulated departure/);assert.match(s.status().heard[0].line,/20 kt/);s.update({active:true,ground:true,mission:'takeoff'});await flush();assert.equal(calls.length,2);setTime(31000);s.update({active:true,ground:false,mission:'takeoff',speed:210,altitude:2200});await flush();assert.equal(calls.length,2);setTime(33000);s.update({active:true,ground:false,mission:'takeoff',speed:210,altitude:2200});await flush();assert.match(calls.at(-2),/Altitude 2200 feet/);assert.equal(s.status().heard.length,4)});
test('weather response includes source UTC, location, conditions and actual values in both languages',()=>{const {s}=setup();const r=s.reply('weather',{...base,weather:model},now);assert.match(r.id,/CGK.*MODEL Open-Meteo.*UTC.*Hujan.*240° 12 kt.*3.4 km.*95%.*28°C.*260°\/24 kt/);assert.match(r.en,/rain.*240 degrees, 12 knots.*3.4 kilometers.*24 knots/);assert.ok(r.en.length<=420)});
test('METAR station, variable wind and last-available label; manual is explicitly not live',()=>{const {s}=setup();let r=s.reply('weather',{...base,weather:{...model,status:'cached',data:{...model.data,source:'METAR',icao:'WIII',windVariable:true}}},now);assert.match(r.id,/TERAKHIR METAR WIII.*berubah arah/);r=s.reply('weather',{...base,weather:{...model,mode:'night',data:{...model.data,source:'manual',manual:'night',temp:null}}},now);assert.match(r.id,/MANUAL SIM.*Malam cerah/);assert.doesNotMatch(r.id,/28°C/)});
test('stale, missing or off-area weather cannot masquerade as current observation',()=>{const {s}=setup();for(const weather of [{...model,distance:50},{...model,data:{...model.data,time:now-3600000}},{...model,data:{...model.data,source:'manual'}},{...model,status:'loading',data:null}]){let r=s.reply('weather',{...base,weather},now);assert.match(r.id,/tidak ada laporan aktual/);assert.doesNotMatch(r.id,/12 kt|3.4 km/)}});
test('ATC responds from the newer snapshot after pilot / request refresh, not cached canned message',async()=>{const {s,c,calls,el}=setup();el.get('radio-auto').click();let release;c.SkyAudio.speak=p=>{calls.push(p);return calls.length===1?new Promise(r=>release=r):Promise.resolve(true)};let refreshed=0;s.configure({refreshWeather:()=>{refreshed++;return Promise.resolve()}});s.update({...base,weather:model});el.get('radio-weather').click();s.update({...base,weather:model});await flush();assert.equal(refreshed,1);s.update({...base,weather:{...model,data:{...model.data,wind:29,vis:1800}}});release(true);await flush();assert.match(s.status().heard[0].line,/29 kt.*1.8 km/);assert.match(calls.at(-1),/29 knots.*1.8 kilometers/)});
test('manual traffic request reports only available radar snapshot or unavailability, not clearance',()=>{const {s}=setup();let r=s.reply('traffic',{traffic:{available:true,sim:false,time:now,count:7,range:40,nearest:12.3}});assert.match(r.id,/ADS-B snapshot.*7 kontak.*40 NM.*12.3 NM/);assert.match(s.reply('traffic',{traffic:{available:true,sim:true,count:8,range:20}}).id,/RADAR SIM/);assert.match(s.reply('traffic',{}).id,/belum memiliki data/)});
test('manual PTT honored without audio unlock; repeat uses identical previous reply; paused cancels',async()=>{const {s,c,calls,el}=setup();el.get('radio-auto').click();c.SkyAudio.status=()=>({enabled:true,volume:.6,active:false,context:'suspended'});s.update(base);el.get('radio-ptt').click();s.update(base);await flush();assert.match(s.status().heard[0].line,/205 kt.*8200 ft/);const old=calls.at(-1);el.get('radio-repeat').click();s.update({...base,speed:333});await flush();assert.equal(calls.at(-1),old);assert.match(s.status().heard[0].line,/ULANG.*205 kt/);s.update({...base,active:false});el.get('radio-ptt').click();s.update({...base,active:false});await flush();assert.equal(calls.at(-1),old)});
test('manual event priority; reset keeps then removes history; auto waits until audio gesture',async()=>{const {s,c,calls,setTime}=setup();c.SkyAudio.status=()=>({enabled:true,volume:.6,active:false,context:'suspended'});s.update(base);await flush();assert.equal(calls.length,0);c.SkyAudio.status=()=>({enabled:true,volume:.6,active:true,context:'running'});s.update(base);await flush();setTime(5000);s.notify('manual');s.update({...base,phase:'cruise',automatic:false});await flush();assert.equal(s.status().heard.length,2);s.reset(true);assert.equal(s.status().heard.length,2);s.reset();assert.equal(s.status().heard.length,0)});

const route={from:'CGK',to:'DPS',fromCity:'Jakarta',toCity:'Denpasar',progress:.42,remainingKm:570,offRoute:false,manual:false};
const cruise={...base,mission:'takeoff',phase:'cruise',airport:'CGK',route,latitude:0,lat:-6.8,lon:110.3,speedKind:'TAS',airline:'Garuda Indonesia',weather:model};
test('route radio identifies correct simulated role, endpoints and current coordinates in both sides',()=>{const {s}=setup();
 const pilot=s.pilotReport('cruise',cruise);assert.match(pilot.id,/CGK → DPS.*-6.80°.*110.30°.*570 km/);assert.match(pilot.en,/CGK to DPS.*6.80 south.*110.30 east/);
 const atc=s.reply('cruise',cruise,now);assert.match(atc.id,/EN ROUTE SIM.*42%.*570 km.*MODEL.*UTC.*205 kt/);assert.match(atc.en,/CGK to DPS.*42 percent/);assert.ok(atc.en.length<=420);
 const app=s.reply('approach',{...cruise,phase:'arrival',airport:'DPS',route:{...route,progress:1,remainingKm:2}},now);assert.match(app.id,/DPS APPROACH SIM.*Sisa 2 km/);
 const dep=s.reply('ready',{...cruise,phase:'departure',ground:true},now);assert.match(dep.id,/CGK GROUND SIM/);
 const man=s.reply('deviation',{...cruise,phase:undefined,mission:'free',route:{...route,manual:true,offRoute:true}},now);assert.match(man.id,/panduan manual.*Keluar jalur SIM/);
 assert.match(s.reply('progress',{...cruise,weather:{...model,distance:50}},now).id,/Cuaca aktual area belum tersedia/);
});
test('five minutes of cruise silence; milestones do not spam radio; progress uses current snapshot',async()=>{const {s,el,setTime,calls}=setup();el.get('cabin-enable').click();
 s.update({...cruise,route:{...route,progress:.19}});await flush();assert.equal(calls.length,2);
 for(let t=1000;t<300000;t+=1000){setTime(t);s.update({...cruise,route:{...route,progress:.19+t/500000,remainingKm:700-t/500}});await flush()}
 assert.equal(calls.length,2);
 setTime(300000);s.update({...cruise,route:{...route,progress:.79,remainingKm:220}});await flush();assert.equal(calls.length,4);assert.match(s.status().heard[0].line,/79%.*220 km/);
 setTime(301000);s.update({...cruise,route:{...route,offRoute:true}});await flush();assert.equal(calls.length,4);
 setTime(330000);s.update({...cruise,route:{...route,offRoute:true}});await flush();assert.match(s.status().heard[0].line,/Keluar jalur SIM/);
 setTime(331000);s.update(cruise);await flush();assert.equal(calls.length,6);
 setTime(360000);s.update(cruise);await flush();assert.match(s.status().heard[0].line,/Kembali ke jalur SIM/);
});
test('routine phase changes coalesce; incident priority and explicit manual PTT bypass silence',async()=>{const {s,el,setTime,calls}=setup();el.get('cabin-enable').click();
 s.update(cruise);await flush();setTime(1000);s.update({...cruise,phase:'arrival'});await flush();setTime(3000);s.update({...cruise,ground:true,stage:2});await flush();assert.equal(calls.length,2);
 setTime(30000);s.update({...cruise,ground:true,stage:2});await flush();assert.equal(calls.length,4);assert.match(s.status().heard[0].line,/pendaratan selesai/);
 setTime(31000);s.update({...cruise,incident:'CB'});await flush();setTime(33000);s.update({...cruise,incident:'CB'});await flush();assert.equal(calls.length,6);
 el.get('radio-ptt').click();s.update({...cruise,incident:'CB'});await flush();assert.equal(calls.length,8);
});
test('ATC language toggle generates separate male-styled pilot/controller voice roles',async()=>{const {s,c,el}=setup(),voices=[];el.get('cabin-enable').click();el.get('radio-lang').click();c.SkyAudio.speak=async(...args)=>{voices.push(args);return true};s.update({...cruise,pilotName:'Raka Pilot'});await flush();assert.equal(s.status().radioLang,'id');assert.deepEqual(voices.map(v=>v.slice(1)),[['id','pilot'],['id','atc']]);assert.match(voices[0][0],/Kapten Raka Pilot/);assert.match(voices[1][0],/Jelajah tercatat/);
});
test('obsolete pilot transmission cannot produce reply for newly entered phase',async()=>{const {s,c,el,setTime}=setup();el.get('cabin-enable').click();let resolve;c.SkyAudio.speak=()=>new Promise(r=>resolve=r);s.update(cruise);await flush();
 s.update({...cruise,phase:'arrival',airport:'DPS'});resolve(true);await flush();assert.equal(s.status().heard.length,1);assert.equal(s.status().pending,'approach');
 c.SkyAudio.speak=async()=>true;setTime(30000);s.update({...cruise,phase:'arrival',airport:'DPS'});await flush();assert.match(s.status().heard[0].line,/DPS APPROACH SIM/);
});
test('bilingual cabin announcements use actual route cities, selected airline and phase',()=>{const {s}=setup();for(const sample of [{...cruise,phase:'departure',ground:true},cruise,{...cruise,phase:'arrival',airport:'DPS'},{...cruise,phase:'arrival',ground:true,stage:2},{...cruise,groundPhase:'parked'},{...cruise,incident:'CB'}]){const a=s.cabinReport(sample);assert.ok(a.id.length>12&&a.en.length>12);assert.match(a.id,/^[A-Za-z0-9 .,:;'/!?%()-]+$/);assert.match(a.en,/^[A-Za-z0-9 .,:;'/!?%()-]+$/)}
 const a=s.cabinReport({...cruise,phase:'departure',ground:true});assert.match(a.id,/Garuda Indonesia.*Jakarta.*Denpasar/);assert.match(a.en,/Garuda Indonesia.*Jakarta.*Denpasar/);assert.match(s.cabinReport({...cruise,phase:'arrival'}).id,/mendekati Denpasar/);
});
test('cabin uses ID then EN voices without overlapping radio and can be disabled',async()=>{const {s,c,el,setTime}=setup(),voices=[];c.SkyAudio.speak=async(t,lang='en')=>{voices.push([t,lang]);return true};
 s.update(cruise);await flush();assert.equal(voices.length,2);
 setTime(12000);s.update(cruise);await flush();assert.deepEqual(voices.slice(2).map(v=>v[1]),['id','en']);assert.equal(s.status().heard[0].speaker,'CABIN · EN');assert.equal(s.status().heard[1].speaker,'KABIN · ID');
 el.get('cabin-enable').click();setTime(13000);s.update({...cruise,phase:'arrival'});await flush();setTime(31000);s.update({...cruise,phase:'arrival'});await flush();assert.equal(voices.length,6);
});

test('captain name is sanitized and personalized in both languages, including weather and traffic',()=>{const {s}=setup();
 for(const bad of ['', '   ', '<script>', '123', 'A'.repeat(33),'A\u0000B'])assert.equal(s.cleanPilot(bad),null);
 assert.equal(s.cleanPilot('  José  Ali  '),'Jose Ali');
 const named={...cruise,pilotName:'Raka Pilot'};
 for(const k of ['cruise','progress','weather','traffic','manual','deviation','approach']){
  for(const res of [s.pilotReport(k,named),s.reply(k,named,now)]){
   assert.match(res.id,/Kapten Raka Pilot/);assert.match(res.en,/Captain Raka Pilot/);assert.ok(res.en.length<=420);
  }
 }
 const a=s.cabinReport(named);assert.match(a.id,/Kapten Raka Pilot/);assert.match(a.en,/Captain Raka Pilot/);
});

test('advanced flight deck exposes bilingual cabin toggle with live state',()=>{const ui=fs.readFileSync(require('node:path').join(__dirname,'../panel-ui.js'),'utf8');assert.match(ui,/\['cabin-enable','KABIN ID \/ EN'\]/);assert.match(ui,/case'cabin-enable':return stat.cabin/);const {s}=setup();s.update({...cruise,pilotName:'Raka Pilot'});assert.equal(s.status().pilotName,'Raka Pilot')});
