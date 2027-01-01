/* Historical satellite atlas, selected by simulated geography only.
   EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH
   (Contains modified Copernicus Sentinel data 2024), CC BY-NC-SA 4.0. */
'use strict';
(() => {
 const list=Array.isArray(window.SKY_ULTRA_REGIONS)?window.SKY_ULTRA_REGIONS:[],cache=new Map(),pending=new Map();
 const valid=r=>r&&typeof r.id==='string'&&/^ultra\/[a-z0-9-]+\.webp$/.test(r.path)&&Array.isArray(r.bounds)&&r.bounds.length===4&&r.bounds.every(Number.isFinite)&&r.bounds[0]<r.bounds[2]&&r.bounds[1]<r.bounds[3]&&r.width===2048&&r.height===2048;
 const regions=list.filter(valid);
 function pixels(r,b){const [w,s,e,n]=r.bounds;return Math.min(r.width*(b.east-b.west)/(e-w),r.height*(b.north-b.south)/(n-s))}
 function select(b){
  if(!b||![b.west,b.south,b.east,b.north].every(Number.isFinite)||b.east<=b.west||b.north<=b.south)return null;
  let best=null,score=0;
  for(const r of regions){const [w,s,e,n]=r.bounds;if(b.west<w-1e-7||b.east>e+1e-7||b.south<s-1e-7||b.north>n+1e-7)continue;
   const q=pixels(r,b);if(q>score){best=r;score=q}
  }return best;
 }
 function image(r){
  if(!valid(r))return Promise.resolve(null);
  if(cache.has(r.id)){const im=cache.get(r.id);cache.delete(r.id);cache.set(r.id,im);return Promise.resolve(im)}
  if(pending.has(r.id))return pending.get(r.id);
  const p=new Promise(resolve=>{
   const im=new Image();let done=false;
   const finish=v=>{if(done)return;done=true;clearTimeout(timer);im.onload=im.onerror=null;resolve(v)};
   const timer=setTimeout(()=>finish(null),10000);
   im.onload=()=>finish(im.naturalWidth===r.width&&im.naturalHeight===r.height?im:null);im.onerror=()=>finish(null);im.src=r.path;
  }).then(im=>{if(im){cache.set(r.id,im);while(cache.size>3)cache.delete(cache.keys().next().value)}return im}).finally(()=>pending.delete(r.id));
  pending.set(r.id,p);return p;
 }
 async function imageAt(b,r=select(b)){if(!r)return null;const im=await image(r);if(!im)return null;const [west,south,east,north]=r.bounds;return {image:im,bounds:{...b,west,south,east,north},source:'ultra',region:r.id}}
 window.SkyUltra=Object.freeze({select,pixels,imageAt,regions:()=>regions.map(r=>({...r,bounds:r.bounds.slice()}))});
})();
