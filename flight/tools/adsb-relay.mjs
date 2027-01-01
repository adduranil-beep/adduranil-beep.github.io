/* Skyways read-only civil ADS-B relay. adsb.lol data: ODbL 1.0.
   No GPS, private aircraft, permanent storage or generic proxy. */
const ORIGIN='https://adduranil-beep.github.io',HOST='https://api.adsb.lol';
const MAX_BYTES=600000,MAX_AGE=210000,RADIUS=120;
// Provider returned HTTP 429 with reset at 02 Jan 2027 00:00 UTC.
// This one-time guard expires automatically and applies across cache regions.
const PRIMARY_NOT_BEFORE=1798848000000;
const valid=(n,a,b)=>typeof n==='number'&&Number.isFinite(n)&&n>=a&&n<=b;
 const airliner=/^(A(20N|21N|30[0-9]|31[0-9]|32[0-9]|33[0-9]|34[0-9]|35[0-9]|38[0-9])|B(7[1234578][0-9]|77[LRW]|78[0-9]|38M|39M|3XM)|AT[457][256]|E(17[05]|19[05]|290|295)|CRJ[1279]|BCS[13]|DH8[ABCD]|F[17]00|MD[89][0-9])$/;
 const airline=/^(?:GIA|LNI|BTK|AWQ|CTV|SJV|WON|XAR|PAS|FHS|SIA|SCO|AXM|MXD|MAS|THA|VJC|HVN|CPA|ANA|JAL|KAL|AAR|QFA|JST|UAE|ETD|QTR|SVA|THY|BAW|AFR|DLH|KLM|SWR|AAL|UAL|DAL|SWA|JBU|ACA|RYR|EZY|WZZ|VOI|AMX|LAN|TAM|AZU|IBE|FIN|SAS|AIC|IGO|AKJ|CEB|PAL|CES|CCA|CSN|CXA|SQC|FDX|UPS|DHL|GTI|CKS|CLX|PAC|BOX|ABW|KZR|AZA|LOT|TAP|EIN|BEL|AEE|JJA|TWB|HDA|HKE|ROU|NKS|FFT|ASA|SKW|ENY|RPA|JZA|KAC|OMA|GFA|ELY|MEA|MSR|ETH|KQA|RAM|RJA|PGT|VIR|NAX|TUI|TOM|TRA|TSC|FJI|ANZ|TGW|JSA|JJP|VOZ|VTI|SEJ|AXB|RKU|BAV|MMA|HFM|SNP|TTW|ANG|APG|RON|UCA|EDV|BWA|CMP|AVR|AVA|ARG|TAY|AUA|SXS|AFL|SBI|UAE|SAB|SIA|SQC|GLO|UAE|QTR|AEE|EVA|CAL|MNA|ALK|SIA|OEY|FDX|TLM|SLK|SNG|WJA|FLE|IBK|NRS|SFR|CFG|EWG|DLH|TAP|AFL|VLG)[0-9][A-Z0-9]{0,5}$/;

