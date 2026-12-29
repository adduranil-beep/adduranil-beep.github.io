/* Ground-service gameplay for the fictional modeled airport, not airport instructions. */
'use strict';
(() => {
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t;
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),mix=(a,b,t)=>({x:lerp(a.x,b.x,t),z:lerp(a.z,b.z,t)});
 const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)},angle=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
 function world(layout,x,z){if(layout.mapped)return SkyAirportDetail.toWorld(layout.mapped,x,z);return {x:layout.offset+layout.side*x,z:layout.side*z}}
 function forward(p,h,d){return {x:p.x+Math.sin(h)*d,z:p.z-Math.cos(h)*d}}
 function rounded(raw,radius=36){
  const p=raw.filter((q,i)=>!i||dist(q,raw[i-1])>.05),out=[p[0]];
  for(let i=1;i<p.length-1;i++){
   const a=p[i-1],b=p[i],c=p[i+1],r=Math.min(radius,dist(a,b)*.42,dist(b,c)*.42);
   const l=mix(b,a,r/dist(a,b)),n=mix(b,c,r/dist(b,c));out.push(l);
   for(let j=1;j<=20;j++){const t=j/20;out.push(mix(mix(l,b,t),mix(b,n,t),t))}
  }
  out.push(p[p.length-1]);return out
 }
 function measure(points){const lengths=[0];for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+dist(points[i],points[i-1]));return {points,lengths,length:lengths.at(-1)}}
 function exits(layout){return [-1340,-700,0,700,1340].map(z=>z*clamp(layout.length/3400,.35,1.6))}
 function paved(layout,p,pad=0){
  if(layout.mapped)return layout.mapped.apron.some(a=>SkyAirportDetail.padded(p,a,pad))||layout.mapped.taxi.some(a=>SkyAirportDetail.padded(p,a,19+pad,false));
  const x=(p.x-layout.offset)*layout.side,z=p.z*layout.side,scale=clamp(layout.length/3400,.35,1.6);
  return (Math.abs(x-177)<=19+pad&&Math.abs(z)<=1600*scale+pad)||(x>=185-pad&&x<=515+pad&&z>=-690-pad&&z<=730+pad)||exits(layout).some(e=>x>=28-pad&&x<=196+pad&&Math.abs(z-e)<=17+pad)
 }
 function route(p,layout,h=0,nose=0){
  if(layout.mapped){const m=layout.mapped,path=measure(rounded(SkyAirportDetail.chooseRoute(m,p,h,nose),20));return {...path,gate:m.gate,heading:m.h,nose}}
  const {offset,side}=layout,origin=forward(p,h,nose),end=world(layout,340+nose,100),gate=world(layout,340,100);
  const out=exits(layout).map(z=>side*z),dz=-Math.cos(h),ahead=out.filter(z=>(z-origin.z)*dz>=25),e=(ahead.length?ahead:out).reduce((a,b)=>Math.abs(a-origin.z)<Math.abs(b-origin.z)?a:b);
  const turn=world(layout,177,side*e),onPrimary=Math.abs(p.x)<100,outer=(p.x-offset)*side>410,bypass=side*(p.z*side>=0?840:-840);
  const pts=[origin,...(nose?[forward(origin,h,8)]:[]),...(outer?[{x:origin.x,z:bypass},world(layout,177,side*bypass)]:onPrimary?[{x:0,z:e}]:[{x:origin.x,z:e}]),...(outer?[]:[turn]),world(layout,177,100),world(layout,226,100),end];
  const path=measure(rounded(pts));
  return {...path,gate,heading:side*Math.PI/2,nose}
 }
 function at(path,d){
  const p=path.points,l=path.lengths,v=clamp(d,0,path.length);let i=1;
  while(i<l.length-1&&l[i]<v)i++;
  const a=p[i-1],b=p[i],t=clamp((v-l[i-1])/Math.max(.001,l[i]-l[i-1]),0,1);
  return {...mix(a,b,t),h:Math.atan2(b.x-a.x,-(b.z-a.z))}
 }
 // Smooth tangent across sampled corners; the front wheel sits on this centerline.
 function taxiPose(path,d){
  const q=at(path,d),a=at(path,Math.max(0,d-2)),b=at(path,Math.min(path.length,d+2)),h=dist(a,b)>.001?Math.atan2(b.x-a.x,-(b.z-a.z)):q.h;
  return {...forward(q,h,-path.nose),h}
 }
 function create(p,layout,nose=0){
  const reverse=layout.mapped?[layout.mapped.gate,...layout.mapped.stand.slice(0,-1).reverse()]:[[340,100],[270,100],[225,145],[225,185]].map(([x,z])=>world(layout,x,z));
  const push=measure(rounded(reverse,layout.mapped?15:30));
  return {phase:'ready',path:route(p,layout,p.h,nose),push,layout,distance:0,v:0,bridge:0,tugTime:0,back:0}
 }
 function advance(a,dt){
  dt=clamp(dt,0,.2);
  if(a.phase==='taxi'){
   const rem=a.path.length-a.distance,p=taxiPose(a.path,a.distance),q=taxiPose(a.path,Math.min(a.path.length,a.distance+42)),bend=Math.abs(angle(p.h,q.h));
   const speed=Math.min(8.5,Math.max(2.1,8.5-bend*5.5),rem<65?5:8.5,Math.sqrt(Math.max(0,rem)*1.8));
   a.v+=clamp(speed-a.v,-dt*1.6,dt*1.1);a.distance=Math.min(a.path.length,a.distance+Math.max(0,a.v)*dt);
   if(rem<.10||a.distance>=a.path.length){a.distance=a.path.length;a.v=0;a.phase='docking'}
  }else if(a.phase==='docking'){a.bridge=clamp(a.bridge+dt/12,0,1);if(a.bridge>=1)a.phase='parked'}
  else if(a.phase==='retract'){a.bridge=clamp(a.bridge-dt/9,0,1);if(a.bridge<=0){a.phase='tug-approach';a.tugTime=0}}
  else if(a.phase==='tug-approach'){a.tugTime=Math.min(1,a.tugTime+dt/12);if(a.tugTime>=1){a.phase='couple';a.tugTime=0}}
  else if(a.phase==='couple'){a.tugTime=Math.min(1,a.tugTime+dt/3);if(a.tugTime>=1){a.phase='pushback';a.back=0}}
  else if(a.phase==='pushback'){
   const rem=a.push.length-a.back,target=Math.min(3.4,Math.sqrt(Math.max(0,rem)*1.6));a.v+=clamp(target-a.v,-dt*.9,dt*.7);a.back=Math.min(a.push.length,a.back+Math.max(0,a.v)*dt);
   if(rem<.1||a.back>=a.push.length){a.back=a.push.length;a.v=0;a.phase='tug-away';a.tugTime=0}
  }else if(a.phase==='tug-away'){a.tugTime=Math.min(1,a.tugTime+dt/8);if(a.tugTime>=1)a.phase='released'}
  if(a.phase==='taxi'||a.phase==='docking')return {...taxiPose(a.path,a.distance),v:a.v};
  if(a.back>0){const q=at(a.push,a.back),t=at(a.push,Math.max(0,a.back-2)),u=at(a.push,Math.min(a.push.length,a.back+2)),h=dist(t,u)>.001?Math.atan2(u.x-t.x,-(u.z-t.z)):q.h;return {...q,h:h+Math.PI,v:a.v}}
  return {...a.path.gate,h:a.path.heading,v:a.v};
 }
 function tugPose(a,p,nose){
  const stage=world(a.layout,a.layout.mapped?363:383,128),hook=forward(p,p.h,nose),contact=forward(hook,p.h,7.4);
  const linked=['couple','pushback'].includes(a.phase),leaving=['tug-away','released'].includes(a.phase);
  let pos=stage,h=a.path.heading+Math.PI/2,bar=0;
  if(a.phase==='tug-approach'){const t=smooth(a.tugTime),via=forward(contact,p.h,10);pos=mix(mix(stage,via,t),mix(via,contact,t),t);h+=angle(h,p.h)*t}
  else if(linked){pos=contact;h=p.h;bar=a.phase==='couple'?smooth(a.tugTime):1}
  else if(leaving){const t=smooth(a.tugTime),via=forward(contact,p.h,12),clear=forward(via,p.h+Math.PI/2,17);pos=mix(mix(contact,via,t),mix(via,clear,t),t);h=p.h+t*Math.PI/2}
  return {...pos,h,bar,hook,hitch:forward(pos,h,-3.2),moving:a.phase==='tug-approach'||a.phase==='pushback'||a.phase==='tug-away'}
 }
 function bridgeTargets(door,amount,anchor=null){
  const t=clamp(amount,0,1),b=anchor||{x:396,y:7.8,z:100},x=lerp(b.x-10,340+door.forward,t),z=lerp(b.z-11,100-door.side-.08,t),y=lerp(b.y,door.height,t);
  return {base:b,elbow:{x,y,z:lerp(b.z-11,84,t)},head:{x,y,z}};
 }
 const API={world,route,rounded,at,create,advance,bridgeTargets,paved,taxiPose,tugPose,exits};
 if(typeof module!=='undefined')module.exports=API;else window.SkyGround=API;
})();
