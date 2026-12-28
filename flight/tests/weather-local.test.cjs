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