const headers=(origin)=>({'Access-Control-Allow-Origin':origin,'Access-Control-Expose-Headers':'Retry-After','Vary':'Origin','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});
function json(value,status=200,extra={}) { return new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8',...headers(ORIGIN),...extra}}); }
export function point(url) {
 if(url.pathname!=='/traffic'||url.searchParams.size!==2||url.searchParams.getAll('lat').length!==1||url.searchParams.getAll('lon').length!==1)return null;
 const a=url.searchParams.get('lat'),b=url.searchParams.get('lon');
 if(!/^-?\d{1,3}\.\d{2}$/.test(a)||! /^-?\d{1,3}\.\d{2}$/.test(b))return null;
 const lat=Number(a),lon=Number(b);if(!valid(lat,-90,90)||!valid(lon,-180,180))return null;
 return {lat:(Math.round(lat*4)/4).toFixed(2),lon:(Math.round(lon*4)/4).toFixed(2)};
}
export function filter(data,now=Date.now()) {
 if(!data||!Array.isArray(data.ac)||!valid(data.now,1,1e15))throw Error('Invalid snapshot');
 const stamp=data.now>1e12?data.now:data.now*1000;
 if(stamp>now+30000||now-stamp>MAX_AGE)throw Error('Stale snapshot');
 const ac=[],ids=new Set();
 for(const a of data.ac.slice(0,3000)){
  if(!a||typeof a!=='object')continue;
  const call=String(a.flight||'').trim().toUpperCase(),type=String(a.t||'').toUpperCase(),id=String(a.hex||'').toLowerCase();
  if(!airline.test(call)||!airliner.test(type)||! /^[a-f0-9]{6}$/.test(id)||ids.has(id)||(Number(a.dbFlags)||0)!==0||!valid(a.lat,-90,90)||!valid(a.lon,-180,180)||!valid(a.seen_pos,0,45))continue;
  ids.add(id);
  // Per-snapshot distinct temporary keys for browser deduplication; never export actual identifiers or registration.
  const row={hex:ac.length.toString(16).padStart(6,'0'),flight:call,t:type,lat:a.lat,lon:a.lon,seen_pos:a.seen_pos,dbFlags:0};
  if(a.alt_baro==='ground'||valid(a.alt_baro,-1500,65000))row.alt_baro=a.alt_baro;
  if(valid(a.alt_geom,-1500,65000))row.alt_geom=a.alt_geom;
  for(const [k,max] of [['track',360],['calc_track',360],['gs',800]])if(valid(a[k],0,max))row[k]=a[k];
  ac.push(row);if(ac.length>=350)break;
 }
 return {now:stamp,ac,source:'adsb.lol',license:'ODbL-1.0'};
}
async function bounded(response) {
 const length=Number(response.headers.get('Content-Length'));if(length>MAX_BYTES||!response.body)throw Error('Response size');
 const reader=response.body.getReader(),chunks=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES){await reader.cancel();throw Error('Response size')}chunks.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(size);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.byteLength}
 return JSON.parse(new TextDecoder().decode(bytes));
}
export function retrySeconds(h,now=Date.now()){
 const raw=h.get('Retry-After'),reset=Number(h.get('X-RateLimit-Reset'));
 const numeric=raw!==null&&/^\d+$/.test(raw)?Number(raw):NaN;
 const until=raw?Date.parse(raw):NaN;
 return Math.ceil(Math.max(190,Math.min(86400,Number.isFinite(numeric)?numeric:Number.isFinite(until)?(until-now)/1000:reset>0?reset:190)));
}
export default {async fetch(req,env,ctx){
 const url=new URL(req.url);
 if(url.pathname==='/health'&&req.method==='GET')return json({status:'ok',service:'skyways-radar',version:1,source:'adsb.lol',license:'ODbL-1.0'});
 if(req.headers.get('Origin')!==ORIGIN)return new Response('Origin not allowed',{status:403});
 if(req.method!=='GET')return json({error:'Method not allowed'},405);
 const p=point(url);if(!p)return json({error:'Invalid simulated coordinates'},400);
 const cache=caches.default,key=new Request(url.origin+'/cache/v1/'+p.lat+'/'+p.lon),quotaKey=new Request(url.origin+'/cache/v1/quota');
 try {
  const cached=await cache.match(key);if(cached)return cached;
  const now=Date.now();if(now<PRIMARY_NOT_BEFORE)return json({error:'Upstream daily quota'},429,{'Retry-After':String(Math.ceil((PRIMARY_NOT_BEFORE-now)/1000))});
  const quota=await cache.match(quotaKey);if(quota){const q=await quota.json();const retry=Math.max(1,Math.ceil((q.until-Date.now())/1000));if(q.until>Date.now())return json({error:'Upstream quota'},429,{'Retry-After':String(retry)})}
  const upstream=await fetch(HOST+'/v2/lat/'+p.lat+'/lon/'+p.lon+'/dist/'+RADIUS,{headers:{Accept:'application/json','User-Agent':'SkywaysGame/4.56 (Non-commercial civil flight game)'},redirect:'error',signal:AbortSignal.timeout(11000)});
  if(upstream.status===429){const retry=retrySeconds(upstream.headers);const marker=json({until:Date.now()+retry*1000},200,{'Cache-Control':'public, max-age='+retry});ctx.waitUntil(cache.put(quotaKey,marker).catch(()=>{}));return json({error:'Upstream quota'},429,{'Retry-After':String(retry)})}
  if(!upstream.ok||!String(upstream.headers.get('Content-Type')).includes('application/json'))return json({error:'Upstream unavailable'},503);
  const snapshot=filter(await bounded(upstream));
  // Cache only short-lived filtered snapshots. Do not store full upstream data.
  const response=json(snapshot,200,{'Cache-Control':'public, max-age=175'});
  ctx.waitUntil(cache.put(key,response.clone()).catch(()=>{}));return response;
 }catch(e){return json({error:'ADS-B source unavailable'},503)}
}};

