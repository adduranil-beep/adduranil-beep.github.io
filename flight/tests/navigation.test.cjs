const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const c={window:{},location:{hostname:'appassets.androidplatform.net'},Image:class{}};
vm.runInNewContext(fs.readFileSync(require.resolve('../navigation.js'),'utf8'),c);
const nav=c.window.SkyNav;
test('NAV zoom changes geographic range independently and clamps both ends',()=>{
 assert.ok(Math.abs(nav.zoomRange(.06,1.5)-.04)<1e-10);
 assert.equal(nav.zoomRange(.06,.5),.12);
 assert.equal(nav.zoomRange(.06,100),.015);
 assert.equal(nav.zoomRange(.06,.00001),6);
 for(const v of [0,-1,NaN,Infinity])assert.equal(nav.zoomRange(.06,v),.06);
 assert.equal(nav.scaleLabel(.015),'1.7 km');
 assert.equal(nav.scaleLabel(6),'667 km');
});
test('wide NAV maps request supported imagery spans with bounded extent',()=>{
 assert.equal(nav.wantedSpan(.06,600,300),.24);
 assert.equal(nav.wantedSpan(.06,300,600),.12);
 assert.equal(nav.wantedSpan(6,1000,200),6);
 for(const view of [[320,800],[844,390],[640,360]])for(const range of [.015,.06,.24,1.2,6])
  assert.ok([.035,.06,.12,.24,.48,1.2,3,6].includes(nav.wantedSpan(range,...view)));
});

test('dash rendering clips extremely long segments to the viewport',()=>{
 const q=nav.clipSegment(-10000000,100,10000000,100,400,300);
 assert.ok(q&&Math.abs(q[0]+8)<.001&&Math.abs(q[2]-408)<.001);
 assert.equal(nav.clipSegment(0,-1000,100,-900,400,300),null);
});

test('earth scenery maps actual kilometres in every camera and varies longitude with latitude',()=>{
 for(const lat of [0,-6,60,84])for(const photo of [false,true]){
  const e=nav.sceneExtent(lat,photo);
  assert.equal(e.width,photo?32000:76000);
  assert.ok(Math.abs(e.latSpan*111195.08-e.width)<1);
  assert.ok(Math.abs(e.lonSpan*Math.max(.12,Math.cos(lat*Math.PI/180))*111195.08-e.width)<1);
 }
 assert.equal(nav.scenerySpan(0),.035);
 assert.ok(nav.scenerySpan(13000)>nav.scenerySpan(300));
 assert.equal(nav.scenerySpan(5000,.12),.12);
});

test('moving satellite imagery also requests detail and regional rasters in cockpit',()=>{
 const source=fs.readFileSync(require.resolve('../flight.js'),'utf8');
 const fn=source.slice(source.indexOf('function updateCruiseImages('),source.indexOf('function initGeo('));
 let requests=[];
 const uniforms={uMovingGeo:{value:{set(){}}},uMovingNearReady:{value:0},uMovingWideReady:{value:0}};
 const env={cruiseAerial:{uniforms,near:null,wide:null,nearAt:0,wideAt:0,seq:0},performance:{now:()=>50000},state:{y:4000},photoMode:()=>false,N:{scenerySpan:nav.scenerySpan,covers:()=>false,imageAt:(lat,lon,span)=>{requests.push({lat,lon,span});return Promise.resolve(null)}},$:()=>({hidden:true})};
 vm.runInNewContext(fn+'\nupdateCruiseImages(-6.2,106.7,.683,.688)',env);
 assert.equal(requests.length,2);
 assert.equal(requests[1].span,1.2);
 assert.ok(requests[0].span<requests[1].span);
});
