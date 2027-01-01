/* Historical satellite atlas, selected by simulated geography only.
   EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH
   (Contains modified Copernicus Sentinel data 2024), CC BY-NC-SA 4.0. */
'use strict';
(() => {
 const list=Array.isArray(window.SKY_ULTRA_REGIONS)?window.SKY_ULTRA_REGIONS:[],cache=new Map(),pending=new Map(),imports=new Map();
 const valid=r=>r&&typeof r.id==='string'&&/^ultra\/[a-z0-9-]+\.webp$/.test(r.path)&&Array.isArray(r.bounds)&&r.bounds.length===4&&r.bounds.every(Number.isFinite)&&r.bounds[0]<r.bounds[2]&&r.bounds[1]<r.bounds[3]&&[2048,4096].includes(r.width)&&r.height===r.width;
 const regions=list.filter(valid);
 // Optional 4K file pack stays on the device. Never upload files or device location.
 const proRegions=[
  ['jakarta-pro',[106.515,-6.265,106.785,-5.995]],
  ['bandung-pro',[107.32,-7.16,107.84,-6.64]],
  ['bromo-pro',[112.46,-8.19,112.98,-7.67]],
  ['merapi-pro',[110.20,-7.87,110.72,-7.35]],
  ['bali-pro',[114.94,-8.98,115.46,-8.46]]
 ].map(([id,bounds])=>({id,bounds,path:'ultra/'+id+'.webp',width:4096,height:4096,source:'EOX Sentinel-2 cloudless 2024'}));
 function available(){return [...regions,...proRegions.filter(r=>imports.has(r.id)&&!regions.some(x=>x.id===r.id))]}
 async function importFiles(files){
  let count=0;
  for(const file of Array.from(files||[]).slice(0,5)){
   const region=proRegions.find(r=>file.name===r.id+'.webp');
   if(!region||file.size<1000||file.size>18000000)continue;
   const url=URL.createObjectURL(file);
   try{
    const im=new Image();await new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=reject;im.src=url});
    if(im.naturalWidth!==4096||im.naturalHeight!==4096)continue;
    imports.set(region.id,file);cache.delete(region.id);count++;
   }catch(e){}finally{URL.revokeObjectURL(url)}
  }return count;
 }
 
 function pixels(r,b){const [w,s,e,n]=r.bounds;return Math.min(r.width*(b.east-b.west)/(e-w),r.height*(b.north-b.south)/(n-s))}
 function select(b){
  if(!b||![b.west,b.south,b.east,b.north].every(Number.isFinite)||b.east<=b.west||b.north<=b.south)return null;
  let best=null,score=0;
  for(const r of available()){const [w,s,e,n]=r.bounds;if(b.west<w-1e-7||b.east>e+1e-7||b.south<s-1e-7||b.north>n+1e-7)continue;
   const q=pixels(r,b);if(q>score){best=r;score=q}
  }return best;
 }
 function image(r){
  if(!valid(r))return Promise.resolve(null);
  if(cache.has(r.id)){const im=cache.get(r.id);cache.delete(r.id);cache.set(r.id,im);return Promise.resolve(im)}
  if(pending.has(r.id))return pending.get(r.id);
  const p=new Promise(resolve=>{
   const im=new Image();let done=false,objectUrl=imports.has(r.id)?URL.createObjectURL(imports.get(r.id)):null;
   const finish=v=>{if(done)return;done=true;clearTimeout(timer);im.onload=im.onerror=null;if(objectUrl)URL.revokeObjectURL(objectUrl);resolve(v)};
   const timer=setTimeout(()=>finish(null),10000);
   im.onload=()=>finish(im.naturalWidth===r.width&&im.naturalHeight===r.height?im:null);im.onerror=()=>finish(null);im.src=objectUrl||r.path;
  }).then(im=>{if(im){cache.set(r.id,im);while(cache.size>3)cache.delete(cache.keys().next().value)}return im}).finally(()=>pending.delete(r.id));
  pending.set(r.id,p);return p;
 }
 async function imageAt(b,r=select(b)){if(!r)return null;const im=await image(r);if(!im)return null;const [west,south,east,north]=r.bounds;return {image:im,bounds:{...b,west,south,east,north},source:'ultra',region:r.id}}
 window.SkyUltra=Object.freeze({select,pixels,imageAt,importFiles,regions:()=>available().map(r=>({...r,bounds:r.bounds.slice()}))});
})();
