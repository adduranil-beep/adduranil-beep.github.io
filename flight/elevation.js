/* Mapzen/Terrain Tiles: https://registry.opendata.aws/terrain-tiles/
   Open source DEM attribution: https://github.com/tilezen/joerd/blob/master/docs/attribution.md
   Only simulated geographic coordinates; no GPS, account or personal data. */
'use strict';
(() => {
 const clamp=(x,a,b)=>Math.max(a,Math.min(x,b)),wrap=x=>((x+180)%360+360)%360-180,rad=x=>x*Math.PI/180;
 const cache=new Map(),pending=new Map(),fields=new Map(),fieldPending=new Map(),failed=new Map(),native=location.hostname==='appassets.androidplatform.net';
 const key=(z,x,y)=>z+'/'+x+'/'+y;
 function coord(lat,lon,z){const n=2**z;return {x:(lon+180)/360*n,y:(1-Math.asinh(Math.tan(rad(clamp(lat,-85.051,85.051))))/Math.PI)*.5*n}}
 function tileUrl(z,x,y){return native?'/flight/elevation-live?z='+z+'&x='+x+'&y='+y:'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+key(z,x,y)+'.png'}
 function decode(str){const b=atob(str),a=new Int16Array(b.length/2);for(let i=0;i<a.length;i++){let v=b.charCodeAt(i*2)+256*b.charCodeAt(i*2+1);a[i]=v>32767?v-65536:v}return a}
 const offline=window.SKY_ELEVATION||{},world=offline.world?decode(offline.world.data):null,locals=new Map();
 function interpolated(a,n,x,y,wrapX=false){
  const x0=Math.floor(x),y0=Math.floor(y),fx=x-x0,fy=y-y0;
  function val(i,j){return a[clamp(j,0,n-1)*n+(wrapX?((i%n+n)%n):clamp(i,0,n-1))]*4}
  return (val(x0,y0)*(1-fx)+val(x0+1,y0)*fx)*(1-fy)+(val(x0,y0+1)*(1-fx)+val(x0+1,y0+1)*fx)*fy
 }
 const global=(lat,lon)=>{if(!world)return 0;const p=coord(lat,wrap(lon),0),n=offline.world.n;return interpolated(world,n,p.x*n-.5,p.y*n-.5,true)};
 function offlineFor(code){
  const info=offline.airports?.[code];if(!info)return {source:'DEM offline kasar',sample:global};
  if(!locals.has(code))locals.set(code,decode(info.data));const data=locals.get(code),[s,w,n,e]=info.bounds;
  return {source:'DEM offline bandara',sample:(lat,lon)=>{
   const u=(lon-w)/(e-w),v=(n-lat)/(n-s);if(u<0||u>1||v<0||v>1)return global(lat,lon);
   const edge=clamp(Math.min(u,1-u,v,1-v)*16,0,1),h=interpolated(data,info.n,u*(info.n-1),v*(info.n-1));return h*edge+global(lat,lon)*(1-edge)
  }};
 }
 // Reuse the existing regional DEM grids during free flight. Their edge weights
 // blend back to the coarse world model; no invented mountains or new downloads.
 const regional=Object.entries(offline.airports||{}).map(([code,info])=>({code,info}));
 const broad=Object.entries(offline.regions||{}).map(([code,info])=>({code,info}));
 const fine=Object.entries(offline.details||{}).map(([code,info])=>({code,info}));
 const pro=Object.entries(offline.proDetails||{}).map(([code,info])=>({code,info}));
 function regionalWeight(info,lat,lon){
  const [s,w,n,e]=info.bounds,u=(lon-w)/(e-w),v=(n-lat)/(n-s);
  return clamp(Math.min(u,1-u,v,1-v)*9,0,1);
 }
 // Signed, row-reset delta varints keep the new measured grids compact.
 function decodeRegional(info){
  if(info.encoding!=='delta-row-v1')return decode(info.data);
  const b=atob(info.data),a=new Int16Array(info.n*info.n);let pos=0;
  for(let j=0;j<info.n;j++){let last=0;for(let i=0;i<info.n;i++){
   let shift=0,value=0,byte;do{if(pos>=b.length||shift>21)throw Error('Invalid regional DEM');byte=b.charCodeAt(pos++);value|=(byte&127)<<shift;shift+=7}while(byte&128);
   last+=(value&1)?-(value+1)/2:value/2;a[j*info.n+i]=last;
  }}
  if(pos!==b.length)throw Error('Invalid regional DEM length');return a;
 }
 function sampleRegional(list,lat,lon,base){
  let sum=0,total=0;
  for(const {code,info} of list){
   const weight=regionalWeight(info,lat,lon);if(weight<=0)continue;
   if(!locals.has(code))locals.set(code,decodeRegional(info));
   const [s,w,n,e]=info.bounds,v=interpolated(locals.get(code),info.n,(lon-w)/(e-w)*(info.n-1),(n-lat)/(n-s)*(info.n-1));
   sum+=v*weight;total+=weight;
  }const coverage=Math.min(1,total);return total?base*(1-coverage)+sum/total*coverage:base;
 }
 function scenery(lat,lon){
  lon=wrap(lon);const world=global(lat,lon);
  // Wide regional terrain first, fine airport grids on top, smooth borders.
  return sampleRegional(pro,lat,lon,sampleRegional(fine,lat,lon,sampleRegional(regional,lat,lon,sampleRegional(broad,lat,lon,world))));
 }
 function installPro(grids){
  const items=Object.entries(grids);
  if(items.length!==2||items.some(([code,v])=>!/_PRO$/.test(code)||v.n!==641||v.encoding!=='delta-row-v1'))throw Error('DEM tidak sesuai');
  pro.length=0;for(const [code,info] of items){locals.delete(code);pro.push({code,info})}
 }
 // Cull non-overlapping grids once per mesh instead of at every vertex.
 function sampler(lat,lon,dy,dx){
  if(Math.abs(wrap(lon))+dx/2>=180)return scenery;
  const groups=[broad,regional,fine,pro].map(group=>group.filter(({info})=>{
   const [s,w,n,e]=info.bounds;
   return n>=lat-dy/2&&s<=lat+dy/2&&e>=wrap(lon)-dx/2&&w<=wrap(lon)+dx/2;
  })).filter(g=>g.length);
  return (y,x)=>{x=wrap(x);let h=global(y,x);for(const g of groups)h=sampleRegional(g,y,x,h);return h};
 }
 function scenerySource(lat,lon){return [...regional,...broad,...fine,...pro].some(({info})=>regionalWeight(info,lat,wrap(lon))>0)?'DEM offline regional':'DEM offline kasar'}
 async function tile(z,x,y){
  const n=2**z;x=(x%n+n)%n;if(y<0||y>=n)return null;const id=key(z,x,y);
  if(cache.has(id)){const v=cache.get(id);cache.delete(id);cache.set(id,v);return v}
  if(pending.has(id))return pending.get(id);if(failed.has(id)&&Date.now()-failed.get(id)<120000)return null;
  const promise=(async()=>{let timer,url;try{
   const ctrl=new AbortController();timer=setTimeout(()=>ctrl.abort(),12000);
   const r=await fetch(tileUrl(z,x,y),{method:'GET',credentials:'omit',referrerPolicy:'no-referrer',signal:ctrl.signal});
   if(!r.ok||!String(r.headers.get('content-type')).startsWith('image/png'))throw Error('DEM unavailable');
   const b=await r.blob();if(b.size>600000||b.size<100)throw Error('Invalid DEM');url=URL.createObjectURL(b);
   const im=new Image();await new Promise((ok,no)=>{im.onload=ok;im.onerror=no;im.src=url});
   if(im.naturalWidth!==256||im.naturalHeight!==256)throw Error('Invalid DEM size');
   const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0);
   const p=g.getImageData(0,0,256,256).data,a=new Float32Array(65536);for(let i=0;i<a.length;i++)a[i]=p[i*4]*256+p[i*4+1]+p[i*4+2]/256-32768;
   cache.set(id,a);while(cache.size>28)cache.delete(cache.keys().next().value);return a;
  }catch(e){failed.set(id,Date.now());while(failed.size>70)failed.delete(failed.keys().next().value);return null}
  finally{clearTimeout(timer);if(url)URL.revokeObjectURL(url);pending.delete(id)}})();
  pending.set(id,promise);return promise
 }
 // At most 9 public tiles per area. Coarser zoom near poles; no bulk prefetch.
 function plan(lat,lon,span,high,low){
  const dx=span*.5/Math.max(.13,Math.cos(rad(lat))),dy=span*.5;
  for(let z=high;z>=low;z--){
   const a=coord(lat+dy,lon-dx,z),b=coord(lat-dy,lon+dx,z),x0=Math.floor(a.x),x1=Math.floor(b.x),y0=Math.floor(a.y),y1=Math.floor(b.y);
   if((x1-x0+1)*(y1-y0+1)>9)continue;
   const list=[];for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)list.push([z,x,y]);return {z,list,lat,lon,dx,dy};
  }return null
 }
 const lonDelta=(a,b)=>wrap(a-b);
 async function loadField(lat,lon,span,local=false){
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>84)return null;
  lon=wrap(lon);const p=plan(lat,lon,span,local?10:6,local?8:5);if(!p)return null;
  const all=await Promise.all(p.list.map(async ([z,x,y])=>[key(z,(x%(2**z)+2**z)%(2**z),y),await tile(z,x,y)]));
  if(all.some(a=>!a[1]))return null;const tiles=new Map(all),n=2**p.z;
  function sample(lat2,lon2){
   const x=p.lon+lonDelta(lon2,p.lon);
   if(Math.abs(lat2-p.lat)>p.dy||Math.abs(x-p.lon)>p.dx)return scenery(lat2,lon2);
   const q=coord(lat2,x,p.z),ix=Math.floor(q.x),iy=Math.floor(q.y),data=tiles.get(key(p.z,(ix%n+n)%n,iy));if(!data)return scenery(lat2,lon2);
   // Bilinear interpolation across tile seams when neighbor tiles are available.
   const px=q.x*256-.5,py=q.y*256-.5,i=Math.floor(px),j=Math.floor(py),fx=px-i,fy=py-j;
   function value(u,v){
    let tx=Math.floor(u/256),ty=Math.floor(v/256),t=tiles.get(key(p.z,(tx%n+n)%n,ty));if(t)return t[(v-ty*256)*256+u-tx*256];
    return data[clamp(v-iy*256,0,255)*256+clamp(u-ix*256,0,255)]
   }
   const h=(value(i,j)*(1-fx)+value(i+1,j)*fx)*(1-fy)+(value(i,j+1)*(1-fx)+value(i+1,j+1)*fx)*fy;const edge=clamp((1-Math.max(Math.abs(lat2-p.lat)/p.dy,Math.abs(x-p.lon)/p.dx))*8,0,1);return edge*h+(1-edge)*scenery(lat2,lon2)
  }
  return {source:'DEM online',sample,lat,lon,span,contains:(a,b)=>Math.abs(a-lat)<p.dy*.55&&Math.abs(lonDelta(b,lon))<p.dx*.55}
 }
 function airport(code){return fields.get(code)||offlineFor(code)}
 async function loadAirport(code,lat,lon){
  if(fields.has(code))return fields.get(code);if(fieldPending.has(code))return fieldPending.get(code);
  const q=loadField(lat,lon,.52,true).then(f=>{if(f){fields.set(code,f);while(fields.size>6)fields.delete(fields.keys().next().value)}return f}).finally(()=>fieldPending.delete(code));
  fieldPending.set(code,q);return q
 }
 window.SkyElevation={sampler,installPro,global,scenery,scenerySource,airport,loadAirport,loadField,coord,plan,tileUrl};
})();
