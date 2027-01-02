/* Original simulated aircraft lighting and local fictional ATC dialogue. */
'use strict';
(() => {
 const $=id=>document.getElementById(id);
 const DEFAULT={nav:true,beacon:true,strobe:false,landing:true,taxi:true,panel:true};
 const lights={...DEFAULT};let auto=true,enabled=true,cabin=true,radioLang='en';
 try{auto=localStorage.getItem('skyways-radio-auto')!=='off';enabled=localStorage.getItem('skyways-radio-enabled')!=='off';cabin=localStorage.getItem('skyways-cabin-enabled')!=='off';radioLang=localStorage.getItem('skyways-radio-lang')==='id'?'id':'en'}catch{}
 // Original pilot phrases; controller replies are generated from the current simulator snapshot.
 const pilots={
  progress:'Melaporkan posisi dan kemajuan penerbangan.',deviation:'Melaporkan perubahan jalur.',ready:'Siap berangkat.',climb:'Sudah mengudara dan menanjak.',cruise:'Sudah memasuki jelajah.',approach:'Mendekati tujuan.',landed:'Sudah berada di darat.',manual:'Mengambil kendali manual.',weather:'Meminta pembaruan cuaca.',free:'Terbang dalam mode bebas.',taxi:'Meminta informasi posisi darat.',parked:'Melaporkan posisi parkir.',traffic:'Meminta informasi lalu lintas.',incident:'Melaporkan gangguan dalam simulasi.'
 };
 const phase=s=>s.incident?'incident':s.groundPhase==='parked'?'parked':s.groundPhase&&s.groundPhase!=='ready'?'taxi':s.phase==='complete'||s.ground&&s.stage===2?'landed':s.phase==='arrival'||s.mission==='landing'?'approach':s.phase==='cruise'?'cruise':s.mission==='free'?'free':s.ground?'ready':'climb';
 const number=(v,lo,hi)=>typeof v==='number'&&Number.isFinite(v)&&v>=lo&&v<=hi?Math.round(v):null;
 const numText=(v,unit)=>v==null?'data tidak tersedia':v+' '+unit;
 const utc=t=>Number.isFinite(t)?new Date(t).toISOString().slice(11,16)+' UTC':null;
 const locationName=s=>String(s.location||s.airport||'Area SIM').slice(0,70);
 function condition(code,manual){
  if(manual==='night')return ['Malam cerah','clear night'];if(manual==='evening')return ['Senja','evening'];if(!Number.isFinite(code))return ['Cuaca tidak diketahui','weather unknown'];
  if(code>=95)return ['Badai petir','thunderstorms'];if(code>=71&&code<=77||code===85||code===86)return ['Salju','snow'];if(code>=51&&code<=82)return ['Hujan','rain'];if(code===45||code===48)return ['Kabut','fog'];if(code>=2)return ['Berawan','cloudy'];return ['Cerah','clear'];
 }
 function currentWeather(s,now){
  const w=s.weather||{},d=w.data;
  return !!d&&w.mode==='live'&&['METAR','model'].includes(d.source)&&Number.isFinite(d.time)&&d.time<=now+15*60000&&now-d.time<=(d.source==='METAR'?90:45)*60000&&Number.isFinite(w.distance)&&w.distance<=15;
 }
 function weatherReport(s,now=Date.now()){
  const w=s.weather||{},d=w.data,loc=locationName(s),mode=w.mode;
  const valid=currentWeather(s,now);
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
 // Controller names are fictional service roles, not real frequencies or clearance.
 const code=x=>typeof x==='string'&&/^[A-Z0-9]{3,4}$/.test(x)?x:null;
 // Name is session-only, not part of weather, radar or multiplayer requests.
 function cleanPilot(value){
  const name=typeof value==='string'?value.normalize('NFKD').replace(/[̀-ͯ]/g,'').replace(/\s+/g,' ').trim():'';
  return /^[A-Za-z][A-Za-z .'-]{0,31}$/.test(name)?name:null;
 }
 function captain(s){return cleanPilot(s.pilotName)||null}
 function call(s,en=false){const name=captain(s);return (en?'Skyways two one':'Skyways 21')+(name?(en?', Captain ':', Kapten ')+name:'')}
 function routeContext(s){
  const r=s.route||{},from=code(r.from),to=code(r.to),ap=code(s.airport);
  const p=phase(s),air=p==='cruise'||p==='free'||p==='climb'&&(!ap||s.altitude>2500);
  const station=air?'EN ROUTE':p==='approach'?(to||ap||'AREA')+' APPROACH':p==='parked'||p==='taxi'||p==='ready'?(p==='ready'?from||ap||'AREA':ap||to||from||'AREA')+' GROUND':(ap||to||from||'AREA')+' TOWER';
  const percent=Number.isFinite(r.progress)?number(r.progress*100,0,100):null,remaining=number(r.remainingKm,0,21000);
  const pair=from&&to?from+' → '+to:null, pairEn=from&&to?from+' to '+to:null;
  return {p,station,from,to,pair,pairEn,percent,remaining,offRoute:!!r.offRoute,manual:!!r.manual,lat:number(s.lat,-90,90),lon:number(s.lon,-180,180)};
 }
 function positionText(s,en=false){
  if(!Number.isFinite(s.lat)||!Number.isFinite(s.lon)||Math.abs(s.lat)>90||Math.abs(s.lon)>180)return '';
  return en?Math.abs(s.lat).toFixed(2)+' '+(s.lat<0?'south':'north')+', '+Math.abs(s.lon).toFixed(2)+' '+(s.lon<0?'west':'east'):s.lat.toFixed(2)+'°, '+s.lon.toFixed(2)+'°';
 }
 function pilotReport(key,s){
  const r=routeContext(s),spd=number(s.speed,0,1000),alt=number(s.altitude,0,60000),hdg=number(s.heading,0,360),pos=positionText(s),posEn=positionText(s,true);
  const actions={ready:'Ready for simulated departure.',climb:'Airborne.',cruise:'Established in cruise.',approach:'Approaching destination.',landed:'On the ground.',taxi:'Reporting ground movement.',parked:'Parked.',free:'Free flight.',manual:'Reporting manual control.',weather:'Request current area weather.',traffic:'Request traffic information.',incident:'Reporting a simulated incident.',progress:'Position report.',deviation:'Reporting route status.'};
  const id=call(s)+' ke '+r.station+' SIM. '+pilots[key]+(r.pair?' Rute '+r.pair+'.':'')+(pos?' Posisi '+pos+'.':'')+(spd==null?'':' '+spd+' kt '+(s.speedKind||'')+'.')+(!s.ground&&alt!=null?' '+alt+' ft'+(hdg==null?'':', heading '+hdg+'°')+'.':'')+(r.remaining==null?'':' Sisa '+r.remaining+' km.');
  const en=call(s,true)+' to '+r.station+'. '+actions[key]+(r.pairEn?' Route '+r.pairEn+'.':'')+(posEn?' Position '+posEn+'.':'')+(spd==null?'':' Speed '+spd+' knots.')+(!s.ground&&alt!=null?' Altitude '+alt+' feet'+(hdg==null?'':', heading '+hdg+' degrees')+'.':'')+(r.remaining==null?'':' '+r.remaining+' kilometers remaining.')+(r.offRoute?' Off simulated route.':'');
  return {id,en};
 }
 function routeReply(key,s,now){
  const r=routeContext(s),pos=positionText(s),posEn=positionText(s,true),w=s.weather||{},d=w.data;
  let id=r.station+' SIM → '+call(s)+'. ',en=r.station+' simulator to '+call(s,true)+'. ';
  if(r.pair){id+='Rute '+r.pair+(r.manual?' (panduan manual)':'')+'. ';en+='Route '+r.pairEn+(r.manual?', manual guidance':'')+'. '}
  if(pos){id+='Posisi '+pos+'. ';en+='Position '+posEn+'. '}
  if(r.percent!=null&&r.p==='cruise'){id+='Perjalanan '+r.percent+'%. ';en+=r.percent+' percent complete. '}
  if(r.remaining!=null){id+='Sisa '+r.remaining+' km. ';en+=r.remaining+' kilometers remaining. '}
  if(r.offRoute){id+='Keluar jalur SIM. Periksa garis rute pada NAV. ';en+='Off simulated route. Check the game navigation map. '}
  else if(key==='deviation'&&r.pair){id+='Kembali ke jalur SIM. ';en+='Back on simulated route. '}
  if(key==='weather'||key==='traffic')return {id,en};
  if(currentWeather(s,now)){const [ci,ce]=condition(d.code),when=utc(d.time);id+='Cuaca '+ci+' ('+(d.source==='METAR'?'METAR':'MODEL')+' '+when+'). ';en+=ce+' weather, '+(d.source==='METAR'?'airport report':'model')+' at '+when.replace(':',' ')+'. '}
  else if(w.mode==='live'){id+='Cuaca aktual area belum tersedia. ';en+='Current local weather unavailable. '}
  else if(d){const [ci,ce]=condition(d.code,d.manual);id+='Cuaca SIM '+ci+'. ';en+='Simulator weather '+ce+'. '}
  return {id,en};
 }
 function cabinReport(s){
  const safe=x=>typeof x==='string'?x.normalize('NFKD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9 .'-]/g,' ').replace(/ +/g,' ').trim().slice(0,48):'';
  const r=routeContext(s),from=safe(s.route?.fromCity)||r.from||safe(s.airportCity)||code(s.airport),to=safe(s.route?.toCity)||r.to||safe(s.airportCity)||code(s.airport),dest=to?' '+to:' tujuan',destEn=to?' '+to:' our destination',airline=safe(s.airline)||'Skyways';
  const choices={
   free:{id:'Selamat datang di penerbangan '+airline+'. Selamat menikmati perjalanan.',en:'Welcome aboard '+airline+'. Enjoy the flight.'},
   ready:{id:'Selamat datang di penerbangan '+airline+'.'+(from&&r.to?' Perjalanan dari '+from+' menuju '+to+'.':'')+' Mohon kenakan sabuk pengaman.',en:'Welcome aboard '+airline+'.'+(from&&r.to?' From '+from+' to '+to+'.':'')+' Please fasten your seat belt.'},
   cruise:{id:'Bapak dan Ibu, kita telah berada pada fase jelajah'+(r.to?' menuju '+to:'')+'. Terima kasih telah terbang bersama kami.',en:'Ladies and gentlemen, we are now cruising'+(r.to?' towards '+to:'')+'. Thank you for flying with us.'},
   approach:{id:'Bapak dan Ibu, kita mendekati'+dest+'. Mohon kembali ke tempat duduk dan kenakan sabuk pengaman.',en:'Ladies and gentlemen, we are approaching'+destEn+'. Please return to your seat and fasten your seat belt.'},
   landed:{id:'Selamat datang di'+dest+'. Mohon tetap duduk sampai pesawat berhenti sepenuhnya.',en:'Welcome to'+destEn+'. Please remain seated until the aircraft has come to a complete stop.'},
   parked:{id:'Pesawat telah tiba di tempat parkir. Terima kasih telah terbang bersama '+airline+'.',en:'We have arrived at our parking stand. Thank you for flying with '+airline+'.'},
   incident:{id:'Bapak dan Ibu, mohon tetap tenang dan kenakan sabuk pengaman.',en:'Ladies and gentlemen, please remain calm and fasten your seat belts.'}
  };
  const a=choices[r.p],name=captain(s);return a&&name?{id:'Di sini Kapten '+name+' berbicara. '+a.id,en:'Captain '+name+' speaking. '+a.en}:a||null;
 }
 function boundedSpeech(text){if(text.length<=420)return text.trim();const end=text.lastIndexOf('. ',418);return end>0?text.slice(0,end+1):text.slice(0,420).trim()}
 function rShort(s){const r=routeContext(s);return r.station+' simulator to '+call(s,true)+'. '+(r.pairEn?'Route '+r.pairEn+'. ':'')}
 function reply(key,s,now=Date.now()){
  const context=routeReply(key,s,now);
  if(key==='weather'||key==='traffic'){const data=key==='weather'?weatherReport(s,now):trafficReport(s);return {id:context.id+data.id,en:(context.en+data.en).length<=420?context.en+data.en:boundedSpeech(rShort(s)+data.en)}};

  const p=phase(s),loc=locationName(s),speed=number(s.speed,0,1000),alt=number(s.altitude,0,60000),hdg=number(s.heading,0,360),rwy=/^[0-9]{2}[LCR]?\/[0-9]{2}[LCR]?$/.test(s.runway||'')?s.runway:'',auto=s.automatic?'AUTO':'MANUAL';
  const label={ready:'di darat, persiapan',climb:'mengudara',cruise:'jelajah',approach:'pendekatan',landed:'pendaratan selesai',free:'terbang bebas',taxi:'operasi darat',parked:'parkir',incident:'gangguan SIM'}[p];
  const eng={ready:'on ground, preparing',climb:'airborne',cruise:'cruising',approach:'on approach',landed:'landing completed',free:'free flight',taxi:'ground operations',parked:'parked',incident:'simulated incident'}[p];
  let id=loc+' • '+label+'. '+(key==='manual'?'Kendali '+auto+'. ':'')+(s.ground&&rwy?'RWY SIM '+rwy+'. ':'')+'Kecepatan '+numText(speed,'kt')+(s.speedKind?' '+s.speedKind:'')+(s.ground?'':', tinggi SIM '+numText(alt,'ft')+', heading '+numText(hdg,'°'))+'.';
  let en='Simulator '+eng+'. '+(key==='manual'?'Control mode '+(s.automatic?'automatic':'manual')+'. ':'')+(s.ground&&rwy?'Sim runway '+rwy.replace('/',' or ')+'. ':'')+(speed===null?'':'Speed '+speed+' knots'+(s.speedKind==='TAS'?' true airspeed':s.speedKind==='GS'?' ground speed':'')+'. ')+(s.ground?'':(alt===null?'':'Altitude '+alt+' feet. ')+(hdg===null?'':'Heading '+hdg+' degrees. '));
  if(p==='parked'&&s.gate){id+=' Gate SIM '+String(s.gate).slice(0,18)+'.';en+=' Aircraft parked at simulated gate.'}
  if(s.incident){id+=' Gangguan '+String(s.incident).slice(0,65)+'; pantau peringatan game.';en+=' Simulated malfunction. Check game alerts.'}
  else if(s.inCloud){id+=' Di dalam awan SIM.';en+=' Aircraft in simulated cloud.'}
  if(s.weather?.data&&s.weather.mode!=='live'&&['storm','rain'].includes(s.weather.data.kind)){id+=' Cuaca manual '+condition(s.weather.data.code)[0]+'.';en+=' Manual simulated '+condition(s.weather.data.code)[1]+'.'}
  return {id:context.id+id,en:(context.en+en).length<=420?(context.en+en).trim():boundedSpeech(rShort(s)+en)};
 }
 function flags(t,s){const cycle=((t%2100)+2100)%2100;return {nav:lights.nav,beacon:lights.beacon&&cycle<160,strobe:lights.strobe&&(cycle<65||(cycle>180&&cycle<245)),landing:lights.landing,taxi:lights.taxi&&!!s.gear,panel:lights.panel}}
 function paint(){
  for(const b of document.querySelectorAll('[data-light]')){const on=!!lights[b.dataset.light];b.setAttribute('aria-pressed',String(on));b.querySelector('small').textContent=on?'ON':'OFF'}
  $('radio-lang').textContent='ATC '+radioLang.toUpperCase();
  const n=Object.values(lights).filter(Boolean).length;$('systems-count').textContent=n+' / 6';
  for(const [id,on] of [['radio-auto',auto],['radio-enable',enabled],['cabin-enable',cabin]]){const b=$(id);b.setAttribute('aria-pressed',String(on));b.textContent=(id==='radio-auto'?'AUTO ':id==='cabin-enable'?'KABIN ':'RADIO ')+(on?'ON':'OFF')}
 }
 function setLight(k,on){if(!Object.prototype.hasOwnProperty.call(lights,k))return false;lights[k]=!!on;paint();return true}
 let phaseBefore=null,last=null,lastSpoken=null,running=false,pending=null,epoch=0,heard=[],snap=null,nextAuto=0,voiceStatus='STANDBY',refreshWeather=null,lastAutoAt=-Infinity,lastOff=null,lastStation=null,cabinPending=null,phaseAt=0,nextCabin=0,lastIncident=-Infinity,announced=new Set();
 const RADIO_GAP=30000,CRUISE_GAP=300000,PHASE_SETTLE=1500,PA_GAP=12000;
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 let lastPlan=null;
 // Bundled neural voices for English and Indonesian radio. Returns null when a pack
 // is unavailable, so the device voice below remains the fallback.
 async function packedSpeech(role,key,s,lang){
  const V=window.SkyRadioVoice;if(!V||!SkyAudio.say)return null;
  let plan;
  if(key==='repeat'){if(role!=='atc'||!lastPlan||lastPlan.lang!==lang)return null;plan={atc:lastPlan.atc,desk:lastPlan.desk}}
  else{
   const r=routeContext(s),w=s.weather||{},live=currentWeather(s,Date.now()),manual=w.mode!=='live'&&w.data;
   plan=V.exchange(key,{station:r.station,altitude:s.ground?null:s.altitude,heading:s.heading,runway:s.runway,offRoute:r.offRoute,weather:live||manual?w.data:null,traffic:s.traffic});
  }
  if(!plan)return null;
  const id=lang==='id',crew=id?'pilot-id':'pilot',desk=id?'atc-id':plan.desk;
  const token=epoch,show=(who,ids)=>{if(token===epoch)$('radio-caption').textContent=who+' · '+V.text(ids,lang)};
  if(role==='pilot')return SkyAudio.say(plan.pilot,crew,()=>show('PILOT',plan.pilot));
  if(key!=='repeat')lastPlan={...plan,lang};
  const ok=await SkyAudio.say(plan.atc,desk,()=>show('ATC SIM',plan.atc));
  if(ok&&plan.readback&&token===epoch){await sleep(420);if(token===epoch)await SkyAudio.say(plan.readback,crew,()=>show('PILOT',plan.readback))}
  return ok;
 }
 async function radioSpeech(result,lang,role,key,s){
  {const done=await packedSpeech(role,key,s,lang);if(done!==null)return done}
  let line=lang==='id'?result.id:result.en;
  // Longer weather/traffic reports and explicit repeats retain the full details.
  if(!['weather','traffic','repeat'].includes(key)){
   const r=routeContext(s),id=lang==='id',who=call(s,!id),alt=number(s.altitude,0,60000),spd=number(s.speed,0,1000);
   const route=r.pair?(id?' Rute '+r.from+' ke '+r.to+'.':' Route '+r.from+' to '+r.to+'.'):'';
   const position=!s.ground&&alt!=null?(id?' Ketinggian '+alt+' kaki.':' Altitude '+alt+' feet.'):'';
   const speed=spd!=null?(id?' Kecepatan '+spd+' knot.':' Speed '+spd+' knots.'):'';
   const actions=id?{ready:'Siap berangkat.',climb:'Sudah mengudara.',cruise:'Memasuki jelajah.',approach:'Mendekati tujuan.',landed:'Sudah mendarat.',taxi:'Melakukan taxi.',parked:'Parkir selesai.',free:'Terbang bebas.',manual:'Kendali manual.',incident:'Melaporkan gangguan simulasi.',progress:'Laporan posisi.',deviation:r.offRoute?'Keluar jalur simulasi.':'Kembali ke jalur simulasi.'}:{ready:'Ready for simulated departure.',climb:'Airborne.',cruise:'Established in cruise.',approach:'Approaching destination.',landed:'On the ground.',taxi:'Taxiing.',parked:'Parked.',free:'Free flight.',manual:'Manual control.',incident:'Reporting a simulated incident.',progress:'Position report.',deviation:r.offRoute?'Off simulated route.':'Back on simulated route.'};
   if(role==='pilot')line=(id?r.station+' SIM, '+who+'. ':r.station+', '+who+'. ')+(actions[key]||'')+route+(key==='progress'||key==='cruise'||key==='climb'?position+speed:'');
   else{
    const ack=id?{ready:'Laporan siap berangkat diterima.',climb:'Laporan mengudara diterima.',cruise:'Jelajah tercatat.',approach:'Laporan pendekatan diterima.',landed:'Laporan pendaratan diterima.',taxi:'Posisi darat diterima.',parked:'Parkir tercatat.',incident:'Gangguan simulasi diterima. Pantau peringatan.',deviation:r.offRoute?'Periksa garis rute.':'Jalur simulasi kembali sesuai.',progress:'Posisi diterima.'}:{ready:'Departure report received.',climb:'Airborne report received.',cruise:'Cruise report received.',approach:'Approach report received.',landed:'Landing report received.',taxi:'Ground position received.',parked:'Parking report received.',incident:'Simulated incident received. Check game alerts.',deviation:r.offRoute?'Check your simulated route.':'Back on simulated route.',progress:'Position received.'};
    line=who+', '+r.station+' SIM. '+(ack[key]||(id?'Laporan diterima.':'Report received.'))+(key==='progress'&&r.remaining!=null?(id?' Sisa '+r.remaining+' kilometer.':' '+r.remaining+' kilometers remaining.'):'');
   }
  }
  if(role==='atc'&&key!=='repeat')lastSpoken={line,lang};
  if(key==='repeat'&&role==='atc'&&lastSpoken?.lang===lang)line=lastSpoken.line;
  return SkyAudio.speak?.(line,lang,role);
 }
 function transcript(role,line){
  const speaker=role==='p'?'PILOT':role==='id'?'KABIN · ID':role==='en'?'CABIN · EN':'ATC SIM',at=utc(Date.now());
  heard.unshift({speaker,line,at});if(heard.length>8)heard.pop();
  const row=document.createElement('div');row.className='radio-entry';const name=document.createElement('b');name.textContent=speaker+' · '+at;const message=document.createElement('span');message.textContent=line;row.append(name,message);$('radio-log').prepend(row);while($('radio-log').children.length>8)$('radio-log').lastChild.remove();
  $('radio-caption').textContent=speaker+' · '+line;$('radio-caption').hidden=false;
 }
 function setRadioStatus(x){voiceStatus=x;$('radio-state').textContent=x}
 function cancel(){epoch++;paActive=weatherPA=false;running=false;pending=null;cabinPending=null;SkyAudio.stopVoice();$('radio-caption').hidden=true;setRadioStatus(enabled?'STANDBY':'OFF')}
 function reset(keepHistory=false){cancel();watch=newWatch();phaseBefore=null;nextAuto=0;snap=null;lastAutoAt=-Infinity;lastOff=null;lastStation=null;cabinPending=null;phaseAt=0;nextCabin=0;lastIncident=-Infinity;announced.clear();if(!keepHistory){last=null;lastSpoken=null;heard=[];$('radio-log').replaceChildren()}}
 async function dialogue(job){
  if(!enabled||!snap?.active||document.hidden)return false;
  const key=['ready','climb','cruise','approach','landed','free','taxi','parked','incident'].includes(job.key)?phase(snap):job.key,repeat=key==='repeat';if(repeat&&!last||!repeat&&!pilots[key])return false;
  if(running){pending=job;return false}
  running=true;lastAutoAt=performance.now();const id=++epoch,lang=radioLang;setRadioStatus('TX / RX');
  const valid=()=>id===epoch&&enabled&&snap?.active&&!document.hidden;
  const initial=phase(snap),station=routeContext(snap).station;
  let fresh=null;if(key==='weather'&&snap.weather?.mode==='live'&&refreshWeather){try{fresh=Promise.resolve(refreshWeather()).catch(()=>{})}catch{}}
  if(!repeat){
   if(key==='weather'&&fresh)setRadioStatus('MEMUAT CUACA');
   const pilot=pilotReport(key,snap);transcript('p',pilot.id);await radioSpeech(pilot,lang,'pilot',key,snap);
   if(!valid())return false;
   await sleep(850);if(!valid())return false;
   if(fresh){await Promise.race([fresh,new Promise(r=>setTimeout(r,10000))]);if(!valid())return false}
  }
  // An old exchange must not announce a former phase as the aircraft crosses into the next.
  if(!repeat&&key!=='weather'&&key!=='traffic'&&(phase(snap)!==initial||routeContext(snap).station!==station)){
   running=false;nextAuto=performance.now()+RADIO_GAP;nextCabin=performance.now()+PA_GAP;if(!pending?.manual)pending={key:phase(snap),manual:false};setRadioStatus('STANDBY');return false;
  }
  // Capture data at RX, not the moment the pilot pressed PTT.
  const result=repeat?last:reply(key,snap);transcript('a',repeat?'ULANG • '+result.id:result.id);
  last=result;
  const spoken=await radioSpeech(result,lang,'atc',key,snap);if(!valid())return false;
  running=false;lastAutoAt=performance.now();nextAuto=lastAutoAt+RADIO_GAP;nextCabin=lastAutoAt+PA_GAP;const sound=SkyAudio.status();setRadioStatus(spoken===false&&sound.enabled&&sound.volume>0?'TEKS • SUARA TIDAK TERSEDIA':'STANDBY');
  setTimeout(()=>{if(id===epoch&&!running)$('radio-caption').hidden=true},4500);return true;
 }
 // One weather PA per episode, with a second call if conditions become severe.
 // Use the simulator's aircraft contact for turbulence. A regional forecast
 // alone does not imply turbulence or precipitation at cruise altitude.
 const conditions={
  rain:['hujan','rain'],snow:['salju','snow'],fog:['kabut','fog'],
  storm:['badai petir','thunderstorms']
 };
 let setBelts=null,paActive=false,weatherPA=false;
 function newWatch(){return {kind:null,since:0,level:0,clearSince:null,last:-Infinity}}
 let watch=newWatch();
 function cabinWeather(s){
  if(s.ground)return null;
  if(s.incident==='turbulensi CB')return 'turbulence';
  const w=s.weather,d=w?.data;
  if(!d||w.mode==='live'&&!currentWeather(s,Date.now()))return null;
  if(d.kind==='storm'||d.kind==='snow'||d.kind==='rain')return d.kind;
  if(d.code===45||d.code===48)return 'fog';
  return 'clear';
 }
 function monitorWeather(s,now){
  if(s.ground){if(watch.kind||watch.level)watch=newWatch();return null}
  const kind=cabinWeather(s);
  if(kind!==watch.kind){watch.kind=kind;watch.since=now}
  if(kind!=='clear')watch.clearSince=null;
  if(!kind)return null;
  if(kind==='clear'){
   if(watch.clearSince===null)watch.clearSince=now;
   if(now-watch.clearSince>=60000)watch.level=0;
   return null;
  }
  const level=kind==='storm'||kind==='turbulence'?2:1;
  if(now-watch.since<(kind==='turbulence'?0:2000)||level<=watch.level||now-watch.last<30000)return null;
  return {kind,level};
 }
 function weatherCabinReport(s,kind){
  const name=captain(s);
  const id=kind==='turbulence'?'Kita sedang mengalami turbulensi.':
   'Cuaca di wilayah yang kita lintasi berubah. Ada '+conditions[kind][0]+' di sekitar kita.';
  const en=kind==='turbulence'?'We are experiencing turbulence.':
   'The weather has changed. We have reports of '+conditions[kind][1]+' in the area.';
  return {
   id:'Bapak dan Ibu, ini Kapten'+(name?' '+name:'')+' berbicara. '+id+
      ' Mohon kembali ke tempat duduk masing-masing dan kenakan kembali sabuk pengaman. Terima kasih.',
   en:'This is your captain'+(name?', '+name:'')+', speaking. '+en+
      ' Please return to your seats and fasten your seat belts again. Thank you.'
  };
 }
 // A fixed recording cannot pronounce a player-chosen name. Prefer a local
 // device voice and keep the original audio packs as the offline fallback.
 async function cabinLine(msg,lang,kind,clips,valid){
  transcript(lang,msg[lang]);
  if(await SkyAudio.speak?.(msg[lang],lang,'cabin'))return true;
  if(!valid()||!SkyAudio.say)return false;
  const id=lang==='id';
  if(kind&&kind!=='turbulence'){
   await SkyAudio.say([kind],id?'atc-id':'control');
   if(!valid())return false;
  }
  const ids=kind?['weatherSeats']:clips;
  if(ids)await SkyAudio.say(ids,id?'cabin-id':'cabin');
  return false;
 }
 async function announceCabin(alert=null){
  const kind=alert?.kind,p=phase(snap);
  const msg=kind?weatherCabinReport(snap,kind):cabinReport(snap);
  if(!msg||!cabin||!auto||!enabled||!snap.active)return;
  if(alert){
   watch.level=alert.level;watch.last=performance.now();setBelts?.();
   // Do not follow the weather warning with a second generic greeting.
   if(cabinPending){announced.add(cabinPending);cabinPending=null}
  }else announced.add(p);
  running=paActive=true;weatherPA=!!alert;
  const id=++epoch,valid=()=>id===epoch&&enabled&&auto&&cabin&&snap?.active&&!document.hidden&&(!kind||!snap.ground);
  setRadioStatus(kind?'PA KAPTEN · SABUK ON':'PA KABIN · ID / EN');
  SkyAudio.cabinChime?.();
  const clips=kind?null:p==='free'?['welcomeany']:window.SkyRadioVoice?.cabin(p,code(snap.route?.to));
  let complete=false;
  try{
   await sleep(500);if(!valid())return;
   const spokenId=await cabinLine(msg,'id',kind,clips,valid);
   if(!valid())return;
   await sleep(spokenId?650:3200);if(!valid())return;
   const spokenEn=await cabinLine(msg,'en',kind,clips,valid);
   complete=spokenId&&spokenEn;
  }finally{
   if(id===epoch){
    running=paActive=weatherPA=false;
    nextAuto=Math.max(nextAuto,performance.now()+PA_GAP);nextCabin=performance.now()+RADIO_GAP;
    const sound=SkyAudio.status();
    if(kind&&!complete)$('radio-caption').textContent='KAPTEN · '+msg.id;
    setRadioStatus(!complete&&sound.enabled&&sound.volume>0?'NAMA DI TEKS · CEK SUARA LOKAL ID/EN':'STANDBY');
    setTimeout(()=>{if(id===epoch&&!running)$('radio-caption').hidden=true},kind?8500:4500);
   }
  }
 }
 function update(s){
  snap=s;if(!s.active||document.hidden){if(running||pending||cabinPending)cancel();return}
  const p=phase(s),r=routeContext(s),now=performance.now();
  if(weatherPA&&s.ground)cancel();
  const alert=monitorWeather(s,now);
  const first=phaseBefore===null,phaseChanged=p!==phaseBefore,changed=phaseChanged||r.station!==lastStation,routeChanged=lastOff!==null&&lastOff!==r.offRoute;
  if(changed){
   phaseBefore=p;lastStation=r.station;phaseAt=first?now-PHASE_SETTLE:now;
   if(auto&&enabled&&!pending?.manual){
    // Coalesce rapid taxi/phase/station changes. A real incident can break routine radio silence.
    if(p!=='incident'||now-lastIncident>=90000)pending={key:p,manual:false};
    else pending=null;
   }
   if(phaseChanged)cabinPending=auto&&cabin&&enabled&&s.incident!=='turbulensi CB'&&!announced.has(p)&&cabinReport(s)?p:null;
  }else if(auto&&enabled&&!pending?.manual&&!s.ground&&p!=='incident'){
   if(routeChanged&&r.pair&&!pending)pending={key:'deviation',manual:false};
   else if(!pending&&now-lastAutoAt>=CRUISE_GAP)pending={key:'progress',manual:false};
  }
  // Just changing the autopilot or crossing a progress percentage isn't a radio call.
  // Manual requests may bypass routine silence, but never interrupt another transmission.
  lastOff=r.offRoute;
  const sound=SkyAudio.status(),ready=!sound.enabled||sound.volume===0||sound.active&&sound.context==='running';
  if(!enabled||running)return;
  if(pending?.manual){const want=pending;pending=null;dialogue(want);return}
  if(ready&&alert&&auto&&cabin&&(!s.incident||s.incident==='turbulensi CB')){
   announceCabin(alert);return;
  }
  if(!ready||now-phaseAt<PHASE_SETTLE)return;
  if(pending?.key==='incident'&&now-lastIncident>=90000){lastIncident=now;const want=pending;pending=null;dialogue(want);return}
  if(cabinPending&&cabin&&now>=nextCabin&&(!pending||['progress','deviation'].includes(pending.key)||now<nextAuto)){
   cabinPending=null;announceCabin();return;
  }
  if(pending&&now>=nextAuto){const want=pending;pending=null;dialogue(want)}
 }
 function notify(key){if(key==='manual')return;if(auto&&enabled&&snap?.active&&pilots[key]&&!pending?.manual)pending={key,manual:false}}
 function request(key){if(enabled&&snap?.active&&(pilots[key]||key==='repeat'&&last)){pending={key,manual:true};nextAuto=0}}
 function configure(o){refreshWeather=o?.refreshWeather||null;setBelts=o?.setBelts||null}
 function open(tab){
  for(const b of document.querySelectorAll('[data-sys-tab]')){const on=b.dataset.sysTab===tab;b.setAttribute('aria-selected',String(on));b.classList.toggle('on',on)}
  for(const body of document.querySelectorAll('[data-sys-body]'))body.hidden=body.dataset.sysBody!==tab;
 }
 function init(){
  for(const b of document.querySelectorAll('[data-light]'))b.addEventListener('click',()=>setLight(b.dataset.light,!lights[b.dataset.light]));
  $('lights-all').addEventListener('click',()=>{Object.keys(lights).forEach(k=>lights[k]=true);paint()});
  $('lights-default').addEventListener('click',()=>{Object.assign(lights,DEFAULT);paint()});
  for(const b of document.querySelectorAll('[data-sys-tab]'))b.addEventListener('click',()=>open(b.dataset.sysTab));
  $('radio-enable').addEventListener('click',()=>{enabled=!enabled;if(!enabled)cancel();else if(auto&&snap?.active)pending={key:phase(snap),manual:false};try{localStorage.setItem('skyways-radio-enabled',enabled?'on':'off')}catch{}paint()});
  $('radio-auto').addEventListener('click',()=>{auto=!auto;if(!auto){if(paActive)cancel();pending=null;cabinPending=null;}else if(snap?.active)pending={key:phase(snap),manual:false};try{localStorage.setItem('skyways-radio-auto',auto?'on':'off')}catch{}paint()});
  $('cabin-enable').addEventListener('click',()=>{cabin=!cabin;if(!cabin){if(paActive)cancel();cabinPending=null;}else if(auto&&snap?.active&&!announced.has(phase(snap))&&cabinReport(snap))cabinPending=phase(snap);try{localStorage.setItem('skyways-cabin-enabled',cabin?'on':'off')}catch{}paint()});
  $('radio-lang').addEventListener('click',()=>{radioLang=radioLang==='en'?'id':'en';try{localStorage.setItem('skyways-radio-lang',radioLang)}catch{}paint()});
  $('radio-ptt').addEventListener('click',()=>request(snap?phase(snap):'ready'));$('radio-weather').addEventListener('click',()=>request('weather'));
  $('radio-repeat').addEventListener('click',()=>request('repeat'));$('radio-traffic').addEventListener('click',()=>request('traffic'));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});window.addEventListener('pagehide',cancel);
  paint();open('fcu');
 }
 window.SkySystems={init,configure,flags,lights,setLight,phase,reply,pilotReport,cabinReport,cleanPilot,routeContext,weatherReport,trafficReport,update,notify,reset,cancel,open,status:()=>({enabled,auto,cabin,radioLang,pilotName:captain(snap||{}),running,pending:pending?.key||null,phase:phaseBefore,last,voiceStatus,heard:heard.slice()})};
})();
