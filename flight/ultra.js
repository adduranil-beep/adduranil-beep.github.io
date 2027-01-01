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
 // Only these stored ZIP entries are accepted. Read one at a time without
 // inflating the archive or evaluating any code from the selected file.
 const packSpec=[["ambon", 488106, "3ca8e799777de3681ed2ceae9b26fc8cadc799af797fa6f364476ef0642d94c7"],
  ["bali-close", 793474, "46baa75542e152ed0372ff1918a21c0d0b6a1d2ecac0a74ed02c5a42daa48841"],
  ["bali-pro", 2027254, "650285e50e9917a9004e4f3bbbc54178fa918d4f217dfc470f43925059d059e2"],
  ["bali", 638988, "cc9a27cb63ace044b115ca842ae34c5ee53d8e08c9fb566990e206948718cb11"],
  ["balikpapan", 707810, "461f6901502f02afa8e9cee6263a591c6475372dffcf44386e0366414660a5c1"],
  ["bandung-close", 1584862, "4c13916074ae02978acddd4283c0d1a0d004500216c3fe9f9bbc97f11add49e4"],
  ["bandung-pro", 5065688, "af6882ba5aec55ecb3e2f514606404fca5b29298a05237593b6667ecf2d2ebdb"],
  ["bandung", 1639276, "ec1c3381020182dcd9a4708dc2bec4306c3b9890a0097e72b479af1c0f00e01f"],
  ["bromo-pro", 4714034, "6c8d9b6c972a9ac50fd4f6d7a2f5d14726030fabb3d98536658f00e18bf8f26c"],
  ["bromo", 1403306, "5df9562a564612c85d2215156f05f5b8d30ae6d71a1a6e80723f09cda1d4e6e5"],
  ["cirebon", 1148146, "bc03d06b4e4a9b8ffdfecdcc8ae7c41f435de2170cf3f7cef8cd70a60e8cb97a"],
  ["jakarta-close", 1415906, "158f38637b3a616efbb0d756d53c3282cb1864cf1257e3c08b61f9b9ccf0d3df"],
  ["jakarta-pro", 3680216, "a6d35db272b657a3b7334435d0ab8598541f17a60cdd76839640c0b02b225f29"],
  ["jakarta", 1303096, "68c29614e3af812fdd56b6576e269ce860a14a911b9fa36aaef8948b431b9a32"],
  ["java-01", 309866, "076fe2aa2362df0c53848ccff9809fd6649d708c05c6ba5cb30d062348614a54"],
  ["java-02", 337780, "b370eead6fa0e0aa7af30969406aa8f44fb8967fd89c3e91f98a978043abe5a0"],
  ["java-03", 320376, "53ede7348bda2ba6b2c6f319a18d3d36162e3629561953265460b2fe9524839e"],
  ["java-04", 376632, "4a8fdabc0ce0b6ad5a9b2baa963a44c1e7ea7f79d43ba33f9760ed84a33efb0d"],
  ["java-05", 308688, "74066a3697c21871a5c272469bf4cda8791c1c73daa8b4702d26bc2a3ba4eac5"],
  ["java-06", 199466, "f69573e3bd8c0294b81c700fb606011247fa539a8e640288bfece05f7431f309"],
  ["java-07", 171966, "e294315052abf45d3a8cffd067644264dc110c984c2ef70ab1c64a80fcd5b613"],
  ["jayapura", 709944, "e7869010947ac558f1ad09835a1f6f52489633fe443992ccec6ad66ab8ae47f9"],
  ["lombok", 930738, "39aebf4be5d4e6bc8975f066485de2933e60183a638b39046aa44ce43fc23bd8"],
  ["makassar", 985816, "5b7bcb8e82485400322ef180c0a4e1a666a5d0e719066902a5adebb8cfdb5df6"],
  ["medan", 1265248, "18cc6cd449112aa2bd786ee8b850922d101458ad415de67ea6254c3728559b69"],
  ["merapi-pro", 5555214, "4d1ee806254cdb33d8cf65593991d9061c391bf57af0f965a9b74d29809d932d"],
  ["palembang", 1386786, "68b8c967cbad617ba7f4fbecad9ba1d00ef830d94b43d7fff51edb07a324c669"],
  ["semarang", 1262466, "f07d8efe1f39363cf056485fe6f50d843c7ae51f3cd3da95a2fb641b4bd2b5ac"],
  ["surabaya-close", 1076962, "f2048f1db48956a9eb4f9860ec7ce8afc7d9ff0de08ceeaa7c3b9dbc3c56dced"],
  ["surabaya", 1356316, "c19ce852728f0374c7512c2e4af6b10bbdb1fe5cacdef72f6e8ab3d8bc1f5711"],
  ["yogyakarta", 1433868, "4b35ee3f72b5e95eaba1dcdf5756adffd58bcc3e73138c31c8d396f46fde5a2e"],
  ["dem", 1097413, "b98ecee90515762441346d3d44dfdadb7cefc276d3e980f965b3162554479599"]];
 const storeKey='skyways-assets-458';
 let generation=0;
 async function readPack(file){
  if(!file||file.size<1000||file.size>100*1024*1024)throw Error('Ukuran ZIP tidak sesuai');
  const files=new Map();let pos=0;
  for(const [id,size,hash] of packSpec){
   const name=id==='dem'?'Sumber-elevasi-Pro.json':'overlay/flight/ultra/'+id+'.webp';
   const bytes=await file.slice(pos,pos+30+name.length).arrayBuffer(),v=new DataView(bytes);
   if(bytes.byteLength!==30+name.length||v.getUint32(0,true)!==0x04034b50||v.getUint16(6,true)!==0||
      v.getUint16(8,true)!==0||v.getUint32(18,true)!==size||v.getUint32(22,true)!==size||
      v.getUint16(26,true)!==name.length||v.getUint16(28,true)!==0||
      new TextDecoder().decode(new Uint8Array(bytes,30))!==name)throw Error('Pilih ZIP asli Skyways v4.58');
   pos+=bytes.byteLength;
   const data=await file.slice(pos,pos+size).arrayBuffer();pos+=size;
   const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
   if(Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')!==hash)throw Error('Aset rusak: '+id);
   files.set(id,new Blob([data],{type:id==='dem'?'application/json':'image/webp'}));
  }
  return files;
 }
 function storage(write){
  return new Promise((resolve,reject)=>{
   const req=indexedDB.open(storeKey,1);
   req.onupgradeneeded=()=>req.result.createObjectStore('tiles');
   req.onerror=req.onblocked=()=>reject(Error('Penyimpanan tidak tersedia'));
   req.onsuccess=()=>{
    const db=req.result;
    try{
     const tx=db.transaction('tiles',write?'readwrite':'readonly'),st=tx.objectStore('tiles');
     const result=new Map();
     tx.oncomplete=()=>{db.close();resolve(result)};
     tx.onabort=()=>{db.close();reject(tx.error)};
     if(write){for(const [id,data] of write)st.put(data,id)}
     else{
      const cursor=st.openCursor();
      cursor.onsuccess=()=>{const row=cursor.result;if(row){result.set(row.key,row.value);row.continue()}}
     }
    }catch(e){db.close();reject(e)}
   };
  });
 }
 async function activate(files){
  if(files.size!==packSpec.length||!packSpec.every(([id,size])=>files.get(id)?.size===size))throw Error('Paket tidak lengkap');
  const grids=JSON.parse(await files.get('dem').text());
  window.SkyElevation.installPro(grids);
  generation++;cache.clear();pending.clear();
  for(const [id,blob] of files)if(id!=='dem')imports.set(id,blob);
 }
 async function bind(input,status,refresh){
  input.disabled=true;
  try{
   const old=await storage();
   if(old.size){await activate(old);status.textContent='31 citra + 2 peta elevasi siap dari perangkat.';refresh()}
  }catch(e){status.textContent='Cache belum tersedia. Pilih ZIP untuk sesi ini.'}
  finally{input.disabled=false}
  input.addEventListener('change',async()=>{
   if(!input.files.length)return;
   input.disabled=true;
   try{
    const file=input.files[0];
    if(/\.zip$/i.test(file.name)){
     status.textContent='Memeriksa 31 citra dan 2 peta elevasi…';
     const files=await readPack(file);
     await activate(files);refresh();
     try{await storage(files);status.textContent='31 citra + 2 peta elevasi tersimpan di perangkat.'}
     catch(e){status.textContent='Paket aktif hanya untuk sesi ini. Periksa ruang simpan.'}
    }else{
     const count=await importFiles(input.files);
     if(count)refresh();
     status.textContent=count?count+' citra 4K aktif untuk sesi ini.':'Pilih ZIP v4.58 atau WebP 4K yang sesuai.';
    }
   }catch(e){status.textContent='Impor gagal. '+e.message}
   finally{input.value='';input.disabled=false}
  });
 }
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
  for(const r of available()){if(r.width===4096&&window.SkyProUltra&&!window.SkyProUltra.highResolution())continue;const [w,s,e,n]=r.bounds;if(b.west<w-1e-7||b.east>e+1e-7||b.south<s-1e-7||b.north>n+1e-7)continue;
   const q=pixels(r,b);if(q>score){best=r;score=q}
  }return best;
 }
 function image(r){
  if(!valid(r))return Promise.resolve(null);
  if(cache.has(r.id)){const im=cache.get(r.id);cache.delete(r.id);cache.set(r.id,im);return Promise.resolve(im)}
  if(pending.has(r.id))return pending.get(r.id);
  const epoch=generation,p=new Promise(resolve=>{
   const im=new Image();let done=false,objectUrl=imports.has(r.id)?URL.createObjectURL(imports.get(r.id)):null;
   const finish=v=>{if(done)return;done=true;clearTimeout(timer);im.onload=im.onerror=null;if(objectUrl)URL.revokeObjectURL(objectUrl);resolve(v)};
   const timer=setTimeout(()=>finish(null),10000);
   im.onload=()=>finish(im.naturalWidth===r.width&&im.naturalHeight===r.height?im:null);im.onerror=()=>finish(null);im.src=objectUrl||r.path;
  }).then(im=>{if(epoch!==generation)return null;if(im){cache.set(r.id,im);while([...cache.values()].reduce((sum,i)=>sum+i.naturalWidth*i.naturalHeight,0)>25165824)cache.delete(cache.keys().next().value)}return im}).finally(()=>{if(pending.get(r.id)===p)pending.delete(r.id)});
  pending.set(r.id,p);return p;
 }
 async function imageAt(b,r=select(b)){if(!r)return null;const im=await image(r);if(!im)return null;const [west,south,east,north]=r.bounds;return {image:im,bounds:{...b,west,south,east,north},source:'ultra',region:r.id}}
 window.SkyUltra=Object.freeze({select,pixels,imageAt,importFiles,bind,readPack,hasLocal:id=>imports.has(id),regions:()=>available().map(r=>({...r,bounds:r.bounds.slice()}))});
})();
