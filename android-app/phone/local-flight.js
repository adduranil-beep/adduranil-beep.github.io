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
 // Both manual and route flight use delivered engine power after spool-up.
 // P.target sets equilibrium speed, including configuration limits. At low
 // speed the available acceleration depends on power and airframe drag.
 function driveStep(p,s,h,thrust,dt,command=Infinity){
  const power=clamp(thrust,0,1);
  const goal=Math.min(command,P.target(p,h,power,s.flaps,s.gear,s.spoiler));
  const drag=(s.gear?.075:0)+.045*s.flaps+.23*s.spoiler;
  const lapse=1-.24*clamp(h/p.cruiseAlt,0,1);
  const available=p.airAccel*lapse*Math.max(0,1.62*power-.045-drag);
  const gain=p.response*(goal>s.v?1+.65*Math.max(0,power-.65):1);
  const delta=(goal-s.v)*(-Math.expm1(-gain*dt));
  return clamp(delta,-p.airAccel*1.55*dt,available*dt);
 }
 function airStep(p,s,h,thrust,dt){
  const dv=driveStep(p,s,h,thrust,dt);
  const gravity=9.80665*clamp(s.vs/Math.max(35,s.v),-.30,.30);
  const induced=.32*Math.tan(s.r)**2;
  return Math.max(0,s.v+dv-(gravity+induced)*dt);
 }
 // Assist only eases an excessive nose-up request as IAS drops. Do not
 // override a push, the autopilot, throttle or a normal approach.
 function assistPitch(p,s,ias,requested,dt){
  if(!s.assist||s.ap||requested<=0)return requested;
  const margin=clamp((ias/p.approach-.95)/.40,0,1);
  const maxPitch=(7+15*margin*margin)*Math.PI/180;
  return Math.min(requested,Math.max(maxPitch,s.p-10*Math.PI/180*dt));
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
 return {frameSeconds,response,turnRate,driveStep,airStep,assistPitch,eta,track,profile};
})();
