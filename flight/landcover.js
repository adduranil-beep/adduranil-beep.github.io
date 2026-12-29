/* Geographic scenery classes: ESA WorldCover 2021 v200, CC BY 4.0.
   Coarse cells guide decorative 3D placement, never flight physics. */
'use strict';
(function(root){
 const N=32, valid=/^[0-9ab]+$/;
 function grid(raw){
  if(!Array.isArray(raw)||raw.length!==5)return null;
  const [s,w,n,e,data]=raw;
  if(![s,w,n,e].every(Number.isFinite)||n<=s||e<=w||typeof data!=='string'||data.length!==N*N||!valid.test(data))return null;
  return {bounds:[s,w,n,e],data,source:'ESA WorldCover 2021 • EST ~470 m',
   at(lat,lon){if(lat<=s||lat>n||lon<w||lon>=e)return 0;return parseInt(data[Math.min(N-1,Math.floor((n-lat)/(n-s)*N))*N+Math.min(N-1,Math.floor((lon-w)/(e-w)*N))],16)||0},
   rgba(){const a=new Uint8Array(N*N*4);for(let i=0;i<N*N;i++){const v=parseInt(data[i],16);a[i*4]=v;a[i*4+3]=255}return a}
  };
 }
 function rgb(r,g,b){
  if(![r,g,b].every(Number.isFinite))return 0;
  const hi=Math.max(r,g,b),lo=Math.min(r,g,b);
  if(b>r*1.12&&b>=g*.86&&hi<190)return 8;
  if(g>r*1.12&&g>b*1.12&&g<145)return 1;
  if(g>r*1.07&&g>b*1.1)return 3;
  if(hi>105&&hi-lo<37&&g>70)return 5;
  return 0;
 }
 function imageMap(im){
  if(!im?.image||!im.bounds)return null;
  try{
   const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
   const c=canvas.getContext('2d',{willReadFrequently:true});c.drawImage(im.image,0,0,256,256);
   const p=c.getImageData(0,0,256,256).data,{south:s,west:w,north:n,east:e}=im.bounds;
   return {source:'EOX 2024 • klasifikasi warna EST',at(lat,lon){
    if(lat<=s||lat>n||lon<w||lon>=e)return 0;
    const i=(Math.floor((n-lat)/(n-s)*256)*256+Math.floor((lon-w)/(e-w)*256))*4;
    return rgb(p[i],p[i+1],p[i+2]);
   }};
  }catch(e){return null}
 }
 const isWater=c=>c===8||c===9||c===10, urban=c=>c===5, field=c=>c===4;
 const treeChance=c=>({1:.96,2:.19,3:.035,4:.025,5:.07,6:0,7:0,8:0,9:0,10:.35,11:0}[c]??.42);
 const api={N,grid,rgb,imageMap,isWater,urban,field,treeChance};
 if(typeof module!=='undefined')module.exports=api;else root.SkyCover=api;
})(typeof window!=='undefined'?window:globalThis);
