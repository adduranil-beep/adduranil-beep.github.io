const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../weather.js'),'utf8');
function setup(){
 let now=Date.UTC(2026,11,28,5,50),pos={lat:-6.1,lon:106.6,key:'area',label:'Area SIM'},calls=[],applied=[],elements=new Map(),response=null;
 const el=id=>{if(!elements.has(id))elements.set(id,{textContent:'',hidden:false,addEventListener(){},setAttribute(){},classList:{toggle(){}}});return elements.get(id)};
 const document={getElementById:el,querySelectorAll:()=>[],addEventListener(){},hidden:false};
 class Clock extends Date{static now(){return now}}
 const ctx={window:{},location:{hostname:'appassets.androidplatform.net'},document,Date:Clock,Intl,URL,AbortController,setTimeout,clearTimeout,setInterval:()=>0,fetch:(url,opts)=>{calls.push(url);return response?response(url,opts):Promise.resolve({ok:true,status:200,json:async()=>({current:{time:Math.floor(now/1000),weather_code:pos.lon>107?63:0,cloud_cover:pos.lon>107?100:8,visibility:pos.lon>107?3000:25000,wind_speed_10m:pos.lon>107?19:2,wind_direction_10m:90,precipitation:pos.lon>107?1:0},timezone:'UTC'})})}};
 vm.runInNewContext(source,ctx);const W=ctx.window.SkyWeather;W.init({location:()=>pos,apply:(d,l,s)=>applied.push({d,l,s}),started:()=>true,open(){},close(){}});
 return {W,el,calls,applied,move:(p,ms)=>{pos=p;now+=ms},request:()=>W.request(pos),setResponse:v=>response=v};
}
test('location uses current game coordinates and only nearby low/local airport METAR',()=>{
 const {W}=setup(),ap=['CGK','Jakarta','','',-6.12,106.65,'WIII'];
 const x=W.locationFor({lat:-6.12,lon:106.66},ap,true,'Area');assert.equal(x.icao,'WIII');assert.equal(x.lon,106.66);
 const y=W.locationFor({lat:-6.2,lon:108},ap,true,'Area');assert.equal(y.icao,'');assert.equal(y.lon,108);
 assert.equal(W.locationFor({lat:-6.12,lon:106.66},ap,false,'Cruise').icao,'');
 assert.ok(W.distance({lat:0,lon:179.95},{lat:0,lon:-179.95})<12);
});
test('request rate is bounded, stationary refresh and spatial change are independent',()=>{
 const {W}=setup(),a={lat:0,lon:0,key:'area'},b={lat:0,lon:1,key:'area'};
 assert.ok(!W.shouldRequest(b,a,11000));assert.ok(W.shouldRequest(b,a,12000));assert.ok(!W.shouldRequest(a,a,299999));assert.ok(W.shouldRequest(a,a,300000));
});
test('live samples change with the aircraft area, and manual overrides persist',async()=>{
 const x=setup();await x.request();assert.equal(x.W.current.kind,'none');assert.match(x.calls[0],/lat=-6.10&lon=106.60/);
 x.move({lat:-6.1,lon:107.5,key:'area',label:'Area SIM'},13000);await x.request();assert.equal(x.W.current.kind,'rain');assert.match(x.calls[1],/lon=107.50/);assert.match(x.el('weather-position').textContent,/107.50/);assert.match(x.el('weather-source').textContent,/Sampel/);
 x.W.manual('clear');x.move({lat:-6.1,lon:108,key:'area'},15000);await x.request();assert.equal(x.calls.length,2);assert.equal(x.W.current.kind,'none');
});
test('failed new remote area does not falsely label old weather live',async()=>{
 const x=setup();await x.request();x.move({lat:-6.1,lon:109,key:'area'},13000);x.setResponse(async()=>({ok:false,status:503}));await x.request();assert.equal(x.W.status,'offline');assert.equal(x.W.current,null);assert.match(x.el('weather-source').textContent,/Bukan data aktual/);
});
test('weather blending follows shortest wind direction and transitions cover and visibility',()=>{
 const {W}=setup(),a={kind:'none',code:0,cloud:0,vis:20000,windDir:350,wind:2},b={kind:'rain',code:63,cloud:100,vis:4000,windDir:10,wind:10};
 const q=W.blend(a,b,.5);assert.equal(q.cloud,50);assert.equal(q.vis,12000);assert.equal(q.windDir,0);assert.equal(q.wind,6);assert.equal(W.blend(a,b,1),b);
});
test('late response from previous area cannot overwrite the new weather',async()=>{
 const x=setup();let release;const old=x.W.request({lat:-6.13,lon:106.65,key:'airport:WIII',icao:'WIII',label:'CGK'});await old; // initial request only applies if area key still matches
 x.move({lat:-6.1,lon:106.6,key:'area'},13000);
 x.setResponse((url,opts)=>new Promise(resolve=>{release=()=>resolve({ok:true,status:200,json:async()=>({current:{time:Date.UTC(2026,11,28,5,50)/1000,weather_code:0}})})}));
 const delayed=x.request();x.move({lat:-8.75,lon:115.17,key:'airport:WADD',label:'DPS'},13000);
 x.setResponse(async()=>({ok:true,status:200,json:async()=>({current:{time:Date.UTC(2026,11,28,5,50)/1000,weather_code:63,cloud_cover:95,visibility:3000}})}));
 await x.request();release();await delayed;assert.equal(x.W.current.kind,'rain');assert.equal(x.W.sample.lon,115.17);
});
test('rate limit blocks repeated requests until backoff expires',async()=>{
 const x=setup();x.setResponse(async()=>({ok:false,status:429,headers:{get:()=> '60'}}));await x.request();x.move({lat:-6.1,lon:108,key:'area'},13000);await x.request();assert.equal(x.calls.length,1);x.move({lat:-6.1,lon:109,key:'area'},61000);await x.request();assert.equal(x.calls.length,2);
});

