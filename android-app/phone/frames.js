// Phone-only scheduling. Simulation time and graphics presets are independent.
window.SkyPhoneFrames=(()=>{
 let next=0,previousMode='',lastSample=0,count=0,fps=null,layout=null;
 let job=null,buffer=null,atlasSkips=0,terrainSwaps=0;
 function due(t,mode){
  if(mode!==previousMode||t<lastSample){
   resetWindow();next=t;previousMode=mode;count=0;lastSample=t;fps=null;layout=null;
  }
  if(mode==='hidden'||t+.6<next)return false;
  const step=1000/(mode==='flight'?30:mode==='paused'?12:6);
  next+=step;
  // Missed refreshes must not cause a burst of queued draws.
  if(next<=t+.6)next=t+step;
  if(mode==='flight'){
   if(t-lastSample>=1000){fps=Math.round(count*10000/(t-lastSample))/10;count=0;lastSample=t}
   count++;
  }
  return true;
 }
 // The controller only sees intervals between rendered flight frames.
 // Ignore menus, pauses, atlas views and the first draw on resume.
 const limits=[
  {pixels:1650000,volumes:8,steps:64},
  {pixels:940000,volumes:4,steps:32},
  {pixels:660000,volumes:2,steps:22},
  {pixels:440000,volumes:1,steps:14},
  {pixels:300000,volumes:0,steps:12}
 ];
 let level=1,slow=0,severe=0,steady=0,ignore=true,hold=0,lastWidth=0,lastHeight=0;
 function resetWindow(){slow=severe=steady=0;ignore=true}
 function levelFor(mode){return Math.max(level,mode==='auto'?3:mode==='ultra'?2:0)}
 function ratio(mode,dpr,w,h,maxTexture){
  const cap=limits[levelFor(mode)].pixels;
  return Math.min(maxTexture/Math.max(1,w,h),Math.max(1,dpr||1),Math.max(.65,Math.sqrt(cap/Math.max(1,w*h))));
 }
 function volumeCount(p,storm){return Math.min(p.cloudVolumes,limits[level].volumes,storm>.5?3:8)}
 function samples(p,storm){return Math.min(p.cloudSteps,limits[level].steps,storm>.5?32:64)}
 function pressure(ms,photo){
  if(previousMode!=='flight'||photo||!Number.isFinite(ms)||ms<=0){resetWindow();return false}
  if(ignore){ignore=false;return false}
  // A single compilation or OS stall should not resize the drawing buffer.
  severe=ms>=85?severe+1:0;
  slow=ms>41?slow+1:Math.max(0,slow-1);
  if(hold>0)hold--;
  steady=ms<38&&hold===0?steady+1:0;
  let nextLevel=level;
  if(severe>=3||slow>=6)nextLevel=Math.min(4,level+(severe>=3?2:1));
  else if(steady>=180)nextLevel=Math.max(0,level-1);
  if(nextLevel===level)return false;
  hold=nextLevel>level?240:0;
  level=nextLevel;resetWindow();return true;
 }
 function tune(renderer,mode,ms,photo){
  const changed=pressure(ms,photo);
  if(!changed&&lastWidth===innerWidth&&lastHeight===innerHeight)return;
  lastWidth=innerWidth;lastHeight=innerHeight;
  const target=ratio(mode,devicePixelRatio,innerWidth,innerHeight,renderer.capabilities.maxTextureSize);
  if(Math.abs(target-renderer.getPixelRatio())>.01)renderer.setPixelRatio(target);
 }
 // Near, detail and cruise can reference the same offline region. Keep one
 // GPU texture until the last binding is gone. No inactive regions are held.
 const tiles=new Map(),owners=new WeakMap();
 let reused=0;
 function borrow(im,create){
  if(!im.region)return create(im);
  let entry=tiles.get(im.region);
  if(!entry){
   entry={region:im.region,texture:create(im),refs:0};
   tiles.set(im.region,entry);owners.set(entry.texture,entry);
  }else reused++;
  entry.refs++;
  return entry.texture;
 }
 function release(texture){
  const entry=owners.get(texture);
  if(entry){
   if(--entry.refs>0)return;
   tiles.delete(entry.region);owners.delete(texture);
  }
  texture.dispose();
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
 function stats(){return {fps,level,reused,tiles:tiles.size,atlasSkips,terrainSwaps}}
 return {borrow,release,due,tune,pressure,ratio,samples,volumeCount,observe,deck,invalidate,stage,cancel,stats,busy:()=>job!==null,covered(){atlasSkips++}};
})();
