const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const C=require('../landcover.js');
const ctx={window:{}};vm.runInNewContext(fs.readFileSync(__dirname+'/../landcover-data.js','utf8'),ctx);
const maps=ctx.window.SKY_LANDCOVER;
test('37 real source grids contain valid 32×32 categorical land cover and bounds',()=>{
 assert.equal(Object.keys(maps).length,37);
 for(const [code,raw] of Object.entries(maps)){const m=C.grid(raw);assert.ok(m,code);assert.equal(m.rgba().length,4096);assert.equal(m.at(89,0),0);assert.ok(new Set(raw[4]).size>=3,code)}
});
test('Indonesia airports differ by actual land cover and known feature classes',()=>{
 for(const code of ['CGK','DPS','SUB','BDO','BPN','UPG','AMQ','DJJ'])assert.ok(maps[code]);
 assert.match(maps.DPS[4],/8/);assert.match(maps.DPS[4],/a/);
 assert.match(maps.BDO[4],/4/);assert.doesNotMatch(maps.BDO[4],/8/);
 assert.notEqual(maps.CGK[4],maps.DPS[4]);assert.match(maps.DXB[4],/6/);
});
test('north-west orientation and boundary checks match class texture',()=>{
 const m=C.grid([0,10,1,11,'1'.repeat(32)+'4'.repeat(30*32)+'8'.repeat(32)]);
 assert.equal(m.at(.99,10.1),1);assert.equal(m.at(.01,10.9),8);assert.equal(m.at(.5,10.5),4);
 assert.equal(m.at(0,10.5),0);assert.equal(m.at(.5,11),0);
 assert.equal(m.rgba()[0],1);assert.equal(m.rgba()[4092],8);assert.equal(C.grid([0,0,1,1,'bad']),null)
});
test('mapped water, snow, bare soil suppress trees and retain distinct 3D classes',()=>{
 for(const c of [6,7,8,9,11])assert.equal(C.treeChance(c),0);
 assert.ok(C.treeChance(1)>C.treeChance(3));assert.ok(C.urban(5));assert.ok(C.field(4));assert.ok(C.isWater(8));
 assert.equal(C.rgb(46,72,92),8);assert.equal(C.rgb(57,109,50),1);assert.equal(C.rgb(150,145,142),5);assert.equal(C.rgb(125,75,43),0);
});
test('production terrain and structure routing preserve geographic projection and ground operation',()=>{
 const s=fs.readFileSync(__dirname+'/../flight.js','utf8');
 assert.match(s,/SkyCover.grid\(window.SKY_LANDCOVER/);assert.match(s,/N.geo\(layout,x,z\)/);
 assert.match(s,/if\(c&&c!==4&&c!==5\)continue/);assert.match(s,/uCoverBounds/);assert.match(s,/SkyCover.imageMap\(im\)/);
 assert.match(s,/airportRoot.userData.landscapeGroup\]/);assert.match(s,/!groundArrival\)rebuildAirport/);
});
