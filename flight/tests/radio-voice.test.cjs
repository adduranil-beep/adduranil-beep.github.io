'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),test=require('node:test'),V=require('../radio-voice.js');
const index=name=>{const b=fs.readFileSync(path.join(__dirname,'../radio',name+'.bin')),n=b.readUInt32LE(0),i=JSON.parse(b.subarray(4,4+n));for(const [o,l] of Object.values(i))assert.ok(l>200&&4+n+o+l<=b.length);assert.ok(b.length<1500000);return i};
const packs=Object.fromEntries(['pilot','tower','control','cabin','pilot-id','atc-id','cabin-id'].map(k=>[k,index(k)]));
const keys=['ready','climb','cruise','approach','landed','taxi','parked','free','incident','progress','deviation','weather','traffic'];
test('every possible exchange refers only to bundled clips and has a caption',()=>{
 const wx=[null,{wind:0,vis:300,code:0},{wind:99,windDir:3,vis:9400,code:63},{wind:7,windVariable:true,vis:20000,code:96},{wind:12,windDir:359,code:45}];
 for(const station of ['CGK TOWER','DPS APPROACH','ZZZ GROUND','EN ROUTE','AREA TOWER'])for(const key of keys)for(const weather of wx)for(const altitude of [null,0,900,9700,9800,46000,NaN])for(const heading of [0,4,71,359.9,NaN])for(const traffic of [null,{available:true,count:0},{available:true,count:3,nearest:.2},{available:true,count:3,nearest:88}]){
  const e=V.exchange(key,{station,weather,altitude,heading,runway:'07L/25R',traffic,offRoute:heading===4});
  for(const id of [...e.pilot,...(e.readback||[])])assert.ok(packs.pilot[id],'pilot '+id);
  for(const id of e.atc)assert.ok(packs[e.desk][id],e.desk+' '+id);
  for(const id of [...e.pilot,...(e.readback||[])])assert.ok(packs['pilot-id'][id],'pilot-id '+id);for(const id of e.atc)assert.ok(packs['atc-id'][id],'atc-id '+id);
  assert.equal(V.text(e.atc,'id').split(' ').includes('undefined'),false);assert.ok(V.text(e.atc,'id').startsWith('Skyways 21'));
  assert.ok(e.pilot.length<=16&&e.atc.length<=16&&V.text(e.atc).length>8);
 }
 for(const [code] of [...Object.entries(V.PLACE),['XXX'],[null]])for(const p of ['ready','cruise','approach','landed','parked','incident'])for(const id of V.cabin(p,code))assert.ok(packs.cabin[id]&&packs['cabin-id'][id],id);
});
test('runway end follows heading and unknown data is omitted, never invented',()=>{
 assert.deepEqual(V.runway('07L/25R',68),['rwy07','L']);assert.deepEqual(V.runway('07L/25R',250),['rwy25','R']);assert.deepEqual(V.runway('07L/25R',160),[]);
 assert.deepEqual(V.wind(null),[]);assert.deepEqual(V.wind({wind:8,windDir:358}),['w360','kt8']);
 assert.deepEqual(V.exchange('weather',{station:'CGK TOWER',weather:null}).atc,['call','nowx']);
 assert.deepEqual(V.level(35200),['fl350']);assert.deepEqual(V.level(3400),['ft3500']);
});
test('take-off clearance is always given by Tower',()=>{const e=V.exchange('ready',{station:'CGK GROUND',heading:70,runway:'07R/25L'});assert.deepEqual(e.pilot.slice(0,2),['n_jakarta','tower']);assert.deepEqual(e.atc,['call','rwy07','R','takeoff'])});
test('Indonesian caption matches the Indonesian phrase',()=>{const e=V.exchange('ready',{station:'CGK TOWER',heading:70,runway:'07L/25R',weather:{wind:8,windDir:63}});assert.equal(V.text(e.atc,'id'),'Skyways 21, angin 060° 8 kt. landasan 07 kiri, diizinkan lepas landas.')});