function column(W,cover,{ground=0,freezing=4500,cape=1500,at=Date.UTC(2026,11,28,6)}={}){
 const levels=[1000,975,925,850,700,600,500,400,300,250,200,150,100],heights=[100,350,800,1500,3000,4200,5600,7400,9500,11000,12500,14500,16800];
 const hourly={time:[at/1000],cape:[cape],freezing_level_height:[freezing]};
 levels.forEach((p,i)=>{hourly['geopotential_height_'+p+'hPa']=[heights[i]];hourly['cloud_cover_'+p+'hPa']=[cover[i]??0]});
 return W.verticalData({elevation:ground,hourly},at)
}
test('pressure-level model produces separated MSL layers, interpolated boundaries and no false continuous cloud',()=>{
 const {W}=setup(),v=column(W,[0,0,40,80,0,0,0,60,70,0,0,0,0]);
 assert.equal(v.layers.length,2);assert.ok(v.layers[0].base>350&&v.layers[0].base<800);
 assert.ok(v.layers[0].top>1500&&v.layers[0].top<3000);
 assert.ok(v.layers[1].base>5600&&v.layers[1].top<11000);
});
test('METAR CB base is converted from AGL and not described as measured top or diameter',()=>{
 const {W}=setup(),m={rawOb:'WIII 280600Z 09005KT 3000 TSRA BKN012CB',clouds:[{cover:'BKN',base:1200}]},obs=W.observedLayers(m);
 assert.equal(obs[0].cb,true);assert.ok(Math.abs(obs[0].agl-365.76)<.001);
 const p=W.resolveProfile({kind:'storm',cloud:90,observed:obs},1000);
 assert.ok(Math.abs(p.cb.base-1365.76)<.001);assert.ok(p.cb.top>p.cb.base);
 assert.equal(p.cb.source,'EST');assert.ok(p.cb.diameter>=2500&&p.cb.diameter<=15000);
 assert.match(W.profileText({kind:'storm',cloud:90,observed:obs},1000),/EST/);
});
test('model CB vertical estimate and liquid-rain visual cutoff use different boundaries',()=>{
 const {W}=setup(),v=column(W,[0,60,85,90,90,85,80,75,70,0,0,0,0],{freezing:4400,cape:2400});
 const p=W.resolveProfile({kind:'storm',cloud:100,vertical:v});
 assert.ok(p.cb.top>9000);assert.equal(p.rainTop,4600);assert.ok(W.rainAt(p,1000)>.9);assert.equal(W.rainAt(p,4700),0);assert.equal(W.rainAt(p,13000),0);
});
test('convective clouds do not imply liquid rain when observation reports none',()=>{
 const {W}=setup(),p=W.resolveProfile({kind:'none',cloud:60,observed:[{agl:900,cover:78,cb:true}]},100);
 assert.ok(p.cb);assert.equal(p.rainTop,null);assert.equal(W.rainAt(p,200),0);
});
test('missing and stale profile remains explicitly illustrative, not current vertical observations',()=>{
 const {W}=setup(),p=W.resolveProfile({kind:'rain',cloud:100});
 assert.equal(W.verticalData({},Date.now()),null);assert.equal(W.verticalData({hourly:{time:[1]}},Date.now()),null);
 assert.equal(p.source,'EST');assert.match(W.profileText({kind:'rain',cloud:100}),/profil ilustratif/);
 assert.ok(p.rainTop>0&&W.rainAt(p,p.rainTop+500)===0);
});
test('Java bounded API query includes exact same fixed pressure parameters as web',()=>{
 const {W}=setup(),java=fs.readFileSync(require('node:path').join(__dirname,'../../android-app/src/id/sofiaali/games/MainActivity.java'),'utf8');
 assert.equal(java.match(/WEATHER_HOURLY="([^"]+)"/)[1],W.HOURLY);
 assert.match(java,/current=%s&hourly=%s&wind_speed_unit=kn/);
 assert.ok(W.HOURLY.includes('cloud_cover_100hPa')&&W.HOURLY.includes('geopotential_height_100hPa'));
});
test('reported METAR station elevation takes priority over illustrative terrain datum',()=>{
 const {W}=setup(),p=W.resolveProfile({kind:'none',cloud:60,stationElevation:800,observed:[{agl:500,cover:78,cb:false}]},100);
 assert.equal(p.layers[0].base,1300);
});
test('pressure winds interpolate vectors through north without 180-degree direction error',()=>{
 const {W}=setup(),a={source:'model',wind:10,windDir:350,vertical:{ground:0,winds:[{z:1000,east:1.73648,north:-9.84808},{z:2000,east:-1.73648,north:-9.84808}]}};
 const mid=W.windAt(a,1500);assert.ok(mid.from<1||mid.from>359);assert.ok(mid.speed>9.8&&mid.speed<10);assert.equal(mid.source,'MODEL INTERP');
 const x=W.localWind(W.windAt(a,1500),0);assert.ok(Math.abs(x.x)<.001&&x.z>5);const rotated=W.localWind(W.windAt(a,1500),90);assert.ok(rotated.x>5&&Math.abs(rotated.z)<.001);
});
test('higher layers use the pressure-level wind, not the airport surface wind',()=>{
 const {W}=setup(),d={source:'METAR',wind:4,windDir:270,vertical:{ground:250,winds:[{z:1000,east:8,north:0},{z:6500,east:-30,north:0}]}};
 assert.equal(W.windAt(d,255).source,'METAR');assert.equal(Math.round(W.windAt(d,6500).speed),30);assert.equal(Math.round(W.windAt(d,6500).from),90);
 assert.equal(W.windAt(d,18000).source,'MODEL TERDEKAT');assert.equal(W.windAt({source:'manual',wind:4,windDir:90},5000).source,'SIM');
});
test('cloud diameter is estimated from thickness, coverage and bounded variation',()=>{
 const {W}=setup(),thin={base:1000,top:1200,cover:20},deep={base:1000,top:2500,cover:85};
 assert.ok(W.cloudWidth(thin)<W.cloudWidth(deep));assert.ok(W.cloudWidth(deep,.8)<W.cloudWidth(deep,1.2));assert.ok(W.cloudWidth({base:0,top:20000,cover:100})<=10500);
});
test('hourly pressure data interpolate cloud and wind components at current weather time',()=>{
 const {W}=setup(),at=Date.UTC(2026,11,28,6,30),hourly={time:[at/1000-1800,at/1000+1800],cape:[100,200],freezing_level_height:[4000,4500]};
 for(const [i,p] of [1000,975,925,850,700,600,500,400,300,250,200,150,100].entries()){
  hourly['geopotential_height_'+p+'hPa']=[100+i*900,200+i*900];hourly['cloud_cover_'+p+'hPa']=[i===2?30:0,i===2?60:0];hourly['wind_speed_'+p+'hPa']=[10,10];hourly['wind_direction_'+p+'hPa']=[350,10]
 }
 const v=W.verticalData({hourly,elevation:0},at);assert.equal(v.time,at);assert.equal(v.winds.length,13);assert.equal(v.layers[0].cover,45);assert.equal(v.freezing,4250);assert.ok(Math.abs(v.winds[0].east)<.001);
});
