/* OpenStreetMap-derived civil airport scenery (ODbL 1.0). Entertainment only. */
'use strict';
(function(root){
 const ENDPOINT='https://overpass.kumi.systems/api/interpreter',safeRef=s=>String(s||'').replace(/[^A-Za-z0-9 -]/g,'').slice(0,18),d=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const tags=new Set(['taxiway','taxilane','apron','terminal','parking_position','gate','jet_bridge']);
 const cache=new Map(),attempts=new Map();let busy=null;
 function query(lat,lon){return '[out:json][timeout:22];(way["aeroway"~"^(apron|terminal|taxiway|taxilane|parking_position|jet_bridge)$"](around:7000,'+lat.toFixed(5)+','+lon.toFixed(5)+');node["aeroway"~"^(parking_position|gate)$"](around:7000,'+lat.toFixed(5)+','+lon.toFixed(5)+'););out tags geom;'}
 // Compact source coordinates relative to the airport, in 1e-5 degrees. No phone GPS.
 function compact(payload,ap){
  if(!Array.isArray(payload?.elements)||payload.elements.length>12000)return null;
  const origin=[+ap[4].toFixed(5),+ap[5].toFixed(5)],q=p=>{if(!Number.isFinite(p?.lat)||!Number.isFinite(p?.lon)||Math.abs(p.lat-origin[0])>.14)return null;const dl=((p.lon-origin[1]+540)%360)-180;return Math.abs(dl*Math.cos(origin[0]*Math.PI/180))<=.14?[Math.round((p.lat-origin[0])*1e5),Math.round(dl*1e5)]:null};
  const res={origin,taxi:[],apron:[],terminal:[],bridges:[],stands:[],gates:[]};
  for(const e of payload.elements){const k=e.tags?.aeroway;if(!tags.has(k))continue;const points=e.type==='node'?[q(e)]:Array.isArray(e.geometry)&&e.geometry.length<=3000?e.geometry.map(q):[];
   if(!points.length||points.some(p=>!p))continue;const pts=points.filter((p,i)=>!i||p[0]!==points[i-1][0]||p[1]!==points[i-1][1]),close=pts.length>=4&&pts[0].join()===pts.at(-1).join();
   if((k==='taxiway'||k==='taxilane')&&pts.length>=2&&res.taxi.length<1000)res.taxi.push(pts);
   else if(k==='apron'&&close&&res.apron.length<160)res.apron.push(pts);
   else if(k==='terminal'&&close&&res.terminal.length<100)res.terminal.push([String(e.tags.name||'Terminal').slice(0,56),pts,clamp(parseFloat(e.tags.height)||19,6,38)]);
   else if(k==='jet_bridge'&&pts.length>=2&&res.bridges.length<300)res.bridges.push(pts);
   else if(k==='parking_position'&&res.stands.length<800)res.stands.push([safeRef(e.tags.ref),pts]);
   else if(k==='gate'&&res.gates.length<800)res.gates.push([safeRef(e.tags.ref),pts[0]]);
  }
  return res.apron.length||res.terminal.length||res.taxi.length?res:null;
 }
 function get(ap){return cache.get(ap?.[0])||root.SKY_AIRPORT_LAYOUTS?.[ap?.[0]]||null}
 async function load(ap){
  if(!ap||get(ap))return get(ap);const code=ap[0],now=Date.now();
  if(busy||now-(attempts.get(code)||0)<600000)return null;
  if(!Number.isFinite(ap[4])||!Number.isFinite(ap[5]))return null;
  attempts.set(code,now);busy=code;
  const native=typeof location!=='undefined'&&location.hostname==='appassets.androidplatform.net',url=native?'/flight/airport-layout?lat='+ap[4].toFixed(5)+'&lon='+ap[5].toFixed(5):ENDPOINT+'?data='+encodeURIComponent(query(ap[4],ap[5]));
  const c=new AbortController(),timer=setTimeout(()=>c.abort(),27000);
  try{const r=await fetch(url,{signal:c.signal,cache:'no-store'});if(!r.ok)return null;const text=await r.text();if(text.length>7000000)return null;const data=compact(JSON.parse(text),ap);if(data){cache.set(code,data);while(cache.size>10)cache.delete(cache.keys().next().value)}return data}catch{return null}finally{clearTimeout(timer);busy=null}
 }
 function project(raw,nav,lo,detail){
  if(!raw||!lo)return null;
  const geo=p=>({lat:raw.origin[0]+p[0]/1e5,lon:((raw.origin[1]+p[1]/1e5+540)%360)-180}),point=p=>{const a=geo(p);return nav.local(lo,a.lat,a.lon)},line=a=>a.map(point),taxi=raw.taxi.map(line),apron=raw.apron.map(line),terminal=raw.terminal.map(([name,a,height])=>({name,points:line(a),height})),bridges=raw.bridges.map(line);
  const fp=(p,pad=0)=>[{...lo,x:0,z:0,angle:0},...lo.other].some(r=>{const dx=p.x-r.x,dz=p.z-r.z,c=Math.cos(r.angle),s=Math.sin(r.angle);return Math.abs(c*dx-s*dz)<r.width/2+pad&&Math.abs(s*dx+c*dz)<r.length/2+pad});
  const blocked=p=>fp(p,12)||terminal.some(a=>detail.padded(p,a.points,6,true)),onApron=p=>apron.some(a=>detail.contains(p,a));
  const clearLine=(a,b)=>{const n=Math.ceil(d(a,b)/8);for(let i=0;i<=n;i++){const t=i/Math.max(1,n),p={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};if(blocked(p))return false}return true};
  // Shared OSM taxi vertices, no invented network between disconnected components.
  const nodes=[],ids=new Map(),edges=[];
  function id(p){let k=Math.round(p.x)+':'+Math.round(p.z);if(!ids.has(k)){ids.set(k,nodes.length);nodes.push(p);edges.push([])}return ids.get(k)}
  for(const l of taxi)for(let i=1;i<l.length;i++){const a=id(l[i-1]),b=id(l[i]);if(a!==b){const w=d(nodes[a],nodes[b]);edges[a].push([b,w]);edges[b].push([a,w])}}
  const exits=nodes.map((p,i)=>({p,i})).filter(({p})=>Math.abs(p.x)<Math.max(20,lo.width/2+8)&&Math.abs(p.z)<=lo.length/2+30);
  const stands=raw.stands.map(([ref,l])=>({ref,points:line(l)})),gates=raw.gates.map(([ref,p])=>({ref,p:point(p)}));
  const m={generic:true,source:'© OpenStreetMap contributors · data peta, visual SIM',taxi,apron,terminal,bridges,stands,gates,gate:{x:0,z:0},h:0,stand:[],bridge:[],routes:[],label:'PARKIR SIM',environment:{buildings:[],roads:[],parking:[],water:[],trees:[],stands:stands.map(s=>s.points).filter(p=>p.length>=2)}};
  const nearest=(p)=>{let j=-1,b=Infinity;for(let i=0;i<nodes.length;i++){const z=d(p,nodes[i]);if(z<b){j=i;b=z}}return {i:j,d:b}};
  // Candidate stands use actual mapped stop/lead-in; node-only positions infer heading
  // from their nearest mapped taxilane. If no stand was mapped, label apron-based game parking.
  const candidates=[];
  for(const s of stands){const l=s.points,end=l.at(-1),start=l.length>1?l[0]:null,n=nearest(start||end);if(n.i<0||n.d>75||blocked(end)||!onApron(end))continue;
   const a=start||nodes[n.i];if(d(a,end)<12||!clearLine(nodes[n.i],a)||!clearLine(a,end))continue;
   candidates.push({ref:s.ref,stop:end,lead:a,node:n.i,mapped:true,distance:n.d,bridge:bridges.filter(b=>d(b.at(-1),end)<65||d(b[0],end)<65).sort((x,y)=>Math.min(d(x[0],end),d(x.at(-1),end))-Math.min(d(y[0],end),d(y.at(-1),end)))[0]||null});
  }
  // A remote, explicitly illustrative simulator stand on the actual apron if tagged parking is missing.
  if(!candidates.length)for(const p of nodes){if(!onApron(p)||blocked(p))continue;for(const [dx,dz] of [[45,0],[-45,0],[0,45],[0,-45]]){const end={x:p.x+dx,z:p.z+dz};if(onApron(end)&&!blocked(end)&&clearLine(p,end)){candidates.push({ref:'',stop:end,lead:p,node:nearest(p).i,mapped:false,distance:0,bridge:null});break}}if(candidates.length>=12)break}
  // Search once from each candidate stand, bounded by actual graph nodes.
  candidates.sort((a,b)=>Number(!!b.bridge)-Number(!!a.bridge)||a.distance-b.distance||d(a.stop,{x:0,z:0})-d(b.stop,{x:0,z:0}));
  for(const c of candidates.slice(0,24)){
   const D=Array(nodes.length).fill(Infinity),prev=Array(nodes.length).fill(-1),heap=[];
   function push(v){heap.push(v);let i=heap.length-1;while(i>0){let j=(i-1)>>1;if(heap[j][0]<=v[0])break;heap[i]=heap[j];i=j}heap[i]=v}
   function pop(){const out=heap[0],v=heap.pop();if(heap.length){let i=0;while(2*i+1<heap.length){let j=2*i+1;if(j+1<heap.length&&heap[j+1][0]<heap[j][0])j++;if(heap[j][0]>=v[0])break;heap[i]=heap[j];i=j}heap[i]=v}return out}
   D[c.node]=0;push([0,c.node]);while(heap.length){const [cost,i]=pop();if(cost!==D[i])continue;for(const [j,w] of edges[i])if(cost+w<D[j]){D[j]=cost+w;prev[j]=i;push([D[j],j])}}
   const routes=[];for(const e of exits.filter(x=>Number.isFinite(D[x.i])).sort((a,b)=>D[a.i]-D[b.i])){if(routes.some(r=>Math.abs(r[0].z-e.p.z)<120))continue;const a=[nodes[e.i]];let i=e.i;while(i!==c.node&&prev[i]>=0){i=prev[i];a.push(nodes[i])}if(i!==c.node)continue;a.push(c.lead,c.stop);if(a.some(p=>terminal.some(t=>detail.contains(p,t.points))))continue;routes.push(a);if(routes.length>=12)break}
   if(!routes.length)continue;
   const h=Math.atan2(c.stop.x-c.lead.x,-(c.stop.z-c.lead.z));
   m.gate={x:c.stop.x-Math.sin(h)*13,z:c.stop.z+Math.cos(h)*13};m.h=h;m.stand=[c.lead,c.stop];m.routes=routes;m.bridge=c.bridge?(d(c.bridge.at(-1),c.stop)<d(c.bridge[0],c.stop)?c.bridge:c.bridge.slice().reverse()):[];m.label=c.mapped?(c.ref?'STAND '+c.ref+' SIM':'STAND PETA SIM'):'APRON SIM';m.remote=!m.bridge.length;break
  }
  if(!m.routes.length){m.gate=stands[0]?.points.at(-1)||apron[0]?.[0]||taxi[0]?.[0]||{x:0,z:0};m.remote=true}
  m.map={taxi:raw.taxi.map(a=>a.map(geo)),apron:raw.apron.map(a=>a.map(geo)),terminal:raw.terminal.map(([,a])=>a.map(geo)),stands:raw.stands.map(([ref,l])=>({ref,p:geo(l.at(-1))})),gates:raw.gates.map(([ref,p])=>({ref,p:geo(p)})),gate:m.routes.length?nav.geo(lo,m.gate.x,m.gate.z):null,label:m.label};
  return m;
 }
 const api={compact,project,query,get,load};if(typeof module!=='undefined')module.exports=api;else root.SkyAirportLayout=api;
})(typeof window!=='undefined'?window:globalThis);
