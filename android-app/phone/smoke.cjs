const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const proRain=process.env.SKYWAYS_PROFILE==='pro-rain';
  if(!proRain)await checkNav(browser);
  const root='http://127.0.0.1:8777/',errors=[],blocked=[];
  const p=await browser.newPage({isMobile:true,hasTouch:true,deviceScaleFactor:1,viewport:{width:844,height:390}});
  await p.route('**/*',r=>{
   const url=r.request().url();
   if(url.startsWith(root)&&!/(?:-live|airport-layout)$/.test(new URL(url).pathname))return r.continue();
   blocked.push(url.split('?')[0]);return r.abort();
  });
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  p.on('console',m=>{if(/THREE.WebGLProgram.*error|shader error|VALIDATE_STATUS/i.test(m.text()))errors.push(m.text().slice(0,450))});
  await p.goto(root+'flight/?data=live',{timeout:90000});
  await p.waitForFunction(()=>document.querySelector('#airline-select').options.length>1||!document.querySelector('#err').hidden,undefined,{timeout:90000});
  assert.ok(await p.locator('#err').isHidden(),await p.locator('#err').textContent());
  assert.match(await p.locator('#phone-services').textContent(),/Tanpa internet/);
  assert.equal(await p.evaluate(()=>SkyRadar.status().mode),'sim');
  assert.equal(await p.evaluate(()=>SkyWeather.mode),'scattered');
  assert.match(await p.locator('#brand').textContent(),/HP LOKAL/);
  assert.ok(await p.locator('#radar-live').isHidden());
  assert.ok(await p.locator('#weather-live').isHidden());
  await p.evaluate(()=>{SkyWeather.live();document.getElementById('radar-live').click()});
  assert.equal(await p.evaluate(()=>SkyWeather.mode),'scattered');
  assert.equal(await p.evaluate(()=>SkyRadar.status().mode),'sim');
  if(!proRain)await p.screenshot({path:process.env.RUNNER_TEMP+'/hp-menu.png',timeout:165000});
  const budget=await p.evaluate(()=>{
   const canvas=document.querySelector('#scene');
   return {pixels:canvas.width*canvas.height,ratio:SkyPhoneFrames.ratio('pro',3,844,390,4096)};
  });
  assert.ok(budget.pixels>0&&budget.pixels<=940001);
  assert.ok(budget.ratio>1&&budget.ratio<2);
  console.log('Initial phone drawing budget',budget);
  await p.locator('#pilot-name').fill('Test');
  await p.locator('[data-mission="free"]').evaluate(el=>el.click());
  await p.waitForFunction(()=>document.querySelector('#overlay').hidden&&Number(document.querySelector('#metric-alt').textContent.replace(/\D/g,''))>300,undefined,{timeout:45000});
  await p.locator('#view').evaluate(el=>el.click());
  if(!proRain){
   await p.waitForTimeout(1500);
   await p.screenshot({path:process.env.RUNNER_TEMP+'/hp-flight.png',timeout:165000});
  }
  const view=()=>p.locator('#view').evaluate(el=>el.click());
  await view();await view();
  await p.waitForFunction(()=>document.querySelector('#weatherfx').dataset.nadir==='atlas',undefined,{timeout:45000});
  const stats=await p.evaluate(()=>SkyPhoneFrames.stats());
  assert.ok(stats.atlasSkips>0);
  console.log('Phone render counters',stats);
  if(!proRain)await p.screenshot({path:process.env.RUNNER_TEMP+'/hp-photo.png',timeout:165000});
  await p.locator('#camera-photo').evaluate(el=>el.click());
  await p.waitForFunction(()=>!document.querySelector('#weatherfx').dataset.nadir);
  // The PRO run must exercise the default preset, including after leaving CITRA.
  if(!proRain)await p.locator('#graphics-quality').evaluate(el=>{
   el.value='auto';el.dispatchEvent(new Event('change',{bubbles:true}));
  });
  const quality=proRain?'pro':'auto';
  assert.equal(await p.locator('#graphics-quality').inputValue(),quality);
  await view();
  console.log('Offline atlas to 3D OK. Testing rain',quality);
  await p.evaluate(()=>SkyWeather.manual('rain'));
  // A fixed delay can expire before SwiftShader has painted the new view.
  const painted=async(camera,weather)=>{
   await p.waitForFunction(([c,w])=>document.body.dataset.camera===c&&SkyWeather.mode===w,[camera,weather],{timeout:60000});
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
   assert.ok(await p.locator('#err').isHidden(),await p.locator('#err').textContent());
  };
  await painted('0','rain');
  // Read two distinct, nonempty weather layers. A changed label alone
  // cannot demonstrate that rain was drawn or that frames still advance.
  const rainFrame=()=>p.evaluate(()=>{
   const fx=document.querySelector('#weatherfx');
   const pixels=fx.getContext('2d').getImageData(0,0,fx.width,fx.height).data;
   let ink=0,stamp=0;
   for(let i=3;i<pixels.length;i+=4)if(pixels[i]){
    ink++;stamp=(Math.imul(stamp,31)+i+pixels[i])>>>0;
   }
   return {ink,stamp,kind:SkyWeather.current.kind,pro:SkyProUltra.highResolution()};
  });
  const before=await rainFrame();
  console.log('First weather frame',before);
  await painted('0','rain');
  const after=await rainFrame();
  console.log('Second weather frame',after);
  for(const sample of [before,after]){
   assert.equal(sample.kind,'rain');
   assert.equal(sample.pro,proRain);
   assert.ok(sample.ink>100);
  }
  assert.notEqual(before.stamp,after.stamp);
  assert.ok(await p.locator('#cockpit').isVisible());
  await p.screenshot({path:process.env.RUNNER_TEMP+'/hp-cockpit-'+quality+'.png',timeout:165000});
  if(!proRain){
   await view();await p.evaluate(()=>SkyWeather.manual('evening'));
   await painted('1','evening');
   await p.screenshot({path:process.env.RUNNER_TEMP+'/hp-sunset.png',timeout:165000});
  }
  assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
  console.log('PASS local flight, simulated weather and radar, no external requests');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});

