/* Geographic game route planner. NASA imagery; OurAirports public-domain coordinates.
   Great circles are illustrative, not real airway or air-traffic instructions. */
'use strict';
(() => {
  const $=id=>document.getElementById(id), rows=window.SKY_AIRPORTS||[];
  const byCode=new Map(rows.map(a=>[a[0],a]));
  const rad=x=>x*Math.PI/180,deg=x=>x*180/Math.PI,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const normalLon=x=>((x+180)%360+360)%360-180;
  function vector(a){const lat=rad(a[4]),lon=rad(a[5]);return [Math.cos(lat)*Math.cos(lon),Math.cos(lat)*Math.sin(lon),Math.sin(lat)]}
  function arc(a,b){const A=vector(a),B=vector(b);return Math.acos(clamp(A.reduce((s,v,i)=>s+v*B[i],0),-1,1))}
  const distance=(a,b)=>arc(a,b)*6371.0088;
  function point(a,b,t){
    t=clamp(t,0,1);if(t===0)return {lat:a[4],lon:a[5]};if(t===1)return {lat:b[4],lon:b[5]};
    const A=vector(a),B=vector(b),omega=arc(a,b),den=Math.sin(omega);
    let P;if(Math.abs(den)<1e-7){P=A.map((v,i)=>v*(1-t)+B[i]*t);if(Math.hypot(...P)<1e-7){const axis=Math.abs(A[2])<.9?[0,0,1]:[1,0,0];P=[A[1]*axis[2]-A[2]*axis[1],A[2]*axis[0]-A[0]*axis[2],A[0]*axis[1]-A[1]*axis[0]]}}
    else P=A.map((v,i)=>v*Math.sin((1-t)*omega)/den+B[i]*Math.sin(t*omega)/den);
    return {lat:deg(Math.atan2(P[2],Math.hypot(P[0],P[1]))),lon:normalLon(deg(Math.atan2(P[1],P[0])))};
  }
  function bearing(a,b){const l1=rad(a.lat),l2=rad(b.lat),dl=rad(normalLon(b.lon-a.lon));return (Math.atan2(Math.sin(dl)*Math.cos(l2),Math.cos(l1)*Math.sin(l2)-Math.sin(l1)*Math.cos(l2)*Math.cos(dl))+Math.PI*2)%(Math.PI*2)}
  function route(a,b){if(!a||!b||a===b||a[0]===b[0])return null;const km=distance(a,b);if(!Number.isFinite(km)||km<1)return null;return {from:a,to:b,km,progress:0,phase:'departure',lat:a[4],lon:a[5],speedup:Math.max(25,Math.round(km/14)),score:null}}
  function advance(r,speedMps,dt){const d=Math.max(0,speedMps)*Math.max(0,dt)*r.speedup/1000;r.progress=clamp(r.progress+d/r.km,0,1);const p=point(r.from,r.to,r.progress);r.lat=p.lat;r.lon=p.lon;return r.progress}
  // Nearest point on the finite illustrative game route, not a certified airway.
  function guide(r,p){
    if(!r?.from||!r?.to||!p||!Number.isFinite(p.lat)||!Number.isFinite(p.lon)||Math.abs(p.lat)>90)return null;
    const A=vector(r.from),B=vector(r.to),P=vector([0,0,0,0,p.lat,p.lon]),dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0),omega=arc(r.from,r.to);
    if(omega<1e-8)return null;
    const fromKm=Math.acos(clamp(dot(P,A),-1,1))*6371.0088,toKm=Math.acos(clamp(dot(P,B),-1,1))*6371.0088;
    let t=fromKm<=toKm?0:1;
    const tangent=B.map((v,i)=>v-dot(A,B)*A[i]),len=Math.hypot(...tangent);
    if(len>1e-7){
      const angle=Math.atan2(dot(P,tangent.map(v=>v/len)),dot(P,A));
      if(angle>=0&&angle<=omega)t=angle/omega;
    }else{
      // Degenerate antipodal routes use the same sampled game path as the map.
      let best=Math.min(fromKm,toKm);
      for(let i=1;i<180;i++){const q=point(r.from,r.to,i/180),d=distance([0,0,0,0,p.lat,p.lon],[0,0,0,0,q.lat,q.lon]);if(d<best){best=d;t=i/180}}
    }
    const nearest=point(r.from,r.to,t),km=distance([0,0,0,0,p.lat,p.lon],[0,0,0,0,nearest.lat,nearest.lon]);
    const nearAirport=Math.min(fromKm,toKm)<=Math.min(15,Math.max(2,r.km/5));
    return {nearest,progress:t,km,nearAirport,offRoute:!nearAirport&&km>=5,label:nearAirport?'AREA BANDARA':km>=5?'KELUAR JALUR':'DALAM JALUR'};
  }
  const selected=()=>route(byCode.get($('origin').value),byCode.get($('destination').value));
  let active=null,onStart=null,onOpen=null,onClose=null,zoom=1,center={lat:0,lon:0},fitScale=1,drag=null;
  let earth=new Image(),indo=new Image();earth.src='earth.webp';indo.src='indonesia.webp';earth.onload=indo.onload=()=>draw();earth.onerror=indo.onerror=()=>draw();
  function formatKm(km){return Math.round(km).toLocaleString('id-ID')+' km'}
  function label(a){return a[0]+' · '+a[1]+' — '+a[2]+' ('+a[3]+')'}
  function populate(select,q,keep){
    q=q.trim().toLocaleLowerCase('id');const matches=rows.filter(a=>!q||a.slice(0,4).join(' ').toLocaleLowerCase('id').includes(q)||a[6].toLowerCase().includes(q));
    select.replaceChildren();const chosen=byCode.get(keep);if(chosen&&!matches.includes(chosen))matches.unshift(chosen);
    const id=document.createElement('optgroup'),other=document.createElement('optgroup');id.label='Indonesia';other.label='Internasional';
    for(const a of matches){const opt=document.createElement('option');opt.value=a[0];opt.textContent=label(a);(a[3]==='ID'?id:other).append(opt)}
    select.append(id,other);if(keep&&byCode.has(keep))select.value=keep;
  }
  function fit(which='route'){
    const r=active||selected(),canvas=$('route-map');if(!canvas)return;
    const w=Math.max(200,canvas.clientWidth),h=Math.max(110,canvas.clientHeight);
    if(which==='world'||!r){center={lat:0,lon:0};fitScale=Math.min(w/360,h/180)}
    else if(which==='id'){center={lat:-3,lon:117};fitScale=Math.min(w/57,h/29)}
    else {let lo=Infinity,hi=-Infinity,bot=90,top=-90,start=r.from[5];for(let i=0;i<=64;i++){let p=point(r.from,r.to,i/64),x=start+normalLon(p.lon-start);lo=Math.min(lo,x);hi=Math.max(hi,x);bot=Math.min(bot,p.lat);top=Math.max(top,p.lat)}center={lat:(bot+top)/2,lon:normalLon((lo+hi)/2)};fitScale=Math.min(w/Math.max(15,(hi-lo)*1.35),h/Math.max(10,(top-bot)*1.45),Math.min(w/15,h/10))}
    zoom=1;draw();
  }
  function draw(){
    const canvas=$('route-map');if(!canvas||$('route-panel').hidden)return;const w=canvas.clientWidth,h=canvas.clientHeight;if(w<2||h<2)return;
    const d=Math.min(window.devicePixelRatio||1,1.5);if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}
    const g=canvas.getContext('2d');g.setTransform(d,0,0,d,0,0);g.fillStyle='#071a32';g.fillRect(0,0,w,h);
    const scale=Math.max(.1,fitScale*zoom),X=lon=>w/2+normalLon(lon-center.lon)*scale,Y=lat=>h/2-(lat-center.lat)*scale;
    if(earth.complete&&earth.naturalWidth){for(let n=-1;n<=1;n++){const left=w/2+(-180-center.lon+360*n)*scale;g.drawImage(earth,left,Y(90),360*scale,180*scale);if(scale>2&&indo.complete&&indo.naturalWidth)g.drawImage(indo,left+270*scale,Y(12),60*scale,28*scale)}}
    const grid=scale>5?10:scale>2?30:60;g.strokeStyle='#d7f0ff30';g.lineWidth=1;
    for(let lat=-60;lat<=60;lat+=grid){g.beginPath();g.moveTo(0,Y(lat));g.lineTo(w,Y(lat));g.stroke()}
    for(let lon=-180;lon<=180;lon+=grid){g.beginPath();g.moveTo(X(lon),0);g.lineTo(X(lon),h);g.stroke()}
    // Light density markers; endpoints and route always prominent.
    g.fillStyle='#b3eeef99';for(const a of rows){if(scale<2&&a[3]!=='ID'&&a[0]!== 'LHR'&&a[0]!=='JFK')continue;let x=X(a[5]),y=Y(a[4]);if(x<0||x>w||y<0||y>h)continue;g.beginPath();g.arc(x,y,scale>6?2:1.2,0,Math.PI*2);g.fill()}
    const r=active||selected();
    function line(points,style,width,dash=[]){g.save();g.setLineDash(dash);g.beginPath();let prev=null;for(const p of points){let x=X(p.lon),y=Y(p.lat);if(prev===null||Math.abs(x-prev)>180*scale)g.moveTo(x,y);else g.lineTo(x,y);prev=x}g.strokeStyle=style;g.lineWidth=width;g.lineCap='round';g.stroke();g.restore()}
    if(r){const points=Array.from({length:121},(_,i)=>point(r.from,r.to,i/120));line(points,'#03101da0',5,[9,6]);line(points,'#50d9f4',2.6,[9,6]);if(active&&r.progress>0){const n=Math.max(2,Math.ceil(120*r.progress)+1);line(Array.from({length:n},(_,i)=>point(r.from,r.to,r.progress*i/(n-1))),'#77f9b5',3.8)}
      function pin(a,fill){let x=X(a[5]),y=Y(a[4]);g.fillStyle='#041322';g.beginPath();g.arc(x,y,7,0,Math.PI*2);g.fill();g.fillStyle=fill;g.beginPath();g.arc(x,y,4.3,0,Math.PI*2);g.fill();g.font='bold 12px system-ui';g.textAlign='center';g.strokeStyle='#071726';g.lineWidth=4;g.strokeText(a[0],x,y-11);g.fillStyle='#fff';g.fillText(a[0],x,y-11)}
      pin(r.from,'#79f2ab');pin(r.to,'#ffca76');
      if(active){const p=point(r.from,r.to,r.progress),b=point(r.from,r.to,Math.min(1,r.progress+.001)),x=X(p.lon),y=Y(p.lat);g.save();g.translate(x,y);g.rotate(bearing(p,b));g.fillStyle='#ffffff';g.strokeStyle='#173447';g.lineWidth=1.5;g.beginPath();g.moveTo(0,-13);g.lineTo(3,-2);g.lineTo(12,4);g.lineTo(12,7);g.lineTo(3,4);g.lineTo(2,10);g.lineTo(-2,10);g.lineTo(-3,4);g.lineTo(-12,7);g.lineTo(-12,4);g.lineTo(-3,-2);g.closePath();g.fill();g.stroke();g.restore()}
    }
    g.textAlign='left';g.fillStyle='#e5f1f9';g.font='10px system-ui';g.fillText('NASA Blue Marble • citra komposit Juli 2004',9,h-10);
  }
  function change(){if(!active){fit();const r=selected();$('route-summary').textContent=r? r.from[0]+' → '+r.to[0]+'  •  '+formatKm(r.km)+'  •  '+Math.round(r.km/850*60)+' menit perkiraan jelajah nyata':'Pilih dua bandara yang berbeda.';$('route-start').disabled=!r}}
  function open(){if(onOpen)onOpen();$('route-panel').hidden=false;$('route-start').hidden=!!active;$('route-free').hidden=!!active;$('route-new').hidden=!active;$('route-skip').hidden=!(active&&active.phase==='cruise');$('route-cancel').textContent=active?'Kembali ke kokpit':'Tutup';$('route-title').textContent=active?'Peta penerbangan':'Rencana penerbangan';$('route-fields').hidden=!!active;$('route-panel').classList.toggle('tracking',!!active);$('route-presets').hidden=!!active;requestAnimationFrame(()=>{fit();refresh()})}
  function close(){if($('route-panel').hidden)return;$('route-panel').hidden=true;if(onClose)onClose()}
  function refresh(){
    const r=active||selected();$('route-summary').textContent=r?(r.from[0]+' → '+r.to[0]+' • '+formatKm(r.km)+(active?' • '+Math.round(r.progress*100)+'% • sisa '+formatKm(r.km*(1-r.progress)):' • estimasi jelajah '+Math.round(r.km/850*60)+' menit')):'Pilih dua bandara berbeda.';
    $('route-start').disabled=!r;draw();
  }
  function setFlight(r){active=r;refresh()}
  function setPair(a,b){active=null;$('origin-search').value='';$('dest-search').value='';populate($('origin'),'',a);populate($('destination'),'',b);change()}
  function init(options){
    onStart=options.start;onOpen=options.open;onClose=options.close;$('route-free').addEventListener('click',()=>{const ap=byCode.get($('origin').value);if(!ap||options.beforeStart&&!options.beforeStart())return;$('route-panel').hidden=true;active=null;options.free(ap)});$('route-new').addEventListener('click',()=>{options.newRoute();active=null;open()}); $('route-skip').addEventListener('click',()=>{if(active&&active.phase==='cruise'){close();options.approach()}});
    setPair('CGK','DPS');
    $('airport-count').textContent=rows.length.toLocaleString('id-ID')+' bandara • '+rows.filter(x=>x[3]==='ID').length+' Indonesia';
    $('origin-search').addEventListener('input',()=>{populate($('origin'),$('origin-search').value,$('origin').value);change()});
    $('dest-search').addEventListener('input',()=>{populate($('destination'),$('dest-search').value,$('destination').value);change()});
    for(const id of ['origin','destination'])$(id).addEventListener('change',change);
    $('route-swap').addEventListener('click',()=>setPair($('destination').value,$('origin').value));
    document.querySelectorAll('[data-pair]').forEach(b=>b.addEventListener('click',()=>setPair(...b.dataset.pair.split(','))));
    $('map-world').addEventListener('click',()=>fit('world'));$('map-id').addEventListener('click',()=>fit('id'));$('map-fit').addEventListener('click',()=>fit('route'));
    $('map-plus').addEventListener('click',()=>{zoom=clamp(zoom*1.4,.6,35);draw()});$('map-minus').addEventListener('click',()=>{zoom=clamp(zoom/1.4,.6,35);draw()});
    const canvas=$('route-map');
    canvas.addEventListener('pointerdown',e=>{drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)});
    canvas.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;const scale=fitScale*zoom;center.lon=normalLon(center.lon-(e.clientX-drag.x)/scale);center.lat=clamp(center.lat+(e.clientY-drag.y)/scale,-89,89);drag.x=e.clientX;drag.y=e.clientY;draw()});
    for(const e of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(e,()=>drag=null);
    canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=clamp(zoom*(e.deltaY<0?1.15:.87),.6,35);draw()},{passive:false});
    $('route-start').addEventListener('click',()=>{const r=selected();if(!r||options.beforeStart&&!options.beforeStart())return;$('route-panel').hidden=true;setFlight(r);onStart(r)});
    $('route-cancel').addEventListener('click',close);
    $('route-btn').addEventListener('click',open);$('route-menu').addEventListener('click',open);
    window.addEventListener('resize',()=>{if(!$('route-panel').hidden)fit()});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('route-panel').hidden){e.stopImmediatePropagation();close()}},true);
  }
  window.SkyRoutes={init,open,close,setFlight,refresh,point,bearing,route,distance,advance,guide,byCode,normalLon,formatKm};
})();
