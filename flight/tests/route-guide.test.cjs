const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const window={SKY_AIRPORTS:[]},c={window,Image:class{}};vm.runInNewContext(fs.readFileSync(require.resolve('../routes.js'),'utf8'),c);const R=window.SkyRoutes;
const a=(id,lat,lon)=>[id,id,'','',lat,lon];
test('dashed route follows the game path, with actual deviation outside the airport area',()=>{
 const r=R.route(a('CGK',-6.125,106.655),a('DPS',-8.748,115.167));
 const p=R.point(r.from,r.to,.5),good=R.guide(r,p);
 assert.ok(good.km<.001);assert.ok(!good.offRoute);assert.equal(good.label,'DALAM JALUR');
 const bad=R.guide(r,{lat:p.lat+.12,lon:p.lon});assert.ok(bad.km>5&&bad.offRoute);assert.equal(bad.label,'KELUAR JALUR');
 const end=R.guide(r,{lat:-6.05,lon:106.655});assert.ok(end.nearAirport&&!end.offRoute);
});
test('finite route clamps to endpoints instead of extending beyond the journey',()=>{
 const r=R.route(a('A',0,0),a('B',0,10));
 for(const [lon,t] of [[-2,0],[12,1]]){const g=R.guide(r,{lat:0,lon});assert.equal(g.progress,t);assert.ok(g.km>200&&g.offRoute)}
});
test('route guidance works across the date line and rejects invalid position',()=>{
 const r=R.route(a('A',0,179),a('B',0,-179));const q=R.guide(r,{lat:0,lon:180});assert.ok(q.km<.001&&!q.offRoute);assert.ok(Math.abs(q.progress-.5)<.001);
 assert.equal(R.guide(r,{lat:NaN,lon:0}),null);assert.equal(R.guide(null,{lat:0,lon:0}),null);
});
