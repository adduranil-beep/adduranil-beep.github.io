'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const s=fs.readFileSync(__dirname+'/../flight.js','utf8'),ctx={clamp:(x,a,b)=>Math.min(b,Math.max(a,x)),rad:x=>x*Math.PI/180};
vm.runInNewContext(s.slice(s.indexOf('const nightRegions='),s.indexOf('function cityLighting('))+s.slice(s.indexOf('function cityNight('),s.indexOf('function updateCityMaps('))+';this.cityNight=cityNight;this.nightBounds=nightBounds;this.nightMapUrl=nightMapUrl;this.selectNightRegion=selectNightRegion;this.nightContains=nightContains;',ctx);
test('day extinguishes city lights; twilight continuously transitions',()=>{assert.equal(ctx.cityNight(1),0);assert.equal(ctx.cityNight(0),1);let prev=0;for(let i=100;i>=0;i--){const v=ctx.cityNight(i/100);assert.ok(v>=prev&&v<=1);prev=v}});
test('eight geographic regions match real airport locations without global false match',()=>{
 for(const [p,i] of [[{lat:-6.12557,lon:106.656},0],[{lat:-7.37983,lon:112.787},1],[{lat:-8.74841,lon:115.16712},2],[{lat:3.63785,lon:98.87057},3],[{lat:-5.07554,lon:119.5537},4],[{lat:-1.26834,lon:116.89452},5],[{lat:-6.90063,lon:107.576},6],[{lat:-6.97073,lon:110.37324},7],[{lat:0,lon:90},-1]])assert.equal(ctx.selectNightRegion(p),i);
});
test('bounded WMS URL uses correct layer, exact geographic bbox, historical date and no GPS',()=>{
 const b=ctx.nightBounds(-6.12557,106.656),url=new URL(ctx.nightMapUrl(b,false));assert.equal(url.hostname,'gibs.earthdata.nasa.gov');assert.equal(url.searchParams.get('LAYERS'),'VIIRS_Night_Lights');assert.equal(url.searchParams.get('TIME'),'2016-01-01');assert.equal(url.searchParams.get('WIDTH'),'384');assert.ok(ctx.nightContains(b,{lat:-6.12557,lon:106.656},.16));assert.equal(ctx.nightMapUrl(b,true),'/flight/night-live?lat=-6.1256&lon=106.6560');assert.equal(ctx.nightBounds(NaN,0),null);for(const lon of [-180,180]){const q=ctx.nightBounds(84,lon);assert.ok(q.west>=-180&&q.east<=180)}
});
test('satellite source limits illumination; no procedural road grids or urban-only fake light',()=>{
 assert.match(s,/uCityReady:\{value:0\}/);assert.match(s,/uRegionReady:\{value:0\}/);assert.match(s,/density=observed\*mix/);assert.match(s,/mappedStreet\(geo\).*smoothstep/);assert.doesNotMatch(s,/vec2 road=mat2/);assert.match(s,/float d=density\*\(1\.-waterMask\)/);assert.match(s,/cityEmission\(geo,density,blocked,airfield,uWet\)/);assert.match(s,/cityEmission\(aGeo,nightDensity\(aGeo\),blueSea,0\.,0\.\)/);assert.match(s,/cityRequestAt<45000/);assert.match(s,/cityUniforms\.uCityNight\.value=cityNight\(daylight\)/);
});
test('regional, global and road atlases packaged with explicit metadata',()=>{
 for(const name of ['night-lights.webp','night-regions.webp']){const b=fs.readFileSync(__dirname+'/../'+name);assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');assert.ok(b.length<40000)}
 const m=JSON.parse(fs.readFileSync(__dirname+'/../tools/night-region-sources.json'));assert.equal(m.regions.length,8);assert.deepEqual(m.roadWayCounts,[9187,2800,0,0,547,0,0,0]);assert.match(s,/streetLamps\.length<1200/);
});
