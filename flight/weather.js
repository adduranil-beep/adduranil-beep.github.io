/* Skyways weather: latest model + optional airport METAR, explicit timestamps.
   Travel-game visuals only; no GPS, tracking, credentials, or aviation guidance. */
'use strict';
(() => {
 const $=id=>document.getElementById(id), clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const FIELDS='temperature_2m,is_day,weather_code,cloud_cover,precipitation,rain,showers,snowfall,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility';
 const LEVELS=[1000,975,925,850,700,600,500,400,300,250,200,150,100];
 const HOURLY=['cape','freezing_level_height',...LEVELS.flatMap(p=>['cloud_cover_'+p+'hPa','geopotential_height_'+p+'hPa','wind_speed_'+p+'hPa','wind_direction_'+p+'hPa'])].join(',');
 const NATIVE=location.hostname==='appassets.androidplatform.net';
 const CACHE=new Map(),METARS=new Map();
 const MOVE_KM=15,MIN_MS=12000,REFRESH_MS=300000;let callbacks=null,mode='live',current=null,sampleLoc=null,status='offline',requestId=0,controller=null,lastReq=-Infinity,lastLoc=null,pending=false,refreshTimer=0,backoffUntil=0,metarNext=0;
 const lonDelta=(a,b)=>((a-b+180)%360+360)%360-180;
 function distance(a,b){if(!a||!b)return Infinity;const x=rad(b.lat-a.lat),y=rad(lonDelta(b.lon,a.lon));const q=Math.sin(x/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(y/2)**2;return 12742*Math.asin(Math.sqrt(clamp(q,0,1)))}
 function locationFor(p,ap,local,label){
  const pos=p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)?p:ap?{lat:ap[4],lon:ap[5]}:{lat:-6.13,lon:106.66};
  const near=local&&ap&&distance(pos,{lat:ap[4],lon:ap[5]})<=10,icao=near&&/^[A-Z]{4}$/.test(ap[6])?ap[6]:'';
  return {...pos,icao,station:icao?{lat:ap[4],lon:ap[5]}:null,key:icao?'airport:'+icao:'area',label:near?ap[0]+' • '+ap[1]:label||'Area penerbangan'};
 }
 function shouldRequest(loc,previous,elapsed,force=false){return !previous||elapsed>=MIN_MS&&(force||loc.key!==previous.key||distance(loc,previous)>=MOVE_KM||elapsed>=REFRESH_MS)}
 function blend(a,b,t){if(!a||t>=1)return b;const q=clamp(t,0,1),r={...b,kind:q<.5?a.kind:b.kind,code:q<.5?a.code:b.code};for(const k of ['cloud','vis','wind','gust','precip','snow'])r[k]=num(a[k])+(num(b[k])-num(a[k]))*q;r.windDir=(num(a.windDir)+lonDelta(num(b.windDir),num(a.windDir))*q+360)%360;return r}

 const num=(x,d=0)=>typeof x==='number'&&Number.isFinite(x)?x:d;
 const rad=x=>x*Math.PI/180,deg=x=>x*180/Math.PI;
 const sunPos=(lat,lon,ms=Date.now())=>{
  // Approximate astronomical solar position for scenery lighting, using UTC.
  const d=new Date(ms),n=Math.floor((Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate())-Date.UTC(d.getUTCFullYear(),0,0))/86400000);
  const hr=d.getUTCHours()+d.getUTCMinutes()/60+d.getUTCSeconds()/3600,g=2*Math.PI*(n-1+(hr-12)/24)/365;
  const dec=.006918-.399912*Math.cos(g)+.070257*Math.sin(g)-.006758*Math.cos(2*g)+.000907*Math.sin(2*g)-.002697*Math.cos(3*g)+.00148*Math.sin(3*g);
  const eq=229.18*(.000075+.001868*Math.cos(g)-.032077*Math.sin(g)-.014615*Math.cos(2*g)-.040849*Math.sin(2*g));
  const ha=rad(((hr*60+eq+4*lon)%1440+1440)%1440/4-180),l=rad(lat);
  const elev=Math.asin(clamp(Math.sin(l)*Math.sin(dec)+Math.cos(l)*Math.cos(dec)*Math.cos(ha),-1,1));
  const az=(Math.atan2(Math.sin(ha),Math.cos(ha)*Math.sin(l)-Math.tan(dec)*Math.cos(l))+Math.PI)%(Math.PI*2);
  return {elevation:deg(elev),azimuth:deg(az)};
 };
 function description(code){
  if(code===0)return 'Cerah';if(code===1)return 'Cerah berawan';if(code===2)return 'Berawan sebagian';if(code===3)return 'Mendung';if(code===45||code===48)return 'Berkabut';if(code>=51&&code<=57)return 'Gerimis';if(code>=61&&code<=67)return 'Hujan';if(code>=71&&code<=77)return 'Salju';if(code>=80&&code<=82)return 'Hujan lokal';if(code===85||code===86)return 'Hujan salju';if(code>=95)return 'Badai petir';return 'Cuaca berubah';
 }
 function precipitationKind(code){return code>=95?'storm':(code>=71&&code<=77||code===85||code===86)?'snow':(code>=51&&code<=67||code>=80&&code<=82)?'rain':'none'}
 function normalized(loc){if(!loc||!Number.isFinite(loc.lat)||!Number.isFinite(loc.lon)||Math.abs(loc.lat)>90||Math.abs(loc.lon)>180)return null;return {lat:Math.round(loc.lat*100)/100,lon:Math.round(loc.lon*100)/100,label:String(loc.label||'Lokasi rute').slice(0,80),icao:/^[A-Z]{4}$/.test(loc.icao||'')?loc.icao:'',key:loc.key||loc.label||'area',station:loc.station||null}}
 // Knots and meteorological FROM direction; interpolate vectors (not angles).
 function vectorWind(speed,from){
  const r=rad(num(from)),v=clamp(num(speed),0,230);return {east:-v*Math.sin(r),north:-v*Math.cos(r)}
 }
 function windResult(east,north,source){const speed=Math.hypot(east,north);return {east,north,speed,from:speed<.05?0:(deg(Math.atan2(-east,-north))+360)%360,source}}
 function windAt(d,z){
  const surface=vectorWind(d?.wind,d?.windDir),v=d?.vertical,ground=v?.ground??0,rows=v?.winds||[];
  if(!rows.length||!Number.isFinite(z))return windResult(surface.east,surface.north,d?.source==='manual'?'SIM':'EST PERMUKAAN');
  if(z<=ground+10)return windResult(surface.east,surface.north,d.source==='METAR'?'METAR':'MODEL PERMUKAAN');
  const points=[{z:ground+10,...surface},...rows.filter(r=>r.z>ground+10)];
  for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i];if(z<=b.z){const t=clamp((z-a.z)/(b.z-a.z||1),0,1);return windResult(a.east+(b.east-a.east)*t,a.north+(b.north-a.north)*t,'MODEL INTERP')}}
  const last=points[points.length-1];return windResult(last.east,last.north,'MODEL TERDEKAT')
 }
 // Geographic wind TO components, rotated into the game's runway axes.
 function localWind(w,heading=0){const h=rad(heading),e=w.east*.514444,n=w.north*.514444;return {x:e*Math.cos(h)-n*Math.sin(h),z:-e*Math.sin(h)-n*Math.cos(h)}}
 function cloudWidth(layer,variation=1){const thick=Math.max(80,layer.top-layer.base),cover=clamp(layer.cover/100,0,1);return clamp(thick*(2.1+cover*2.6)*clamp(variation,.65,1.45),350,10500)}
 // Gridded forecast columns, not a measured cloud radar volume. Heights are MSL.
 function verticalData(payload,at){
  const h=payload?.hourly;if(!Array.isArray(h?.time)||!h.time.length)return null;
  let i=-1,gap=Infinity,lo=-1,hi=-1;
  h.time.forEach((t,j)=>{if(!Number.isFinite(t))return;const ms=t*1000,d=Math.abs(ms-at);if(d<gap){i=j;gap=d}if(ms<=at&&(lo<0||t>h.time[lo]))lo=j;if(ms>=at&&(hi<0||t<h.time[hi]))hi=j});
  if(i<0||gap>90*60000)return null;
  if(lo<0||hi<0||h.time[hi]-h.time[lo]>7200)lo=hi=i;
  const frac=lo===hi?0:clamp((at/1000-h.time[lo])/(h.time[hi]-h.time[lo]),0,1);
  const value=k=>{const a=h[k]?.[lo],b=h[k]?.[hi];return Number.isFinite(a)&&Number.isFinite(b)?a+(b-a)*frac:Number.isFinite(h[k]?.[i])?h[k][i]:null};
  const ground=clamp(num(payload.elevation,0),-500,6000),rows=[],winds=[];
  for(const p of LEVELS){
   const z=value('geopotential_height_'+p+'hPa'),c=value('cloud_cover_'+p+'hPa');if(!Number.isFinite(z)||z<ground-50||z>22000)continue;
   if(Number.isFinite(c))rows.push({z,c:clamp(c,0,100)});
   const sk='wind_speed_'+p+'hPa',dk='wind_direction_'+p+'hPa',sa=h[sk]?.[lo],da=h[dk]?.[lo],sb=h[sk]?.[hi],db=h[dk]?.[hi];
   if([sa,da,sb,db].every(Number.isFinite)){const a=vectorWind(sa,da),b=vectorWind(sb,db);winds.push({z,east:a.east+(b.east-a.east)*frac,north:a.north+(b.north-a.north)*frac})}
   else if(Number.isFinite(h[sk]?.[i])&&Number.isFinite(h[dk]?.[i]))winds.push({z,...vectorWind(h[sk][i],h[dk][i])})
  }
  rows.sort((a,b)=>a.z-b.z);winds.sort((a,b)=>a.z-b.z);if(rows.length<3&&!winds.length)return null;
  // Include thin/scattered layers instead of dropping model cloud fractions of 15–25%.
  const threshold=15,layers=[];let band=null;
  function edge(a,b){return a.z+(b.z-a.z)*clamp((threshold-a.c)/(b.c-a.c||1),0,1)}
  rows.forEach((r,j)=>{const prev=rows[j-1];if(r.c>=threshold){if(!band)band={base:Math.max(ground,prev?edge(prev,r):r.z-150),top:r.z,cover:r.c};band.top=r.z;band.cover=Math.max(band.cover,r.c)}
   else if(band){band.top=edge(prev,r);layers.push(band);band=null}});
  if(band){band.top=Math.max(band.base+100,band.top);band.open=true;layers.push(band)}
  return {source:'MODEL',time:lo===hi?h.time[i]*1000:at,validFrom:h.time[lo]*1000,validTo:h.time[hi]*1000,ground,layers:layers.map(l=>({...l,top:Math.max(l.base+80,l.top)})),winds,cape:value('cape'),freezing:value('freezing_level_height')};
 }
 function observedLayers(m){
  const cover={FEW:20,SCT:45,BKN:78,OVC:100};const out=[];
  for(const c of Array.isArray(m.clouds)?m.clouds:[]){if(Number.isFinite(c.base)&&c.base>=0&&cover[c.cover])out.push({agl:c.base*.3048,cover:cover[c.cover],cb:/CB/.test(String(c.type||''))})}
  // Some JSON responses omit cloud type; the METAR raw observation can include CB.
  const raw=String(m.rawOb||'');for(const q of raw.matchAll(/\b(FEW|SCT|BKN|OVC)(\d{3})(CB|TCU)?\b/g)){
   const agl=Number(q[2])*100*.3048,c=out.find(x=>Math.abs(x.agl-agl)<1);if(c)c.cb||=q[3]==='CB';else out.push({agl,cover:cover[q[1]],cb:q[3]==='CB'})}
  return out.sort((a,b)=>a.agl-b.agl)
 }
 function resolveProfile(d,datum=0){
  const v=d.vertical,ground=v?.ground??datum,model=!!v,wet=['rain','storm','snow'].includes(d.kind);
  let layers=(v?.layers||[]).map(l=>({...l,source:'MODEL'}));
  // Reported cloud bases are AGL; convert using the actual game airport datum,
  // never treat an observed base as an observed cloud top.
  for(const o of d.observed||[]){const base=(Number.isFinite(d.stationElevation)?d.stationElevation:datum)+o.agl;let match=layers.find(l=>base>=l.base-650&&base<=l.top+250);
   if(match){match.base=base;match.top=Math.max(match.top,base+80);match.cover=Math.max(match.cover,o.cover);match.source='METAR BASE + MODEL';match.cb||=o.cb}
   else layers.push({base,top:base+Math.max(200,Math.min(1100,o.cover*10)),cover:o.cover,cb:o.cb,source:'METAR BASE + EST'})}
  // Unsupported/sparse columns retain clearly labelled illustrative clouds.
  if(!layers.length&&(d.cloud>5||wet)){
   if(wet)layers.push({base:ground+450,top:ground+Math.min(4500,900+Math.max(0,d.cloud)*26),cover:Math.max(55,d.cloud),source:'EST'});
   else if(!model)layers.push({base:ground+900,top:ground+1800,cover:d.cloud,source:'EST'});
  }
  layers.sort((a,b)=>a.base-b.base);
  const convective=d.kind==='storm'||layers.some(l=>l.cb);
  let cb=null;
  if(convective){
   const seed=layers.find(l=>l.cb)||layers[0],base=seed?.base??ground+750;
   // CAPE does not measure cloud diameter. It only drives an illustrative cell
   // size; top uses a deep model column when available, otherwise an estimate.
   const deep=layers.find(l=>l.top-l.base>=4500&&l.base<=base+1200);
   const top=deep?Math.max(base+1000,deep.top):Math.min(18500,Math.max(base+5000,ground+10000+clamp(num(v?.cape,600),0,3500)*1.4));
   cb={base,top,diameter:clamp((top-base)*.72+Math.sqrt(Math.max(0,num(v?.cape,600)))*48,2500,15000),cover:seed?.cover??65,source:deep?'MODEL + EST UKURAN':'EST',open:!!deep?.open};
   if(seed)seed.cb=true;
  }
  let rainTop=null;
  if(wet){const cloudTop=(d.kind==='storm'&&cb?cb.top:layers[0]?.top)??ground+2200;
   // Freezing height is NOT a measured precipitation top. Below this visual
   // limit use liquid rain; above it no liquid-rain streaks. Snow is separate.
   rainTop=Math.max(ground,Math.min(cloudTop,d.kind==='snow'?cloudTop:Number.isFinite(v?.freezing)?v.freezing+200:ground+3500));
  }
  return {ground,layers,cb,rainTop,source:model?'MODEL':'EST',time:v?.time??null,freezing:v?.freezing??null}
 }
 function rainAt(profile,z){return Number.isFinite(profile?.rainTop)&&Number.isFinite(z)?clamp((profile.rainTop-z)/180,0,1):0}
 function profileText(d,datum=0){
  const p=resolveProfile(d,datum),ft=m=>Math.round(m*3.28084/100)*100+' ft';
  const range=l=>ft(l.base)+'–'+(l.open?'≥':'')+ft(l.top);
  const text=p.layers.slice(0,3).map(l=>range(l)+' ('+l.source+') Ø~'+(cloudWidth(l)/1000).toFixed(1)+' km EST');
  return (text.length?'Awan MSL '+text.join(' · '):'Lapisan awan: belum terukur')+(p.cb?' • CB '+range(p.cb)+' · lebar ~'+(p.cb.diameter/1000).toFixed(1)+' km (EST)':'')+(p.rainTop!==null?' • '+(d.kind==='snow'?'Salju':'Hujan cair')+' ≤ '+ft(p.rainTop)+' (EST)':'')+' • '+(p.time?new Date(p.time).toISOString().slice(11,16)+' UTC model':'profil ilustratif')
 }
 function modelData(payload,now=Date.now()){
  const d=payload&&payload.current;if(!d||!Number.isFinite(d.time)||!Number.isFinite(d.weather_code))throw Error('Data cuaca tidak lengkap');
  const age=now-d.time*1000;if(age< -15*60000||age>45*60000)throw Error('Data model kedaluwarsa');
  const code=clamp(Math.round(d.weather_code),0,99),kind=precipitationKind(code);
  return {source:'model',vertical:verticalData(payload,d.time*1000),time:d.time*1000,modelTime:d.time*1000,timezone:payload.timezone||'UTC',offset:num(payload.utc_offset_seconds),code,kind,cloud:clamp(num(d.cloud_cover,0),0,100),temp:Number.isFinite(d.temperature_2m)?d.temperature_2m:null,precip:Math.max(0,num(d.precipitation)),snow:Math.max(0,num(d.snowfall)),wind:clamp(num(d.wind_speed_10m),0,160),windDir:((num(d.wind_direction_10m)%360)+360)%360,gust:clamp(num(d.wind_gusts_10m,num(d.wind_speed_10m)),0,200),vis:clamp(num(d.visibility,15000),80,80000),day:d.is_day===1};
 }
 function metarData(payload,loc,base,now=Date.now()){
  if(!Array.isArray(payload)||!loc.icao)return null;
  const m=payload.filter(x=>x&&x.icaoId===loc.icao&&Number.isFinite(x.obsTime)).sort((a,b)=>b.obsTime-a.obsTime)[0];
  if(!m||now-m.obsTime*1000>90*60000||m.obsTime*1000-now>10*60000)return null;
  const cover={SKC:0,CLR:0,CAVOK:0,NSC:0,NCD:0,FEW:20,SCT:45,BKN:78,OVC:100,VV:100};
  let cloud=base?base.cloud:0;if(Array.isArray(m.clouds)&&m.clouds.length){cloud=Math.max(...m.clouds.map(c=>cover[c.cover]??0))}else if(m.cover in cover)cloud=cover[m.cover];
  // METAR may omit wxString when no significant present weather.
  const wx=String(m.wxString||'').toUpperCase();let code=cloud>=90?3:cloud>=35?2:cloud>0?1:0;
  if(/TS/.test(wx))code=95;else if(/SN|SG|PL/.test(wx))code=73;else if(/RA/.test(wx))code=/SH/.test(wx)?80:61;else if(/DZ/.test(wx))code=51;else if(/FG|BR|HZ/.test(wx))code=45;
  const kind=precipitationKind(code),visNum=typeof m.visib==='number'?m.visib:parseFloat(String(m.visib||''));
  let vis=Number.isFinite(visNum)?visNum*1609.344:(base?base.vis:15000);
  if(typeof m.rawOb==='string'&&(/\bCAVOK\b|\b9999\b/.test(m.rawOb)))vis=Math.max(10000,vis);
  const wind=clamp(num(m.wspd,base?base.wind:0),0,160);
  return {source:'METAR',vertical:base?.vertical||null,observed:observedLayers(m),stationElevation:Number.isFinite(m.elev)?m.elev:null,icao:loc.icao,windVariable:m.wdir==='VRB',windDirectionKnown:typeof m.wdir==='number',time:m.obsTime*1000,modelTime:base?base.modelTime:null,timezone:base?base.timezone:'UTC',offset:base?base.offset:0,code,kind,cloud,vis:clamp(vis,80,80000),temp:Number.isFinite(m.temp)?m.temp:base?base.temp:null,wind,windDir:typeof m.wdir==='number'?((m.wdir%360)+360)%360:base?base.windDir:0,gust:clamp(num(m.wgst,wind),0,200),precip:kind==='rain'||kind==='storm'?Math.max(.05,base?base.precip:0):0,snow:kind==='snow'?Math.max(.1,base?base.snow:0):0,day:base?base.day:sunPos(loc.lat,loc.lon,now).elevation>0};
 }
 function makeUrl(loc){const lat=loc.lat.toFixed(2),lon=loc.lon.toFixed(2);if(NATIVE)return '/flight/weather-live?lat='+lat+'&lon='+lon;const u=new URL('https://api.open-meteo.com/v1/forecast');for(const [k,v] of Object.entries({latitude:lat,longitude:lon,current:FIELDS,hourly:HOURLY,wind_speed_unit:'kn',timezone:'auto',timeformat:'unixtime',forecast_hours:'3',past_hours:'1'}))u.searchParams.set(k,v);return u.href}
 const cacheKey=l=>l.key+':'+l.lat.toFixed(1)+','+l.lon.toFixed(1);
 const fresh=(d,now=Date.now())=>!!d&&now-d.time<(d.source==='METAR'?90:45)*60000&&now>=d.time-15*60000;
 const coord=l=>l.lat.toFixed(2)+'°, '+l.lon.toFixed(2)+'°';
 function info(d,loc,st){
   const L=$('weather-location'),S=$('weather-data'),P=$('weather-source');if(!L||!S||!P)return;
   const actual=normalized(callbacks?.location())||loc;L.textContent=actual?actual.label:'Lokasi latihan';
   $('weather-position').textContent=actual?'Posisi pesawat SIM: '+coord(actual):'';
   document.querySelectorAll('[data-weather]').forEach(b=>{const sel=b.dataset.weather===mode;b.classList.toggle('on',sel);b.setAttribute('aria-pressed',String(sel))});$('weather-live').setAttribute('aria-pressed',String(mode==='live'));
   if(!d){const A=$('weather-wind');if(A)A.textContent='Angin vertikal belum tersedia';const V=$('weather-vertical');if(V)V.textContent='Profil vertikal tidak tersedia';$('weather').textContent='Cuaca: '+(st==='loading'?'memuat…':'offline');S.textContent=st==='loading'?'Mengambil kondisi area pesawat…':'Cuaca area ini tidak tersedia. Tampilan memakai simulasi offline.';P.textContent='Bukan data aktual. Coba Perbarui atau pilih kondisi manual.';return}
   const title=mode==='live'?description(d.code):({clear:'Cerah',scattered:'Awan sebagian',cloud:'Berawan',rain:'Hujan',storm:'Badai petir',fog:'Kabut',evening:'Senja',night:'Malam'}[mode]||description(d.code));
   const gap=distance(actual,loc),old=mode==='live'&&(st==='cached'||st==='loading'||gap>=MOVE_KM||!fresh(d));
   $('weather').textContent='Cuaca: '+(mode==='live'?(old?'Terakhir • ':'')+title:'Manual '+title);
   S.textContent=title+' • '+(d.temp==null?'—':Math.round(d.temp)+'°C')+' • Awan '+Math.round(d.cloud)+'% • Angin '+Math.round(d.wind)+' kt '+Math.round(d.windDir)+'° • Jarak pandang '+(d.vis/1000).toFixed(1)+' km';
   const V=$('weather-vertical');if(V)V.textContent=profileText(d,loc?.elevation||d.vertical?.ground||0);const A=$('weather-wind');if(A){const z=callbacks?.altitude?.()??d.vertical?.ground??0,w=windAt(d,z);A.textContent='Angin pada tinggi pesawat: '+(w.speed<.05?'TENANG':Math.round(w.from)+'° DARI • '+Math.round(w.speed)+' kt')+' ('+w.source+')'}
   if(mode!=='live'){P.textContent='Cuaca simulasi manual. Bukan kondisi aktual.';return}
   let timestamp='';try{timestamp=new Intl.DateTimeFormat('id-ID',{timeZone:d.timezone,hour:'2-digit',minute:'2-digit',day:'2-digit',month:'short',timeZoneName:'short'}).format(new Date(d.time))}catch(e){timestamp=new Date(d.time).toISOString().slice(0,16)+' UTC'}
   P.textContent=(st==='loading'?'Memuat area baru • ':old?'Data terakhir • ':'')+(d.source==='METAR'?'METAR '+d.icao+' (bandara)':'Open-Meteo (model permukaan / vertikal)')+' • '+timestamp+' • Sampel '+coord(loc)+(gap>=2?' ('+Math.round(gap)+' km dari posisi SIM)':'')+' • bukan per detik';
 }
 function fallback(loc){return {source:'manual',time:Date.now(),timezone:'UTC',code:0,kind:'none',cloud:15,vis:20000,temp:null,wind:0,windDir:0,gust:0,precip:0,snow:0,day:sunPos(loc.lat,loc.lon).elevation>0}}
 function apply(d,loc,st){current=d;sampleLoc=loc;status=st;callbacks.apply(d,loc,st);info(d,loc,st)}
 function display(){info(current,sampleLoc,status)}
 async function getJson(url,signal){const res=await fetch(url,{method:'GET',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal});if(!res.ok||res.status===204){const e=Error('Cuaca tidak tersedia '+res.status);if(res.status===429){const v=res.headers?.get('Retry-After'),ms=Number(v)*1000||Date.parse(v)-Date.now();e.retry=Math.max(60000,Math.min(900000,Number.isFinite(ms)?ms:60000))}throw e}return res.json()}
 async function getMetar(loc,signal,now){
   if(!NATIVE||!loc.icao)return null;const entry=METARS.get(loc.icao);
   if(entry&&now-entry.checked<REFRESH_MS)return entry.data;
   if(now<metarNext)return entry?.data||null;metarNext=now+60000;
   try{const data=await getJson('/flight/metar-live?icao='+encodeURIComponent(loc.icao),signal);if(METARS.size>=24)METARS.delete(METARS.keys().next().value);METARS.set(loc.icao,{checked:now,data});return data}catch(e){if(e.retry)metarNext=Math.max(metarNext,Date.now()+e.retry);return entry?.data||null}
 }
 async function request(raw,force=false){
  if(mode!=='live'||!callbacks)return;const loc=normalized(raw);if(!loc)return;
  const now=Date.now(),changed=lastLoc&&lastLoc.key!==loc.key;
  // Abort an old area's pending response when changing airport/area; throttle the next request.
  if(changed&&pending){requestId++;controller?.abort();controller=null;pending=false}
  if(pending||now<backoffUntil||now-lastReq<MIN_MS||!shouldRequest(loc,lastLoc,now-lastReq,force)){display();return}
  lastReq=now;lastLoc=loc;controller=new AbortController();const ctrl=controller,id=++requestId;pending=true;
  const previous=CACHE.get(cacheKey(loc));
  if(previous&&fresh(previous.data,now)&&distance(previous.loc,loc)<MOVE_KM){apply(previous.data,previous.loc,'cached')}
  else if(!current||!fresh(current,now)){current=null;sampleLoc=null;callbacks.apply(fallback(loc),loc,'offline')}
  status='loading';display();
  const timeout=setTimeout(()=>ctrl.abort(),10000);
  const model=getJson(makeUrl(loc),ctrl.signal).then(x=>modelData(x));
  try{
   const [a,b]=await Promise.allSettled([model,getMetar(loc,ctrl.signal,now)]);if(id!==requestId||mode!=='live')return;
   if(a.status==='rejected'&&a.reason?.retry)backoffUntil=Date.now()+a.reason.retry;
   const actual=normalized(callbacks.location());if(!actual||actual.key!==loc.key){status=current?'cached':'offline';display();return}
   const base=a.status==='fulfilled'?a.value:null,obs=b.status==='fulfilled'?metarData(b.value,loc,base):null,d=obs||base;
   if(d){const sample=obs&&loc.station?{...loc,lat:loc.station.lat,lon:loc.station.lon}:loc;if(CACHE.size>=48)CACHE.delete(CACHE.keys().next().value);CACHE.set(cacheKey(loc),{data:d,loc:sample});apply(d,sample,distance(actual,sample)>=MOVE_KM?'cached':'live')}
   else if(previous&&fresh(previous.data)&&distance(previous.loc,actual)<MOVE_KM)apply(previous.data,previous.loc,'cached')
   else if(current&&fresh(current)&&sampleLoc&&distance(sampleLoc,actual)<30){status='cached';callbacks.apply(current,sampleLoc,status);display()}
   else{current=null;sampleLoc=null;status='offline';callbacks.apply(fallback(actual),actual,'offline');display()}
  }finally{clearTimeout(timeout);if(id===requestId){pending=false;controller=null}}
 }
 function manual(which){
  mode=which;requestId++;if(controller)controller.abort();pending=false;controller=null;
  const loc=normalized(callbacks.location())||{lat:-6.13,lon:106.65,label:'Latihan',key:'training'};
  const d=fallback(loc),m={clear:[0,8,25000,0,1],scattered:[2,45,22000,0,1],cloud:[3,92,14000,0,1],rain:[63,100,3500,.9,1],storm:[95,100,2300,2.0,1],fog:[45,100,700,0,1],evening:[1,35,20000,0,1],night:[0,20,18000,0,0]}[which]||[0,10,20000,0,1];
  Object.assign(d,{code:m[0],cloud:m[1],vis:m[2],precip:m[3],day:!!m[4],kind:precipitationKind(m[0]),manual:which,wind:which==='rain'?14:which==='cloud'?10:which==='scattered'?8:which==='fog'?3:0,gust:which==='rain'?25:which==='cloud'?13:which==='scattered'?11:0,windDir:which==='rain'?260:230});apply(d,loc,'manual');
 }
 function live(){if(mode!=='live'){mode='live';current=null;sampleLoc=null;status='offline';lastLoc=null}request(callbacks.location(),true)}
 function init(opts){
  callbacks=opts;$('weather').addEventListener('click',()=>{$('weather-panel').hidden=!$('weather-panel').hidden;if(!$('weather-panel').hidden){callbacks.open();if(mode==='live')request(callbacks.location())}else callbacks.close()});
  $('weather-close').addEventListener('click',()=>{$('weather-panel').hidden=true;callbacks.close()});$('weather-live').addEventListener('click',live);$('weather-refresh').addEventListener('click',()=>{if(mode==='live')request(callbacks.location(),true);else live()});
  document.querySelectorAll('[data-weather]').forEach(b=>b.addEventListener('click',()=>manual(b.dataset.weather)));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&mode==='live'&&callbacks.started())request(callbacks.location())});
  refreshTimer=setInterval(()=>{if(mode==='live'&&!document.hidden&&callbacks.started())request(callbacks.location())},4000);
 }
 function locationChanged(){if(mode==='live')request(callbacks.location())}
 window.SkyWeather={init,request,locationChanged,modelData,metarData,sunPos,description,makeUrl,locationFor,distance,shouldRequest,blend,get status(){return status},get sample(){return sampleLoc},get mode(){return mode},get current(){return current},manual,live,verticalData,observedLayers,resolveProfile,rainAt,profileText,windAt,localWind,cloudWidth,HOURLY};
})();
