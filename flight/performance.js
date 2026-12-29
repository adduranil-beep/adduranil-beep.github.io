/* Representative civil-aircraft speeds for the Skyways entertainment game.
   Published cruise Mach/TAS references; other coefficients are fictional gameplay
   tuning, not certified performance, V-speeds, operational limits or training. */
'use strict';
const SkyPerformance=(()=>{
 const KT=.514444, clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),num=(v,d=0)=>Number.isFinite(v)?v:d;
 // [representative Mach (jets) or knots TAS (ATR), cruise metres, size/response family,
 //  ground acceleration game coefficient, airborne response, approach game reference m/s]
 const rows={
  'ATR42-300':[255,5700,.78,2.10,.110,57],
  'ATR42-500':[300,6200,.80,2.38,.117,58],
  'ATR42-600':[289,6200,.81,2.45,.120,58],
  'ATR72-200':[275,5900,.86,1.98,.096,62],
  'ATR72-500':[280,6200,.88,2.16,.105,63],
  'ATR72-600':[270,6200,.89,2.24,.110,63],
  A220:[.78,10500,.94,2.57,.095,69],
  A320:[.78,10500,1,2.56,.093,72],
  A321:[.79,10500,1.06,2.38,.088,75],
  'B737-800':[.79,10500,1.02,2.52,.094,73],
  'B737-MAX':[.79,10700,1.03,2.61,.096,73],
  A330:[.82,10800,1.10,2.24,.082,77],
  B787:[.85,11100,1.10,2.40,.085,77],
  A350:[.85,11100,1.12,2.35,.082,78],
  B777:[.84,11000,1.15,2.19,.078,79],
  B747:[.845,11000,1.17,2.09,.074,80],
  A380:[.85,11000,1.13,2.06,.072,77]
 };
 // Simple standard-atmosphere density/temperature. IAS is an approximate
 // equivalent-speed visual indicator; no compressibility/calibration correction.
 function atmosphere(h){
  h=clamp(num(h),0,14000);const t=Math.max(216.65,288.15-.0065*h);
  const rho=h<=11000?(t/288.15)**4.25588:(216.65/288.15)**4.25588*Math.exp(-(h-11000)/6341.6);
  return {factor:Math.sqrt(rho),sound:Math.sqrt(1.4*287.05*t)};
 }
 const profiles=Object.create(null);
 function get(id){
  id=Object.prototype.hasOwnProperty.call(rows,id)?id:"A320";if(profiles[id])return profiles[id];
  const r=rows[id],prop=r[0]>1,scale=r[2],approach=r[5];
  return profiles[id]=Object.freeze({id,prop,reference:r[0],cruiseAlt:r[1],scale,groundAccel:r[3],response:r[4],approach,
   idleIAS:prop?31:42,lowMaxIAS:prop?117:158,rotation:approach*.92,lowIAS:approach*.76,gearIAS:approach*1.47,flapIAS:approach*1.55,groundMax:approach*1.35,brake:5.1/Math.sqrt(scale),airAccel:(prop?1.5:2.0)/scale});
 }
 function indicated(p,tas,h){return Math.max(0,num(tas))*atmosphere(h).factor}
 function toTAS(ias,h){return Math.max(0,num(ias))/atmosphere(h).factor}
 function mach(tas,h){return Math.max(0,num(tas))/atmosphere(h).sound}
 function cruiseTAS(p,h=p.cruiseAlt){const a=atmosphere(h);return p.prop?p.reference*KT:p.reference*a.sound}
 function normalTAS(p,h){return Math.min(cruiseTAS(p,h),toTAS(p.lowMaxIAS*(.88+.12*clamp(num(h)/p.cruiseAlt,0,1)),h))}
 function capTAS(p,h){return Math.min(cruiseTAS(p,h)*1.08,toTAS(p.lowMaxIAS,h))}
 function target(p,h,thrust,flaps=0,gear=false,spoiler=0){
  const idle=toTAS(p.idleIAS,h),normal=normalTAS(p,h),factor=atmosphere(h).factor,power=clamp(num(thrust),0,1),drag=(clamp(num(flaps),0,2)*p.approach*.062+(gear?p.approach*.09:0)+clamp(num(spoiler),0,2)*p.approach*.075)/factor;
  const cap=Math.min(capTAS(p,h),gear?toTAS(p.gearIAS,h):Infinity,flaps?toTAS(p.flapIAS,h):Infinity);
  return clamp(idle+(normal-idle)*(power/.76)-drag,toTAS(p.idleIAS*.65,h),cap);
 }
 function airStep(p,tas,h,thrust,flaps,gear,spoiler,dt){
  dt=clamp(num(dt),0,.12);tas=Math.max(0,num(tas));const goal=target(p,h,thrust,flaps,gear,spoiler),delta=(goal-tas)*(1-Math.exp(-p.response*dt));
  return Math.max(0,tas+clamp(delta,-p.airAccel*1.55*dt,p.airAccel*dt));
 }
 function groundStep(p,tas,thrust,brake,spoiler,dt,brakeFault=false){
  dt=clamp(num(dt),0,.12);tas=Math.max(0,num(tas));return clamp(tas+(clamp(num(thrust),0,1)*p.groundAccel-.24-tas*tas*.00012-(brake?(brakeFault?1.3:p.brake):0)-num(spoiler)*.8)*dt,0,p.groundMax)
 }
 function landingThrottle(p,h=150){
  // Choose a playable starting power setting, not an aircraft operating procedure.
  let lo=0,hi=1;for(let i=0;i<20;i++){const m=(lo+hi)/2;if(target(p,h,m,2,true,0)<toTAS(p.approach,h))lo=m;else hi=m}return (lo+hi)/2;
 }
 function routeAltitude(p,km){return Math.min(p.cruiseAlt,Math.max(1200,1800+Math.max(0,num(km))*24))}
 function groundVector(tas,heading,pitch,wind={x:0,z:0},factor=0){
  const forward=Math.max(0,num(tas))*Math.max(.8,Math.cos(num(pitch)));
  const x=Math.sin(heading)*forward+num(wind.x)*factor,z=-Math.cos(heading)*forward+num(wind.z)*factor;return {x,z,speed:Math.hypot(x,z)}
 }
 function trackSpeed(tas,heading,pitch,wind={x:0,z:0}){return Math.max(5,tas*Math.max(.8,Math.cos(num(pitch)))+Math.sin(heading)*num(wind.x)-Math.cos(heading)*num(wind.z))}
 return {rows,get,KT,atmosphere,indicated,toTAS,mach,cruiseTAS,normalTAS,capTAS,target,airStep,groundStep,landingThrottle,routeAltitude,groundVector,trackSpeed}
})();
if(typeof module!=='undefined')module.exports=SkyPerformance;else window.SkyPerformance=SkyPerformance;