// Exercise the packaged NAV on its own, with synthetic ADS-B responses.
// All traffic and asset URLs are intercepted. No provider calls from CI.
async function checkNav(b){
 const fs=require('fs');
 for(const online of [true,false]){
 const p=await b.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
 const errors=[],req=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 const base='flight/';
 const source=fs.readFileSync(base+'index.html','utf8');
 const html=source.slice(0,source.indexOf('<body'))+'<body>'+source.match(/<aside id="nav-panel"[\s\S]+?<\/aside>/)[0]+'<button id="nav-launch"></button><script>window.skyHybrid='+online+'; document.body.classList.toggle("nav-online",window.skyHybrid);</script><script src="navigation.js"></script><script src="radar.js"></script></body></html>';
 await p.route('**/*',r=>{
  const path=new URL(r.request().url()).pathname.split('/').pop();
  if(path==='traffic-live'){
   req.push(r.request().url());
   const ac=Array.from({length:19},(_,i)=>({hex:(0xab1234+i).toString(16),flight:'GIA'+(105+i),lat:-4.0+(i===0?.81:1.51*Math.cos(i*1.6)*Math.sin(i)),lon:108.0+(i===0?.62:1.47*Math.cos(i*3.7)),seen_pos:1,track:i===3?undefined:65*i%360,gs:425,t:'A320',alt_baro:27000}));
   return r.fulfill({json:{now:Date.now(),ac}});
  }
  if(!path)return r.fulfill({contentType:'text/html',body:html});
  if(['navigation.js','radar.js','indonesia.webp','earth.webp'].includes(path))return r.fulfill({path:base+path});
  return r.abort();
 });
 await p.goto('https://appassets.androidplatform.net/flight/');
 await p.evaluate(()=>{
   window.SkyUltra={select:()=>null};
  const state={started:true,heading:30,lat:-4.0,lon:108.0,clouds:[],cloudWeather:'MODEL 08:15 UTC'};
  window.draw=()=>SkyNav.draw(state);
  SkyNav.init({state:()=>state});draw();document.getElementById('nav-full').click();
 });
 await p.waitForFunction(()=>document.getElementById("nav-panel").classList.contains("expanded"));await p.evaluate(()=>draw());
 const text=id=>p.locator('#'+id).textContent();
 if(online){
  await p.waitForFunction(()=>SkyRadar.status().stamp);
  await p.evaluate(()=>draw());await p.screenshot({path:process.env.RUNNER_TEMP+'/hp-nav-wide.png'});
  console.log(await text('nav-traffic-info'),await text('nav-traffic'),await text('nav-scale'));
  assert.match(await text('nav-traffic'),/ADS-B · [1-9]/);
  const rect=await p.locator('#nav-canvas').boundingBox();
  await p.touchscreen.tap(rect.x+rect.width/2+.62*rect.height/3.6,rect.y+rect.height/2-.81*rect.height/3.6);
  await p.waitForFunction(()=>document.getElementById("nav-traffic-info").textContent.includes("GIA105"));
  console.log(await text('nav-traffic-info'));
  assert.match(await text('nav-traffic-info'),/GIA105 .*A320.*27000 ft.*425 kt/);
  await p.locator('#nav-minus').tap(); await p.locator('#nav-minus').tap();
  await p.evaluate(()=>draw());await p.screenshot({path:process.env.RUNNER_TEMP+'/hp-nav-667.png'});
  assert.equal(await text('nav-scale'),'667 km');
  await p.locator('#nav-traffic').tap();await p.evaluate(()=>draw());assert.match(await text('nav-traffic'),/OFF/);
  await p.locator('#nav-traffic').tap();await p.locator('#nav-full').tap();await p.evaluate(()=>draw());
  assert.equal(await text('nav-scale'),'6.7 km');
  await p.locator('#nav-full').tap();
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>draw());await p.screenshot({path:process.env.RUNNER_TEMP+'/hp-nav-portrait.png'});
  assert.equal(await text('nav-scale'),'667 km');
  assert.equal(req.length,1);
 }else{
  assert.equal(req.length,0);assert.ok(await p.locator('#nav-traffic').isHidden());
 }
 assert.deepEqual(errors,[]);console.log(online?'Hybrid NAV OK':'Offline NAV OK');
 await p.close();
 }
}
