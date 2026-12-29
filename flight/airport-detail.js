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
  return {source:raw.source,gate,h,stand,bridge:line(raw.bridge),taxi:raw.taxi.map(line),apron:raw.apron.map(line),terminal:raw.terminal.map(([name,a,height])=>({name,points:line(a),height})),bridges:raw.bridges.map(line),routes:raw.routes.map(line),
   map:{taxi:raw.taxi.map(a=>a.map(geo)),apron:raw.apron.map(a=>a.map(geo)),terminal:raw.terminal.map(([,a])=>a.map(geo)),gate:nav.geo(layout,gate.x,gate.z)}};
 }
 function toWorld(mapped,x,z){const {gate,h}=mapped,dx=x-340,dz=z-100;return{x:gate.x+Math.sin(h)*dx+Math.cos(h)*dz,z:gate.z-Math.cos(h)*dx+Math.sin(h)*dz}}
 function toLocal(mapped,p){const {gate,h}=mapped,dx=p.x-gate.x,dz=p.z-gate.z;return{x:340+Math.sin(h)*dx-Math.cos(h)*dz,z:100+Math.cos(h)*dx+Math.sin(h)*dz}}
 function chooseRoute(mapped,p,h,nose){
  const origin={x:p.x+Math.sin(h)*nose,z:p.z-Math.cos(h)*nose},ahead=r=>(r[0].x-origin.x)*Math.sin(h)-(r[0].z-origin.z)*Math.cos(h)>=15;
  const score=r=>dist(origin,r[0])+r.slice(1).reduce((d,b,i)=>d+dist(r[i],b),0)*.23;
  const candidates=mapped.routes.filter(ahead),r=(candidates.length?candidates:mapped.routes).reduce((a,b)=>score(a)<score(b)?a:b);
  // First remain on runway centerline until the mapped exit geometry.
  const end=toWorld(mapped,340+nose,100),approach=toWorld(mapped,280,100);
  return [origin,{x:origin.x+Math.sin(h)*10,z:origin.z-Math.cos(h)*10},{x:origin.x,z:r[0].z},...r.slice(0,-1),approach,end];
 }
 function contains(p,poly){let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a.z>p.z)!==(b.z>p.z)&&p.x<(b.x-a.x)*(p.z-a.z)/(b.z-a.z)+a.x)inside=!inside}return inside}
 function padded(p,poly,pad=0,closed=true){if(closed&&contains(p,poly))return true;if(!pad)return false;for(let i=1;i<poly.length;i++){const a=poly[i-1],b=poly[i],dx=b.x-a.x,dz=b.z-a.z,f=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/Math.max(.01,dx*dx+dz*dz)));if(Math.hypot(p.x-a.x-dx*f,p.z-a.z-dz*f)<=pad)return true}return false}
 function airsideBounds(m){const p=[...m.taxi.flat(),...m.apron.flat(),...m.terminal.flatMap(b=>b.points)];return {x0:Math.min(...p.map(q=>q.x)),x1:Math.max(...p.map(q=>q.x)),z0:Math.min(...p.map(q=>q.z)),z1:Math.max(...p.map(q=>q.z))}}
 function inBounds(b,x,z,pad=0){return x>=b.x0-pad&&x<=b.x1+pad&&z>=b.z0-pad&&z<=b.z1+pad}
 function apronCovers(m,p,nx,nz,w){return [-w,0,w].every(d=>m.apron.some(a=>contains({x:p.x+nx*d,z:p.z+nz*d},a)))}
 const api={project,toWorld,toLocal,chooseRoute,contains,padded,airsideBounds,inBounds,apronCovers};if(typeof module!=='undefined')module.exports=api;else root.SkyAirportDetail=api;
})(typeof window!=='undefined'?window:globalThis);
