const test=require('node:test'),assert=require('node:assert/strict');
const relay=import('../tools/adsb-relay.mjs');
const ORIGIN='https://adduranil-beep.github.io',BASE='https://skyways-radar.tradecorp-review.workers.dev';
const now=Date.now();
const air={hex:'8a1234',flight:'GIA530 ',t:'B738',lat:-6.1,lon:106.7,seen_pos:2,alt_baro:13000,gs:350,track:90,r:'PRIVATE_REG'};
test('relay accepts only bounded simulated point coordinates',async()=>{const {point}=await relay;
 const url=s=>new URL(BASE+s);assert.deepEqual(point(url('/traffic?lat=-6.12&lon=106.66')),{lat:'-6.00',lon:'106.75'});
 for(const v of ['/traffic?lat=90.01&lon=0.00','/traffic?lat=0.00&lon=181.00','/traffic?lat=0.00&lat=4.00','/traffic?lat=0.00&lon=20.00&url=https://else.invalid','/other?lat=0.00&lon=0.00'])assert.equal(point(url(v)),null);
});
test('relay filters commercial aircraft, does not retain raw identities, rejects stale data',async()=>{const {filter}=await relay;
 const v=filter({now,ac:[air,air,{...air,hex:'8a1235',flight:'PRIVATE1'}, {...air,hex:'8a1236',dbFlags:1},{...air,hex:'8a1237',t:'F16'},{...air,hex:'8a1238',seen_pos:46}]},now);
 assert.equal(v.ac.length,1);assert.equal(v.ac[0].flight,'GIA530');assert.notEqual(v.ac[0].hex,air.hex);assert.equal('r' in v.ac[0],false);assert.equal(v.now,now);
 assert.throws(()=>filter({now:now-211000,ac:[air]},now));
});
test('only Skyways origin; cached response CORS; quotas honored without extra source calls',async()=>{const {default:worker}=await relay;
 const oldFetch=global.fetch,oldCaches=global.caches,oldNow=Date.now,mem=new Map(),pending=[];let calls=0,quota=false;Date.now=()=>Date.parse('2027-01-03T00:00:00Z');
 global.caches={default:{match:async k=>mem.get(k.url)?.clone(),put:async(k,r)=>mem.set(k.url,r.clone())}};
 global.fetch=async url=>{calls++;assert.match(url,/^https:\/\/api\.adsb\.lol\/v2\/lat\//);return quota?new Response('',{status:429,headers:{'Retry-After':'600'}}):new Response(JSON.stringify({now:Date.now(),ac:[air]}),{headers:{'Content-Type':'application/json'}})};
 const req=(path,origin=ORIGIN)=>new Request(BASE+path,{headers:{Origin:origin}}),ctx={waitUntil:p=>pending.push(p)};
 const run=(path,origin)=>worker.fetch(req(path,origin),{},ctx);
 try{
  assert.equal((await run('/traffic?lat=-6.12&lon=106.66','https://other.example')).status,403);assert.equal(calls,0);
  const a=await run('/traffic?lat=-6.12&lon=106.66');assert.equal(a.status,200);assert.equal(a.headers.get('Access-Control-Allow-Origin'),ORIGIN);assert.equal((await a.json()).ac.length,1);
  await Promise.all(pending);assert.equal((await run('/traffic?lat=-6.11&lon=106.67')).status,200);assert.equal(calls,1);
  quota=true;const b=await run('/traffic?lat=1.00&lon=1.00');assert.equal(b.status,429);assert.equal(b.headers.get('Retry-After'),'600');await Promise.all(pending);
  assert.equal((await run('/traffic?lat=2.00&lon=2.00')).status,429);assert.equal(calls,2);
 }finally{global.fetch=oldFetch;global.caches=oldCaches;Date.now=oldNow}
});


test('observed daily quota prevents any source retry before reset',async()=>{const {default:worker}=await relay;const oldFetch=global.fetch,oldCaches=global.caches,oldNow=Date.now;let calls=0;
 Date.now=()=>Date.parse('2027-01-01T12:00:00Z');global.fetch=async()=>{calls++;throw Error('No upstream call allowed')};global.caches={default:{match:async()=>undefined}};
 try{const r=await worker.fetch(new Request(BASE+'/traffic?lat=-6.12&lon=106.66',{headers:{Origin:ORIGIN}}),{},{waitUntil(){}});assert.equal(r.status,429);assert.equal(r.headers.get('Retry-After'),'43200');assert.equal(calls,0)}finally{global.fetch=oldFetch;global.caches=oldCaches;Date.now=oldNow}
});
