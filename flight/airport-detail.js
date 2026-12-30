/* Public OSM-derived visual layout, simplified for entertainment only. */
'use strict';
(function(root){
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
 function project(raw,nav,layout){
  if(!raw?.routes?.length||!raw?.stand?.length)return null;
  const geo=([e,n])=>({lat:raw.origin[0]+n/111195,lon:raw.origin[1]+e/110550});
  const point=p=>{const q=geo(p);return nav.local(layout,q.lat,q.lon)};
  const line=a=>a.map(point),stand=line(raw.stand),end=stand.at(-1),p=stand.at(-2),h=Math.atan2(end.x-p.x,-(end.z-p.z));
  const gate={x:end.x-Math.sin(h)*13,z:end.z+Math.cos(h)*13};
  const e=raw.environment||{},environment={buildings:(e.buildings||[]).map(([kind,height,a])=>({kind,height,points:line(a)})),roads:(e.roads||[]).map(([kind,a])=>({kind,points:line(a)})),parking:(e.parking||[]).map(line),water:(e.water||[]).map(line),trees:(e.trees||[]).map(line),stands:(e.stands||[]).map(line)};
  return {source:raw.source,environment,stands:environment.stands.map(points=>({ref:'',points})),gate,h,stand,bridge:line(raw.bridge),taxi:raw.taxi.map(line),apron:raw.apron.map(line),terminal:raw.terminal.map(([name,a,height])=>({name,points:line(a),height})),bridges:raw.bridges.map(line),routes:raw.routes.map(line),
   map:{taxi:raw.taxi.map(a=>a.map(geo)),apron:raw.apron.map(a=>a.map(geo)),terminal:raw.terminal.map(([,a])=>a.map(geo)),stands:(e.stands||[]).map(a=>({ref:'',p:geo(a.at(-1))})),gate:nav.geo(layout,gate.x,gate.z),label:'T3 SIM'}};
 }
 function toWorld(mapped,x,z){const {gate,h}=mapped,dx=x-340,dz=z-100;return{x:gate.x+Math.sin(h)*dx+Math.cos(h)*dz,z:gate.z-Math.cos(h)*dx+Math.sin(h)*dz}}
 function toLocal(mapped,p){const {gate,h}=mapped,dx=p.x-gate.x,dz=p.z-gate.z;return{x:340+Math.sin(h)*dx-Math.cos(h)*dz,z:100+Math.cos(h)*dx+Math.sin(h)*dz}}
 function chooseRoute(mapped,p,h,nose){
  const origin={x:p.x+Math.sin(h)*nose,z:p.z-Math.cos(h)*nose},ahead=r=>(r[0].x-origin.x)*Math.sin(h)-(r[0].z-origin.z)*Math.cos(h)>=15;
  const score=r=>dist(origin,r[0])+r.slice(1).reduce((d,b,i)=>d+dist(r[i],b),0)*.23;
  const candidates=mapped.routes.filter(ahead),r=(candidates.length?candidates:mapped.routes).reduce((a,b)=>score(a)<score(b)?a:b);
  // First remain on runway centerline until the mapped exit geometry.
  const end=toWorld(mapped,340+nose,100),approach=toWorld(mapped,280,100);
  if(mapped.generic)return [origin,{x:origin.x+Math.sin(h)*10,z:origin.z-Math.cos(h)*10},{x:origin.x,z:r[0].z},...r.slice(0,-1),end];
  return [origin,{x:origin.x+Math.sin(h)*10,z:origin.z-Math.cos(h)*10},{x:origin.x,z:r[0].z},...r.slice(0,-1),approach,end];
 }
 function contains(p,poly){let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a.z>p.z)!==(b.z>p.z)&&p.x<(b.x-a.x)*(p.z-a.z)/(b.z-a.z)+a.x)inside=!inside}return inside}
 function padded(p,poly,pad=0,closed=true){if(closed&&contains(p,poly))return true;if(!pad)return false;for(let i=1;i<poly.length;i++){const a=poly[i-1],b=poly[i],dx=b.x-a.x,dz=b.z-a.z,f=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/Math.max(.01,dx*dx+dz*dz)));if(Math.hypot(p.x-a.x-dx*f,p.z-a.z-dz*f)<=pad)return true}return false}
 function airsideBounds(m){const p=[...m.taxi.flat(),...m.apron.flat(),...m.terminal.flatMap(b=>b.points)];if(!p.length)return {x0:0,x1:0,z0:0,z1:0};return {x0:Math.min(...p.map(q=>q.x)),x1:Math.max(...p.map(q=>q.x)),z0:Math.min(...p.map(q=>q.z)),z1:Math.max(...p.map(q=>q.z))}}
 function inBounds(b,x,z,pad=0){return x>=b.x0-pad&&x<=b.x1+pad&&z>=b.z0-pad&&z<=b.z1+pad}
 function apronCovers(m,p,nx,nz,w){return [-w,0,w].every(d=>m.apron.some(a=>contains({x:p.x+nx*d,z:p.z+nz*d},a)))}
 // Only decorative civil ground traffic. No operational aircraft routing.
 function environmentPlan(m,footprint=()=>false){
  const e=m.environment||{buildings:[],roads:[],parking:[],water:[],trees:[],stands:[]};
  const terminal=m.terminal.map(b=>b.points),cache=new WeakMap(),bounds=a=>{if(!cache.has(a))cache.set(a,{x0:Math.min(...a.map(p=>p.x)),x1:Math.max(...a.map(p=>p.x)),z0:Math.min(...a.map(p=>p.z)),z1:Math.max(...a.map(p=>p.z))});return cache.get(a)},inApron=p=>m.apron.some(a=>inBounds(bounds(a),p.x,p.z)&&contains(p,a)),near=(p,lines,r,closed)=>lines.some(a=>inBounds(bounds(a),p.x,p.z,r)&&padded(p,a,r,closed));
  const blocked=(p,r)=>footprint(p.x,p.z,r)||near(p,terminal,r,true);
  const routeClear=p=>!near(p,m.routes,24,false)&&dist(p,m.gate)>105;
  const stands=[];
  const ordered=e.stands.slice().sort((a,b)=>Math.min(...a.map(x=>dist(x,m.gate)))-Math.min(...b.map(x=>dist(x,m.gate))));
  for(const l of ordered){
   const a=l[0],b=l.at(-1),end=(near(a,terminal,95,true)&&!near(b,terminal,95,true))?a:b,start=end===a?b:a;
   const dx=end.x-start.x,dz=end.z-start.z,n=Math.hypot(dx,dz);if(n<28)continue;
   const p={x:end.x-dx/n*20,z:end.z-dz/n*20,h:Math.atan2(dx,-dz)};
   if(blocked(p,25)||!routeClear(p)||!inApron(p)||near(p,m.taxi,20,false)||stands.some(q=>dist(q,p)<60))continue;
   if(![-17,17].every(d=>inApron({x:p.x+dz/n*d,z:p.z-dx/n*d})))continue;
   stands.push(p);if(stands.length>=9)break;
  }
  // Roads and scenery remain near their mapped locations. Filter roads for traffic
  // by sampling every few metres, avoiding terminal/building/runway overlap.
  const buildings=e.buildings.filter(b=>b.points.slice(0,-1).every(p=>!blocked(p,3)&&!inApron(p)&&!near(p,m.taxi,23,false)));
  const occupied=buildings.map(b=>b.points);
  const roadPaths=[];
  const orderedRoads=e.roads.slice().sort((a,b)=>Math.min(...a.points.map(x=>dist(x,m.gate)))-Math.min(...b.points.map(x=>dist(x,m.gate))));
  for(const r of orderedRoads){
   let path=[];
   for(let i=1;i<r.points.length;i++){
    const a=r.points[i-1],b=r.points[i],n=Math.max(1,Math.ceil(dist(a,b)/8));
    for(let k=0;k<=n;k++){
     const p={x:a.x+(b.x-a.x)*k/n,z:a.z+(b.z-a.z)*k/n};
     const safe=!blocked(p,9)&&routeClear(p)&&!near(p,occupied,5,true)&&!near(p,m.taxi,22,false);
     if(safe){if(!path.length||dist(p,path.at(-1))>.1)path.push(p)}else{if(path.length>10)roadPaths.push(path);path=[]}
    }
   }
   if(path.length>10)roadPaths.push(path);if(roadPaths.length>=10)break
  }
  const apronPaths=[];
  for(const p of stands){
   const x=p.x,z=p.z;for(const side of [-1,1]){
    const a={x:x+side*Math.cos(p.h)*27,z:z+side*Math.sin(p.h)*27};
    const b={x:a.x-Math.sin(p.h)*24,z:a.z+Math.cos(p.h)*24};
    const c={x:b.x+side*Math.cos(p.h)*12,z:b.z+side*Math.sin(p.h)*12};
    const path=[a,b,c];if(path.every(q=>inApron(q)&&!blocked(q,9)&&routeClear(q)&&!near(q,m.taxi,16,false)&&stands.every(k=>dist(k,q)>22))){apronPaths.push(path);break}
   }
  }
  return {buildings,stands,roadPaths:roadPaths.slice(0,10),apronPaths}
 }
 function shuttle(path,d){let total=0;const lens=[0];for(let i=1;i<path.length;i++){total+=dist(path[i-1],path[i]);lens.push(total)}
  const u=((d%(2*total))+2*total)%(2*total),reverse=u>total,s=reverse?2*total-u:u;let i=1;while(i<lens.length-1&&lens[i]<s)i++;const a=path[i-1],b=path[i],f=(s-lens[i-1])/Math.max(.001,lens[i]-lens[i-1]);return{x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f,h:Math.atan2(b.x-a.x,-(b.z-a.z))+(reverse?Math.PI:0),length:total}
 }
 const api={project,toWorld,toLocal,chooseRoute,contains,padded,airsideBounds,inBounds,apronCovers,environmentPlan,shuttle};if(typeof module!=='undefined')module.exports=api;else root.SkyAirportDetail=api;
})(typeof window!=='undefined'?window:globalThis);
