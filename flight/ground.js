/* Fictional airport arrival sequence, independent of aircraft flight physics. */
'use strict';
(() => {
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t;
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),mix=(a,b,t)=>({x:lerp(a.x,b.x,t),z:lerp(a.z,b.z,t)});
 function world(layout,x,z){return {x:layout.offset+layout.side*x,z:layout.side*z}}
 // Rounded taxiway corners: all points are in illustrative scene metres.
 function rounded(raw,radius=28){
  const p=raw.filter((q,i)=>!i||dist(q,raw[i-1])>.05),out=[p[0]];
  for(let i=1;i<p.length-1;i++){
   const a=p[i-1],b=p[i],c=p[i+1],r=Math.min(radius,dist(a,b)*.35,dist(b,c)*.35);
   const l=mix(b,a,r/dist(a,b)),n=mix(b,c,r/dist(b,c));out.push(l);
   for(let j=1;j<=12;j++){const t=j/12;out.push(mix(mix(l,b,t),mix(b,n,t),t))}
  }
  out.push(p[p.length-1]);return out
 }
 function route(p,layout,h=0){
  const {offset,side,length}=layout,scale=clamp(length/3400,.35,1.6);
  const exits=[-1340,-700,0,700,1340].map(z=>side*z*scale);
  const dz=-Math.cos(h),ahead=exits.filter(z=>(z-p.z)*dz>=15);
  const e=(ahead.length?ahead:exits).reduce((a,b)=>Math.abs(a-p.z)<Math.abs(b-p.z)?a:b);
  const turn=world(layout,177,side*e),gate=world(layout,340,100);
  const onPrimary=Math.abs(p.x)<100;
  const localX=(p.x-offset)*side,outer=localX>410,bypass=side*(p.z*side>=0?840:-840);
  const pts=[{x:p.x,z:p.z},...(outer?[{x:p.x,z:bypass},world(layout,177,side*bypass)]:onPrimary?[{x:0,z:e}]:[{x:p.x,z:e}]),...(outer?[]:[turn]),world(layout,177,100),world(layout,226,100),gate];
  const points=rounded(pts),lengths=[0];
  for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+dist(points[i],points[i-1]));
  return {points,lengths,length:lengths.at(-1),gate,heading:side*Math.PI/2}
 }
 function at(path,d){
  const p=path.points,l=path.lengths,v=clamp(d,0,path.length);let i=1;
  while(i<l.length-1&&l[i]<v)i++;
  const a=p[i-1],b=p[i],t=clamp((v-l[i-1])/Math.max(.001,l[i]-l[i-1]),0,1);
  return {...mix(a,b,t),h:Math.atan2(b.x-a.x,-(b.z-a.z))}
 }
 function create(p,layout){return {phase:'ready',path:route(p,layout,p.h),distance:0,v:0,bridge:0}}
 function advance(a,dt){
  dt=clamp(dt,0,.2);
  if(a.phase==='taxi'){
   const rem=a.path.length-a.distance,p=at(a.path,a.distance),q=at(a.path,Math.min(a.path.length,a.distance+24)),bend=Math.abs(Math.atan2(Math.sin(q.h-p.h),Math.cos(q.h-p.h)));
   const speed=Math.min(10,Math.max(2.5,10-bend*5),Math.sqrt(Math.max(0,rem)*2.5));a.v=lerp(a.v,speed,Math.min(1,dt*2.5));a.distance=Math.min(a.path.length,a.distance+a.v*dt);
   if(rem<.12||a.distance>=a.path.length){a.distance=a.path.length;a.v=0;a.phase='docking'}
  }else if(a.phase==='docking'){a.bridge=clamp(a.bridge+dt/12,0,1);if(a.bridge>=1)a.phase='parked'}
  else if(a.phase==='retract'){a.bridge=clamp(a.bridge-dt/9,0,1);if(a.bridge<=0){a.phase='pushback';a.back=0}}
  else if(a.phase==='pushback'){a.back=Math.min(105,a.back+3.5*dt);a.v=a.back>=105?0:3.5;if(a.back>=105)a.phase='released'}
  if(a.phase==='taxi'||a.phase==='docking')return {...at(a.path,a.distance),v:a.v};
  return {...a.path.gate,x:a.path.gate.x-(a.back||0)*Math.sign(a.path.heading),h:a.path.heading,v:a.v};
 }
 function bridgeTargets(door,amount){
  const t=clamp(amount,0,1),x=lerp(386,340+door.forward,t),z=lerp(89,100-door.side-.08,t),y=lerp(7.8,door.height,t);
  return {base:{x:396,y:7.8,z:100},elbow:{x,y,z:lerp(89,84,t)},head:{x,y,z}};
 }
 const API={world,route,rounded,at,create,advance,bridgeTargets};
 if(typeof module!=='undefined')module.exports=API;else window.SkyGround=API;
})();
