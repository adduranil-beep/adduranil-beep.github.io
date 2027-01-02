// Phone-only scheduling. Simulation time and graphics presets are independent.
window.SkyPhoneFrames=(()=>{
 let next=0,previousMode='',lastSample=0,count=0,fps=null,layout=null;
 let job=null,buffer=null,atlasSkips=0,terrainSwaps=0;
 function due(t,mode){
  if(mode!==previousMode||t<lastSample){
   next=t;previousMode=mode;count=0;lastSample=t;fps=null;layout=null;
  }
  if(mode==='hidden'||t+.6<next)return false;
  const step=1000/(mode==='flight'?60:mode==='paused'?12:6);
  next+=step;
  // Missed refreshes must not cause a burst of queued draws.
  if(next<=t+.6)next=t+step;
  if(mode==='flight'){
   if(t-lastSample>=1000){fps=Math.round(count*1000/(t-lastSample));count=0;lastSample=t}
   count++;
  }
  return true;
 }
 // Cache layout only. Instrument needles, warning lights and controls stay live.
 function deck(w,h,aircraft,wide,expanded,tools,calculate){
  const t=performance.now(),a=layout;
  if(!a||a.w!==w||a.h!==h||a.aircraft!==aircraft||a.wide!==wide||
     a.expanded!==expanded||a.tools!==tools||t-a.time>=180){
   layout={w,h,aircraft,wide,expanded,tools,time:t,value:calculate(w,h)};
  }
  return layout.value;
 }
 function invalidate(){layout=null}
 function observe(){
  if(typeof ResizeObserver!=='function')return;
  const watcher=new ResizeObserver(invalidate);
  document.querySelectorAll('#flight-header-stack,#message,#notice-rail,#camera-tools,.pilot-module,.engine,#center-buttons,#nav-rwy').forEach(el=>watcher.observe(el));
 }
 // Build the full indexed mesh in staging arrays. Never upload partial rows.
 // The normal accumulation follows the same triangle order as Three.js.
 function begin(g,key,center,height,lat,lon,dy,dx,scale){
  const n=g.attributes.position.count;
  if(!buffer||buffer.elev.length!==n)buffer={pos:new Float32Array(n*3),elev:new Float32Array(n),normal:new Float32Array(n*3)};
  buffer.pos.set(g.attributes.position.array);
  buffer.normal.fill(0);
  job={g,key,center,height,lat,lon,dy,dx,scale,datum:Math.max(0,height(lat,lon)),stage:0,i:0};
 }
 function work(clock=()=>performance.now()){
  const a=job;if(!a)return false;
  const {pos,elev,normal}=buffer,attrs=a.g.attributes,uv=attrs.uv.array,idx=a.g.index.array;
  const end=clock()+2;
  do{
   if(a.stage===0){
    const stop=Math.min(elev.length,a.i+256);
    for(;a.i<stop;a.i++){
     const i=a.i,y=a.lat+(uv[i*2+1]-.5)*a.dy,x=a.lon+(uv[i*2]-.5)*a.dx;
     const z=a.height(y,x);
     elev[i]=z;pos[i*3+2]=(Math.max(0,z)-a.datum)*a.scale;
    }
    if(a.i===elev.length){a.stage=1;a.i=0}
   }else if(a.stage===1){
    const stop=Math.min(idx.length,a.i+3072);
    for(;a.i<stop;a.i+=3){
     const i=3*idx[a.i],j=3*idx[a.i+1],k=3*idx[a.i+2];
     const x=pos[k]-pos[j],y=pos[k+1]-pos[j+1],z=pos[k+2]-pos[j+2];
     const u=pos[i]-pos[j],v=pos[i+1]-pos[j+1],w=pos[i+2]-pos[j+2];
     const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
     normal[i]+=nx;normal[i+1]+=ny;normal[i+2]+=nz;
     normal[j]+=nx;normal[j+1]+=ny;normal[j+2]+=nz;
     normal[k]+=nx;normal[k+1]+=ny;normal[k+2]+=nz;
    }
    if(a.i===idx.length){a.stage=2;a.i=0}
   }else{
    const stop=Math.min(normal.length,a.i+3072);
    for(;a.i<stop;a.i+=3){
     const i=a.i,x=normal[i],y=normal[i+1],z=normal[i+2];
     const inv=1/(Math.sqrt(x*x+y*y+z*z)||1);
     normal[i]=x*inv;normal[i+1]=y*inv;normal[i+2]=z*inv;
    }
    if(a.i===normal.length){
     attrs.position.array.set(pos);attrs.cruiseElev.array.set(elev);attrs.normal.array.set(normal);
     attrs.position.needsUpdate=attrs.cruiseElev.needsUpdate=attrs.normal.needsUpdate=true;
     a.g.boundingSphere=null;terrainSwaps++;job=null;return true;
    }
   }
  }while(clock()<end);
  return false;
 }
 function cancel(){job=null}
 function stage(g,key,center,lat,lon,dy,dx,width,aerial,getHeight){
  if(job&&(job.g!==g||job.key!==key))cancel();
  if(!job)begin(g,key,center,getHeight(),lat,lon,dy,dx,76000/width*(aerial?.60:1));
  const snapshot=job.center;
  return work()?snapshot:null;
 }
 function stats(){return {fps,atlasSkips,terrainSwaps}}
 return {due,observe,deck,invalidate,stage,cancel,stats,busy:()=>job!==null,covered(){atlasSkips++}};
})();
