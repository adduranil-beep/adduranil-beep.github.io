'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),test=require('node:test');
const text=fs.readFileSync(require('node:path').join(__dirname,'../flight.js'),'utf8');
const navigation=fs.readFileSync(require('node:path').join(__dirname,'../navigation.js'),'utf8');
const region=text.slice(text.indexOf('function manualDestination(p,s){'),text.indexOf('function updateTrail(t)'));
const geo=navigation.slice(navigation.indexOf(' function local(layout,lat,lon){'),navigation.indexOf(' function bounds(lat,lon,span){'));
function setup(){
 const layout={centerLat:-7.379,centerLon:112.787,heading:99},state={x:0,y:5500,z:0,h:1.2,p:.2,r:.1,v:115,vs:35,thr:.73,airTime:300,ground:false,done:false,stage:1,ap:false};
 const c={Math,Infinity,Number,SIM_CEILING:14000,AP_CEILING:13900,LOCAL_EXIT:11500,LOCAL_RETURN:8500,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),rad:n=>n*Math.PI/180,deg:n=>n*180/Math.PI,layout,state,airportDatum:0,airport:["SUB"],W:{heading:99},wrap:x=>((x+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI,mission:'free',routeSession:null,routePlan:null,freeSector:false,freeGeo:null,started:true,incident:{result:null},
  R:{setFlight(){}},WX:{locationChanged(){}},SkyAudio:{reset(){}},SkySystems:{reset(){}},$:()=>({}),sync(){},say(){},releasePilot(){},cruiseScenery(){},trueH:h=>h+99*Math.PI/180};
 vm.createContext(c);vm.runInContext('const lonWrap=x=>((x+180)%360+360)%360-180, RADIUS=6371008.8, metres=RADIUS*Math.PI/180;'+geo.replace('dist/R,','dist/RADIUS,')+'\nconst N={geo,local,step};'+region+'\nwindowGeo=N;',c);c.N=c.windowGeo;return c
}
test('screenshot altitude boundary: passes 5500m and remains airborne',()=>{const c=setup(),s=c.state;for(let i=0;i<600;i++)c.integrateAltitude(s,1/60);assert(s.y>5800);assert.equal(s.done,false);assert(s.vs>0)});
test('soft ceiling does not end session, and descent remains possible',()=>{const c=setup(),s=c.state;s.y=13990;s.vs=50;for(let i=0;i<3600;i++){s.vs=50;c.integrateAltitude(s,1/60);assert(s.y<=14000&&s.y>=13990)}assert(s.y>13999);assert(!s.done);s.vs=-25;c.integrateAltitude(s,1);assert(s.y<13980);assert(s.vs<0)});
test('training local boundary transitions without a teleport in geography',()=>{const c=setup(),s=c.state;c.mission='takeoff';s.x=12000;s.z=-7000;let before=c.N.geo(c.layout,s.x,s.z);let old={...s};c.updateFreeGeo(s,11999,-7000);assert(c.freeSector&&c.mission==='free');assert.equal(s.x,0);assert.equal(s.z,0);assert.equal(c.freeGeo.lat,before.lat);assert.equal(c.freeGeo.lon,before.lon);for(const k of ['y','h','p','r','v','vs','thr','airTime','done'])assert.equal(s[k],old[k],k)});
test('missed approach continues globally, without awarding false route completion',()=>{const c=setup(),s=c.state;c.mission='landing';c.routeSession={phase:'arrival'};s.x=15000;s.z=0;c.updateFreeGeo(s,14999,0);assert(c.freeSector&&c.mission==='free');assert.equal(c.routeSession,null);assert.equal(s.done,false);assert.equal(s.stage,0)});
test('global flight stays finite across date line and proceeds without accumulating render coordinates',()=>{const c=setup(),s=c.state;c.freeSector=true;c.freeGeo={lat:0,lon:179.99};for(let i=0;i<10000;i++){s.x=500;s.z=0;c.updateFreeGeo(s,0,0);assert(c.freeSector);assert(Number.isFinite(c.freeGeo.lat)&&Number.isFinite(c.freeGeo.lon));assert(c.freeGeo.lon>=-180&&c.freeGeo.lon<180);assert.equal(s.x,0);assert.equal(s.z,0);assert(!s.done)}});
test('returns to local scenery near origin using same position',()=>{const c=setup(),s=c.state;c.freeSector=true;c.freeGeo=c.N.geo(c.layout,3000,2500);let before={...c.freeGeo};c.updateFreeGeo(s,0,0);assert(!c.freeSector);assert(Math.abs(s.x-3000)<.01&&Math.abs(s.z-2500)<.01);assert.equal(c.freeGeo.lat,before.lat);assert.equal(c.freeGeo.lon,before.lon)});
test('success landing can continue, preserving score and exact ground position',()=>{const c=setup(),s=c.state;s.done=true;s.stage=2;s.ground=true;s.score=79;s.x=1;s.z=24;s.y=3.31;c.routeSession={phase:'complete'};c.routePlan={from:['CGK'],to:['DPS']};assert(c.continueSuccessfulLanding());assert.equal(c.routePlan,null);assert(!s.done);assert(c.mission==='free');assert.equal(c.routeSession,null);assert.equal(s.score,79);assert.equal(s.x,1);assert.equal(s.z,24);assert.equal(s.y,3.31);assert(!c.continueSuccessfulLanding())});
test('automatic route cruise is not detached by local boundary handler',()=>{const c=setup();c.routeSession={phase:'cruise'};c.state.x=14000;c.updateFreeGeo(c.state,13999,0);assert.equal(c.routeSession.phase,'cruise');assert(!c.freeSector)});
test('legacy hard-stop message removed, game ceiling no longer uses done flag',()=>assert(!text.includes('Batas area simulasi. Tekan ULANG')));

test('manual route changes to the actual destination runway without moving the aircraft or changing controls',()=>{
 const c=setup(),s=c.state,from=['CGK','Jakarta','','ID',-6.1256,106.6559],to=['BDO','Bandung','','ID',-6.9006,107.5763],dest={centerLat:-6.9006,centerLon:107.5763,heading:110};
 c.routePlan={from,to,km:125};c.routeDestinationLayout=()=>dest;c.freeSector=true;c.freeGeo={lat:-6.919,lon:107.586};c.airport=["CGK"];c.airportDatum=10;s.y=1900;s.apAlt=2200;s.apHeading=.6;s.gear=false;s.flaps=2;s.ap=true;
 c.trueH=h=>h+c.W.heading*Math.PI/180;const oldH=c.trueH(s.h),oldAP=c.trueH(s.apHeading),before={...s},p={...c.freeGeo};
 c.rebuildAirport=ap=>{c.airport=ap;c.layout=dest;c.W.heading=dest.heading;c.airportDatum=742;c.freeSector=false};
 c.R.route=(from,to)=>({from,to,km:125});c.R.guide=()=>({progress:.97});
 c.updateFreeGeo(s,0,0);
 assert.equal(c.airport[0],'BDO');assert.equal(c.routeSession.phase,'arrival');assert.equal(c.routeSession.manual,true);assert.equal(c.routeSession.progress,.97);assert.equal(c.routeSession.to[0],'BDO');
 assert(!c.freeSector);assert.equal(c.freeGeo,null);assert.equal(c.mission,'landing');const q=c.N.geo(c.layout,s.x,s.z);assert(Math.abs(q.lat-p.lat)<1e-8&&Math.abs(q.lon-p.lon)<1e-8);
 assert.equal(s.y+c.airportDatum,before.y);assert.equal(s.apAlt+c.airportDatum,before.apAlt);assert(Math.abs(c.trueH(s.h)-oldH)<1e-9);assert(Math.abs(c.trueH(s.apHeading)-oldAP)<1e-9);
 for(const k of ['v','vs','thr','gear','flaps','ap','p','r','airTime'])assert.equal(s[k],before[k],k);
});
test('manual destination does not activate far away, on ground, or in auto cruise',()=>{
 const c=setup(),s=c.state;c.routePlan={to:['BDO']};c.routeDestinationLayout=()=>({centerLat:-6.9,centerLon:107.57,heading:110});c.freeSector=true;
 assert.equal(c.manualDestination({lat:-6.1,lon:106.65},s),null);s.ground=true;assert.equal(c.manualDestination({lat:-6.9,lon:107.57},s),null);s.ground=false;c.routeSession={phase:'cruise'};assert.equal(c.manualDestination({lat:-6.9,lon:107.57},s),null);
});
test('local/global transitions preserve airport datum altitude and AP target',()=>{
 const c=setup(),s=c.state;c.airportDatum=742;s.apAlt=6000;const y=s.y;
 s.x=12000;c.updateFreeGeo(s,11999,0);assert(c.freeSector);assert.equal(s.y,y+742);assert.equal(s.apAlt,6742);
 c.freeGeo=c.N.geo(c.layout,3000,2500);c.updateFreeGeo(s,0,0);assert(!c.freeSector);assert.equal(s.y,y);assert.equal(s.apAlt,6000);
});
test('destination preview labels clearly distinguish preview runway and active scenery',()=>{
 const nav=fs.readFileSync(require.resolve('../navigation.js'),'utf8');
 assert.match(text,/targetPreview:preview/);assert.match(text,/airport:preview\?routePlan.to:airport/);assert.match(nav,/s.targetPreview\?'TUJUAN '/);assert.match(text,/TUJUAN '\+toKm.toFixed/);
});
test('HUD selection is blocked while text fields still permit editing',()=>{
 const html=fs.readFileSync(require.resolve('../index.html'),'utf8');assert.match(html,/body \*\{ -webkit-user-select:none;user-select:none/);assert.match(html,/input:not\(\[type="range"\]\),textarea,select/);
 assert.match(text,/document.addEventListener\('selectstart',e=>\{if\(!gameTextEditable\(e\)\)e.preventDefault/);
});
