/* Original simulated aircraft lighting and local fictional ATC dialogue. */
'use strict';
(() => {
 const $=id=>document.getElementById(id);
 const DEFAULT={nav:true,beacon:true,strobe:false,landing:true,taxi:true,panel:true};
 const lights={...DEFAULT};let auto=true,enabled=true;
 try{auto=localStorage.getItem('skyways-radio-auto')!=='off';enabled=localStorage.getItem('skyways-radio-enabled')!=='off'}catch{}
 const lines={
  ready:['Siap berangkat.','Landasan tersedia dalam simulasi. Selamat terbang.'],
  climb:['Sudah mengudara dan menanjak.','Diterima. Nikmati pemandangan keberangkatan.'],
  cruise:['Sudah memasuki jelajah.','Diterima. Selamat menikmati penerbangan.'],
  approach:['Mendekati tujuan.','Runway terlihat di simulator. Selamat datang.'],
  landed:['Sudah berada di darat.','Diterima. Selamat datang di tujuan.'],
  manual:['Mengambil kendali manual.','Diterima, kendali manual.'],
  weather:['Meminta pembaruan cuaca.','Lihat layar cuaca simulasi untuk kondisi terbaru yang tersedia.'],
  free:['Terbang dalam mode bebas.','Diterima. Selamat menikmati pemandangan.']
 };
 const phase=s=>s.phase==='complete'||s.ground&&s.stage===2?'landed':s.phase==='arrival'||s.mission==='landing'?'approach':s.phase==='cruise'?'cruise':s.mission==='free'?'free':s.ground?'ready':'climb';
 function flags(t,s){const cycle=((t%2100)+2100)%2100;return {nav:lights.nav,beacon:lights.beacon&&cycle<160,strobe:lights.strobe&&(cycle<65||(cycle>180&&cycle<245)),landing:lights.landing,taxi:lights.taxi&&!!s.gear,panel:lights.panel}}
 function paint(){
  for(const b of document.querySelectorAll('[data-light]')){const on=!!lights[b.dataset.light];b.setAttribute('aria-pressed',String(on));b.querySelector('small').textContent=on?'ON':'OFF'}
  const n=Object.values(lights).filter(Boolean).length;$('systems-count').textContent=n+' / 6';
  for(const [id,on] of [['radio-auto',auto],['radio-enable',enabled]]){const b=$(id);b.setAttribute('aria-pressed',String(on));b.textContent=id==='radio-auto'?'AUTO '+(on?'ON':'OFF'):'RADIO '+(on?'ON':'OFF')}
 }
 function setLight(k,on){if(!Object.prototype.hasOwnProperty.call(lights,k))return false;lights[k]=!!on;paint();return true}
 let phaseBefore=null, last=null, running=false, pending=null, epoch=0, heard=[],snap=null, nextAuto=0;
 function transcript(role,key){
  const speaker=role==='p'?'PILOT':'ATC SIM',line=lines[key][role==='p'?0:1];
  heard.unshift({speaker,line});if(heard.length>8)heard.pop();
  const row=document.createElement('div');row.className='radio-entry';const name=document.createElement('b');name.textContent=speaker;const message=document.createElement('span');message.textContent=line;row.append(name,message);$('radio-log').prepend(row);while($('radio-log').children.length>8)$('radio-log').lastChild.remove();
  $('radio-caption').textContent=speaker+' · '+line;$('radio-caption').hidden=false;
 }
 function cancel(){epoch++;running=false;pending=null;SkyAudio.stopVoice();$('radio-caption').hidden=true;$('radio-state').textContent=enabled?'STANDBY':'OFF'}
 function reset(keepHistory=false){cancel();phaseBefore=null;nextAuto=0;snap=null;if(!keepHistory){last=null;heard=[];$('radio-log').replaceChildren()}}
 async function dialogue(key,manual=false){
  if(!lines[key]||!enabled||!snap?.active||document.hidden)return false;
  if(running){pending=key;return false}
  running=true;const id=++epoch;$('radio-state').textContent='TX / RX';
  // Two locally generated English voices; Indonesian transcript even when volume is off.
  for(const role of ['p','a']){
   if(id!==epoch||!enabled||!snap?.active||document.hidden)return false;
   transcript(role,key);
   await SkyAudio.voice('radio/'+key+'-'+role+'.mp3');
   if(id!==epoch)return false;
  }
  if(id!==epoch)return false;running=false;last=key;nextAuto=performance.now()+3500;$('radio-state').textContent='STANDBY';
  setTimeout(()=>{if(id===epoch&&!running)$('radio-caption').hidden=true},2500);
  return true;
 }
 function update(s){
  snap=s;if(!s.active||document.hidden){if(running||pending)cancel();return}
  const p=phase(s);if(p!==phaseBefore){phaseBefore=p;if(auto&&enabled&&pending!=='manual')pending=p}
  const sound=SkyAudio.status(),ready=!sound.enabled||sound.volume===0||sound.active&&sound.context==='running';
  if(enabled&&!running&&pending&&ready&&performance.now()>=nextAuto){const want=pending;pending=null;dialogue(want)}
 }
 function notify(key){if(auto&&enabled&&snap?.active){pending=key;nextAuto=0}}
 function request(key){if(enabled&&snap?.active&&lines[key]){pending=key;nextAuto=0}}
 function open(tab){
  for(const b of document.querySelectorAll('[data-sys-tab]')){const on=b.dataset.sysTab===tab;b.setAttribute('aria-selected',String(on));b.classList.toggle('on',on)}
  for(const body of document.querySelectorAll('[data-sys-body]'))body.hidden=body.dataset.sysBody!==tab;
 }
 function init(){
  for(const b of document.querySelectorAll('[data-light]'))b.addEventListener('click',()=>setLight(b.dataset.light,!lights[b.dataset.light]));
  $('lights-all').addEventListener('click',()=>{Object.keys(lights).forEach(k=>lights[k]=true);paint()});
  $('lights-default').addEventListener('click',()=>{Object.assign(lights,DEFAULT);paint()});
  for(const b of document.querySelectorAll('[data-sys-tab]'))b.addEventListener('click',()=>open(b.dataset.sysTab));
  $('radio-enable').addEventListener('click',()=>{enabled=!enabled;if(!enabled)cancel();else if(auto&&snap?.active)request(phase(snap));try{localStorage.setItem('skyways-radio-enabled',enabled?'on':'off')}catch{}paint()});
  $('radio-auto').addEventListener('click',()=>{auto=!auto;if(!auto)pending=null;else if(snap?.active)pending=phase(snap);try{localStorage.setItem('skyways-radio-auto',auto?'on':'off')}catch{}paint()});
  $('radio-ptt').addEventListener('click',()=>request(snap?phase(snap):'ready'));$('radio-weather').addEventListener('click',()=>request('weather'));
  $('radio-repeat').addEventListener('click',()=>{if(last)request(last)});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});window.addEventListener('pagehide',cancel);
  paint();open('fcu');
 }
 window.SkySystems={init,flags,lights,setLight,phase,update,notify,reset,cancel,open,status:()=>({enabled,auto,running,pending,phase:phaseBefore,last,heard:heard.slice()})};
})();
