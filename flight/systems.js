/* Original simulated aircraft lighting and local fictional ATC dialogue. */
'use strict';
(() => {
 const $=id=>document.getElementById(id);
 const DEFAULT={nav:true,beacon:true,strobe:false,landing:true,taxi:true,panel:true};
 const lights={...DEFAULT};let auto=true,enabled=true;
 try{auto=localStorage.getItem('skyways-radio-auto')!=='off';enabled=localStorage.getItem('skyways-radio-enabled')!=='off'}catch{}
 // Original pilot phrases; controller replies are generated from the current simulator snapshot.
 const pilots={
  ready:'Siap berangkat.',climb:'Sudah mengudara dan menanjak.',cruise:'Sudah memasuki jelajah.',approach:'Mendekati tujuan.',landed:'Sudah berada di darat.',manual:'Mengambil kendali manual.',weather:'Meminta pembaruan cuaca.',free:'Terbang dalam mode bebas.',taxi:'Meminta informasi posisi darat.',parked:'Melaporkan posisi parkir.',traffic:'Meminta informasi lalu lintas.',incident:'Melaporkan gangguan dalam simulasi.'
 };
 const pilotSpeech={taxi:'Request ground position information.',parked:'Reporting parked position.',traffic:'Request traffic information.',incident:'Reporting a simulated incident.'};
 const staticPilot=new Set(['ready','climb','cruise','approach','landed','manual','weather','free']);
 const phase=s=>s.incident?'incident':s.groundPhase==='parked'?'parked':s.groundPhase&&s.groundPhase!=='ready'?'taxi':s.phase==='complete'||s.ground&&s.stage===2?'landed':s.phase==='arrival'||s.mission==='landing'?'approach':s.phase==='cruise'?'cruise':s.mission==='free'?'free':s.ground?'ready':'climb';
 const number=(v,lo,hi)=>typeof v==='number'&&Number.isFinite(v)&&v>=lo&&v<=hi?Math.round(v):null;
 const numText=(v,unit)=>v==null?'data tidak tersedia':v+' '+unit;
 const utc=t=>Number.isFinite(t)?new Date(t).toISOString().slice(11,16)+' UTC':null;
 const locationName=s=>String(s.location||s.airport||'Area SIM').slice(0,70);
 function condition(code,manual){
  if(manual==='night')return ['Malam cerah','clear night'];if(manual==='evening')return ['Senja','evening'];if(!Number.isFinite(code))return ['Cuaca tidak diketahui','weather unknown'];
  if(code>=95)return ['Badai petir','thunderstorms'];if(code>=71&&code<=77||code===85||code===86)return ['Salju','snow'];if(code>=51&&code<=82)return ['Hujan','rain'];if(code===45||code===48)return ['Kabut','fog'];if(code>=2)return ['Berawan','cloudy'];return ['Cerah','clear'];
 }
 function weatherReport(s,now=Date.now()){
  const w=s.weather||{},d=w.data,loc=locationName(s),mode=w.mode,dist=Number.isFinite(w.distance)?w.distance:Infinity;
  const valid=!!d&&Number.isFinite(d.time)&&d.time<=now+15*60000&&now-d.time<=(d.source==='METAR'?90:45)*60000&&dist<=15;
  // Never promote the fallback/manual forecast, stale distant sample or loading state to live.
  if(mode==='live'&&(!valid||d.source==='manual'||!['METAR','model'].includes(d.source))){
   const detail=w.status==='loading'?'Sedang mengambil data area ini.':'Data terbaru area ini belum tersedia.';
   return {id:loc+'. '+detail+' Cuaca visual hanya simulasi; tidak ada laporan aktual yang terverifikasi.',en:'Current weather unavailable for this area. Simulator weather only.'}
  }
  if(!d)return {id:loc+'. Cuaca belum tersedia.',en:'Weather information unavailable.'};
  const manual=mode!=='live',old=!manual&&w.status!=='live',when=utc(d.time),source=manual?'MANUAL SIM':(old?'TERAKHIR ':'')+(d.source==='METAR'?'METAR '+(d.icao||'')+(d.modelTime?' + model':''):'MODEL Open-Meteo'),
    [ci,ce]=condition(d.code,manual?d.manual:null),speed=number(d.wind,0,200),dir=number(d.windDir,0,360),vis=number(d.vis,0,100000),cloud=number(d.cloud,0,100),temp=number(d.temp,-100,80);
  const wind=speed===null?'tidak tersedia':speed===0?'tenang':(d.windVariable?'berubah arah':dir===null||d.windDirectionKnown===false?'arah tidak tersedia':String(dir||360).padStart(3,'0')+'°')+' '+speed+' kt';
  const windEn=speed===null?'unavailable':speed===0?'calm':(d.windVariable?'variable':dir===null||d.windDirectionKnown===false?'direction unavailable':'from '+(dir||360)+' degrees')+', '+speed+' knots';
  let id=loc+' • '+source+(!manual&&when?' '+when:'')+'. '+ci+'. Angin permukaan '+wind+', vis '+(vis==null?'tidak tersedia':(vis/1000).toFixed(1)+' km')+(cloud==null?'':', awan '+cloud+'%')+(temp==null?'':', suhu '+temp+'°C')+'.';
  let en=(manual?'Simulated weather. ':old?'Last available weather report. ':d.source==='METAR'?'Airport weather report. ':'Weather model report. ')+(!manual&&when?'At '+when.replace(':',' ') +'. ':'')+ce+'. Surface wind '+windEn+'. Visibility '+(vis==null?'unavailable':(vis/1000).toFixed(1)+' kilometers')+(cloud==null?'':'. Cloud cover '+cloud+' percent')+(temp==null?'':'. Temperature '+temp+' degrees Celsius')+'.';
  const f=w.flightWind;if(!s.ground&&f&&number(f.speed,0,230)!=null&&number(f.from,0,360)!=null){id+=' Angin pada tinggi pesawat '+Math.round(f.from)+'°/'+Math.round(f.speed)+' kt ('+(manual?'SIM':f.source||'EST')+').';en+=' Wind at aircraft altitude, estimated '+Math.round(f.from)+' degrees, '+Math.round(f.speed)+' knots.'}
  return {id,en};
 }
 function trafficReport(s){
  const t=s.traffic;if(!t||!t.available)return {id:'Radar belum memiliki data sesuai lokasi. Tidak dapat memastikan kondisi lalu lintas nyata.',en:'Traffic snapshot unavailable. No actual traffic clearance.'};
  const label=t.sim?'RADAR SIM':'ADS-B snapshot '+utc(t.time),nearest=t.nearest==null?'':', terdekat '+t.nearest.toFixed(1)+' NM';
  return {id:label+' • '+t.count+' kontak dalam '+t.range+' NM'+nearest+'. Bukan jaminan area bebas pesawat.',en:(t.sim?'Simulated radar. ':'Traffic snapshot. ')+t.count+' contacts within '+t.range+' nautical miles'+(t.nearest==null?'':'. Nearest '+t.nearest.toFixed(1)+' nautical miles')+'. Not a traffic clearance.'};
 }
 function reply(key,s,now=Date.now()){
  if(key==='weather')return weatherReport(s,now);if(key==='traffic')return trafficReport(s);
  const p=phase(s),loc=locationName(s),speed=number(s.speed,0,1000),alt=number(s.altitude,0,60000),hdg=number(s.heading,0,360),rwy=/^[0-9]{2}[LCR]?\/[0-9]{2}[LCR]?$/.test(s.runway||'')?s.runway:'',auto=s.automatic?'AUTO':'MANUAL';
  const label={ready:'di darat, persiapan',climb:'mengudara',cruise:'jelajah',approach:'pendekatan',landed:'pendaratan selesai',free:'terbang bebas',taxi:'operasi darat',parked:'parkir',incident:'gangguan SIM'}[p];
  const eng={ready:'on ground, preparing',climb:'airborne',cruise:'cruising',approach:'on approach',landed:'landing completed',free:'free flight',taxi:'ground operations',parked:'parked',incident:'simulated incident'}[p];
  let id=loc+' • '+label+'. '+(key==='manual'?'Kendali '+auto+'. ':'')+(s.ground&&rwy?'RWY SIM '+rwy+'. ':'')+'Kecepatan '+numText(speed,'kt')+(s.speedKind?' '+s.speedKind:'')+(s.ground?'':', tinggi SIM '+numText(alt,'ft')+', heading '+numText(hdg,'°'))+'.';
  let en='Simulator '+eng+'. '+(key==='manual'?'Control mode '+(s.automatic?'automatic':'manual')+'. ':'')+(s.ground&&rwy?'Sim runway '+rwy.replace('/',' or ')+'. ':'')+(speed===null?'':'Speed '+speed+' knots'+(s.speedKind==='TAS'?' true airspeed':s.speedKind==='GS'?' ground speed':'')+'. ')+(s.ground?'':(alt===null?'':'Altitude '+alt+' feet. ')+(hdg===null?'':'Heading '+hdg+' degrees. '));
  if(p==='parked'&&s.gate){id+=' Gate SIM '+String(s.gate).slice(0,18)+'.';en+=' Aircraft parked at simulated gate.'}
  if(s.incident){id+=' Gangguan '+String(s.incident).slice(0,65)+'; pantau peringatan game.';en+=' Simulated malfunction. Check game alerts.'}
  else if(s.inCloud){id+=' Di dalam awan SIM.';en+=' Aircraft in simulated cloud.'}
  if(s.weather?.data&&s.weather.mode!=='live'&&['storm','rain'].includes(s.weather.data.kind)){id+=' Cuaca manual '+condition(s.weather.data.code)[0]+'.';en+=' Manual simulated '+condition(s.weather.data.code)[1]+'.'}
  return {id,en:en.trim()};
 }
 function flags(t,s){const cycle=((t%2100)+2100)%2100;return {nav:lights.nav,beacon:lights.beacon&&cycle<160,strobe:lights.strobe&&(cycle<65||(cycle>180&&cycle<245)),landing:lights.landing,taxi:lights.taxi&&!!s.gear,panel:lights.panel}}
 function paint(){
  for(const b of document.querySelectorAll('[data-light]')){const on=!!lights[b.dataset.light];b.setAttribute('aria-pressed',String(on));b.querySelector('small').textContent=on?'ON':'OFF'}
  const n=Object.values(lights).filter(Boolean).length;$('systems-count').textContent=n+' / 6';
  for(const [id,on] of [['radio-auto',auto],['radio-enable',enabled]]){const b=$(id);b.setAttribute('aria-pressed',String(on));b.textContent=id==='radio-auto'?'AUTO '+(on?'ON':'OFF'):'RADIO '+(on?'ON':'OFF')}
 }
 function setLight(k,on){if(!Object.prototype.hasOwnProperty.call(lights,k))return false;lights[k]=!!on;paint();return true}
 let phaseBefore=null,last=null,running=false,pending=null,epoch=0,heard=[],snap=null,nextAuto=0,voiceStatus='STANDBY',refreshWeather=null;
 function transcript(role,line){
  const speaker=role==='p'?'PILOT':'ATC SIM',at=utc(Date.now());
  heard.unshift({speaker,line,at});if(heard.length>8)heard.pop();
  const row=document.createElement('div');row.className='radio-entry';const name=document.createElement('b');name.textContent=speaker+' · '+at;const message=document.createElement('span');message.textContent=line;row.append(name,message);$('radio-log').prepend(row);while($('radio-log').children.length>8)$('radio-log').lastChild.remove();
  $('radio-caption').textContent=speaker+' · '+line;$('radio-caption').hidden=false;
 }
 function setRadioStatus(x){voiceStatus=x;$('radio-state').textContent=x}
 function cancel(){epoch++;running=false;pending=null;SkyAudio.stopVoice();$('radio-caption').hidden=true;setRadioStatus(enabled?'STANDBY':'OFF')}
 function reset(keepHistory=false){cancel();phaseBefore=null;nextAuto=0;snap=null;if(!keepHistory){last=null;heard=[];$('radio-log').replaceChildren()}}
 async function dialogue(job){
  if(!enabled||!snap?.active||document.hidden)return false;
  const key=job.key,repeat=key==='repeat';if(repeat&&!last||!repeat&&!pilots[key])return false;
  if(running){pending=job;return false}
  running=true;const id=++epoch;setRadioStatus('TX / RX');
  const valid=()=>id===epoch&&enabled&&snap?.active&&!document.hidden;
  let fresh=null;if(key==='weather'&&snap.weather?.mode==='live'&&refreshWeather){try{fresh=Promise.resolve(refreshWeather()).catch(()=>{})}catch{}}
  if(!repeat){
   if(key==='weather'&&fresh)setRadioStatus('MEMUAT CUACA');
   transcript('p',pilots[key]);
   if(staticPilot.has(key))await SkyAudio.voice('radio/'+key+'-p.mp3');else await SkyAudio.speak?.(pilotSpeech[key]);
   if(!valid())return false;
   if(fresh){await Promise.race([fresh,new Promise(r=>setTimeout(r,10000))]);if(!valid())return false}
  }
  // Capture data at RX, not the moment the pilot pressed PTT.
  const result=repeat?last:reply(key,snap);transcript('a',repeat?'ULANG • '+result.id:result.id);
  last=result;
  const spoken=await SkyAudio.speak?.(result.en);if(!valid())return false;
  running=false;nextAuto=performance.now()+(pending?.manual?0:3500);const sound=SkyAudio.status();setRadioStatus(spoken===false&&sound.enabled&&sound.volume>0?'TEKS • SUARA TIDAK TERSEDIA':'STANDBY');
  setTimeout(()=>{if(id===epoch&&!running)$('radio-caption').hidden=true},4500);return true;
 }
 function update(s){
  snap=s;if(!s.active||document.hidden){if(running||pending)cancel();return}
  const p=phase(s);if(p!==phaseBefore){phaseBefore=p;if(auto&&enabled&&!pending?.manual)pending={key:p,manual:false}}
  const sound=SkyAudio.status(),ready=!sound.enabled||sound.volume===0||sound.active&&sound.context==='running';
  if(enabled&&!running&&pending&&(pending.manual||ready)&&performance.now()>=nextAuto){const want=pending;pending=null;dialogue(want)}
 }
 function notify(key){if(auto&&enabled&&snap?.active&&pilots[key]&&!pending?.manual){pending={key,manual:key==='manual'};nextAuto=0}}
 function request(key){if(enabled&&snap?.active&&(pilots[key]||key==='repeat'&&last)){pending={key,manual:true};nextAuto=0}}
 function configure(o){refreshWeather=o?.refreshWeather||null}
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
  $('radio-auto').addEventListener('click',()=>{auto=!auto;if(!auto)pending=null;else if(snap?.active)pending={key:phase(snap),manual:false};try{localStorage.setItem('skyways-radio-auto',auto?'on':'off')}catch{}paint()});
  $('radio-ptt').addEventListener('click',()=>request(snap?phase(snap):'ready'));$('radio-weather').addEventListener('click',()=>request('weather'));
  $('radio-repeat').addEventListener('click',()=>request('repeat'));$('radio-traffic').addEventListener('click',()=>request('traffic'));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});window.addEventListener('pagehide',cancel);
  paint();open('fcu');
 }
 window.SkySystems={init,configure,flags,lights,setLight,phase,reply,weatherReport,trafficReport,update,notify,reset,cancel,open,status:()=>({enabled,auto,running,pending:pending?.key||null,phase:phaseBefore,last,voiceStatus,heard:heard.slice()})};
})();
