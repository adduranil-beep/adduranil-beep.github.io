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

test('cloud tracks use the weather cell motion vector in earth coordinates',()=>{
 const origin={lat:-6.1,lon:106.7},air={x:100,z:200},cell={x:1100,z:200,vx:10,vz:0,w:2000,depth:1000,base:1200,top:2500};
 const c=nav.cloudTrack(origin,air,cell,0);
 assert.ok(c.lon>origin.lon);assert.ok(Math.abs(c.lat-origin.lat)<1e-8);
 assert.ok(Math.abs(nav.local({centerLat:c.lat,centerLon:c.lon},c.future.lat,c.future.lon).x-3000)<.01);
 assert.ok(Math.abs(c.kt-19.438)<.01);
 const n=nav.cloudTrack(origin,air,{...cell,vx:-10},0);assert.ok(n.future.lon<n.lon);
 const t=nav.cloudTrack(origin,air,cell,90);assert.ok(t.lat<origin.lat&&t.future.lat<t.lat);
});
test('periodic cells are aircraft-relative and move consistently after geographic recenter',()=>{
 const o={lat:0,lon:179.999},a={x:12500,z:0},c={x:-12500,z:0,vx:0,vz:0,w:1000,depth:1000,base:10,top:600};
 const before=nav.cloudTrack(o,a,c,0);
 assert.ok(before.lon< -179.9);
 const after=nav.cloudTrack(o,{x:0,z:0},{...c,x:1000},0);
 assert.equal(before.lon,after.lon);assert.equal(before.lat,after.lat);
 assert.equal(nav.cloudTrack(o,a,{...c,vx:NaN},0),null);
});
test('NAV cloud drawing renders cells, CB and the five-minute arrows without overwriting route geometry',()=>{
 const drawn=[],g={save(){},restore(){},beginPath(){},ellipse(...x){drawn.push(['ellipse',this.fillStyle,...x])},fill(){},stroke(){},setLineDash(x){drawn.push(['dash',...x])},moveTo(){},lineTo(){}};
 const o={lat:0,lon:0},a={x:0,z:0},c={x:1000,z:0,vx:10,vz:0,w:2000,depth:1000,base:1000,top:2200};
 const clouds=[nav.cloudTrack(o,a,c,0),nav.cloudTrack(o,a,{...c,x:-1000,base:4000,top:6000},0),nav.cloudTrack(o,a,{...c,z:1000,cb:true},0)];
 nav.drawClouds(g,{clouds},l=>200+l*5000,l=>150-l*5000,5000,400,300);
 assert.equal(drawn.filter(x=>x[0]==='ellipse').length,3);
 assert.equal(new Set(drawn.filter(x=>x[0]==='ellipse').map(x=>x[1])).size,3);
 assert.equal(drawn.filter(x=>x[0]==='dash'&&x[1]===4).length,3);
});
test('NAV derives its local overlay from the active sky volumes, not new synthetic cells',()=>{
 const src=fs.readFileSync(require.resolve('../flight.js'),'utf8');
 const code=src.slice(src.indexOf('function navCloudState('),src.indexOf('function navState('));
 const sprite={position:{y:1500},scale:{x:2000,y:1000},userData:{skyArt:{active:true,x:1000,z:0,vx:5,vz:0,volume:{scale:{z:500}},target:{}}}};
 const ctx={N:nav,state:{x:0,z:0},W:{heading:0},clouds:[sprite,{userData:{skyArt:{active:false}}}],skyArt:{datum:100,travelX:0,travelZ:0},WX:{status:'live',mode:'live'},wxData:{source:'model',modelTime:Date.UTC(2026,11,29,3)}};
 vm.runInNewContext(code+'\nresult=navCloudState({lat:0,lon:0})',ctx);
 assert.equal(ctx.result.clouds.length,1);assert.equal(ctx.result.clouds[0].base,1100);assert.match(ctx.result.cloudWeather,/MODEL 03:00 UTC/);
 ctx.WX.status='cached';vm.runInNewContext('result=navCloudState({lat:0,lon:0})',ctx);assert.match(ctx.result.cloudWeather,/TERAKHIR/);
 ctx.WX.mode='storm';vm.runInNewContext('result=navCloudState({lat:0,lon:0})',ctx);assert.equal(ctx.result.cloudWeather,'SIM MANUAL');
});
