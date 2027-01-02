// Installed only in Skyways HP. SI units internally. Illustrative game model.
const SkyLocal=(()=>{
 const P=SkyPerformance,clamp=(v,l,h)=>Math.max(l,Math.min(v,h));
 // Bound work per visual frame, including on slow software renderers.
 function frameSeconds(milliseconds,stopped){
  return stopped?0:clamp(milliseconds/1000,0,1);
 }
 function response(s,command,dt,prop){
  const spool=s.spool??s.thr;
  return s.spool=spool+(command-spool)*(1-Math.exp(-dt/(prop?1.1:2.1)));
 }
 function turnRate(bank,tas){
  return -9.80665*Math.tan(bank)/Math.max(tas,35);
 }
 function airStep(p,s,h,thrust,dt){
  // Partition energy between acceleration and climbing. Preserve gear and flap drag.
  const dv=P.airStep(p,s.v,h,thrust,s.flaps,s.gear,s.spoiler,dt)-s.v;
  const gravity=9.80665*clamp(s.vs/Math.max(35,s.v),-.30,.30);
  const induced=.32*Math.tan(s.r)**2;
  return Math.max(0,s.v+dv-(gravity+induced)*dt);
 }
 function eta(p,km){
  const h=P.routeAltitude(p,km);
  return Math.max(1,Math.round(km*1000/(60*P.normalTAS(p,h))));
 }
 function track(v,vs,course,wind){
  const forward=Math.sqrt(Math.max(0,v*v-vs*vs));
  const tail=wind.x*Math.sin(course)-wind.z*Math.cos(course);
  const cross=wind.x*Math.cos(course)+wind.z*Math.sin(course);
  const crab=-Math.asin(clamp(cross/Math.max(.01,forward),-1,1));
  return {gs:Math.max(0,forward*Math.cos(crab)+tail),heading:course+crab};
 }
 function profile(p,h,left,level,arrival){
  // Capture a descending path near the destination instead of teleporting to cruise.
  const target=Math.min(level,arrival+167+Math.max(0,left-3)*52);
  const vs=clamp((target-h)*.12,p.prop?-8:-14,p.prop?7:13);
  const normal=P.normalTAS(p,h);
  const terminal=P.toTAS(p.approach,h);
  const slow=terminal+(normal-terminal)*clamp((left-3)/47,0,1);
  const climb=P.toTAS((p.prop?185:250)*P.KT,h);
  return {vs,goal:Math.min(slow,h<3048?climb:normal)};
 }
 return {frameSeconds,response,turnRate,airStep,eta,track,profile};
})();
