/* Civil airliner display for Skyways only. Live snapshots: adsb.lol, ODbL 1.0.
   No device location, live flight control, permanent aircraft storage or prediction. */
'use strict';
(() => {
 const $=id=>document.getElementById(id),rad=d=>d*Math.PI/180,deg=r=>r*180/Math.PI;
 const wrap=d=>((d+180)%360+360)%360-180,valid=(n,a,b)=>typeof n==='number'&&Number.isFinite(n)&&n>=a&&n<=b;
 const INTERVAL=190000,MAX_AGE=210000,MAX_CONTACTS=70,RADIUS=100;
 const native=location.hostname==='appassets.androidplatform.net',POLL_INTERVAL=native?INTERVAL:30000,RELAY='https://skyways-radar.tradecorp-review.workers.dev';
 const airliner=/^(A(20N|21N|30[0-9]|31[0-9]|32[0-9]|33[0-9]|34[0-9]|35[0-9]|38[0-9])|B(7[1234578][0-9]|77[LRW]|78[0-9]|38M|39M|3XM)|AT[457][256]|E(17[05]|19[05]|290|295)|CRJ[1279]|BCS[13]|DH8[ABCD]|F[17]00|MD[89][0-9])$/;
 const airline=/^(?:GIA|LNI|BTK|AWQ|CTV|SJV|WON|XAR|PAS|FHS|SIA|SCO|AXM|MXD|MAS|THA|VJC|HVN|CPA|ANA|JAL|KAL|AAR|QFA|JST|UAE|ETD|QTR|SVA|THY|BAW|AFR|DLH|KLM|SWR|AAL|UAL|DAL|SWA|JBU|ACA|RYR|EZY|WZZ|VOI|AMX|LAN|TAM|AZU|IBE|FIN|SAS|AIC|IGO|AKJ|CEB|PAL|CES|CCA|CSN|CXA|SQC|FDX|UPS|DHL|GTI|CKS|CLX|PAC|BOX|ABW|KZR|AZA|LOT|TAP|EIN|BEL|AEE|JJA|TWB|HDA|HKE|ROU|NKS|FFT|ASA|SKW|ENY|RPA|JZA|KAC|OMA|GFA|ELY|MEA|MSR|ETH|KQA|RAM|RJA|PGT|VIR|NAX|TUI|TOM|TRA|TSC|FJI|ANZ|TGW|JSA|JJP|VOZ|VTI|SEJ|AXB|RKU|BAV|MMA|HFM|SNP|TTW|ANG|APG|RON|UCA|EDV|BWA|CMP|AVR|AVA|ARG|TAY|AUA|SXS|AFL|SBI|UAE|SAB|SIA|SQC|GLO|UAE|QTR|AEE|EVA|CAL|MNA|ALK|SIA|OEY|FDX|TLM|SLK|SNG|WJA|FLE|IBK|NRS|SFR|CFG|EWG|DLH|TAP|AFL|VLG)[0-9][A-Z0-9]{0,5}$/;
 function polar(o,p){const a=rad(o.lat),b=rad(p.lat),l=rad(wrap(p.lon-o.lon)),v=Math.sin((b-a)/2)**2+Math.cos(a)*Math.cos(b)*Math.sin(l/2)**2;
  return {nm:3440.065*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,v)))),bearing:(deg(Math.atan2(Math.sin(l)*Math.cos(b),Math.cos(a)*Math.sin(b)-Math.sin(a)*Math.cos(b)*Math.cos(l)))+360)%360}}
 function parse(data,now){if(!data||!Array.isArray(data.ac)||!valid(data.now,1,1e15))throw Error('Format ADS-B');
  const stamp=data.now>1e12?data.now:data.now*1000;if(stamp>now+30000||now-stamp>MAX_AGE)throw Error('Snapshot kedaluwarsa');
  const contacts=[],ids=new Set();
  for(const a of data.ac.slice(0,3000)){if(!a||typeof a!=='object')continue;
   const call=String(a.flight||'').trim().toUpperCase(),type=String(a.t||'').toUpperCase(),id=String(a.hex||'');
   // Restrict to recognized commercial flight designators and airliner types; exclude special/private flags.
   if(!airline.test(call)||!airliner.test(type)||!/^([a-f0-9]{6})$/i.test(id)||ids.has(id)||(Number(a.dbFlags)||0)!==0||!valid(a.lat,-90,90)||!valid(a.lon,-180,180)||!valid(a.seen_pos,0,45))continue;
   const alt=a.alt_baro==='ground'?0:valid(a.alt_baro,-1500,65000)?a.alt_baro:valid(a.alt_geom,-1500,65000)?a.alt_geom:null;
   const track=valid(a.track,0,360)?a.track:valid(a.calc_track,0,360)?a.calc_track:null;
   contacts.push({call,type,lat:a.lat,lon:a.lon,alt,track,speed:valid(a.gs,0,800)?a.gs:null,at:stamp-a.seen_pos*1000});ids.add(id);
  }
  return {stamp,contacts:contacts.slice(0,MAX_CONTACTS*5)};
 }
 function locate(contacts,pos,range,now){return contacts.filter(a=>now-a.at<=MAX_AGE).map(a=>({...a,...polar(pos,a)})).filter(a=>a.nm<=range).sort((a,b)=>a.nm-b.nm).slice(0,MAX_CONTACTS)}
 function simulated(t,range){return Array.from({length:8},(_,i)=>({call:'SIM '+String(i+1).padStart(2,'0'),type:['A320','B738','A21N','AT76'][i%4],nm:range*(.22+.085*i),bearing:(i*137.508+t*.002*(i%2?1:-1)+360000)%360,track:(i*47+75)%360,alt:4000+i*3000,speed:220+i*28,sim:true}))}
 let snap=null,requested=null,latest=null,open=false,mode='live',range=40,next=0,loading=false,status='',generation=0,controller=null,lastPaint=0;
 try{const now=Date.now(),ts=Number(localStorage.getItem('skyways-radar-next')),source=localStorage.getItem('skyways-radar-source');if(Number.isFinite(ts)&&ts>now&&ts<now+86400000&&(native||source==='relay-v1'||ts-now>INTERVAL))next=ts;if(!native)localStorage.setItem('skyways-radar-source','relay-v1')}catch{}
 function setNext(t){next=t;try{localStorage.setItem('skyways-radar-next',String(t))}catch{}}
 function retryAfter(value,now){const seconds=Number(value),date=Date.parse(value);return Math.max(now+INTERVAL,Math.min(now+86400000,value&&Number.isFinite(seconds)?now+seconds*1000:Number.isFinite(date)?date:now+INTERVAL))}
 function url(p){const lat=p.lat.toFixed(2),lon=p.lon.toFixed(2);return location.hostname==='appassets.androidplatform.net'?'/flight/traffic-live?lat='+lat+'&lon='+lon:RELAY+'/traffic?lat='+lat+'&lon='+lon}
 async function refresh(p,now=Date.now(),fromMap=false){
  if((!fromMap&&(!open||mode!=='live'))||loading||now<next||!p||!valid(p.lat,-90,90)||!valid(p.lon,-180,180))return false;
  const id=++generation;requested={lat:p.lat,lon:p.lon};loading=true;status='Memuat ADS-B…';setNext(now+POLL_INTERVAL);
  const ctrl=new AbortController();controller=ctrl;const timer=setTimeout(()=>ctrl.abort(),16000);
  try{const r=await fetch(url(p),{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:ctrl.signal});
   if(id!==generation)return false;if(r.status===429){setNext(retryAfter(r.headers.get('Retry-After'),Date.now()));throw Error('Kuota sumber terbatas')}
   if(!r.ok)throw Error('Sumber ADS-B tidak tersedia (HTTP '+r.status+')');
   const body=await r.text();if(body.length>600000)throw Error('Data terlalu besar');
   const data=parse(JSON.parse(body),Date.now());if(id!==generation)return false;
   snap={...data,center:requested};status='';return true;
  }catch(e){if(id===generation)status=/^(Kuota sumber terbatas|Sumber ADS-B tidak tersedia|Snapshot kedaluwarsa)$/.test(e.message)||/^Sumber ADS-B tidak tersedia \(HTTP \d{3}\)$/.test(e.message)?e.message:'Koneksi ADS-B belum tersedia';return false}
  finally{clearTimeout(timer);if(id===generation){loading=false;controller=null;lastPaint=0}}
 }
 function stop(){generation++;controller?.abort();controller=null;loading=false}
 function toggle(v){open=v;$('radar-panel').hidden=!v;$('radar-open').setAttribute('aria-expanded',String(v));if(!v){if(!window.skyHybrid)stop()}else{lastPaint=0;if(latest)tick(performance.now(),latest)}}
 function setMode(m){if(m!=='live'&&m!=='sim')return;if(!window.skyHybrid)stop();mode=m;status='';lastPaint=0;for(const k of ['live','sim'])$('radar-'+k).setAttribute('aria-pressed',String(k===mode));if(latest)tick(performance.now(),latest)}
 function paint(t,p,now){
  const canvas=$('radar-canvas'),rect=canvas.getBoundingClientRect(),ratio=Math.min(2,devicePixelRatio||1),w=Math.max(1,Math.round(rect.width)),h=Math.max(1,Math.round(rect.height));
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)}
  const c=canvas.getContext('2d');if(!c)return;c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,w,h);const cx=w/2,cy=h/2,r=Math.min(w,h)*.43,scale=r/range;
  c.fillStyle='#071c25';c.fillRect(0,0,w,h);
  const age=snap?Math.max(0,now-snap.stamp):Infinity,covered=!!snap&&polar(p,snap.center).nm+range<=RADIUS,usable=covered&&age<=MAX_AGE;
  const rows=mode==='sim'?simulated(t,range):usable?locate(snap.contacts,p,range,now):[];
  const label=mode==='sim'?'SIMULASI • BUKAN DATA LIVE':loading?'MEMUAT SNAPSHOT':usable?(age<60000?'LIVE • SNAPSHOT':'TERAKHIR • SNAPSHOT'):snap?'SNAPSHOT DI LUAR CAKUPAN / LAMA':'LIVE BELUM TERSEDIA';
  $('radar-state').textContent=label;$('radar-state').dataset.sim=String(mode==='sim');$('radar-count').textContent=rows.length+' kontak · '+range+' NM';
  $('radar-age').textContent=mode==='sim'?'Lalu lintas buatan':(usable?'Usia '+Math.floor(age/1000)+' detik · ':'')+(status?status+' · ':'')+'Cek ulang '+Math.max(0,Math.ceil((next-now)/1000))+' dtk';
  c.strokeStyle='#83cdbb40';c.fillStyle='#8cbcba';c.font='10px system-ui';c.textAlign='center';c.textBaseline='middle';
  for(let i=1;i<=4;i++){c.beginPath();c.arc(cx,cy,r*i/4,0,Math.PI*2);c.stroke();if(i<4)c.fillText(String(range*i/4),cx+13,cy-r*i/4+7)}
  for(let a=0;a<360;a+=30){const q=rad(a);c.beginPath();c.moveTo(cx+Math.sin(q)*r*.96,cy-Math.cos(q)*r*.96);c.lineTo(cx+Math.sin(q)*r,cy-Math.cos(q)*r);c.stroke()}
  for(const [text,a] of [['N',0],['E',90],['S',180],['W',270]]){const q=rad(a);c.fillText(text,cx+Math.sin(q)*(r+9),cy-Math.cos(q)*(r+9))}
  c.strokeStyle='#84e3c663';c.beginPath();c.moveTo(cx-r,cy);c.lineTo(cx+r,cy);c.moveTo(cx,cy-r);c.lineTo(cx,cy+r);c.stroke();
  function icon(x,y,hd,color,size){c.save();c.translate(x,y);c.rotate(rad(hd||0));c.fillStyle=color;c.beginPath();c.moveTo(0,-size);c.lineTo(size*.24,-size*.22);c.lineTo(size*.80,size*.24);c.lineTo(size*.80,size*.48);c.lineTo(size*.18,size*.31);c.lineTo(size*.15,size*.67);c.lineTo(size*.35,size*.90);c.lineTo(-size*.35,size*.90);c.lineTo(-size*.15,size*.67);c.lineTo(-size*.18,size*.31);c.lineTo(-size*.80,size*.48);c.lineTo(-size*.80,size*.24);c.lineTo(-size*.24,-size*.22);c.closePath();c.fill();c.restore()}
  for(const a of rows.slice(0,45).reverse()){const q=rad(a.bearing),x=cx+Math.sin(q)*a.nm*scale,y=cy-Math.cos(q)*a.nm*scale;if(a.track==null){c.fillStyle='#8af2ce';c.beginPath();c.arc(x,y,3.5,0,Math.PI*2);c.fill()}else icon(x,y,a.track,mode==='sim'?'#edc883':'#8af2ce',5.5);if(rows.length<=12){c.fillStyle='#d1e8e3';c.font='9px monospace';c.textAlign='left';c.fillText(a.call,x+8,y-7)}}
  icon(cx,cy,p.heading,'#fff',10);c.fillStyle='#fff';c.font='9px system-ui';c.textAlign='center';c.fillText('ANDA',cx,cy+17);
  const list=$('radar-list');list.replaceChildren();
  for(const a of rows.slice(0,12)){const row=document.createElement('div');row.className='radar-contact';const b=document.createElement('b'),d=document.createElement('span');b.textContent=a.call+' · '+a.type;d.textContent=a.nm.toFixed(1)+' NM · '+(a.alt==null?'—':a.alt===0?'DARAT':Math.round(a.alt).toLocaleString('id-ID')+' ft')+' · '+(a.speed==null?'—':Math.round(a.speed)+' kt')+' · '+(a.track==null?'—':Math.round(a.track)%360+'°');row.append(b,d);list.append(row)}
  if(!rows.length){const empty=document.createElement('p');empty.textContent=usable?'Tidak ada kontak komersial terlihat dalam jangkauan. Data tidak selalu lengkap.':'Belum ada snapshot sesuai lokasi. Pilih SIM untuk lalu lintas buatan.';list.append(empty)}
 }
 // Read only the same filtered, age-limited snapshot available in the game radar.
 function report(p,now=Date.now()){
  if(!p)return {available:false};
  if(mode==='sim')return {available:true,sim:true,time:now,range,count:simulated(performance.now(),range).length,nearest:range*.22};
  if(!snap||now-snap.stamp>MAX_AGE||polar(p,snap.center).nm+range>RADIUS)return {available:false};
  const rows=locate(snap.contacts,p,range,now);return {available:true,sim:false,time:snap.stamp,range,count:rows.length,nearest:rows[0]?.nm??null}
 }
 // Map traffic never calls simulated(). Keep the snapshot's reported positions
 // fixed, and drop expired contacts even when radar falls back to SIM.
 function mapSnapshot(p,now=Date.now()){
  const empty=message=>({rows:[],now,age:null,message});
  if(!window.skyHybrid||!p?.started||document.hidden)return empty('Offline');
  if(!loading&&now>=next)void refresh(p,now,true);
  const wait=Math.max(0,Math.ceil((next-now)/1000));
  if(!snap||now-snap.stamp>MAX_AGE||polar(p,snap.center).nm>RADIUS)
   return empty(loading?'Memuat…':(status||'Menunggu data')+' · '+wait+' dtk');
  return {rows:locate(snap.contacts,p,RADIUS,now),now,age:Math.max(0,Math.floor((now-snap.stamp)/1000))};
 }
 function tick(t,p){latest=p;if(!open||document.hidden||!p?.started)return;const now=Date.now();if(mode==='live'&&!loading&&now>=next)void refresh(p,now);if(t-lastPaint<350&&lastPaint)return;lastPaint=t;paint(t,p,now)}
 function init(){
  $('radar-open').addEventListener('click',()=>toggle(!open));$('radar-close').addEventListener('click',()=>toggle(false));
  for(const k of ['live','sim'])$('radar-'+k).addEventListener('click',()=>setMode(k));
  for(const b of document.querySelectorAll('[data-radar-range]'))b.addEventListener('click',()=>{range=Number(b.dataset.radarRange);for(const x of document.querySelectorAll('[data-radar-range]'))x.setAttribute('aria-pressed',String(x===b));lastPaint=0;if(latest)tick(performance.now(),latest)});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});window.addEventListener('pagehide',stop);
 }
 window.SkyRadar={init,tick,toggle,report,mapSnapshot,parse,polar,locate,simulated,retryAfter,url,status:()=>({open,mode,range,loading,next,stamp:snap?.stamp,contacts:snap?.contacts.length})};
})();
