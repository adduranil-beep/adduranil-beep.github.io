/* Geographic game map; EOX Sentinel-2 cloudless 2024 (non-commercial CC BY-NC-SA)
   with NASA Blue Marble fallback. Simulated aircraft position only, never device GPS. */
'use strict';
(() => {
 const $=id=>document.getElementById(id),rad=x=>x*Math.PI/180,deg=x=>x*180/Math.PI,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const lonWrap=x=>((x+180)%360+360)%360-180, R=6371008.8, metres=R*Math.PI/180;
 const native=location.hostname==='appassets.androidplatform.net', spans=[.035,.06,.12,.24,.48,1.2,3,6];
 const imgCache=new Map(),pending=new Map(),failed=new Map(), localEarth=new Image(),indo=new Image();localEarth.src='earth.webp';indo.src='indonesia.webp';
 let opts=null,mapRange=.06,expanded=false,lastDraw=0,lastFetch=0,lastRequest=null,mapImage=null,seq=0;
 const attribution='Sentinel-2 cloudless – https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)';
 function local(layout,lat,lon){
  const h=rad(layout.heading||0),east=lonWrap(lon-layout.centerLon)*metres*Math.cos(rad(layout.centerLat)),north=(lat-layout.centerLat)*metres;
  return {x:east*Math.cos(h)-north*Math.sin(h),z:-(east*Math.sin(h)+north*Math.cos(h))};
 }
 function geo(layout,x,z){
  const h=rad(layout.heading||0),north=-z*Math.cos(h)-x*Math.sin(h),east=-z*Math.sin(h)+x*Math.cos(h);
  return {lat:clamp(layout.centerLat+north/metres,-89.9,89.9),lon:lonWrap(layout.centerLon+east/(metres*Math.max(.02,Math.cos(rad(layout.centerLat)))))};
 }
 function step(lat,lon,bearing,dist){
  const a=dist/R,p=rad(lat),l=rad(lon),b=rad(bearing),p2=Math.asin(clamp(Math.sin(p)*Math.cos(a)+Math.cos(p)*Math.sin(a)*Math.cos(b),-1,1)),l2=l+Math.atan2(Math.sin(b)*Math.sin(a)*Math.cos(p),Math.cos(a)-Math.sin(p)*Math.sin(p2));
  return {lat:deg(p2),lon:lonWrap(deg(l2))};
 }
 function bounds(lat,lon,span){
  span=spans.reduce((a,b)=>Math.abs(b-span)<Math.abs(a-span)?b:a,spans[0]);
  lat= Math.round(clamp(lat,-84,84)*10000)/10000;lon=Math.round(lonWrap(lon)*10000)/10000;
  const dx=span/2/Math.max(.12,Math.cos(rad(lat))),dy=span/2;
  // WMS bbox must never cross the antimeridian: shift rather than send invalid longitude.
  const centerLon=clamp(lon,-180+dx,180-dx);
  return {lat,lon,span,west:centerLon-dx,east:centerLon+dx,south:lat-dy,north:lat+dy};
 }
 function url(b){
  if(native)return '/flight/satellite-live?lat='+b.lat.toFixed(4)+'&lon='+b.lon.toFixed(4)+'&span='+b.span;
  const u=new URL('https://tiles.maps.eox.at/wms');
  const q={SERVICE:'WMS',VERSION:'1.1.1',REQUEST:'GetMap',LAYERS:'s2cloudless-2024',STYLES:'',SRS:'EPSG:4326',BBOX:[b.west,b.south,b.east,b.north].map(a=>a.toFixed(6)).join(','),WIDTH:'768',HEIGHT:'768',FORMAT:'image/jpeg'};
  for(const [k,v] of Object.entries(q))u.searchParams.set(k,v);return u.href;
 }
 function covers(image,lat,lon,margin=.17){if(!image)return false;const b=image.bounds,dx=(b.east-b.west)*margin,dy=(b.north-b.south)*margin;return lon>=b.west+dx&&lon<=b.east-dx&&lat>=b.south+dy&&lat<=b.north-dy}
 async function imageAt(lat,lon,span=.12){
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>84)return null;
  const b=bounds(lat,lon,span),key=b.lat+','+b.lon+','+b.span;
  for(const v of imgCache.values())if(v.bounds.span===b.span&&covers(v,lat,lon,.22))return v;
  if(failed.has(key)&&Date.now()-failed.get(key)<120000)return null;if(pending.has(key))return pending.get(key);
  const p=(async()=>{let timer,objectUrl;try{
   const ctrl=new AbortController();timer=setTimeout(()=>ctrl.abort(),12000);
   const response=await fetch(url(b),{method:'GET',credentials:'omit',referrerPolicy:'no-referrer',signal:ctrl.signal});if(!response.ok||!String(response.headers.get('content-type')).includes('image/'))throw Error('Citra tidak tersedia');
   const blob=await response.blob();if(blob.size>1600000||blob.size<200)throw Error('Ukuran citra tidak sesuai');objectUrl=URL.createObjectURL(blob);const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=objectUrl});if(img.naturalWidth!==768||img.naturalHeight!==768)throw Error('Gambar tidak sesuai');
   const v={image:img,bounds:b};if(imgCache.size>=7)imgCache.delete(imgCache.keys().next().value);imgCache.set(key,v);return v;
  }catch(e){failed.set(key,Date.now());if(failed.size>30)failed.delete(failed.keys().next().value);return null}
  finally{clearTimeout(timer);if(objectUrl)URL.revokeObjectURL(objectUrl);pending.delete(key)}})();pending.set(key,p);return p;
 }
 function fitMapImage(s){if(!s)return;const span=mapRange>.4?.48:mapRange>.20?.24:.12;
  // At most one new map per 35 s unless selected airport changes. Source is game position.
  const now=Date.now();if(covers(mapImage,s.lat,s.lon,.16)&&mapImage.bounds.span===span)return;if(now-lastFetch<35000&&lastRequest?.airport===s.airport?.[0])return;
  lastFetch=now;lastRequest={airport:s.airport?.[0],lat:s.lat,lon:s.lon};const g=++seq;
  imageAt(s.lat,s.lon,span).then(im=>{if(g===seq&&im){mapImage=im;draw(opts.state())}})
 }
 function setImage(im){if(im){mapImage=im;draw(opts?.state())}}
 function draw(s){
  const panel=$('nav-panel'),canvas=$('nav-canvas');if(!s||!opts||!s.started){panel.hidden=true;return}panel.hidden=false;
  const w=canvas.clientWidth,h=canvas.clientHeight;if(w<2||h<2)return;const d=Math.min(devicePixelRatio||1,1.5);if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}
  const g=canvas.getContext('2d');g.setTransform(d,0,0,d,0,0);g.fillStyle='#0b1d31';g.fillRect(0,0,w,h);
  const sy=h/mapRange,sx=sy*Math.max(.16,Math.cos(rad(s.lat))),X=l=>w/2+lonWrap(l-s.lon)*sx,Y=l=>h/2-(l-s.lat)*sy;
  if(localEarth.complete&&localEarth.naturalWidth){for(let n=-1;n<=1;n++){const left=w/2+(-180-s.lon+360*n)*sx;g.drawImage(localEarth,left,Y(90),360*sx,180*sy);if(indo.complete&&indo.naturalWidth)g.drawImage(indo,left+270*sx,Y(12),60*sx,28*sy)}}
  const image=mapImage,using=image&&covers(image,s.lat,s.lon,0);
  if(using){const a=image.bounds;g.drawImage(image.image,X(a.west),Y(a.north),(a.east-a.west)*sx,(a.north-a.south)*sy)}
  g.lineCap='round';g.lineJoin='round';
  function line(points,color,width){g.strokeStyle=color;g.lineWidth=width;g.beginPath();let prev=null;for(const p of points){const x=X(p.lon),y=Y(p.lat);if(prev==null||Math.abs(x-prev)>w*2)g.moveTo(x,y);else g.lineTo(x,y);prev=x}g.stroke()}
  if(s.layout&&s.layout.actual){const lo=s.layout;const rws=[{x:0,z:0,length:lo.length,width:lo.width,angle:0},...lo.other];
   for(const r of rws){const a=r.angle||0,dx=-Math.sin(a)*r.length/2,dz=-Math.cos(a)*r.length/2,one=geo(lo,r.x+dx,r.z+dz),two=geo(lo,r.x-dx,r.z-dz);line([one,two],'#101a2d',Math.max(3,r.width/metres*sy+2));line([one,two],'#faf8e1',Math.max(1.5,r.width/metres*sy))}
   const x=X(lo.centerLon),y=Y(lo.centerLat);if(x>=0&&x<=w&&y>=0&&y<=h){g.font='bold 10px sans-serif';g.fillStyle='#fff';g.strokeStyle='#132133';g.lineWidth=3;g.strokeText(s.airport?.[0]||'RWY',x+5,y-5);g.fillText(s.airport?.[0]||'RWY',x+5,y-5)}
  }
  if(s.route){const r=s.route,points=Array.from({length:61},(_,i)=>window.SkyRoutes.point(r.from,r.to,i/60));line(points,'#44cdef',2)}
  if(s.trail?.length>1)line(s.trail,'#76ffc4',2.4);
  // aircraft icon north-up; heading needle / track match true geographic movement.
  g.save();g.translate(w/2,h/2);g.rotate(rad(s.heading));g.strokeStyle='#071725';g.lineWidth=2;g.fillStyle='#fff';g.beginPath();g.moveTo(0,-13);g.lineTo(3,-1);g.lineTo(12,5);g.lineTo(12,8);g.lineTo(3,4);g.lineTo(2,12);g.lineTo(-2,12);g.lineTo(-3,4);g.lineTo(-12,8);g.lineTo(-12,5);g.lineTo(-3,-1);g.closePath();g.stroke();g.fill();g.restore();
  g.fillStyle='#101f31dc';g.fillRect(4,4,27,27);g.fillStyle='#e0fcff';g.font='bold 10px sans-serif';g.textAlign='center';g.fillText('N',17,15);g.beginPath();g.moveTo(17,18);g.lineTo(13,27);g.lineTo(21,27);g.closePath();g.fill();
  g.textAlign='left';g.font='10px sans-serif';g.fillStyle='#102136d8';g.fillRect(4,h-20,Math.min(w-8,138),16);g.fillStyle='#cfefff';g.fillText(using?'EOX Sentinel-2 • 2024':'NASA Blue Marble • 2004',8,h-9);
  $('nav-readout').textContent=String(Math.round(s.heading)%360).padStart(3,'0')+'° T  |  '+s.lat.toFixed(3)+', '+s.lon.toFixed(3);
  $('nav-scale').textContent=(mapRange*111.195).toFixed(1)+' km';$('nav-rwy').textContent=s.layout?(s.airport?.[0]+' • '+(s.layout.actual?(s.layout.other.length+1)+' runway data':'layout latihan')):'';$('nav-source').textContent=using?'EOX 2024':'NASA offline';
  $('nav-credit').hidden=!using;fitMapImage(s);
 }
 function tick(t){if(!opts||t-lastDraw<300)return;lastDraw=t;draw(opts.state())}
 function init(o){opts=o;const panel=$('nav-panel');$('nav-plus').addEventListener('click',()=>{mapRange=clamp(mapRange*.65,.035,3.8);lastFetch=0;draw(opts.state())});$('nav-minus').addEventListener('click',()=>{mapRange=clamp(mapRange/ .65,.035,3.8);lastFetch=0;draw(opts.state())});
  $('nav-full').addEventListener('click',()=>{expanded=!expanded;panel.classList.toggle('expanded',expanded);$('nav-full').textContent=expanded?'Tutup':'Perbesar';requestAnimationFrame(()=>draw(opts.state()))});
  localEarth.onload=indo.onload=()=>draw(opts.state());window.addEventListener('resize',()=>draw(opts.state()));
 }
 window.SkyNav={init,tick,draw,local,geo,step,bounds,imageAt,setImage,covers,url,attribution};
})();
