/* Geographic game map; EOX Sentinel-2 cloudless 2024 (non-commercial CC BY-NC-SA)
   with NASA Blue Marble fallback. Simulated aircraft position only, never device GPS. */
'use strict';
(() => {
 const $=id=>document.getElementById(id),rad=x=>x*Math.PI/180,deg=x=>x*180/Math.PI,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const lonWrap=x=>((x+180)%360+360)%360-180, R=6371008.8, metres=R*Math.PI/180;
 const native=location.hostname==='appassets.androidplatform.net', spans=[.035,.06,.12,.24,.48,1.2,3,6];
 const imgCache=new Map(),pending=new Map(),failed=new Map(), localEarth=new Image(),indo=new Image();localEarth.src='earth.webp';indo.src='indonesia.webp';
 const MIN_RANGE=.015,MAX_RANGE=6,DEFAULT_RANGE=.06;
 let opts=null,mapRange=DEFAULT_RANGE,expanded=false,lastDraw=0,lastFetch=0,lastRequest=null,mapImage=null,seq=0,zoomAt=0,redrawPending=false,cloudOverlay=true;
 function zoomRange(range,factor){return Number.isFinite(factor)&&factor>0?clamp(range/factor,MIN_RANGE,MAX_RANGE):range}
 function scaleLabel(range){const km=range*111.195;return (km<10?km.toFixed(1):Math.round(km))+' km'}
 function wantedSpan(range,w,h){const needed=range*Math.max(1,w/Math.max(1,h))*1.25;return spans.find(x=>x>=needed)||spans[spans.length-1]}
 // The rendered terrain uses geographic metres, not a compressed continental map.
 function sceneExtent(lat,photo=false,footprint=0){
  // A 32 km square clips wide phone screens in the downward camera at cruise.
  // Quantize the extent to avoid rebuilding the DEM on every small zoom change.
  const width=photo?(footprint<=32000?32000:footprint<=76000?76000:112000):76000,latSpan=width/metres;
  return {width,latSpan,lonSpan:latSpan/Math.max(.12,Math.cos(rad(clamp(lat,-84,84))))};
 }
 function scenerySpan(altitude,photoSpan=null){
  if(photoSpan!==null)return spans.find(s=>s>=photoSpan)||.24;
  // Near imagery follows the aircraft; regional coverage stays independent.
  const target=clamp((Math.max(0,altitude)*2.8+3400)/metres,.035,.48);
  return spans.find(s=>s>=target)||.48;
 }
 function requestDraw(){if(redrawPending)return;redrawPending=true;requestAnimationFrame(()=>{redrawPending=false;draw(opts?.state())})}
 function updateZoom(){ $('nav-scale').textContent=scaleLabel(mapRange);$('nav-zoom-value').textContent=scaleLabel(mapRange);$('nav-minus').disabled=mapRange>=MAX_RANGE; $('nav-plus').disabled=mapRange<=MIN_RANGE; }
 function zoomBy(factor){const next=zoomRange(mapRange,factor);if(next===mapRange)return;mapRange=next;zoomAt=Date.now();updateZoom();requestDraw()}
 function resetZoom(){mapRange=DEFAULT_RANGE;zoomAt=Date.now();updateZoom();requestDraw()}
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
 function url(b,resolution=2048){
  if(native)return '/flight/satellite-live?lat='+b.lat.toFixed(4)+'&lon='+b.lon.toFixed(4)+'&span='+b.span;
  const u=new URL('https://tiles.maps.eox.at/wms');
  const q={SERVICE:'WMS',VERSION:'1.1.1',REQUEST:'GetMap',LAYERS:'s2cloudless-2024',STYLES:'',SRS:'EPSG:4326',BBOX:[b.west,b.south,b.east,b.north].map(a=>a.toFixed(6)).join(','),WIDTH:String(resolution===4096?4096:2048),HEIGHT:String(resolution===4096?4096:2048),FORMAT:'image/jpeg'};
  for(const [k,v] of Object.entries(q))u.searchParams.set(k,v);return u.href;
 }
 function covers(image,lat,lon,margin=.17){if(!image)return false;const b=image.bounds,dx=(b.east-b.west)*margin,dy=(b.north-b.south)*margin;return lon>=b.west+dx&&lon<=b.east-dx&&lat>=b.south+dy&&lat<=b.north-dy}
 async function imageAt(lat,lon,span=.12,refine=false){
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>84)return null;
  const b=bounds(lat,lon,span),resolution=!native&&window.SkyProUltra?.highResolution()?4096:2048,key=b.lat+','+b.lon+','+b.span+','+resolution;
  const atlas=window.SkyUltra,region=atlas?.select(b);
  if(!refine&&region&&atlas.hasLocal?.(region.id)){const tile=await atlas.imageAt(b,region);if(tile)return tile}
  for(const v of imgCache.values())if(v.resolution===resolution&&v.bounds.span===b.span&&covers(v,lat,lon,.12))return v;
  // Prefer the packaged high-resolution image when it covers the requested span.
  // For very close views, try the live 2K snapshot, falling back to the atlas.
  if(pending.has(key))return pending.get(key);
  if(failed.has(key)&&Date.now()-failed.get(key)<120000)return region?atlas.imageAt(b,region):null;
  const p=(async()=>{let timer,objectUrl;try{
   if(!refine&&region&&(atlas.pixels(region,b)>=650||region.width>=4096)){const local=await atlas.imageAt(b,region);if(local)return local}
   const ctrl=new AbortController();timer=setTimeout(()=>ctrl.abort(),region&&!refine?3000:10000);
   const response=await fetch(url(b,resolution),{method:'GET',credentials:'omit',referrerPolicy:'no-referrer',signal:ctrl.signal});if(!response.ok||!String(response.headers.get('content-type')).includes('image/'))throw Error('Citra tidak tersedia');
   const blob=await response.blob();if(blob.size>(resolution===4096?18000000:6500000)||blob.size<200)throw Error('Ukuran citra tidak sesuai');objectUrl=URL.createObjectURL(blob);const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=objectUrl});if(img.naturalWidth!==resolution||img.naturalHeight!==resolution)throw Error('Gambar tidak sesuai');
   const v={image:img,bounds:b,source:'live',resolution};if(imgCache.size>=3)imgCache.delete(imgCache.keys().next().value);imgCache.set(key,v);return v;
  }catch(e){failed.set(key,Date.now());if(failed.size>30)failed.delete(failed.keys().next().value);return region?atlas.imageAt(b,region):null}
  finally{clearTimeout(timer);if(objectUrl)URL.revokeObjectURL(objectUrl);pending.delete(key)}})();pending.set(key,p);return p;
 }
 function fitMapImage(s,w,h){if(!s||Date.now()-zoomAt<350)return;const span=wantedSpan(mapRange,w,h);
  // At most one new map per 35 s unless selected airport changes. Source is game position.
  const now=Date.now();if(covers(mapImage,s.lat,s.lon,.16)&&mapImage.bounds.span===span)return;if(now-lastFetch<35000&&lastRequest?.airport===s.airport?.[0])return;
  lastFetch=now;lastRequest={airport:s.airport?.[0],lat:s.lat,lon:s.lon};const g=++seq;
  imageAt(s.lat,s.lon,span).then(im=>{if(g===seq&&im){mapImage=im;draw(opts.state())}})
 }
 function setImage(im){if(im){mapImage=im;draw(opts?.state())}}
 // Clip paths before rasterizing dashes, including deeply zoomed maps.
 function clipSegment(x0,y0,x1,y1,w,h){
  const dx=x1-x0,dy=y1-y0;let lo=0,hi=1;
  for(const [p,q] of [[-dx,x0+8],[dx,w+8-x0],[-dy,y0+8],[dy,h+8-y0]]){
   if(p===0){if(q<0)return null;continue}const t=q/p;if(p<0)lo=Math.max(lo,t);else hi=Math.min(hi,t);if(lo>hi)return null
  }
  return [x0+lo*dx,y0+lo*dy,x0+hi*dx,y0+hi*dy]
 }
 // Convert the same 3D cloud cells to north-up geographic footprints. The
 // nearest periodic copy is relative to the aircraft, not the camera.
 function cloudTrack(origin,air,cell,heading,span=26000){
  if(![origin.lat,origin.lon,air.x,air.z,cell.x,cell.z,cell.vx,cell.vz,cell.w,cell.depth,cell.base,cell.top,heading,span].every(Number.isFinite)||span<=0||cell.w<=0||cell.depth<=0)return null;
  const wrap=n=>((n+span/2)%span+span)%span-span/2,frame={centerLat:origin.lat,centerLon:origin.lon,heading},x=wrap(cell.x-air.x),z=wrap(cell.z-air.z);
  return {...cell,...geo(frame,x,z),future:geo(frame,x+cell.vx*300,z+cell.vz*300),heading,kt:Math.hypot(cell.vx,cell.vz)/.514444};
 }
 function drawClouds(g,s,X,Y,sy,w,h){
  const tracks=s.clouds||[],unit=sy/metres;
  g.save();
  for(const c of tracks){
   const x=X(c.lon),y=Y(c.lat),rx=Math.max(2,c.w*unit/2),ry=Math.max(2,c.depth*unit/2),r=Math.max(rx,ry);
   if(x+r<0||x-r>w||y+r<0||y-r>h)continue;
   const cb=c.cb,high=c.base>3000,color=cb?'#ffb15c':high?'#bba9ff':'#81e0f5';
   g.fillStyle=cb?'#e6583749':high?'#a18aff35':'#9be9ff40';g.strokeStyle=color;g.lineWidth=1.2;
   g.beginPath();g.ellipse(x,y,rx,ry,rad(c.heading),0,Math.PI*2);g.fill();g.stroke();
   const fx=X(c.future.lon),fy=Y(c.future.lat),dx=fx-x,dy=fy-y,length=Math.hypot(dx,dy);
   if(length>3&&Math.abs(dx)<w*4){
    const q=clipSegment(x,y,fx,fy,w,h);if(q){g.setLineDash([4,3]);g.beginPath();g.moveTo(q[0],q[1]);g.lineTo(q[2],q[3]);g.stroke();g.setLineDash([]);
     const a=Math.atan2(dy,dx),n=Math.min(7,length*.38);g.beginPath();g.moveTo(q[2]-n*Math.cos(a-.55),q[3]-n*Math.sin(a-.55));g.lineTo(q[2],q[3]);g.lineTo(q[2]-n*Math.cos(a+.55),q[3]-n*Math.sin(a+.55));g.stroke()}
   }
   if(expanded&&rx>29&&h>100){g.font='bold 10px sans-serif';g.fillStyle=color;g.strokeStyle='#102033';g.lineWidth=3;const label=(cb?'CB ':'')+Math.round(c.base*3.28084/100)*100+'–'+Math.round(c.top*3.28084/100)*100+' ft';g.strokeText(label,x-rx*.65,y-3);g.fillText(label,x-rx*.65,y-3)}
  }
  g.restore();
 }
 // NAV uses reported coordinates only. All traffic shares radar's provider quota.
 let trafficOn=false,markers=[],selected=null,miniRange=null,wideRange=3.6;
 function trafficControls(canvas){
  if(!window.skyHybrid)return;
  trafficOn=true;
  const button=$('nav-traffic');
  button.addEventListener('click',()=>{
   trafficOn=!trafficOn;selected=null;
   button.setAttribute('aria-pressed',String(trafficOn));requestDraw();
  });
  let tap=null;
  canvas.addEventListener('pointerdown',e=>{
   tap=expanded&&trafficOn&&e.isPrimary?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;
  });
  canvas.addEventListener('pointercancel',()=>{tap=null});
  canvas.addEventListener('pointerup',e=>{
   const start=tap;tap=null;
   if(!expanded||!trafficOn||!start||start.id!==e.pointerId||Math.hypot(e.clientX-start.x,e.clientY-start.y)>8)return;
   const rect=canvas.getBoundingClientRect();
   let best=20,hit=null;
   for(const m of markers){
    const d=Math.hypot(e.clientX-rect.left-m.x,e.clientY-rect.top-m.y);
    if(d<best){hit=m.a.call;best=d}
   }
   selected=hit===selected?null:hit;requestDraw();
  });
 }
 function trafficZoom(){
  // Keep the small airport map at its own zoom when returning from NAV.
  if(!window.skyHybrid)return;
  selected=null;markers=[];
  if(expanded){miniRange=mapRange;mapRange=wideRange}
  else if(miniRange!==null){wideRange=mapRange;mapRange=miniRange;miniRange=null}
  zoomAt=Date.now();
 }
 function drawTraffic(g,s,X,Y,w,h){
  if(!expanded||!window.skyHybrid)return;
  const button=$('nav-traffic'),info=$('nav-traffic-info');
  markers=[];info.hidden=!trafficOn;
  if(!trafficOn){button.textContent='ADS-B OFF';return}
  const data=window.SkyRadar.mapSnapshot(s);
  const cx=w/2,cy=h/2;
  for(const a of data.rows){
   const x=X(a.lon),y=Y(a.lat);
   if(x<0||x>w||y<0||y>h)continue;
   markers.push({x,y,a});
  }
  const active=markers.find(m=>m.a.call===selected);
  if(!active)selected=null;
  button.textContent='ADS-B · '+markers.length;
  const detail=a=>a.call+' · '+a.type+' · '+(a.alt==null?'—':a.alt===0?'Darat':Math.round(a.alt)+' ft')+
    ' · '+(a.speed==null?'—':Math.round(a.speed)+' kt')+' · '+Math.max(0,Math.floor((data.now-a.at)/1000))+' dtk';
  const hint=markers.length?'Ketuk pesawat':data.rows.length?'Perkecil peta':'Tanpa kontak';
  info.textContent=active?detail(active.a):'adsb.lol · '+(data.age==null?data.message:
   data.age+' dtk · 100 NM · '+hint);
  info.dataset.state=data.age==null?'unavailable':'snapshot';
  if(!markers.length)return;
  g.save();g.lineJoin='round';g.lineWidth=2.6;g.strokeStyle='#082134';
  const amber='#ffcc56',ink='#102231';
  // Keep icons geographically exact, including when they cluster. Ownship draws last.
  function drawContact({x,y,a},focus){
   g.save();g.translate(x,y);g.fillStyle=focus?'#8effec':amber;
   if(focus){g.strokeStyle='#87ffe1';g.lineWidth=1.5;g.beginPath();g.arc(0,0,13,0,2*Math.PI);g.stroke();g.strokeStyle=ink;g.lineWidth=2.6}
   g.beginPath();
   if(a.track==null)g.arc(0,0,4.5,0,2*Math.PI);
   else{
    g.rotate(rad(a.track));g.moveTo(0,-9);g.lineTo(1.7,-2);g.lineTo(8,1);g.lineTo(8,3);
    g.lineTo(1.6,2);g.lineTo(1.3,5);g.lineTo(3,7);g.lineTo(-3,7);g.lineTo(-1.3,5);
    g.lineTo(-1.6,2);g.lineTo(-8,3);g.lineTo(-8,1);g.lineTo(-1.7,-2);g.closePath();
   }
   g.stroke();g.fill();g.restore();
  }
  for(const m of markers)if(m!==active)drawContact(m,false);
  if(active)drawContact(active,true);
  g.font='bold 11px monospace';g.textAlign='left';g.textBaseline='middle';
  const boxes=[[cx-17,cy-17,cx+17,cy+17],[0,0,60,50],[0,h-23,146,h],[w*.78-20,h-30,w,h]];
  for(const {x,y} of markers)boxes.push([x-10,y-10,x+10,y+10]);
  let budget=Math.min(14,Math.max(3,Math.floor(w*h/10000)));
  const order=active?[active,...markers.filter(m=>m!==active)]:markers;
  for(const {x,y,a} of order){
   if(!budget)break;
   const len=Math.ceil(g.measureText(a.call).width)+8;
   for(const [l,t] of [[x+11,y-9],[x-11-len,y-9],[x-len/2,y-29],[x-len/2,y+12]]){
    const r=l+len,b=t+16;
    if(l<2||r>w-2||t<2||b>h-2||boxes.some(q=>l<q[2]&&r>q[0]&&t<q[3]&&b>q[1]))continue;
    boxes.push([l-2,t-2,r+2,b+2]);budget--;
    g.fillStyle='#091e30e8';g.fillRect(l,t,len,16);
    g.fillStyle=a.call===selected?'#8effec':amber;g.fillText(a.call,l+4,t+8);break;
   }
  }
  g.restore();
 }
 function draw(s){
  const panel=$('nav-panel'),canvas=$('nav-canvas');if(!s||!opts||!s.started){panel.hidden=true;return}panel.hidden=false;
  const w=canvas.clientWidth,h=canvas.clientHeight;if(w<2||h<2)return;const d=Math.min(devicePixelRatio||1,1.5);if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}
  const g=canvas.getContext('2d');g.setTransform(d,0,0,d,0,0);g.fillStyle='#0b1d31';g.fillRect(0,0,w,h);
  const sy=h/mapRange,sx=sy*Math.max(.16,Math.cos(rad(s.lat))),X=l=>w/2+lonWrap(l-s.lon)*sx,Y=l=>h/2-(l-s.lat)*sy;
  if(localEarth.complete&&localEarth.naturalWidth){for(let n=-1;n<=1;n++){const left=w/2+(-180-s.lon+360*n)*sx;g.drawImage(localEarth,left,Y(90),360*sx,180*sy);if(indo.complete&&indo.naturalWidth)g.drawImage(indo,left+270*sx,Y(12),60*sx,28*sy)}}
  const image=mapImage,using=image&&covers(image,s.lat,s.lon,0);
  if(using){const a=image.bounds;g.drawImage(image.image,X(a.west),Y(a.north),(a.east-a.west)*sx,(a.north-a.south)*sy)}
  g.lineCap='round';g.lineJoin='round';
  function line(points,color,width,dash=[]){g.save();g.setLineDash(dash);g.strokeStyle=color;g.lineWidth=width;g.beginPath();let prev=null,last=null;for(const p of points){const x=X(p.lon),y=Y(p.lat);const q=prev&&Math.abs(x-prev.x)<=180*sx?clipSegment(prev.x,prev.y,x,y,w,h):null;if(q){if(!last||Math.hypot(q[0]-last[0],q[1]-last[1])>.01)g.moveTo(q[0],q[1]);g.lineTo(q[2],q[3]);last=q.slice(2)}else last=null;prev={x,y}}g.stroke();g.restore()}
  if(s.airportMap&&mapRange<=.24){
   const fill=(poly,c,stroke)=>{if(poly.length<3)return;g.beginPath();for(const [i,p] of poly.entries()){const x=X(p.lon),y=Y(p.lat);if(i)g.lineTo(x,y);else g.moveTo(x,y)}g.closePath();g.fillStyle=c;g.fill();g.strokeStyle=stroke;g.lineWidth=1;g.stroke()};
   for(const a of s.airportMap.apron)fill(a,'#7d858477','#c9d0c088');
   for(const a of s.airportMap.taxi){line(a,'#303939a8',Math.max(1.3,27/metres*sy));line(a,'#f5cf69a8',Math.max(1,.45/metres*sy))}
   for(const a of s.airportMap.terminal)fill(a,'#6e899ee8','#d5e3e8');
   for(const a of (s.airportMap.stands||[])){const x=X(a.p.lon),y=Y(a.p.lat);if(x<0||x>w||y<0||y>h)continue;g.fillStyle='#f1ba43';g.fillRect(x-1.5,y-1.5,3,3);if(mapRange<=.028&&a.ref){g.font='9px sans-serif';g.fillText(a.ref,x+3,y-3)}}
   for(const a of (s.airportMap.gates||[])){const x=X(a.p.lon),y=Y(a.p.lat);if(x<0||x>w||y<0||y>h)continue;g.fillStyle='#83d7ef';g.fillRect(x-1.5,y-1.5,3,3)}
   if(s.airportMap.gate){const x=X(s.airportMap.gate.lon),y=Y(s.airportMap.gate.lat);if(x>=0&&x<=w&&y>=0&&y<=h){g.fillStyle='#ffdf8b';g.strokeStyle='#152435';g.lineWidth=2;g.beginPath();g.arc(x,y,4,0,2*Math.PI);g.fill();g.stroke();g.font='bold 11px sans-serif';g.strokeText(s.airportMap.label||'T3 SIM',x+7,y-7);g.fillText(s.airportMap.label||'T3 SIM',x+7,y-7)}}
  }
  if(cloudOverlay)drawClouds(g,s,X,Y,sy,w,h);
  const wx=$('nav-weather-info');if(wx){wx.hidden=!cloudOverlay;wx.textContent=(s.cloudWeather||'SIM OFFLINE')+' · '+(s.clouds?.length||0)+' sel lokal EST · panah +5 mnt';}
  if(cloudOverlay&&h>=18){g.font='bold 9px sans-serif';g.textAlign='left';g.fillStyle='#0b1e30e8';g.fillRect(3,h>=48?33:2,55,14);g.fillStyle='#9fe8f8';g.fillText('WX EST',7,h>=48?43:12)}
  if(s.layout&&s.layout.actual){const lo=s.layout;const rws=[{x:0,z:0,length:lo.length,width:lo.width,angle:0},...lo.other];
   for(const r of rws){const a=r.angle||0,dx=-Math.sin(a)*r.length/2,dz=-Math.cos(a)*r.length/2,one=geo(lo,r.x+dx,r.z+dz),two=geo(lo,r.x-dx,r.z-dz);line([one,two],'#101a2d',Math.max(3,r.width/metres*sy+2));line([one,two],'#faf8e1',Math.max(1.5,r.width/metres*sy))}
   const x=X(lo.centerLon),y=Y(lo.centerLat);if(x>=0&&x<=w&&y>=0&&y<=h){g.font='bold 10px sans-serif';g.fillStyle='#fff';g.strokeStyle='#132133';g.lineWidth=3;g.strokeText(s.airport?.[0]||'RWY',x+5,y-5);g.fillText(s.airport?.[0]||'RWY',x+5,y-5)}
  }
  if(s.taxi?.length>1)line(s.taxi,'#ffe27c',3,[7,4]);
  if(s.trail?.length>1)line(s.trail,'#76ffc4',2.4);
  if(s.route){const r=s.route,n=Math.min(360,Math.max(120,Math.ceil(r.km/30))),points=Array.from({length:n+1},(_,i)=>window.SkyRoutes.point(r.from,r.to,i/n));
   line(points,'#091827',5,[8,6]);line(points,'#65ddff',2.6,[8,6]);
   // A short dashed connector to the nearest point is a visual game hint only.
   if(s.guide?.offRoute){const q=s.guide.nearest;line([{lat:s.lat,lon:s.lon},q],'#ffc36b',2,[4,5]);const xx=X(q.lon),yy=Y(q.lat);if(xx>=0&&xx<=w&&yy>=0&&yy<=h){g.strokeStyle='#ffc36b';g.lineWidth=2;g.strokeRect(xx-4,yy-4,8,8)}}
   if(expanded){for(const a of [r.from,r.to]){const xx=X(a[5]),yy=Y(a[4]);if(xx<8||xx>w-8||yy<8||yy>h-8)continue;g.fillStyle='#69dcfa';g.beginPath();g.arc(xx,yy,4,0,Math.PI*2);g.fill();g.font='bold 11px sans-serif';g.fillStyle='#fff';g.textAlign='center';g.strokeStyle='#101829';g.lineWidth=3;g.strokeText(a[0],xx,yy-8);g.fillText(a[0],xx,yy-8);g.textAlign='left'}}
  }
  const read=$('nav-guide');read.hidden=!s.guide;read.dataset.offRoute=String(!!s.guide?.offRoute);
  if(s.guide)read.textContent=s.route.from[0]+' → '+s.route.to[0]+' • '+s.guide.label+' (SIM) • '+s.guide.km.toFixed(1)+' km';

  // aircraft icon north-up; heading needle / track match true geographic movement.
  drawTraffic(g,s,X,Y,w,h);
  g.save();g.translate(w/2,h/2);g.rotate(rad(s.heading));g.strokeStyle='#071725';g.lineWidth=2;g.fillStyle='#fff';g.beginPath();g.moveTo(0,-13);g.lineTo(3,-1);g.lineTo(12,5);g.lineTo(12,8);g.lineTo(3,4);g.lineTo(2,12);g.lineTo(-2,12);g.lineTo(-3,4);g.lineTo(-12,8);g.lineTo(-12,5);g.lineTo(-3,-1);g.closePath();g.stroke();g.fill();g.restore();
  if(h>=48){g.fillStyle='#101f31dc';g.fillRect(4,4,27,27);g.fillStyle='#e0fcff';g.font='bold 10px sans-serif';g.textAlign='center';g.fillText('N',17,15);g.beginPath();g.moveTo(17,18);g.lineTo(13,27);g.lineTo(21,27);g.closePath();g.fill();
  g.textAlign='left';g.font='10px sans-serif';g.fillStyle='#102136d8';g.fillRect(4,h-20,Math.min(w-8,138),16);g.fillStyle='#cfefff';g.fillText(using?'EOX Sentinel-2 • 2024':'NASA Blue Marble • 2004',8,h-9);}
  // The bar represents actual north/south span, not camera magnification.
  if(h>=100&&w>=150){const km=mapRange*111.195,raw=km*w/h*.20,mag=Math.pow(10,Math.floor(Math.log10(raw))),nice=[1,2,5].map(n=>n*mag).filter(n=>n<=raw).pop()||mag/2;const px=nice/km*h;g.fillStyle='#102136e0';g.fillRect(w-px-16,h-28,px+12,24);g.strokeStyle='#e1f6ee';g.lineWidth=2;g.beginPath();g.moveTo(w-px-10,h-11);g.lineTo(w-px-10,h-7);g.lineTo(w-10,h-7);g.lineTo(w-10,h-11);g.stroke();g.fillStyle='#e1f6ee';g.textAlign='center';g.font='10px sans-serif';g.fillText(nice<1?Math.round(nice*1000)+' m':nice+' km',w-px/2-10,h-15);g.textAlign='left';}
  else if(h>=18){g.fillStyle='#102136e0';g.fillRect(w-52,2,50,14);g.fillStyle='#e1f6ee';g.textAlign='right';g.font='bold 9px sans-serif';g.fillText(scaleLabel(mapRange),w-5,12);g.textAlign='left'}
  $('nav-readout').textContent=String(Math.round(s.heading)%360).padStart(3,'0')+'° T  |  '+s.lat.toFixed(3)+', '+s.lon.toFixed(3);
  updateZoom();$('nav-rwy').textContent=s.layout?((s.targetPreview?'TUJUAN ':'')+s.airport?.[0]+' • '+(s.layout.actual?(s.layout.other.length+1)+' runway data'+(s.layout.omitted?' · '+s.layout.omitted+' data kurang':''):'layout latihan')+(s.airportMap?' • '+(s.airportMap.stands?.length||0)+' stand peta • © OpenStreetMap contributors':' • apron SIM') ):'';$('nav-source').textContent=using?'EOX 2024':window.skyHybrid?'NASA lokal':'NASA offline';
  $('nav-credit').hidden=!using;fitMapImage(s,w,h);
 }
 function tick(t){if(!opts||t-lastDraw<300)return;lastDraw=t;draw(opts.state())}
 function init(o){opts=o;const panel=$('nav-panel'),canvas=$('nav-canvas'),points=new Map();
  const distance=()=>{const [a,b]=points.values();return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0};
  trafficControls(canvas);
  $('nav-plus').addEventListener('click',()=>zoomBy(1.5));$('nav-minus').addEventListener('click',()=>zoomBy(1/1.5));
  $('nav-reset').addEventListener('click',resetZoom);
  $('nav-weather').addEventListener('click',()=>{cloudOverlay=!cloudOverlay;$('nav-weather').setAttribute('aria-pressed',String(cloudOverlay));requestDraw()});
  function toggle(){if(!opts.state()?.started)return;expanded=!expanded;trafficZoom();panel.classList.toggle('expanded',expanded);$('nav-full').textContent=expanded?'Tutup':'Buka';$('nav-full').setAttribute('aria-expanded',String(expanded));$('nav-launch').setAttribute('aria-expanded',String(expanded));points.clear();requestDraw()}
  $('nav-full').addEventListener('click',toggle);$('nav-launch').addEventListener('click',toggle);
  canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'||points.size>=2||!opts.state()?.started)return;e.preventDefault();points.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId)});
  canvas.addEventListener('pointermove',e=>{if(!points.has(e.pointerId))return;e.preventDefault();const a=distance();points.set(e.pointerId,{x:e.clientX,y:e.clientY});const b=distance();if(a>8&&b>8)zoomBy(b/a)});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>points.delete(e.pointerId));
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoomBy(Math.exp(-clamp(e.deltaY,-300,300)*.002))},{passive:false});
  canvas.addEventListener('dblclick',e=>{e.preventDefault();zoomBy(1.5)});
  window.addEventListener('blur',()=>points.clear());
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&expanded&&!panel.hidden){e.preventDefault();e.stopImmediatePropagation();toggle()}},true);
  localEarth.onload=indo.onload=()=>requestDraw();window.addEventListener('resize',requestDraw);updateZoom();
 }
 window.SkyNav={init,tick,draw,local,geo,step,bounds,imageAt,setImage,covers,url,attribution,zoomRange,scaleLabel,wantedSpan,clipSegment,sceneExtent,scenerySpan,cloudTrack,drawClouds};
})();
