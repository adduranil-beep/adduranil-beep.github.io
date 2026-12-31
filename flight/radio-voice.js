/* Skyways radio phraseology planner. Turns the simulator snapshot into ordered clip
   ids for the bundled neural voice packs (radio/*.bin). Only values present in the
   game are spoken; anything unknown is left out. Fictional game radio, not real ATC. */
'use strict';
(() => {
 const PLACE={CGK:'jakarta',HLP:'halim',DPS:'bali',SUB:'surabaya',UPG:'makassar',KNO:'medan',YIA:'yogyakarta',JOG:'yogyakarta',SRG:'semarang',SOC:'solo',BDO:'bandung',BPN:'balikpapan',PLM:'palembang',PDG:'padang',PKU:'pekanbaru',BTH:'batam',LOP:'lombok',MDC:'manado',PNK:'pontianak',BDJ:'banjarmasin',DJJ:'jayapura',AMQ:'ambon',KOE:'kupang',BTJ:'aceh',SIN:'singapore',KUL:'kualalumpur',BKK:'bangkok',HKG:'hongkong',MNL:'manila',SYD:'sydney',MEL:'melbourne',PER:'perth',NRT:'tokyo',HND:'tokyo',ICN:'seoul',DXB:'dubai',DOH:'doha',JED:'jeddah',LHR:'london',AMS:'amsterdam'};
 const has=v=>typeof v==='number'&&Number.isFinite(v);
 const pad=(n,w=3)=>String(n).padStart(w,'0');
 const ten=d=>{const n=Math.round(d/10)*10%360;return n<=0?360:n};
 function level(ft){if(!has(ft)||ft<250)return [];if(ft>=9750)return ['fl'+Math.min(460,Math.max(100,Math.round(ft/1000)*10))];return ['ft'+Math.max(500,Math.round(ft/500)*500)]}
 // Choose the runway end in use from the aircraft heading; silent when ambiguous.
 function runway(pair,heading){
  if(typeof pair!=='string'||!has(heading))return [];
  for(const end of pair.split('/')){const m=/^(\d{2})([LRC]?)$/.exec(end);if(!m||+m[1]<1||+m[1]>36)continue;
   const d=Math.abs(((+m[1]*10-heading)%360+540)%360-180);if(d<=35)return ['rwy'+m[1],...(m[2]?[m[2]]:[])]}
  return [];
 }
 function wind(d){
  if(!d||!has(d.wind))return [];const kt=Math.round(d.wind);if(kt<1)return ['calm'];
  const speed='kt'+Math.min(40,kt);if(d.windVariable)return ['variable',speed];
  return has(d.windDir)&&d.windDirectionKnown!==false?['w'+pad(ten(d.windDir)),speed]:[];
 }
 function sky(d){if(!d)return [];const c=d.code;if(d.kind==='storm'||c>=95)return ['storm'];if(c>=71&&c<=77||c===85||c===86)return ['snow'];if(d.kind==='rain'||c>=51&&c<=82)return ['rain'];if(c===45||c===48)return ['fog'];return has(c)?[c>=2?'cloudy':'clear']:[]}
 function visibility(d){if(!d||!has(d.vis))return [];const km=d.vis/1000;return [km>=9.5?'vis10':'vis'+Math.max(1,Math.round(km))]}
 function station(s){const [a,b]=s.station==='EN ROUTE'?['','control']:String(s.station||'').split(' ');const f=String(b||'').toLowerCase();return {name:PLACE[a]||null,facility:['tower','ground','approach','control'].includes(f)?f:'control'}}
 /** Exchange = pilot call, controller answer and optional pilot read-back. */
 function exchange(key,s){
  const st=station(s);
  // Take-off and landing belong to Tower even while the HUD still shows Ground.
  if((key==='ready'||key==='landed')&&st.facility==='ground')st.facility='tower';
  const who=[...(st.name?['n_'+st.name]:[]),st.facility,'call'],alt=level(s.altitude),hdg=has(s.heading)?['hdg'+pad(ten(s.heading))]:[],rw=runway(s.runway,s.heading),w=wind(s.weather);
  const E={
   ready:[[...who,'ready'],['call',...w,...rw,'takeoff'],['r_takeoff',...rw,'callend']],
   climb:[[...who,...(alt.length?['airborne',...alt]:[]),'climbing'],['call','climb'],['r_climb','callend']],
   cruise:[[...who,...(alt.length?['maintaining',...alt]:['position'])],['call',...(alt.length?['maintain',...alt]:['posok'])],['maintaining',...alt,'callend']],
   approach:[[...who,...(alt.length?['inbound',...alt]:[])],['call','contapp',...w],['r_approach','callend']],
   landed:[[...who,'onground'],['call','vacate'],['r_wilco','callend']],
   taxi:[[...who,'taxiing'],['call','taxi'],['r_roger','callend']],
   parked:[[...who,'onstand'],['call','goodday'],['r_day']],
   free:[[...who,...(alt.length?['passing',...alt]:[]),...hdg],['call','nav'],['r_nav','callend']],
   incident:[['panpan','call','problem'],['call','pan'],['r_standby','callend']],
   progress:[[...who,'position',...alt,...hdg],['call','posok'],null],
   deviation:s.offRoute?[[...who,'deviating'],['call','report'],['r_wilco','callend']]:[[...who,'backtrack'],['call','thanks'],null],
   weather:[[...who,'reqwx'],['call',...(s.weather?[...w,...visibility(s.weather),...sky(s.weather)]:['nowx'])],s.weather?['r_copied','callend']:['r_roger','callend']],
   traffic:[[...who,'reqtfc'],['call',...(!s.traffic?.available?['untfc']:!(s.traffic.count>0)?['notfc']:has(s.traffic.nearest)?['tfc','nm'+Math.min(40,Math.max(1,Math.round(s.traffic.nearest)))]:['posok'])],['r_roger','callend']]
  }[key];
  return E?{pilot:E[0],atc:E[1],readback:E[2],desk:st.facility==='tower'||st.facility==='ground'?'tower':'control'}:null;
 }
 function cabin(phase,code){
  const to=PLACE[code]?['c_'+PLACE[code]]:['ourdest'];
  return {ready:code?['welcome',...to,'belt']:['welcomeany','belt'],cruise:['cruise',...to],approach:['approach',...to,'seats'],landed:['landed',...to,'remain'],parked:['parked'],incident:['calm']}[phase]||null;
 }
 // Readable caption for exactly what is spoken.
 const TEXT={call:'Skyways 21,',callend:'Skyways 21.',L:'left,',R:'right,',C:'center,',ready:'holding short, ready for departure.',airborne:'airborne, passing',climbing:'climbing.',maintaining:'maintaining',inbound:'inbound for landing, passing',onground:'is on the ground.',taxiing:'taxiing.',onstand:'on stand, shutting down engines.',panpan:'Pan-pan, pan-pan, pan-pan.',problem:'we have a technical problem, stand by.',position:'position report,',passing:'passing',deviating:'deviating from track.',backtrack:'back on track.',reqwx:'request latest weather information.',reqtfc:'request traffic information.',r_takeoff:'Cleared for take-off,',r_climb:'Continue climb,',r_approach:'Continue approach,',r_wilco:'Wilco,',r_roger:'Roger,',r_nav:'Own navigation,',r_day:'Thank you, good day.',r_standby:'Standing by,',r_copied:'Weather copied, thank you.',calm:'wind is calm.',variable:'wind variable,',vis10:'Visibility 10 km or more.',storm:'Thunderstorms reported.',rain:'Rain reported.',fog:'Fog reported.',snow:'Snow reported.',cloudy:'Cloudy.',clear:'Sky clear.',nowx:'latest weather is not available at this time.',tfc:'traffic in your vicinity, nearest contact,',notfc:'no reported traffic.',untfc:'traffic information is not available at this time.',takeoff:'cleared for take-off.',climb:'radar contact. Continue climb.',maintain:'radar contact. Maintain',contapp:'radar contact. Continue approach.',roger:'roger.',vacate:'welcome. Vacate the runway when able.',taxi:'roger. Continue taxi to the gate, caution ground vehicles.',goodday:'roger. Good day.',nav:'radar contact. Resume own navigation.',pan:'roger your pan-pan. Say intentions when able.',posok:'roger, position received.',report:'roger. Report back on track.',thanks:'roger, thank you.',tower:'Tower,',ground:'Ground,',approach:'Approach,',control:'Control,'};
 const TEXT_ID={"call":"Skyways 21,","callend":"Skyways 21.","L":"kiri,","R":"kanan,","C":"tengah,","calm":"angin tenang.","variable":"angin berubah-ubah,","vis10":"Jarak pandang 10 km atau lebih.","storm":"Dilaporkan badai petir.","rain":"Dilaporkan hujan.","fog":"Dilaporkan kabut.","snow":"Dilaporkan salju.","cloudy":"Berawan.","clear":"Langit cerah.","nowx":"cuaca terbaru belum tersedia saat ini.","tfc":"ada lalu lintas di sekitar Anda, jarak terdekat","notfc":"tidak ada lalu lintas yang dilaporkan.","untfc":"informasi lalu lintas belum tersedia saat ini.","takeoff":"diizinkan lepas landas.","climb":"kontak radar. Lanjutkan menanjak.","maintain":"kontak radar. Pertahankan","contapp":"kontak radar. Lanjutkan pendekatan.","roger":"diterima.","vacate":"selamat datang. Kosongkan landasan bila memungkinkan.","taxi":"diterima. Lanjutkan taxi ke gate, hati-hati kendaraan darat.","goodday":"diterima. Selamat beristirahat.","nav":"kontak radar. Lanjutkan navigasi sendiri.","pan":"pan-pan diterima. Sampaikan rencana Anda bila memungkinkan.","posok":"posisi diterima.","report":"diterima. Laporkan bila sudah kembali ke jalur.","thanks":"diterima, terima kasih.","tower":"Tower,","ground":"Ground,","approach":"Approach,","control":"Control,","ready":"di posisi tunggu, siap berangkat.","airborne":"sudah mengudara, melewati","climbing":"menanjak.","maintaining":"mempertahankan","inbound":"menuju pendaratan, melewati","onground":"sudah mendarat.","taxiing":"melakukan taxi.","onstand":"sudah parkir, mematikan mesin.","panpan":"Pan-pan, pan-pan, pan-pan.","problem":"kami mengalami gangguan teknis, mohon tunggu.","position":"laporan posisi,","passing":"melewati","deviating":"keluar dari jalur.","backtrack":"sudah kembali ke jalur.","reqwx":"meminta informasi cuaca terbaru.","reqtfc":"meminta informasi lalu lintas.","r_takeoff":"Diizinkan lepas landas,","r_climb":"Lanjut menanjak,","r_approach":"Lanjutkan pendekatan,","r_wilco":"Siap, laksanakan,","r_roger":"Diterima,","r_nav":"Navigasi sendiri,","r_day":"Terima kasih, selamat bertugas.","r_standby":"Menunggu,","r_copied":"Cuaca diterima, terima kasih."};
 function text(ids,lang='en'){const id=lang==='id',T=id?TEXT_ID:TEXT;return ids.map(k=>{let m;if(T[k])return T[k];if(m=/^n_(.+)$/.exec(k))return m[1][0].toUpperCase()+m[1].slice(1);if(m=/^rwy(\d+)$/.exec(k))return (id?'landasan ':'runway ')+m[1];if(m=/^fl(\d+)$/.exec(k))return 'FL'+m[1]+',';if(m=/^ft(\d+)$/.exec(k))return m[1]+(id?' kaki,':' ft,');if(m=/^hdg(\d+)$/.exec(k))return (id?'arah ':'heading ')+m[1]+',';if(m=/^w(\d+)$/.exec(k))return (id?'angin ':'wind ')+m[1]+'°';if(m=/^kt(\d+)$/.exec(k))return m[1]+' kt.';if(m=/^vis(\d+)$/.exec(k))return (id?'Jarak pandang ':'Visibility ')+m[1]+' km.';if(m=/^nm(\d+)$/.exec(k))return m[1]+' NM.';return ''}).filter(Boolean).join(' ').replace(/,$/,'.')}
 const api=Object.freeze({PLACE,exchange,cabin,text,level,runway,wind});
 if(typeof module!=='undefined')module.exports=api;else window.SkyRadioVoice=api;
})();
