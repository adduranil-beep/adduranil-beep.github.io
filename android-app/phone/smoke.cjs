const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const root='http://127.0.0.1:8777/',errors=[],blocked=[];
  const p=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
  await p.route('**/*',r=>{
   const url=r.request().url();
   if(url.startsWith(root)&&!/(?:-live|airport-layout)$/.test(new URL(url).pathname))return r.continue();
   blocked.push(url.split('?')[0]);return r.abort();
  });
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  p.on('console',m=>{if(/THREE.WebGLProgram.*error|shader error|VALIDATE_STATUS/i.test(m.text()))errors.push(m.text().slice(0,450))});
  await p.goto(root+'flight/',{timeout:90000});
  await p.waitForFunction(()=>document.querySelector('#airline-select').options.length>1||!document.querySelector('#err').hidden,undefined,{timeout:90000});
  assert.ok(await p.locator('#err').isHidden(),await p.locator('#err').textContent());
  assert.match(await p.locator('#phone-services').textContent(),/Tanpa internet/);
  assert.equal(await p.evaluate(()=>SkyRadar.status().mode),'sim');
  assert.equal(await p.evaluate(()=>SkyWeather.mode),'scattered');
  await p.screenshot({path:process.env.RUNNER_TEMP+'/hp-menu.png',timeout:120000});
  await p.locator('#pilot-name').fill('Test');
  await p.locator('[data-mission="free"]').evaluate(el=>el.click());
  await p.waitForFunction(()=>document.querySelector('#overlay').hidden&&Number(document.querySelector('#metric-alt').textContent.replace(/\D/g,''))>300,undefined,{timeout:45000});
  await p.locator('#view').evaluate(el=>el.click());
  await p.waitForTimeout(1500);
  await p.screenshot({path:process.env.RUNNER_TEMP+'/hp-flight.png',timeout:120000});
  const view=()=>p.locator('#view').evaluate(el=>el.click());
  await view();await view();
  await p.waitForFunction(()=>document.querySelector('#weatherfx').dataset.nadir==='atlas',undefined,{timeout:45000});
  await p.screenshot({path:process.env.RUNNER_TEMP+'/hp-photo.png',timeout:120000});
  await p.locator('#camera-photo').evaluate(el=>el.click());
  await p.waitForFunction(()=>!document.querySelector('#weatherfx').dataset.nadir);
  // Keep PRO for the exterior and atlas. Exercise the phone's low-cost
  // preset for wet-weather and dusk on this software-only renderer.
  await p.locator('#graphics-quality').evaluate(el=>{
   el.value='auto';el.dispatchEvent(new Event('change',{bubbles:true}));
  });
  assert.equal(await p.locator('#graphics-quality').inputValue(),'auto');
  await view();
  console.log('Offline atlas to 3D OK. Capturing cockpit in RINGAN.');
  await p.evaluate(()=>SkyWeather.manual('rain'));
  // A fixed delay can expire before SwiftShader has painted the new view.
  const painted=async(camera,weather)=>{
   await p.waitForFunction(([c,w])=>document.body.dataset.camera===c&&SkyWeather.mode===w,[camera,weather],{timeout:60000});
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
   assert.ok(await p.locator('#err').isHidden(),await p.locator('#err').textContent());
  };
  await painted('0','rain');
  console.log('Rain active, cockpit rendered');
  await p.screenshot({path:process.env.RUNNER_TEMP+'/hp-cockpit.png',timeout:120000});
  await view();await p.evaluate(()=>SkyWeather.manual('evening'));
  await painted('1','evening');
  await p.screenshot({path:process.env.RUNNER_TEMP+'/hp-sunset.png',timeout:120000});
  assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
  console.log('PASS local flight, simulated weather and radar, no external requests');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
