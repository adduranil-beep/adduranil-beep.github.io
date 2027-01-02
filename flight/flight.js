/* Skyways: civil flight game, real-world route coordinates and historic NASA mosaic. */
'use strict';
(() => {
const $=id=>document.getElementById(id), clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), rad=n=>n*Math.PI/180, deg=n=>n*180/Math.PI;
const mix=(a,b,t)=>a+(b-a)*t, wrap=n=>(n+Math.PI*2)%(Math.PI*2);
const phoneFrames=window.SkyPhoneFrames||null;
phoneFrames?.observe();
// A soft game ceiling bounds rendering/math without ending an airborne session.
// Not a real aircraft's certified operating altitude.
const SIM_CEILING=14000, AP_CEILING=SIM_CEILING-100, LOCAL_EXIT=11500, LOCAL_RETURN=8500;
let reflectionSky=null,scene,camera,renderer,jet,sun,sky,water,clouds=[],vehicles=[],airportLife=null,quality=1,view=0,weather=0,paused=true,started=false,last=0,acc=0;
const R=window.SkyRoutes,WX=window.SkyWeather,N=window.SkyNav,AF=window.SkyAirfields,E=window.SkyElevation;let terrainField=null,airportDatum=0,flatDecor=null,mappedBounds=null,geoRelief=null,reliefAt=0,reliefKey=null,reliefReq=0,reliefAsked=0;let airportRoot=null,airport=null,layout=null,airportEpoch=0,groundSatellite=null,freeGeo=null,freeSector=false,trail=[],lastTrailAt=0,variant="A320",operator="sky",freeImage=null,freeImageAt=0;let hemi,jetShadow,wxData=null,wxLoc=null,wxStatus="offline",weatherPaused=true,weatherWet=0,weatherSun=1;let routeSession=null,routePlan=null,cruisePlane=null,cruiseTex=null,indoTex=null,airportObjects=[],mapPaused=true,routeHudAt=0;
let groundArrival=null,gateScene=null,taxiRibbon=null;
let mission='takeoff', held=new Set(), keys=new Set(), msg='Pilih misi penerbangan.', showMsg=0, state, lastFrame=0;
let panelState=SkyPanels.create(SkyDeck.get(variant),0);
let alertMemory=SkyAlerts.create(),lastAlert=null;
let cbHaptics=null,incident=SkyIncidents.create(),incidentAt=0,incidentDust=null,incidentEffectAt=0,incidentRevealAt=0,incidentWeather=null,cbPlaced=false;
const W={runwayZ:0,length:3400,width:52,heading:0,other:[]}, T=window.THREE;
if(!T){$('err').hidden=false;return}
let seed=7261; const rnd=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};
const color=c=>new T.Color(c);
function material(c,roughness=.34,metalness=.24){return SkyRealism.material(T,c,roughness,metalness,reflectionSky)}
const palette={grass:0x667f43,asphalt:0x353b3c,concrete:0x9b9d96,white:0xdce3e5,glass:0x355465,roof:0x657b89,metal:0x838f94,yellow:0xd9b54c};
const aircraftMaterials=new Map();
const brandImages=new Map();
// Decode the small local reference marks before starting the simulator, so
// a selected paint texture never depends on a remote fetch or late redraw.
async function loadBrandImages(){
 const entries=Object.entries(window.SkyBrandAssets||{});
 await Promise.all(entries.map(async ([key,asset])=>{
  const load=src=>new Promise(resolve=>{if(!src)return resolve(null);const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>resolve(null);i.src=src});
  const [logo,tail,bodyLogo]=await Promise.all([load(asset.logo),load(asset.tail),load(asset.bodyLogo)]);
  brandImages.set(key,{logo,tail,bodyLogo});
 }));
}
function drawBrand(c,img,maxW,maxH){
 const {w,h}=SkyAirlines.fitLogo(img.naturalWidth,img.naturalHeight,maxW,maxH);
 c.drawImage(img,-w/2,-h/2,w,h);
}
const mats={}; Object.keys(palette).forEach(k=>mats[k]=material(palette[k]));
function mesh(parent,g,m,x=0,y=0,z=0){let o=new T.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o}
function box(parent,x,y,z,w,h,d,m){return mesh(parent,new T.BoxGeometry(w,h,d),m,x,y,z)}
function plane(parent,x,y,z,w,d,m){const a=mesh(parent,new T.PlaneGeometry(w,d),m,x,y,z);a.rotation.x=-Math.PI/2;return a}
function cyl(parent,x,y,z,r1,r2,l,m,segments=12){return mesh(parent,new T.CylinderGeometry(r1,r2,l,segments),m,x,y,z)}
function tex(w,h,paint){const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');paint(ctx,w,h);let t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.anisotropy=4;return t}
function asphaltTexture(){return tex(256,256,(c,w,h)=>{c.fillStyle='#42494a';c.fillRect(0,0,w,h);for(let i=0;i<8500;i++){let v=40+Math.floor(rnd()*55);c.fillStyle='rgba('+v+','+v+','+v+',.24)';c.fillRect(rnd()*w,rnd()*h,1+rnd()*2,1+rnd()*2)}for(let j=0;j<4;j++){c.strokeStyle='#30383a44';c.beginPath();c.moveTo(0,j*64);c.lineTo(w,j*64+2);c.stroke()}})}
function grassTexture(){return tex(512,512,(c,w,h)=>{
 // Grass blades, matted grass, exposed soil and organic colour variation.
 c.fillStyle='#7c9057';c.fillRect(0,0,w,h);
 for(let i=0;i<280;i++){const x=rnd()*w,y=rnd()*h,r=6+rnd()*42,g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,['#354b2670','#9bb76863','#b1a27640'][i%3]);g.addColorStop(1,'#71865400');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)}
 for(let i=0;i<33000;i++){let x=rnd()*w,y=rnd()*h,h1=1+rnd()*5;c.strokeStyle=['#354b2580','#b7cc8277','#738a4888','#b2a46d55','#466c4177'][i%5];c.lineWidth=.4+rnd()*.65;c.beginPath();c.moveTo(x,y);c.lineTo(x+(rnd()-.5)*2,y-h1);c.stroke()}
})}
function runwayAt(x,z,buffer=0){
 const rws=[{x:0,z:0,length:W.length,width:W.width,angle:0},...(W.other||[])];
 for(const r of rws){const dx=x-(r.x||0),dz=z-(r.z||0),a=r.angle||0,xx=dx*Math.cos(a)-dz*Math.sin(a),zz=dx*Math.sin(a)+dz*Math.cos(a);if(Math.abs(xx)<=r.width*.5+buffer&&Math.abs(zz)<=r.length*.5+buffer)return r}return null;
}
function absoluteTerrain(x,z,field=terrainField,lo=layout){if(!field||!lo)return 0;const p=N.geo(lo,x,z);return clamp(field.sample(p.lat,p.lon),-11000,8800)}
function terrainWith(x,z,field,datum,lo=layout){
 if(!field||!lo)return 0;
 // The civil game's existing level runway datum stays unchanged. Blend surrounding DEM
 // smoothly around runway/taxi apron (not modelling surveyed grading).
 let clearance=1;
 for(const r of [{x:0,z:0,angle:0,width:W.width,length:W.length},...(W.other||[])]){
  const dx=x-r.x,dz=z-r.z,a=r.angle||0,xx=dx*Math.cos(a)-dz*Math.sin(a),zz=dx*Math.sin(a)+dz*Math.cos(a);
  const d=Math.hypot(Math.max(0,Math.abs(xx)-r.width*.5),Math.max(0,Math.abs(zz)-r.length*.5));
  const f=clamp((d-420)/780,0,1);clearance=Math.min(clearance,f*f*(3-2*f))
 }
 if(flatDecor){const dx=Math.abs(x-flatDecor.x),dz=Math.abs(z);const d=Math.hypot(Math.max(0,dx-520),Math.max(0,dz-flatDecor.z));const f=clamp(d/650,0,1);clearance=Math.min(clearance,f*f*(3-2*f))}
 if(mappedBounds){const b=mappedBounds,d=Math.hypot(Math.max(0,b.x0-x,x-b.x1),Math.max(0,b.z0-z,z-b.z1)),f=clamp((d-180)/620,0,1);clearance=Math.min(clearance,f*f*(3-2*f))}
 return (Math.max(0,absoluteTerrain(x,z,field,lo))-datum)*clearance
}
function terrainY(x,z){if(freeSector)return 0;return terrainWith(x,z,terrainField,airportDatum)}
function instanced(parent,geo,mat,items){if(!items.length)return;let m=new T.InstancedMesh(geo,mat,items.length), o=new T.Object3D();items.forEach((p,i)=>{o.position.set(p[0],p[1],p[2]);o.scale.set(p[3]||1,p[4]||1,p[5]||1);o.rotation.set(0,p[6]||0,0);o.updateMatrix();m.setMatrixAt(i,o.matrix)});m.instanceMatrix.needsUpdate=true;for(let i=0;i<items.length;i++)m.setColorAt(i,new T.Color(0xffffff));m.instanceColor.needsUpdate=true;parent.add(m);return m}
// Representative passenger variants, rounded public manufacturer length/span in metres.
const aircraftReference={A220:[38.7,35.1,11.5],A320:[37.6,35.8,11.76],A321:[44.5,35.8,11.76],'B737-800':[39.5,35.8,12.5],'B737-MAX':[39.5,35.9,12.3],A330:[63.66,60.3,16.79],B787:[62.8,60.1,17],A350:[66.8,64.8,17.1],B777:[73.9,64.8,18.5],B747:[76.3,68.4,19.4],A380:[72.7,79.8,24.1],'ATR42-300':[22.67,24.57,7.59],'ATR72-200':[27.166,27.05,7.65],'ATR42-500':[22.67,24.57,7.59],'ATR42-600':[22.67,24.57,7.59],'ATR72-500':[27.166,27.05,7.65],'ATR72-600':[27.166,27.05,7.65]};
function visualAircraftProfile(variant,base){
 const [length,span,height]=aircraftReference[variant]||aircraftReference.A320,F={...base},tip=F.tip==='raked'?18.75:F.tip==='curved'?18.67:18.6;
 F.l=length/38;F.w=span/(2*tip);F.stab=span*(variant==='A380'?.38:variant==='B747'?.325:variant.startsWith('B737')?.40:length>55?.337:.36)/(15.2*F.w);
 const rise=F.prop?-.92:Math.max(0,3.04*(F.h-1));F.tail=(height-3.31-rise)/(7.4*F.h);
 return {...F,length,span,height};
}
// Forward-facing light fixtures: positions tied to the visual wing/body datum.
// The luminous lens is in front of the housing, not buried in the airfoil.
function addForwardLamp(parent,xyz,scale,kind,materials,nodes){
 const [metal,dark,lensMat,glowMat,beamMat]=materials,[x,y,z]=xyz,[sx,sy,sz]=scale;
 const fixture=new T.Group();fixture.name='forward '+kind+' fixture';fixture.position.set(x,y,z);fixture.scale.set(1/sx,1/sy,1/sz);parent.add(fixture);
 const radius=kind==='landing'?.21:.17,base=cyl(fixture,0,0,.035,radius*1.24,radius*1.06,.16,metal,20);
 base.rotation.x=Math.PI/2;
 const glass=mesh(fixture,new T.SphereGeometry(radius,20,12),dark,0,0,-.085);glass.scale.z=.28;
 const emit=new T.Group();emit.name=kind+' luminous lens';fixture.add(emit);
 const lens=mesh(emit,new T.SphereGeometry(radius*.87,20,12),lensMat,0,0,-.15);lens.scale.z=.38;
 const glare=new T.Sprite(glowMat);glare.name=kind+' light bloom';glare.position.set(0,0,-.23);
 const glow=kind==='landing'?2.45:1.7;glare.scale.set(glow,glow,1);glare.renderOrder=6;emit.add(glare);
 const length=kind==='landing'?21:12,cone=mesh(emit,new T.ConeGeometry(kind==='landing'?2.2:1.65,length,24,1,true),beamMat,0,-length*.04,-length*.50-.20);
 cone.rotation.x=Math.PI/2-.08;cone.visible=false;cone.name=kind+' atmospheric beam';
 nodes[kind].push(emit);nodes.forward.push({kind,fixture,emit,lens,glare,cone,glow});
 return fixture
}
// Family-specific sculpted nose stations; normalized to the shared game datum.
function aircraftNoseProfile(variant,F){
 const rows=[[-19,.012,.012,-.35],[-18.93,.29,.27,-.33],[-18.70,.67,.59,-.26],[-18.36,.98,.86,-.18],[-17.90,1.27,1.14,-.10],[-17.20,1.52,1.43,-.025],[-16.40,1.79,1.75,.035],[-15.40,1.96,1.98,.02],[-13.80,2.05,2.09,0]];
 const family=F.prop?[-.07,-.11,.12]:variant.startsWith('B737')?[-.19,-.13,-.22]:variant==='B777'?[-.04,.03,-.06]:variant==='B787'?[-.15,-.08,-.16]:variant==='A350'?[-.09,-.07,-.10]:variant==='A220'?[-.08,-.05,-.09]:variant==='A330'?[.035,.025,.06]:F.deck==='full'?[.08,.095,.10]:F.deck==='hump'?[.045,.045,.16]:[0,0,0];
 return rows.map(([z,rx,ry,cy])=>{
  const t=(z+19)/5.2,weight=Math.sin(Math.PI*t)*1.6*(1-t);
  return [z,rx*(1+family[0]*weight),ry*(1+family[1]*weight),cy+family[2]*(1-t)*(1-t)]
 })
}
// A continuous wing-body belly fillet; shoulders sweep into the wing roots.
// Remains below the passenger livery and inside the established ground datum.
function aircraftBellyProfile(){
 return [[-7.3,1.14,.20,-1.15],[-5.5,1.72,.49,-1.25],[-3.6,2.13,.65,-1.28],[-1.5,2.43,.79,-1.25],[.7,2.54,.84,-1.23],[2.9,2.41,.77,-1.25],[5.0,2.04,.53,-1.24],[7.4,1.20,.20,-1.14]]
}
// Connected intake sections: outside paint, brushed-metal rolled lip, dark duct.
// Opposing longitudinal directions produce outward cowl and inward duct normals.
function turbineIntakeProfile(){
 return {
  cowl:[[1.47,-2.73],[1.54,-2.60],[1.59,-2.39],[1.62,-2.13],[1.62,-1.46],[1.61,-.76],[1.57,-.10],[1.51,.65],[1.42,1.13],[1.27,1.72],[1.11,1.98],[.97,2.15],[.86,2.19]],
  lip:[[1.13,-2.56],[1.12,-2.69],[1.15,-2.83],[1.22,-2.91],[1.31,-2.89],[1.40,-2.82],[1.47,-2.73]],
  duct:[[1.15,-1.27],[1.18,-1.70],[1.16,-2.24],[1.13,-2.56]]
 }
}
// Original six-pane windshield layout, in angular/longitudinal coordinates.
function windshieldPanes(F,boeing){
 const shift=F.mask?-.21:boeing?-.13:F.prop?.14:0;
 const panes=[
  // Sill and brow stay nearly level along the nose, as on a real flight deck.
  [[.045,-17.30],[.885,-16.85],[.527,-15.95],[.043,-16.20]],
  [[.921,-16.75],[1.112,-15.55],[.678,-15.35],[.546,-15.87]],
  [[1.114,-15.45],[1.093,-14.55],[.816,-14.75],[.700,-15.25]]
 ];
 return panes.map(p=>p.map(([a,z])=>[a*(F.mask?1.035:F.prop?.94:1),z+shift]));
}
// A small tessellated surface follows the actual fuselage stations. Separate
// frames, glass and wipers avoid painting flat blue triangles on the radome.
function windshieldGeometry(T,sections,F,boeing,hump,glass){
 const pos=[],idx=[],panes=windshieldPanes(F,boeing);
 function surface(a,z,lift){
  let j=1;while(j<sections.length-1&&sections[j][0]<z)j++;
  const A=sections[j-1],B=sections[j],t=Math.max(0,Math.min(1,(z-A[0])/(B[0]-A[0])));
  const radius=q=>A[q]+(B[q]-A[q])*t,cs=Math.cos(a),sn=Math.sin(a);
  const bump=hump*Math.max(0,Math.min(1,(z+18)/3,(-2.8-z)/3.5))*Math.pow(Math.max(0,cs),1.5);
  return [(radius(1)*F.body/F.w+lift)*sn,radius(3)+(radius(2)+lift)*cs+bump,z]
 }
 function patch(quad,side,inset,lift,steps=graphicsMode==="pro"?18:9){
  const start=pos.length/3;
  for(let j=0;j<=steps;j++)for(let i=0;i<=steps;i++){
   const u=inset+(1-2*inset)*i/steps,v=inset+(1-2*inset)*j/steps;
   const q=k=>(1-v)*((1-u)*quad[0][k]+u*quad[1][k])+v*((1-u)*quad[3][k]+u*quad[2][k]);
   pos.push(...surface(q(0)*side,q(1),lift));
  }
  for(let j=0;j<steps;j++)for(let i=0;i<steps;i++){
   const a=start+j*(steps+1)+i,b=a+steps+1;
   if(side>0)idx.push(a,b,a+1,a+1,b,b+1);else idx.push(a,a+1,b,a+1,b+1,b)
  }
 }
 for(const side of [-1,1]){
  for(const quad of panes)patch(quad,side,glass?.035:F.mask?-.17:-.045,glass?.038:.024);
  if(!glass)patch([[.12,-17.13],[.60,-16.90],[.60,-16.86],[.12,-17.09]],side,0,.055,9);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return g
}
function buildAircraft(parent,scale=1,paint=0xe8ecee,variant='A320',carrier=null){
 // Visual profiles inspired by civil types, not exact engineering replicas; all share
 // the game flight model and runway datum. The gear is independent of the body loft.
 const fleet={
  'ATR42-300':{body:.68,h:.68,eng:.60,tip:'plain',sweep:0,tail:1,windows:13,trim:0x255781,label:'ATR 42-300',axles:1,prop:true,blades:4},
  'ATR72-200':{body:.68,h:.68,eng:.60,tip:'plain',sweep:0,tail:1,windows:18,trim:0x255781,label:'ATR 72-200',axles:1,prop:true,blades:4},
  'ATR42-500':{body:.68,h:.68,eng:.60,tip:'plain',sweep:0,tail:1,windows:13,trim:0x255781,label:'ATR 42-500',axles:1,prop:true},
  'ATR42-600':{body:.68,h:.68,eng:.60,tip:'plain',sweep:0,tail:1,windows:13,trim:0x255781,label:'ATR 42-600',axles:1,prop:true},
  'ATR72-500':{body:.68,h:.68,eng:.60,tip:'plain',sweep:0,tail:1,windows:18,trim:0x255781,label:'ATR 72-500',axles:1,prop:true},
  'ATR72-600':{body:.68,h:.68,eng:.60,tip:'plain',sweep:0,tail:1,windows:18,trim:0x255781,label:'ATR 72-600',axles:1,prop:true},
  A220:{l:.94,w:.96,body:.86,h:.91,eng:.85,tip:'curved',sweep:-.45,tail:.91,windows:25,trim:0x146a86,label:'A220',axles:1},
  A320:{l:1,w:1,body:1,h:1,eng:1,tip:'shark',sweep:0,tail:1,windows:26,trim:0x174e81,label:'A320',axles:1},
  A321:{l:1.16,w:1,body:1,h:1,eng:1,tip:'shark',sweep:0,tail:1,windows:33,trim:0x287899,label:'A321',axles:1},
  'B737-800':{l:1.04,w:.95,body:.92,h:.92,eng:.90,tip:'bent',sweep:.25,tail:.94,windows:28,trim:0x243c91,label:'737-800',axles:1,flat:true},
  'B737-MAX':{l:1.05,w:.99,body:.94,h:.94,eng:1.0,tip:'split',sweep:.3,tail:.95,windows:29,trim:0x165b75,label:'737 MAX',axles:1,flat:true},
  A330:{l:1.54,w:1.62,body:1.45,h:1.40,eng:1.29,tip:'shark',sweep:.65,tail:1.16,windows:43,trim:0x315888,label:'A330',axles:2},
  B787:{l:1.52,w:1.67,body:1.43,h:1.42,eng:1.39,tip:'raked',sweep:1.1,tail:1.13,windows:42,trim:0x266891,label:'787',axles:2,mask:true,flex:true,chevrons:true},
  A350:{l:1.72,w:1.77,body:1.51,h:1.50,eng:1.46,tip:'curved',sweep:1.2,tail:1.15,windows:46,trim:0x394f91,label:'A350',axles:2,mask:true,flex:true},
  B777:{l:1.92,w:1.80,body:1.55,h:1.44,eng:1.65,tip:'raked',sweep:.85,tail:1.30,windows:49,trim:0x1a557a,label:'777',axles:3},
  B747:{l:1.86,w:1.83,body:1.61,h:1.42,eng:1.12,tip:'bent',sweep:.65,tail:1.27,windows:48,trim:0x1d6689,label:'747',axles:2,four:true,deck:'hump',bodyGear:true},
  A380:{l:1.92,w:2.15,body:1.76,h:1.90,eng:1.28,tip:'curved',sweep:.55,tail:1.11,windows:49,trim:0x415693,label:'A380',axles:2,four:true,deck:'full',bodyGear:true}
 };
 if(!Object.prototype.hasOwnProperty.call(fleet,variant))variant='A320';
 const F=visualAircraftProfile(variant,fleet[variant]),boeing=variant.startsWith('B'),rise=F.prop?-.92:Math.max(0,3.04*(F.h-1)),hump=F.deck==='hump'?1.08:0;

 // Original, non-type-specific twin-engine passenger jet. All dimensions are game-space metres;
 // nose remains -Z, gear datum remains y=-3.30 and the group remains independently poseable.
 const g=new T.Group();g.scale.setScalar(scale);parent.add(g);
 const airframe=new T.Group();airframe.position.y=rise;airframe.scale.set(F.w,F.h,F.l);g.add(airframe);
 const key=String(paint)+':'+variant+(carrier&&carrier.id!=='sky'?':'+carrier.id:'');
 const trimColor=carrier?.trim||F.trim,accent=carrier?.accent||'#5aaec0',carrierName=carrier&&carrier.id!=='sky'?SkyAirlines.nameFor(carrier.id,variant).toUpperCase():'SKYWAYS';
 const brand=carrier?brandImages.get(SkyAirlines.brandKey(carrier.id,variant)):null,indo=window.SkyIndoLivery?.get(carrier?.id==='ga-atr'?'ga':carrier?.id)||null;
 if(!aircraftMaterials.has(key)){
  const shell=material(indo?.shell||paint,.32,.08),trim=material(indo?.tip||trimColor,.36,.09),dark=material(0x141f27,.49,.18),rubber=material(0x171b1e,.94,.03),metal=material(0x8f9aa0,.28,.72),wingPaint=material(0xbdcad2,.41,.18),panel=material(0x9ba5ad,.48,.19);
  // Draw decals directly onto the curved barrel UVs (one texture instead of dozens of window meshes).
  const bw=paint===0xe8ecee?Math.min(SkyProUltra.preset(graphicsMode).liverySize,Math.floor(renderer.capabilities.maxTextureSize/2)):1024,bh=paint===0xe8ecee?bw*2:1024;
  const livery=tex(bw,bh,(c,w,h)=>{c.scale(w/1024,h/2048);w=1024;h=2048;
   const zY=z=>(19-z)*h/38, aX=a=>a*w/(Math.PI*2);
   const col=indo?.shell||'#'+new T.Color(paint).getHexString();
   c.fillStyle=col;c.fillRect(0,0,w,h);
   const belly=c.createLinearGradient(w*.28,0,w*.72,0);belly.addColorStop(0,'#bec9d0');belly.addColorStop(.5,'#e2e8eb');belly.addColorStop(1,'#bec9d0');
   c.fillStyle=belly;c.fillRect(w*.30,0,w*.40,h);
   if(indo)SkyIndoLivery.body(c,w,h,carrier.id==='ga-atr'?'ga':carrier.id);
   // Paint-space ambient occlusion under the wing box and tail joint.
   // Bake once per livery. Keep titles and windows above this shading.
   if(paint===0xe8ecee){
    for(const sx of [.295,.705]){
     c.save();c.translate(w*sx,zY(1.0));c.scale(1,3.8);
     const oc=c.createRadialGradient(0,0,1,0,0,106);
     oc.addColorStop(0,'rgba(24,41,53,.34)');oc.addColorStop(.46,'rgba(35,52,68,.15)');oc.addColorStop(1,'rgba(24,41,53,0)');
     c.fillStyle=oc;c.fillRect(-106,-106,212,212);c.restore();
    }
    const shade=c.createLinearGradient(0,0,w,0);
    for(const [x,a] of [[0,0],[.18,.01],[.32,.11],[.5,.30],[.68,.11],[.82,.01],[1,0]])shade.addColorStop(x,'rgba(34,54,74,'+a+')');
    c.fillStyle=shade;c.fillRect(0,0,w,h);
   }
   // Discrete longitudinal fuselage lap joints and circumferential skin panels.
   c.strokeStyle='rgba(86,108,122,.20)';c.lineWidth=1;
   for(let z=-11.5;z<13;z+=1.85){c.beginPath();c.moveTo(0,zY(z));c.lineTo(w,zY(z));c.stroke()}
   for(const u of [.055,.36,.64,.945]){c.beginPath();c.moveTo(w*u,zY(-12));c.lineTo(w*u,zY(12.5));c.stroke()}
   for(const u of [.39,.61])for(let z=-10;z<12;z+=.43){c.fillStyle='rgba(73,95,108,.22)';c.fillRect(w*u,zY(z),2,2)}
   // Lower belly trim and a simple, original swept Skyways tail paint.
   for(const u of [.265,.735]){c.strokeStyle='#a1b7c5';c.lineWidth=2;c.beginPath();c.moveTo(w*u,zY(-15));c.lineTo(w*u,zY(14));c.stroke()}

   for(const u of indo?[]:[.28,.72]){
    c.fillStyle='#'+new T.Color(trimColor).getHexString();c.fillRect(w*u-4,zY(15.3),8,zY(-16.6)-zY(15.3));
    c.fillStyle=accent;c.fillRect(w*u+(u<.5?5:-7),zY(14.5),2,zY(-16)-zY(14.5));
   }
   const rounded=(x,y,ww,hh,r)=>{
    c.beginPath();c.moveTo(x+r,y);c.arcTo(x+ww,y,x+ww,y+hh,r);c.arcTo(x+ww,y+hh,x,y+hh,r);c.arcTo(x,y+hh,x,y,r);c.arcTo(x,y,x+ww,y,r);c.closePath();
   };
   for(const side of [-1,1]){
    const u=side===1?.207:.793,wx=w*u;
    const winH=24*26/F.windows;
    // Indonesian fuselage titles follow the actual window belt / forward cabin.
    // Draw before windows, doors and panel details, so glazing remains readable.
    if(indo&&brand?.logo){
     const u=side>0?indo.u:1-indo.u;
     c.save();c.translate(w*u,zY(indo.z));c.rotate(side>0?Math.PI/2:-Math.PI/2);c.scale(1,-1);
     if(carrier.id==='iw'){
      c.fillStyle='#d8202b';c.textAlign='center';c.textBaseline='middle';c.font='italic 900 168px Arial';c.fillText('WINGS',0,0,indo.w);
     }else drawBrand(c,brand.bodyLogo||brand.logo,indo.w,indo.h);
     c.restore();
     if(carrier.id==='ga-atr'){c.save();c.translate(w*(side>0?.285:.715),zY(-7.8));c.rotate(side>0?Math.PI/2:-Math.PI/2);c.scale(1,-1);c.textAlign='center';c.fillStyle='#0989a6';c.font='italic bold 78px Arial';c.fillText('EXPLORE',0,0,510);c.restore()}

     if(carrier.country==='Indonesia'){c.save();c.translate(w*(side>0?.12:.88),zY(-14.2));c.rotate(side>0?Math.PI/2:-Math.PI/2);c.scale(1,-1);c.fillStyle='#fff';c.fillRect(-14,-7,28,14);c.fillStyle='#d51b2a';c.fillRect(-14,-7,28,7);c.restore()}
    }

    for(let j=0;j<F.windows;j++){
     let z=-12+j*24.15/F.windows;
     if(Math.abs(z+11)<.5||Math.abs(z-1)<.59||Math.abs(z-10.8)<.6)continue;
     const y=zY(z)-winH*.5;rounded(wx-17,y,34,winH,Math.min(9,winH*.38));c.fillStyle='#a0aeba';c.fill();
     rounded(wx-13,y+2,26,Math.max(6,winH-4),Math.min(7,winH*.32));const glass=c.createLinearGradient(wx-13,y,wx+13,y);glass.addColorStop(0,'#132937');glass.addColorStop(.45,'#35556b');glass.addColorStop(1,'#14283a');c.fillStyle=glass;c.fill();
     c.fillStyle='rgba(199,227,240,.44)';c.fillRect(wx-9,y+7,16,2);
     if((j+F.windows)%9===2){c.fillStyle='#84949f';c.fillRect(wx-9,y+4,18,Math.max(1,winH*.31))}
     c.fillStyle='#f9ffff80';c.fillRect(wx-9,y+winH-2,18,1.3);
    }
    // A380 double-deck row extends almost the entire cabin; the 747 has the
    // shorter forward upper cabin carried on a sculpted hump.
    if(F.deck){const U=w*(side===1?(F.deck==='hump'?.128:.112):(F.deck==='hump'?.872:.888)),end=F.deck==='hump'?-3.6:12.1;
     for(let z=-12.6;z<end;z+=24.15/F.windows){const y=zY(z)-winH*.42;
      rounded(U-12,y,24,winH*.84,Math.min(5,winH*.28));c.fillStyle='#8ea3ad';c.fill();
      rounded(U-9,y+2,18,Math.max(5,winH*.84-4),Math.min(4,winH*.25));c.fillStyle='#182f40';c.fill();
     }
    }
    for(const z of (F.prop?[-13.2,12.3]:F.windows>35?[-13.2,-6.5,1.5,12.3]:[-13.2,-.05,12.3])){
     let y=zY(z),sgn=side>0?1:-1,low=wx-68,dh=136;rounded(low,y-27,dh,54,9);c.strokeStyle='#83939c';c.lineWidth=1.7;c.stroke();
     rounded(wx-14*sgn-13,y-11,26,22,6);c.fillStyle='#263d50';c.fill();c.fillStyle='#e6eaeb';c.fillRect(wx-14*sgn-7,y-8,14,2);
     const handle=wx+sgn*36;c.strokeStyle='#526d7b';c.lineWidth=1.2;c.strokeRect(handle-5,y-9,10,14);c.fillStyle='#b4c4ce';c.fillRect(handle-4,y-6,8,2);
     c.fillStyle='#aa4240';c.fillRect(wx-61,y-24,7,2);c.fillRect(wx+54,y-24,7,2);
    }
    // Cockpit glazing follows curved nose instead of protruding rectangular blocks.
    const poly=(pts,fill)=>{c.beginPath();pts.forEach(([u,z],i)=>{const x=w*(side>0?u:1-u),y=zY(z);if(!i)c.moveTo(x,y);else c.lineTo(x,y)});c.closePath();c.fillStyle=fill;c.fill();c.strokeStyle='#829ba7';c.lineWidth=3;c.stroke()};
    if(paint!==0xe8ecee){if(F.mask)poly([[.019,-16.78],[.125,-16.32],[.231,-15.20],[.238,-13.48],[.181,-13.56],[.087,-14.43],[.024,-14.80]],"#1a2934");
    const cockpit=c.createLinearGradient(0,zY(-16.6),0,zY(-13.9));cockpit.addColorStop(0,'#456c83');cockpit.addColorStop(.35,'#112c40');cockpit.addColorStop(1,'#172b37');
    poly([[.035,-16.55],[.104,-16.05],[.14,-14.85],[.063,-15.0]],cockpit);
    poly([[.112,-16.02],[.183,-15.24],[.19,-13.9],[.147,-14.81]],cockpit);
    poly([[.19,-15.18],[.223,-14.59],[.22,-13.68],[.199,-13.88]],cockpit);}
    if(!indo){c.save();c.translate(w*(side>0?(F.deck?.065:.116):(F.deck?.935:.884)),zY(-8.6));c.rotate(side>0?Math.PI/2:-Math.PI/2);c.scale(1,-1);c.textAlign='center';c.textBaseline='middle';c.fillStyle='#'+color(trimColor).getHexString();c.font='bold '+(carrierName.length>16?34:43)+'px Arial';if(brand?.logo){drawBrand(c,brand.logo,620,F.deck?73:142)}else{c.fillText(carrierName,0,0,520);c.fillStyle='#4c849b';c.font='18px Arial';c.fillText(F.label+' · SIM',0,43*side)}c.restore();}
    c.save();c.translate(w*(side>0?.34:.66),zY(12));c.rotate(side>0?Math.PI/2:-Math.PI/2);c.scale(1,-1);c.font='bold 25px Arial';c.fillStyle='#2e4f63';c.textAlign='center';c.fillText('SIM-'+(carrier?.code||'SKY'),0,0);c.restore();
   }
   // Subtle radome seam, tailcone seam, cargo panels; no invented external image.
   c.strokeStyle='rgba(89,111,125,.26)';c.lineWidth=2;for(const z of [16.4]){c.beginPath();c.moveTo(0,zY(z));c.lineTo(w,zY(z));c.stroke()}
   c.strokeStyle='rgba(76,91,101,.46)';c.lineWidth=2.2;c.beginPath();for(let i=0;i<=80;i++){const u=i/80,z=-17.57+.34*(1-Math.cos(u*Math.PI*2));if(i)c.lineTo(w*u,zY(z));else c.moveTo(0,zY(z))}c.stroke();
   for(const side of [-1,1]){const u=side>0?.24:.76;rounded(w*u-13,zY(-17.1)-8,26,16,4);c.strokeStyle='rgba(91,105,113,.34)';c.lineWidth=1.4;c.stroke();c.fillStyle='#657781';c.fillRect(w*u-2,zY(-17.1)-2,4,4)}

   for(const z of [-8,9.6]){rounded(w*.295,zY(z)-29,94,58,6);c.stroke();c.fillStyle='#606f78';c.fillRect(w*.295+75,zY(z)-4,7,2)}
   for(const z of [-17.8,16.9])for(const u of [.43,.57]){c.fillStyle='#88969b';c.fillRect(w*u,zY(z),3,8)}
   for(let i=0;i<160;i++){const u=.38+((i*71)%101)/101*.24,z=-10+((i*97)%257)/257*23;c.fillStyle=i%3?'rgba(75,86,91,.045)':'rgba(214,218,218,.08)';c.fillRect(w*u,zY(z),1+(i%3),3+(i%9))}
   for(const z of [-9,3.6,9.1]){c.strokeStyle='rgba(68,82,91,.15)';c.strokeRect(w*.48,zY(z),36,15)}
  });
  livery.anisotropy=Math.min(graphicsMode==="pro"?16:8,renderer.capabilities.getMaxAnisotropy());const skin=paint===0xe8ecee?new T.MeshPhysicalMaterial({map:livery,roughness:.32,metalness:.07,clearcoat:.44,clearcoatRoughness:.29,envMap:reflectionSky,envMapIntensity:.52}):new T.MeshStandardMaterial({map:livery,roughness:.44,metalness:.08,envMapIntensity:.38});
  const wingSize=paint===0xe8ecee&&graphicsMode==="pro"?1024:512;const wingMap=tex(wingSize,wingSize,(c,w,h)=>{
   c.scale(w/512,h/512);w=h=512;
   const grad=c.createLinearGradient(0,0,w,0);grad.addColorStop(0,'#e8eef1');grad.addColorStop(.13,'#b6c3cb');grad.addColorStop(.20,'#d4dce1');grad.addColorStop(.74,'#c2cbd1');grad.addColorStop(.78,'#a0adb6');grad.addColorStop(.81,'#dce2e5');grad.addColorStop(1,'#a7b4bb');c.fillStyle=grad;c.fillRect(0,0,w,h);
   c.strokeStyle='#84939a';c.lineWidth=1.1;for(const x of [.14,.23,.51,.78,.94]){c.beginPath();c.moveTo(x*w,0);c.lineTo(x*w,h);c.stroke()}
   for(let j=1;j<9;j++){const y=j*h/9;c.strokeStyle='#8b9ba766';c.beginPath();c.moveTo(w*.17,y);c.lineTo(w*.80,y);c.stroke()}
   // Slat breaks, spoiler hinges, wing walk and flush inspection caps.
   c.save();
   for(let j=0;j<7;j++){
    const y=18+j*65;
    c.fillStyle=j%2?'#65788420':'#d7e5ed33';c.fillRect(279,y,102,62);
    c.strokeStyle='#475b69aa';c.lineWidth=1.7;c.strokeRect(279,y,102,62);
    c.fillStyle='#3249588a';c.fillRect(374,y+7,4,50);c.fillRect(32,y,43,1.6);
    c.beginPath();c.arc(212,y+25,6,0,2*Math.PI);c.stroke();
   }
   c.strokeStyle='#3c5163bd';c.lineWidth=2.2;c.setLineDash([11,5]);c.strokeRect(123,44,132,415);
   c.restore();
   c.strokeStyle='#60757e';c.lineWidth=2;for(const y of [h*.31,h*.62])c.strokeRect(w*.36,y,w*.15,h*.08);
   c.fillStyle='#9eaeb8';for(let i=0;i<48;i++){c.fillRect(w*.2,h*i/48,1.2,1.2);c.fillRect(w*.77,h*i/48,1.2,1.2);c.fillRect(w*.51,h*i/48,1.1,1.1)}
   for(let i=0;i<260;i++){const x=w*(.22+((i*47)%173)/173*.48),y=h*((i*83)%227)/227;c.fillStyle=i%3?'rgba(88,105,118,.032)':'rgba(255,255,255,.10)';c.fillRect(x,y,2,4+i%6)}
   c.strokeStyle='rgba(48,65,74,.3)';c.lineWidth=1;for(const y of [.18,.38,.61,.8]){c.strokeRect(w*.54,h*y,w*.19,h*.105)}
  });
  wingPaint.map=wingMap;wingPaint.color.setHex(0xffffff);wingPaint.roughness=.40;wingPaint.metalness=.16;wingPaint.envMap=reflectionSky;wingPaint.envMapIntensity=.48;
  const finMap=tex(512,512,(c,w,h)=>{
   const id=carrier?.id,key=carrier?SkyAirlines.brandKey(id,variant):'sky',parent=id==='iw'?'jt':id==='jc'?'jl':null,tail=brand?.tail||(parent?brandImages.get(parent)?.tail:null);
   c.fillStyle='#'+color(trimColor).getHexString();c.fillRect(0,0,w,h);
   if(tail){c.drawImage(tail,0,0,w,h);return}
   if(indo&&SkyIndoLivery.fin(c,w,h,id==='ga-atr'?'ga':id))return;
   const mark=brand?.logo;
   // Keep official reference artwork unwarped; use characteristic colors
   // and a cropped emblem from the available wordmark where possible.
   const profiles={
    mh:['#f6f8fb',.72,0,1,1],nh:['#2058a3',0,0,1,1],qf:['#c81c2d',0,0,.27,1],ql:['#c81c2d',0,0,.27,1],
    ek:['#f8fafb',0,0,1,1],ey:['#d6b98b',0,0,1,1],qr:['#f0f1f2',.68,0,1,1],
    af:['#f8fafb',0,0,1,1],ba:['#24416d',.56,0,1,.65],dl:['#19355f',0,0,.22,1],
    nz:['#252729',.79,0,1,1],pg:['#e5f0f7',0,0,.54,1],fy:['#fff7ec',0,0,.29,1],'6e':['#20328f',0,0,1,1]
   };
   const profile=profiles[key];
   if(profile&&mark){
    const [bg,x0,y0,x1,y1]=profile;c.fillStyle=bg;c.fillRect(0,0,w,h);
    if(key==='ek'){
     c.fillStyle='#d51f2f';c.fillRect(0,0,w*.21,h);
     for(const [i,col] of [[0,'#14954a'],[1,'#f6f6f6'],[2,'#182329']]){c.fillStyle=col;c.beginPath();c.moveTo(w*.24,h*(i*.30));c.lineTo(w,h*(i*.30+.16));c.lineTo(w,h*(i*.30+.44));c.lineTo(w*.24,h*(i*.30+.29));c.closePath();c.fill()}
     return
    }
    if(key==='af'){for(const [i,col] of [[0,'#183862'],[1,'#346da8'],[2,'#d82035']]){c.fillStyle=col;c.beginPath();c.moveTo(w*(.12+i*.23),h);c.lineTo(w*(.27+i*.23),0);c.lineTo(w*(.43+i*.23),0);c.lineTo(w*(.28+i*.23),h);c.closePath();c.fill()}return}
    if(key==='ey'){for(let i=0;i<12;i++){const x=(i%3)*w/3,y=Math.floor(i/3)*h/4;c.fillStyle=['#c29d65','#bda27c','#ead7b3','#8a6e49'][i%4];c.beginPath();c.moveTo(x,y);c.lineTo(x+w/3,y+h/4);c.lineTo(x,y+h/4);c.fill()}return}
    const sw=mark.naturalWidth*(x1-x0),sh=mark.naturalHeight*(y1-y0),f=Math.min(w*.79/sw,h*.67/sh);
    c.save();if(['nz','nh','6e'].includes(key))c.filter='brightness(0) invert(1)';c.drawImage(mark,mark.naturalWidth*x0,mark.naturalHeight*y0,sw,sh,(w-sw*f)/2,(h-sh*f)/2,sw*f,sh*f);c.restore();return
   }
   if(mark){c.fillStyle='#f4f7fa';c.fillRect(0,0,w,h);c.save();c.translate(w/2,h/2);drawBrand(c,mark,w*.84,h*.64);c.restore();return}
   for(const [a,b,col] of [[.12,.49,accent],[.26,.55,'#e6f1ed']]){c.fillStyle=col;c.beginPath();c.moveTo(0,h*a);c.bezierCurveTo(w*.26,h*(a+.06),w*.59,h*(b+.13),w,h*(b+.15));c.lineTo(w,h*(b+.06));c.bezierCurveTo(w*.55,h*(b+.02),w*.21,h*(a-.08),0,h*(a-.06));c.fill()}
  });
  const finPaint=new T.MeshStandardMaterial({map:finMap,roughness:.39,metalness:.12,envMap:reflectionSky,envMapIntensity:.45});const bladeMat=metal.clone();bladeMat.side=T.DoubleSide;
  const navL=new T.MeshBasicMaterial({color:0xff273e,toneMapped:false}),navR=new T.MeshBasicMaterial({color:0x31ec91,toneMapped:false}),beacon=new T.MeshBasicMaterial({color:0xff5c49,toneMapped:false}),whiteLight=new T.MeshBasicMaterial({color:0xf5f4dc,toneMapped:false});
  const enginePaint=indo?material(indo.engine,.34,.12):shell,parts=[shell,trim,dark,rubber,metal,wingPaint,panel,skin,navL,navR,beacon,whiteLight,finPaint,bladeMat,enginePaint];
  if(paint===0xe8ecee){
   const lampLens=new T.MeshBasicMaterial({color:0xfff8e5,toneMapped:false,fog:false});
   const lampGlow=tex(64,64,(c,w,h)=>{const r=w/2,g=c.createRadialGradient(r,r,0,r,r,r);g.addColorStop(0,'rgba(255,255,252,1)');g.addColorStop(.11,'rgba(255,252,239,.98)');g.addColorStop(.25,'rgba(255,243,207,.73)');g.addColorStop(.51,'rgba(255,228,168,.20)');g.addColorStop(1,'rgba(255,212,130,0)');c.fillStyle=g;c.fillRect(0,0,w,h)});
   const lampFlare=new T.SpriteMaterial({map:lampGlow,transparent:true,opacity:.86,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,fog:false});
   const lampBeam=new T.MeshBasicMaterial({color:0xfff0c8,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,toneMapped:false,fog:false});
   const glass=new T.MeshPhysicalMaterial({color:0x080b0c,roughness:.105,metalness:.035,clearcoat:.78,clearcoatRoughness:.045,envMap:reflectionSky,envMapIntensity:.48});glass.userData.skyBoostReflection=.40;
   const frame=new T.MeshStandardMaterial({color:F.mask?0x18252e:0x35444b,roughness:.54,metalness:.15});
   const intakeLip=new T.MeshStandardMaterial({color:0xaeb9c0,roughness:.27,metalness:.73,envMap:reflectionSky,envMapIntensity:.82});
   intakeLip.userData.skyBoostReflection=.76;
   parts.push(lampLens,lampFlare,lampBeam,glass,frame,intakeLip)
  }
  if(typeof SkyRealismBoost!=='undefined')SkyRealismBoost.aircraft(T,{shell,trim,skin,wingPaint,finPaint,metal,bladeMat,enginePaint},reflectionSky,paint===0xe8ecee);
  aircraftMaterials.set(key,parts);
 }
 const [body,trim,dark,rubber,metal,wingPaint,panel,skin,navL,navR,beacon,whiteLight,finPaint,bladeMat,enginePaint,lampLens,lampFlare,lampBeam,glass,frame,intakeLip]=aircraftMaterials.get(key);
 const fans=[],propellers=[],exhausts=[],movableFlaps=[],movableAilerons=[],movableSpoilers=[],wheelSpin=[],wingRig=[],lightNodes={nav:[],strobe:[],landing:[],taxi:[],forward:[]};
 const isPlayer=paint===0xe8ecee;
 // Indexed, smoothly shaded cross-sections. Cockpit, constant-diameter cabin and upswept tail.
 function barrel(sections,n=40,deckRise=hump){
  const pos=[],uv=[],idx=[];for(let j=0;j<sections.length;j++){
   const [z,rx,ry,cy=0]=sections[j];for(let i=0;i<=n;i++){const a=i/n*Math.PI*2;const cs=Math.cos(a),sn=Math.sin(a),bump=deckRise*Math.max(0,Math.min(1,(z+18)/3.0,(-2.8-z)/3.5))*Math.pow(Math.max(0,cs),1.5);
    pos.push(sn*rx*F.body/F.w,cy+cs*ry+bump,z);uv.push(i/n,(z+19)/38)}
   if(j){for(let i=0;i<n;i++){const a=(j-1)*(n+1)+i,b=j*(n+1)+i;idx.push(a,b,a+1,a+1,b,b+1)}}
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();
  // Match coincident normals at the longitudinal texture seam.
  const normals=geo.attributes.normal;for(let j=0;j<sections.length;j++){const i=j*(n+1),k=i+n,v=new T.Vector3(normals.getX(i)+normals.getX(k),normals.getY(i)+normals.getY(k),normals.getZ(i)+normals.getZ(k)).normalize();normals.setXYZ(i,v.x,v.y,v.z);normals.setXYZ(k,v.x,v.y,v.z)}
  return geo;
 }
 const profile=[...aircraftNoseProfile(variant,F),[-10,2.05,2.09,0],[0,2.05,2.09,0],[9.6,2.05,2.09,0],[11.7,1.98,2.0,.07],[13.3,1.74,1.78,.23],[15.2,1.33,1.44,.48],[16.6,.9,1.02,.72],[17.8,.48,.55,.85],[18.6,.23,.28,.85],[19,.02,.02,.80]];
 // Additional stations make hump taper and the extra deck's shape visible.
 if(F.deck==='hump'){profile.push([-12,2.05,2.09,0],[-8,2.05,2.09,0],[-5.5,2.05,2.09,0],[-2.8,2.05,2.09,0]);profile.sort((a,b)=>a[0]-b[0]);}
 // Rounded radome cap: a paraboloid tip replaces the straight cone that ended
 // in a visible point. Stations aft of the third profile row are unchanged.
 {const A=profile[0],C=profile[2],span=C[0]-A[0];
  profile.splice(1,1,...[.02,.07,.16,.30,.50,.75].map(t=>{const r=Math.sqrt(t);return [A[0]+span*t,C[1]*r,C[2]*r,A[3]+(C[3]-A[3])*t]}));}
 // Smooth monotone Hermite interpolation between profile stations; no faceted
 // cockpit transitions or radius overshoot. Preserve the texture coordinates.
 function smoothSections(rows){
  const result=[];for(let i=0;i<rows.length-1;i++){const a=rows[i],b=rows[i+1],length=b[0]-a[0],n=Math.max(2,Math.ceil(length/(isPlayer&&graphicsMode==="pro"?.36:.72)));
   for(let k=0;k<n;k++){const t=k/n,v=[mix(a[0],b[0],t)];for(let q=1;q<4;q++){
    const A=a[q]||0,B=b[q]||0,d=(B-A)/length;
    const before=i?(A-(rows[i-1][q]||0))/(a[0]-rows[i-1][0]):d,after=i+2<rows.length?((rows[i+2][q]||0)-B)/(rows[i+2][0]-b[0]):d;
    const slope=(x,y)=>x*y<=0?0:2*x*y/(x+y),m0=slope(before,d)*length,m1=slope(d,after)*length;
    v.push((2*t*t*t-3*t*t+1)*A+(t*t*t-2*t*t+t)*m0+(-2*t*t*t+3*t*t)*B+(t*t*t-t*t)*m1)
   }result.push(v)}
  }result.push(rows[rows.length-1]);return result
 }
 const hullSections=smoothSections(profile);
 const fuselage=mesh(airframe,barrel(hullSections,isPlayer?SkyProUltra.preset(graphicsMode).airframeSides:40),skin);fuselage.name='fuselage';
 if(!F.prop){const fillet=mesh(airframe,barrel(smoothSections(aircraftBellyProfile()),isPlayer?48:24,0),body);fillet.name='swept wing-body belly fillet'}
 if(isPlayer){
  mesh(airframe,windshieldGeometry(T,hullSections,F,boeing,hump,false),frame).name='windshield frames and wipers';
  mesh(airframe,windshieldGeometry(T,hullSections,F,boeing,hump,true),glass).name='six curved cockpit panes';
  // Small pitot tubes below the cockpit; no changes to flight model/sensors.
  for(const side of [-1,1]){const z=-15.96,radial=1.85*F.body/F.w;
   const mount=mesh(airframe,new T.SphereGeometry(.073,10,8),metal,side*radial,-.04,z);mount.scale.set(.8,1,1.6);
   const probe=cyl(airframe,side*(radial+.045),-.04,z-.15,.026,.030,.33,metal,10);probe.rotation.x=Math.PI/2;
  }
 }
 // Loft a rounded leading edge and tapered trailing edge; all sections share the same winding.
 function foil(sections,side,vertical=false,mat=wingPaint){
  const pts=[],uv=[],idx=[],n=isPlayer&&graphicsMode==="pro"?32:18;
  for(let i=0;i<sections.length;i++){
   const [span,y,lead,chord,th]=sections[i];
   for(let j=0;j<=n;j++){
    const theta=j/n*Math.PI*2,q=(1-Math.cos(theta))/2,shape=Math.sin(theta)*(.62+.38*(1-q));
    const h=th*shape*.5,zz=lead+chord*q,xx=vertical?h:span*side,yy=vertical?span:y+h;
    pts.push(xx,yy,zz);uv.push(vertical&&mat===finPaint&&(indo?.mirrorText||(!indo&&!brand?.tail))&&j>n/2?1-q:q,vertical&&mat===finPaint&&(brand?.logo||indo)?(span-sections[0][0])/(sections[sections.length-1][0]-sections[0][0]):i/(sections.length-1));
   }
   if(i)for(let j=0;j<n;j++){const a=(i-1)*(n+1)+j,b=i*(n+1)+j;const flip=!vertical&&side===1;if(flip)idx.push(a,a+1,b,a+1,b+1,b);else idx.push(a,b,a+1,a+1,b,b+1)}
  }
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(pts,3));geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geom.setIndex(idx);geom.computeVertexNormals();return mesh(airframe,geom,mat);
 }
 for(const side of [-1,1]){
  // Wing root fairing to slender swept tips and vertical sharklets.
  const sw=F.sweep,flex=F.flex?.68:0,raked=F.tip==='raked',wingStart=airframe.children.length;
  const swept=sections=>sections.map(q=>{const t=q[0]/18.6;return [q[0],q[1]+flex*t*t,q[2]+sw*t*t,q[3],q[4]]});
  const wing=F.prop?[[1.45,2.06,-4.6,6.6,.8],[3.8,2.06,-4.5,6.4,.74],[7.7,2.10,-4.35,5.8,.60],[11.4,2.18,-4.1,4.65,.43],[12.6,2.22,-3.98,4.25,.38],[16.8,2.40,-3.6,3.03,.23],[18.6,2.47,-3.37,2.08,.12]]:swept([[1.45,-.62,-5.2,10.25,1.18],[3.8,-.59,-4.8,9.4,1.04],[7.7,-.35,-2.3,7.0,.68],[11.4,-.01,-.04,5.15,.48],[12.6,.12,.45,4.6,.43],[16.8,.58,2.8,raked?2.15:2.65,.24],[18.18,.81,raked?4.7:3.8,raked?.80:1.65,.14]]);
  const rear=[.11,.19,.22,.21,.17,.14,.10];
  foil(wing.map((q,i)=>[q[0],q[1],q[2],q[3]*(1-rear[i]),q[4]]),side);
  // Separate trailing surfaces with a tiny physical hinge gap. Flaps deploy
  // in response to the existing control, without modifying game physics.
  function trailing(from,to,moving,angle){
   const stations=wing.slice(from,to+1).map((q,j)=>{const frac=rear[from+j];return [q[0],q[1]-.006,q[2]+q[3]*(1-frac)+.022,q[3]*frac-.022,Math.max(.045,q[4]*.22)]});
   const part=foil(stations,side,false,panel),z0=stations[0][2],y0=stations[0][1];
   part.geometry.translate(0,-y0,-z0);part.position.set(0,y0,z0);if(moving)moving.push({part,side,angle});
   return part
  }
  trailing(0,1,null,0);trailing(1,3,movableFlaps,1);trailing(3,4,null,0);trailing(4,6,movableAilerons,1);
  // Separate spoiler plates along the upper panel, flush when retracted.
  if(isPlayer&&!F.prop)for(const [a,b] of [[1,2],[2,3],[3,4]]){
   const A=wing[a],B=wing[b],sx=(A[0]+B[0])*.5*side,z=(A[2]+A[3]*.59+B[2]+B[3]*.59)*.5,y=(A[1]+B[1])*.5+(A[4]+B[4])*.15+.045;
   const w=Math.abs(B[0]-A[0])*.83,chord=Math.max(.37,(A[3]+B[3])*.085),pivot=new T.Group();pivot.position.set(sx,y,z);airframe.add(pivot);
   const plate=box(pivot,0,0,chord*.5,w,.045,chord,panel);plate.name='spoiler plate';movableSpoilers.push(pivot)
  }
  if(F.prop){}
  else if(raked)foil(swept([[17.4,.76,4.05,1.34,.12],[18.18,.85,4.7,.80,.10],[18.75,.95,5.45,.23,.05]]),side,false,trim);
  else if(F.tip==='curved')foil(swept([[18.0,.80,3.82,1.53,.13],[18.28,1.04,4.01,1.27,.12],[18.53,1.65,4.28,.86,.08],[18.67,2.38,4.60,.43,.06]]),side,false,trim);
  else {
   const bent=F.tip==='bent'||F.tip==='split';foil(swept([[18.05,.80,3.85,1.50,.13],[18.35,1.30,4.08,1.26,.12],[18.55,2.05,4.44,.82,.09],[18.6,bent?3.18:2.85,4.73,.39,.06]]),side,false,trim);
   if(F.tip==='split')foil(swept([[18.04,.76,4.09,1.09,.12],[18.38,.14,4.40,.80,.08],[18.58,-.37,4.8,.38,.06]]),side,false,trim);
  }
  const wingParts=airframe.children.slice(wingStart);
  if(!F.prop)foil([[1.08,1.0,11.15,5.85,.62],[3.4,1.05,12.6,4.45,.33],[6.9,1.35,14.45,2.12,.20],[7.6,1.45,15.05,1.35,.11]].map(q=>[q[0]*F.stab,q[1],q[2],q[3],q[4]]),side);
  const engineStart=airframe.children.length;
  // Engine pylons and nacelles: continuous swept pylons, hollow lip, fan disc and rear nozzle.
  if(F.prop){
   // Turboprops use independent metre-scale nacelles and a six-blade propeller.
   const eg=new T.Group();eg.position.set(side*4.05/F.w,1.7,-3.8);eg.scale.set(1/F.w,1/F.h,1/F.l);airframe.add(eg);
   const nac=mesh(eg,new T.SphereGeometry(1,32,20),enginePaint,0,0,.9);nac.scale.set(.63,.66,2.4);
   const intake=mesh(eg,new T.SphereGeometry(1,20,12),dark,0,-.30,-1.30);intake.scale.set(.27,.21,.22);
   const spinner=mesh(eg,new T.SphereGeometry(1,24,16),metal,0,0,-1.65);spinner.scale.set(.24,.24,.48);
   const rotor=new T.Group();rotor.position.z=-1.55;eg.add(rotor);
   const bg=new T.BufferGeometry();bg.setAttribute('position',new T.Float32BufferAttribute([-.075,.19,0,.12,.19,.035,-.17,.86,.06,.13,.86,-.04,-.23,1.54,.09,.025,1.54,-.06,-.25,1.96,.06,-.105,1.98,0],3));bg.setIndex([0,1,2,1,3,2,2,3,4,3,5,4,4,5,6,5,7,6]);bg.computeVertexNormals();
   const bm=bladeMat;bm.color.setHex(0x30383d);const tip=panel;
   const nBlades=F.blades||6;for(let j=0;j<nBlades;j++){const blade=new T.Group();blade.rotation.z=j*Math.PI*2/nBlades;rotor.add(blade);mesh(blade,bg,bm);const stripe=box(blade,-.15,1.77,0,.16,.10,.037,tip);stripe.rotation.z=.14}
   fans.push(rotor);propellers.push(rotor);
   const fair=mesh(airframe,new T.SphereGeometry(1,20,12),body,side*4.05/F.w,2.2,-2.0);fair.scale.set(.88/F.w,.36/F.h,3.0/F.l);
  }else for(const ex of (F.four?[5.7,11.2]:[6.9])){
  const engineZ=-2.95+(ex-6.9)*.48,engineY=-Math.min(1.35,(3.18+rise-1.62*F.eng)/F.h);
  const pylon=foil([[engineY-.03,0,engineZ+.13,3.6,.72],[engineY+.61,0,engineZ+.28,3.4,.63],[engineY+1.25,0,engineZ+.62,3.05,.49]],1,true,body);
  pylon.position.x=side*ex;pylon.name='swept engine pylon';
  const eg=new T.Group();eg.position.set(side*ex,engineY,engineZ);eg.scale.set(F.eng/F.w,(F.eng/F.h)*(F.flat?.89:1),F.eng/F.l);airframe.add(eg);
  function nacelle(profile,m){const points=profile.map(([r,z])=>new T.Vector2(r,z));const q=mesh(eg,new T.LatheGeometry(points,isPlayer&&graphicsMode==="pro"?96:52),m);q.rotation.x=Math.PI/2;return q}
  const intake=turbineIntakeProfile();nacelle(intake.cowl,enginePaint).name='sculpted painted nacelle';
  nacelle([[1.614,-.86],[1.614,-.83],[1.616,-.80]],metal);
  nacelle([[1.517,.60],[1.514,.64],[1.512,.69]],panel);
  // Curved access-panel seams and fasteners on the nacelle.
  if(isPlayer){for(const zz of [-1.61,-.38,.28])nacelle([[1.613- Math.max(0,zz+.6)*.065,zz],[1.614-Math.max(0,zz+.6)*.065,zz+.028]],panel);
   for(const side1 of [-1,1]){const vent=box(eg,side1*1.45,-.25,.21,.055,.31,.84,dark);vent.rotation.z=side1*.16;for(let j=0;j<5;j++)box(eg,side1*1.484,-.12-j*.061,.21,.035,.018,.78,metal)}
  }
  nacelle(intake.lip,intakeLip||metal).name='rolled metallic intake lip';
  nacelle(intake.duct,dark).name='recessed dark intake duct';
  let disc=cyl(eg,0,0,-1.48,1.16,1.16,.13,dark,32);disc.rotation.x=Math.PI/2;
  const rotor=new T.Group();rotor.position.z=-1.59;eg.add(rotor);
  // Curved fan blades, not rectangular spokes. Circumferential sweep and
  // stagger are modelled as an original small indexed mesh.
  const bladeGeo=new T.BufferGeometry();
  bladeGeo.setAttribute('position',new T.Float32BufferAttribute([-.045,.25,.05,.105,.28,.12,-.13,.53,.09,.095,.56,-.06,-.26,.84,.13,-.012,.87,-.09,-.39,1.10,.14,-.15,1.135,-.10],3));
  bladeGeo.setIndex([0,1,2,1,3,2,2,3,4,3,5,4,4,5,6,5,7,6]);bladeGeo.computeVertexNormals();
  if(isPlayer){bladeMat.color.setHex(0x66747c);bladeMat.roughness=.33;bladeMat.userData.skyBoostReflection=.80}
  const bladeCount=F.eng>=1.4?22:24,blades=new T.InstancedMesh(bladeGeo,bladeMat,bladeCount),dummy=new T.Object3D();
  for(let i=0;i<bladeCount;i++){dummy.rotation.set(0,0,i*Math.PI*2/bladeCount);dummy.updateMatrix();blades.setMatrixAt(i,dummy.matrix);blades.setColorAt(i,new T.Color().setScalar(isPlayer?.81+(i%4)*.05:1))}blades.instanceColor.needsUpdate=true;
  rotor.add(blades);fans.push(rotor);if(isPlayer){const outlet=new T.Object3D();outlet.position.set(0,0,2.82);eg.add(outlet);exhausts.push(outlet)}
  const spinner=mesh(rotor,new T.SphereGeometry(.29,24,16),dark,0,0,-.20);spinner.scale.z=1.72;
  if(isPlayer){
   const spiral=[];for(let i=0;i<=36;i++){const t=i/36,a=t*Math.PI*2.15,r=.025+t*.205;spiral.push(new T.Vector3(Math.sin(a)*r,Math.cos(a)*r,-.20-.50*Math.sqrt(1-(r/.29)**2)-.009))}
   mesh(rotor,new T.TubeGeometry(new T.CatmullRomCurve3(spiral),36,.014,5,false),panel).name='fan spinner spiral';
  }else mesh(rotor,new T.SphereGeometry(.075,12,8),metal,0,0,-.66);
  nacelle([[.83,2.15],[.79,2.42],[.65,2.58],[.56,2.65],[.45,2.65]],metal);
  let nozzle=cyl(eg,0,0,2.42,.52,.52,.10,dark,32);nozzle.rotation.x=Math.PI/2;
  const exhaust=mesh(eg,new T.ConeGeometry(.33,.75,28),metal,0,0,2.63);exhaust.rotation.x=Math.PI/2;
  // Scalloped trailing nacelle lip on the 787 silhouette.
  if(F.chevrons||variant==='B737-MAX')for(let j=0;j<10;j++){const a=j*Math.PI/5,tip=mesh(eg,new T.ConeGeometry(.17,.43,3),body,Math.sin(a)*.95,Math.cos(a)*.95,2.16);tip.rotation.x=Math.PI/2;}
  }
  // Flap-track fairings are teardrops under wings and navigation lights are flush-mounted.
  if(!F.prop)for(const [sx,yy,z,l] of [[4.7,-1.04,3.2,1.35],[8.8,-.55,4.0,.87],[13.0,-.08,4.80,.56]]){let a=mesh(airframe,new T.SphereGeometry(1,18,10),body,side*sx,yy,z);a.scale.set(.22,.18,l)}
  const light=mesh(airframe,new T.SphereGeometry(.14,10,6),side<0?navL:navR,side*(F.prop?18.55:18.27),F.prop?2.47:.96+flex,F.prop?-2.25:4.5+sw);light.scale.set(1,.95,1.65);lightNodes.nav.push(light);
  // Distinct white strobes and white landing-light lenses only on the player model.
  if(isPlayer){const st=mesh(airframe,new T.SphereGeometry(.19,10,6),whiteLight,side*(F.prop?18.55:18.37),F.prop?2.50:1.01+flex,F.prop?-1.6:5.05+sw);st.visible=false;lightNodes.strobe.push(st);
   // ATR: high wing leading edge; jets: low wing root. Forward faces stay
   // outside the airfoil in all six turboprop and eleven jet profiles.
   addForwardLamp(airframe,[side*3.65,F.prop?2.06:-.61,F.prop?-4.72:-5.12],[F.w,F.h,F.l],'landing',[metal,dark,lampLens,lampFlare,lampBeam],lightNodes)}
  if(isPlayer){const extras=airframe.children.slice(engineStart),rig=new T.Group();airframe.add(rig);for(const part of [...wingParts,...extras])rig.add(part);wingRig.push({rig,side,flex:F.flex?1.5:1})}
 }
 if(F.prop)for(const side of [-1,1]){
  // High-mounted horizontal stabilizer: T-tail, narrower than wing.
  const y=7.10*F.tail;
  foil([[.10,y,14.6,3.9,.34],[3.2,y+.02,14.8,3.55,.24],[6.1,y+.04,15.45,2.2,.13]].map(q=>[q[0]*F.stab,q[1],q[2],q[3],q[4]]),side);
 }
 // Full-volume swept vertical fin (not a paper triangle), with contrasting leading edge and rudder.
 foil([[.75,0,10.35,7.8,.78],[2.0,0,11.1,7.2,.59],[4.1,0,12.8,5.3,.42],[6.5,0,14.7,3.1,.26],[7.4,0,15.30,2.24,.18]].map(q=>[q[0]*F.tail,q[1],q[2],q[3],q[4]]),1,true,finPaint);
 foil([[1.7,0,17.42,.67,.13],[4.1,0,17.34,.63,.09],[7.1,0,17.05,.46,.05]].map(q=>[q[0]*F.tail,q[1],q[2],q[3],q[4]]),1,true,panel);
 lightNodes.nav.push(mesh(airframe,new T.SphereGeometry(.12,10,6),whiteLight,0,7.3*F.tail,17.35));
 // Blade aerials and auxiliary power unit tailcone detail.
 for(const [z,h] of [[-5.9,.34],[6.5,.28]]){const a=mesh(airframe,new T.ConeGeometry(.11,h,4),body,0,2.08+h*.34,z);a.rotation.x=.27}
 const apu=cyl(airframe,0,.80,18.86,.14,.13,.09,dark,16);apu.rotation.x=Math.PI/2;
 const beaconTop=mesh(airframe,new T.SphereGeometry(.13,10,6),beacon,0,2.13,1);beaconTop.scale.y=.54;
 let beaconBottom=mesh(airframe,new T.SphereGeometry(.12,10,6),beacon,0,-2.1,2.7);beaconBottom.scale.y=.52;
 // Belly keel and retractable undercarriage remain grouped under the existing gear toggle.
 if(F.prop){const belly=mesh(airframe,new T.SphereGeometry(1,22,12),body,0,-1.54,.5);belly.scale.set(1.86*F.body/F.w,.62,5.3)}
 const wheels=new T.Group();g.add(wheels);
 const gearStations=F.prop?[[0,-13*F.l,true],[-1.30,3*F.l,false],[1.30,3*F.l,false]]:[[0,-13*F.l,true],[-3.05*F.w,3*F.l,false],[3.05*F.w,3*F.l,false]];
 if(F.prop)for(const side of [-1,1]){const pod=mesh(airframe,new T.SphereGeometry(1,24,12),body,side*1.22/F.w,-1.2,2.2);pod.scale.set(.55/F.w,.58/F.h,2.06/F.l)}
 if(F.bodyGear)gearStations.push([-1.25*F.body,5.15*F.l,false,true],[1.25*F.body,5.15*F.l,false,true]);
 for(const [x,z,nose,bodyGear] of gearStations){
  const top=rise-(nose?1.91:1.68)*F.h,axles=nose?1:(variant==='A380'&&bodyGear?3:F.axles),length=Math.max(.5,top+2.69),tr=nose?.43:F.body>=1.4?.52:.48,wy=-3.30+tr;
  cyl(wheels,x,top-length*.5,z,.12,.16,length,metal,10);
  cyl(wheels,x,wy+.2,z,.18,.18,.42,metal,12);
  if(axles>1)box(wheels,x,wy+.2,z,.37,.28,(axles-1)*1.1+.56,metal);
  for(let axle=0;axle<axles;axle++){const zz=z+(axle-(axles-1)/2)*1.1;let cross=cyl(wheels,x,wy,zz,.105,.105,nose?.78:1.2,metal,10);cross.rotation.z=Math.PI/2;
   for(const side of [-1,1]){const dx=nose?.29:F.body>=1.4?.45:.39;
    const spin=new T.Group();spin.position.set(x+side*dx,wy,zz);wheels.add(spin);wheelSpin.push({spin,r:tr});
    let tire=cyl(spin,0,0,0,tr,tr,.25,rubber,32);tire.rotation.z=Math.PI/2;
    const rim=mesh(spin,new T.TorusGeometry(tr*.84,tr*.085,8,24),rubber,side*.105,0,0);rim.rotation.y=Math.PI/2;
    let hub=cyl(spin,side*.13,0,0,tr*.56,tr*.56,.055,metal,16);hub.rotation.z=Math.PI/2;
    let center=cyl(spin,side*.16,0,0,tr*.22,tr*.22,.035,dark,10);center.rotation.z=Math.PI/2;
    if(isPlayer)for(let j=0;j<8;j++){const a=j*Math.PI/4,bolt=cyl(spin,side*.173,Math.sin(a)*tr*.42,Math.cos(a)*tr*.42,tr*.045,tr*.045,.025,dark,6);bolt.rotation.z=Math.PI/2}
   }
  }
  const brace=mesh(wheels,new T.CylinderGeometry(.07,.07,.83,8),metal,x,wy+.52,z+.28);brace.rotation.x=.75;
  if(isPlayer){const shock=cyl(wheels,x,wy+.57,z,.105,.105,.62,metal,12);const spring=mesh(wheels,new T.CylinderGeometry(.065,.075,.89,9),panel,x,wy+.86,z-.16);spring.rotation.x=-.28;
   const hose=mesh(wheels,new T.CylinderGeometry(.023,.023,.58,7),dark,x+.17,wy+.43,z+.06);hose.rotation.x=.45}

  for(const side of [-1,1]){const door=box(wheels,x+side*.36,top-.13,z,.13,.44,.95,body);door.rotation.z=side*.40}
 }
 if(isPlayer)for(const side of [-1,1])addForwardLamp(wheels,[side*.22,-2.0,-13*F.l-.49],[1,1,1],'taxi',[metal,dark,lampLens,lampFlare,lampBeam],lightNodes);
 g.userData.visualDimensions={length:F.length,span:F.span,height:F.height};g.userData.wingRig=wingRig;g.userData.spoilers=movableSpoilers;g.userData.wheelSpin=wheelSpin;g.userData.lightNodes=lightNodes;g.userData.wheels=wheels;g.userData.fans=fans;g.userData.propellers=propellers;g.userData.turboprop=!!F.prop;g.userData.propellerBlades=F.prop?(F.blades||6):0;g.userData.exhausts=exhausts;g.userData.flaps=movableFlaps;g.userData.ailerons=movableAilerons;g.userData.beaconTop=beaconTop;g.userData.beaconBottom=beaconBottom;g.userData.variant=variant;g.userData.operator=carrier?.id||'sky';g.userData.materialKey=key;g.userData.engineCount=F.four?4:2;
 // Camera position is relative to the aircraft origin, consistent with the existing view system.
 g.userData.cockpit={forward:14.4*F.l*scale,up:(rise+1.38*F.h+hump*.84)*scale};
 g.userData.cameraDistance=Math.max(F.l,F.w)*scale;g.userData.noseGear=13*F.l*scale;g.userData.gateDoor={forward:(F.prop?-12.3:13.2)*F.l*scale,side:2.05*F.body*scale,height:(3.31+rise-.85*F.h+(F.prop?.55:1.65))*scale};
 return g;
}
function batchStatic(root,skip,local=false){
 root.updateMatrixWorld(true);let bins=new Map();root.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||Array.isArray(o.material)||skip.has(o))return;let p=o;while(p){if(skip.has(p))return;p=p.parent}if(!bins.has(o.material))bins.set(o.material,[]);bins.get(o.material).push(o)});
 const pos=new T.Vector3(),normal=new T.Vector3(),nmat=new T.Matrix3(),inv=new T.Matrix4().copy(root.matrixWorld).invert(),transform=new T.Matrix4();
 for(const [mat,list] of bins){if(list.length<(local?2:4))continue;let p=[],n=[],u=[];for(const o of list){const geo=o.geometry,pa=geo.attributes.position,na=geo.attributes.normal,uv=geo.attributes.uv,idx=geo.index,count=idx?idx.count:pa.count;transform.copy(o.matrixWorld);if(local)transform.premultiply(inv);nmat.getNormalMatrix(transform);for(let i=0;i<count;i++){let j=idx?idx.getX(i):i;pos.fromBufferAttribute(pa,j).applyMatrix4(transform);p.push(pos.x,pos.y,pos.z);if(na)normal.fromBufferAttribute(na,j).applyMatrix3(nmat).normalize();else normal.set(0,1,0);n.push(normal.x,normal.y,normal.z);u.push(uv?uv.getX(j):0,uv?uv.getY(j):0)}o.parent.remove(o);geo.dispose()}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));mesh(root,g,mat)}
}
// Geographically aligned surface shading. Original procedural atlas for offline detail;
// Sentinel-2 imagery is sampled directly on the DEM rather than a second floating mesh.
let naturalAtlas=null,naturalBlank=null,downPhoto=true,downRequestAt=0,downRequestSeq=0,downPending=false,cruiseAerial=null;
function surfaceAtlas(){
 if(naturalAtlas)return naturalAtlas;
 const savedSeed=seed;seed=174245;naturalAtlas=tex(Math.min(renderer.capabilities.maxTextureSize,graphicsMode==="pro"?4096:1024),Math.min(renderer.capabilities.maxTextureSize,graphicsMode==="pro"?4096:1024),(ctx,W,H)=>{
  ctx.scale(W/1024,H/1024);
  const side=512;const tile=(i,fn)=>{ctx.save();ctx.translate((i%2)*side,Math.floor(i/2)*side);ctx.beginPath();ctx.rect(0,0,side,side);ctx.clip();fn(ctx,side);ctx.restore()};
  function grain(c,n,colors){for(let i=0;i<n;i++){c.fillStyle=colors[i%colors.length];c.fillRect(rnd()*side,rnd()*side,.5+rnd()*2,.6+rnd()*2.8)}}
  tile(0,(c,w)=>{ // Low turf, small grass blades, bare patches and fine organic flecks.
   c.fillStyle='#566d38';c.fillRect(0,0,w,w);
   for(let i=0;i<190;i++){let x=rnd()*w,y=rnd()*w,r=14+rnd()*42,g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,['#304b2475','#a0a36645','#a2975c56'][i%3]);g.addColorStop(1,'#6f834b00');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)}
   for(let i=0;i<22000;i++){let x=rnd()*w,y=rnd()*w;c.strokeStyle=['#293f2455','#99a65b80','#75954b70','#b8af7680'][i%4];c.lineWidth=.55+rnd()*.7;c.beginPath();c.moveTo(x,y);c.lineTo(x+(rnd()-.5)*3,y-1-rnd()*4);c.stroke()}
  });
  tile(1,(c,w)=>{ // Irregular overhead forest canopy, shaded crowns and deep gaps.
   c.fillStyle='#253c22';c.fillRect(0,0,w,w);
   for(let i=0;i<1500;i++){
    const x=rnd()*w,y=rnd()*w,r=4+rnd()*12;
    for(let j=0;j<3;j++){let cx=x+(rnd()-.5)*r,cy=y+(rnd()-.5)*r,g=c.createRadialGradient(cx-r*.25,cy-r*.3,0,cx,cy,r);
     g.addColorStop(0,['#7b9250','#658342','#78914d','#567b3b'][i%4]);g.addColorStop(.55,['#486b36','#496c35','#5c793d','#3e6331'][i%4]);g.addColorStop(1,'#213b2300');
     c.fillStyle=g;c.beginPath();c.ellipse(cx,cy,r,r*(.62+rnd()*.5),rnd()*Math.PI,0,Math.PI*2);c.fill()}
   }
   grain(c,14000,['#a6b46c18','#101e122b','#d0c58c15'])
  });
  tile(2,(c,w)=>{ // Layered exposed rock, eroded fissures, scattered gravel.
   c.fillStyle='#817e70';c.fillRect(0,0,w,w);
   for(let i=0;i<300;i++){let x=rnd()*w,y=rnd()*w,r=10+rnd()*42,g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,i%2?'#b5a98d75':'#494a415e');g.addColorStop(1,'#6a655900');c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)}
   for(let i=0;i<1600;i++){let x=rnd()*w,y=rnd()*w,l=5+rnd()*22;c.strokeStyle=i%2?'#3d413b42':'#c5b89b5a';c.lineWidth=.5+rnd()*1.4;c.beginPath();c.moveTo(x,y);c.lineTo(x+l*.46,y-l*.18);c.lineTo(x+l,y-l*.5);c.stroke()}
   grain(c,14000,['#393b3227','#ccc2aa4a','#696f5948'])
  });
  tile(3,(c,w)=>{ // Neutral fine-grain variation, used in fields and shallow water.
   c.fillStyle='#7e7b70';c.fillRect(0,0,w,w);
   for(let i=0;i<260;i++){let x=rnd()*w,y=rnd()*w,r=8+rnd()*35,g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,i%2?'#b4b0a37f':'#4d4b405e');g.addColorStop(1,'#77777700');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)}
   grain(c,24000,['#bfbdb664','#4e514953','#8e91864b'])
  });
 });
 seed=savedSeed;naturalAtlas.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());naturalAtlas.generateMipmaps=true;return naturalAtlas
}
// NASA Black Marble 2016: actual radiance rasters and a compact offline regional atlas.
const nightRegions=[[106.40,-6.46,106.94,-5.94,'Jakarta',1],[112.47,-7.56,112.99,-7.04,'Surabaya',1],[114.94,-8.94,115.46,-8.42,'Denpasar',0],[98.50,3.36,99.02,3.88,'Medan',0],[119.25,-5.39,119.77,-4.87,'Makassar',1],[116.65,-1.49,117.17,-.97,'Balikpapan',0],[107.30,-7.15,107.82,-6.63,'Bandung',0],[110.12,-7.24,110.64,-6.72,'Semarang',0]];
let cityUniforms=null,cityRegion=-1,cityDetail=null,cityPending=false,cityRequestAt=-Infinity;
function cityLighting(){
 if(cityUniforms)return cityUniforms;
 const u=cityUniforms={uCityMap:{value:naturalBlank},uCityReady:{value:0},uCityNight:{value:cityNight(weatherSun)},uRegionMap:{value:naturalBlank},uRegionReady:{value:0},uRegionBounds:{value:new T.Vector4(0,0,0,0)},uRegionOffset:{value:new T.Vector2(0,0)},uRegionRoad:{value:0},uNightDetail:{value:naturalBlank},uNightDetailBounds:{value:new T.Vector4(-180,-90,180,90)},uNightDetailReady:{value:0}};
 const load=(path,map,flag)=>{const t=new T.TextureLoader().load(path,()=>{u[map].value=t;u[flag].value=1},undefined,()=>t.dispose());t.generateMipmaps=false;t.minFilter=T.LinearFilter;t.magFilter=T.LinearFilter;return t};
 load('night-lights.webp','uCityMap','uCityReady');
 // All eight region images are local; geometry and actual flight controls remain unchanged.
 load('night-regions.webp','uRegionMap','uRegionReady');
 return u
}
function cityNight(day){const x=clamp((.72-day)/.66,0,1);return x*x*(3-2*x)}
function nightBounds(lat,lon){
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>84||Math.abs(lon)>180)return null;
 lat=Math.round(lat*10000)/10000;lon=Math.round(lon*10000)/10000;
 const dx=.4/Math.max(.12,Math.cos(rad(lat))),cx=clamp(lon,-180+dx,180-dx);
 return {lat,lon,west:cx-dx,south:lat-.4,east:cx+dx,north:lat+.4}
}
function nightContains(b,p,margin=0){
 if(!b||!p)return false;const dx=(b.east-b.west)*margin,dy=(b.north-b.south)*margin;
 return p.lon>=b.west+dx&&p.lon<=b.east-dx&&p.lat>=b.south+dy&&p.lat<=b.north-dy
}
function nightMapUrl(b,native=location.hostname==='appassets.androidplatform.net'){
 if(native)return '/flight/night-live?lat='+b.lat.toFixed(4)+'&lon='+b.lon.toFixed(4);
 return 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=VIIRS_Night_Lights&STYLES=&SRS=EPSG:4326&BBOX='+[b.west,b.south,b.east,b.north].map(x=>x.toFixed(6)).join(',')+'&WIDTH=384&HEIGHT=384&FORMAT=image/png&TIME=2016-01-01'
}
function selectNightRegion(p){return p?nightRegions.findIndex(([w,s,e,n])=>p.lon>=w&&p.lon<=e&&p.lat>=s&&p.lat<=n):-1}
function updateCityMaps(t){
 if(!cityUniforms||!started||cityUniforms.uCityNight.value<.015)return;
 const p=navPosition();if(!p)return;
 const u=cityUniforms,j=selectNightRegion(p);
 if(j!==cityRegion){cityRegion=j;u.uRegionRoad.value=j<0?0:nightRegions[j][5];if(j>=0){u.uRegionBounds.value.set(...nightRegions[j].slice(0,4));u.uRegionOffset.value.set(j%4*.25, .75-Math.floor(j/4)*.25)}else u.uRegionBounds.value.set(0,0,0,0)}
 if(cityDetail&&nightContains(cityDetail,p,.16)||cityPending||t-cityRequestAt<45000)return;
 const b=nightBounds(p.lat,p.lon);if(!b)return;cityPending=true;cityRequestAt=t;
 (async()=>{let timer,objectUrl;try{
  const ctrl=new AbortController();timer=setTimeout(()=>ctrl.abort(),12000);
  const res=await fetch(nightMapUrl(b),{credentials:'omit',referrerPolicy:'no-referrer',signal:ctrl.signal});
  if(!res.ok||!String(res.headers.get('content-type')).includes('image/png'))return;
  const blob=await res.blob();if(blob.size<100||blob.size>600000)return;
  objectUrl=URL.createObjectURL(blob);const im=new Image();await new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=reject;im.src=objectUrl});
  if(im.naturalWidth!==384||im.naturalHeight!==384||!nightContains(b,navPosition()))return;
  const tex=new T.Texture(im);tex.generateMipmaps=false;tex.minFilter=T.LinearFilter;tex.needsUpdate=true;
  if(u.uNightDetail.value!==naturalBlank)u.uNightDetail.value.dispose();
  u.uNightDetail.value=tex;u.uNightDetailBounds.value.set(b.west,b.south,b.east,b.north);u.uNightDetailReady.value=1;cityDetail=b;
 }catch(e){}finally{if(timer)clearTimeout(timer);if(objectUrl)URL.revokeObjectURL(objectUrl);cityPending=false}})()
}
const cityShader=`
 uniform sampler2D uCityMap,uRegionMap,uNightDetail;uniform float uCityReady,uCityNight,uRegionReady,uRegionRoad,uNightDetailReady;
 uniform vec4 uRegionBounds,uNightDetailBounds;uniform vec2 uRegionOffset;
 float cityHash(vec2 a){vec3 p=fract(vec3(a.xyx)*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
 vec2 nightUV(vec2 geo,vec4 b){return (geo-b.xy)/max(b.zw-b.xy,vec2(.000001));}
 float nightMask(vec2 uv){vec2 d=min(uv,1.-uv);return smoothstep(0.,.035,min(d.x,d.y));}
 vec2 regionPixel(vec2 uv){return uRegionOffset+vec2(.0008)+clamp(uv,0.,1.)*.2484;}
 float nightDensity(vec2 geo){
  vec2 uv=vec2((geo.x+180.)/360.,(geo.y+90.)/180.);
  float global=texture2D(uCityMap,vec2(uv.x,.5005+.499*uv.y)).r;
  vec2 inUV=(geo-vec2(90.,-16.))/vec2(60.,28.);
  float local=texture2D(uCityMap,vec2(clamp(inUV.x,0.,1.),.0005+.499*clamp(inUV.y,0.,1.))).r;
  float d=mix(global,local,nightMask(inUV))*uCityReady;
  vec2 r=nightUV(geo,uRegionBounds);
  d=mix(d,texture2D(uRegionMap,regionPixel(r)).r,nightMask(r)*uRegionReady*step(.01,uRegionBounds.z-uRegionBounds.x));
  vec2 v=nightUV(geo,uNightDetailBounds);
  d=mix(d,texture2D(uNightDetail,clamp(v,0.,1.)).r,nightMask(v)*uNightDetailReady);
  return smoothstep(.045,.95,d);
 }
 float mappedStreet(vec2 geo){
  vec2 r=nightUV(geo,uRegionBounds);
  return texture2D(uRegionMap,regionPixel(r)-vec2(0.,.5)).r*nightMask(r)*uRegionReady*uRegionRoad;
 }
 // Subpixel lamps are illustrative only inside measured bright cells. No generated road grid.
 vec3 cityEmission(vec2 geo,float density,float waterMask,float airfield,float surfaceWet){
  float d=density*(1.-waterMask);if(d<.002||uCityNight<.001)return vec3(0.);
  vec2 p=geo*vec2(1450.,1450.),cell=floor(p);
  float k=cityHash(cell),bright=cityHash(cell+vec2(4.,9.));
  vec2 jitter=vec2(cityHash(cell+2.1),cityHash(cell+9.7))*.60+.20;
  float distanceToLamp=length(fract(p)-jitter),aa=clamp(length(fwidth(p))*.4,.025,.25);
  float core=1.-smoothstep(.065,.135+aa,distanceToLamp);
  float halo=exp(-distanceToLamp*distanceToLamp*28.)*.10;
  float occupied=step(1.-d*d*.53,k);
  vec3 amber=vec3(1.,.44,.13),white=vec3(.73,.84,1.),lamp=mix(amber,white,step(.62,bright));
  float distant=smoothstep(.65,2.1,length(fwidth(p)));
  // Road glow follows only OSM raster centre-lines and is gated by satellite radiance.
  float road=smoothstep(.12,.68,mappedStreet(geo))*smoothstep(.04,.52,d);
  vec3 detail=lamp*(core*.98+halo)*occupied*d;
  vec3 radiance=mix(vec3(.020,.008,.003),vec3(.045,.022,.006),d)*d*d;
  return uCityNight*((mix(detail,radiance*.55,distant)+amber*road*(.075+(core*.70+halo)*step(.28,k)))*(1.-airfield)+radiance*.42)*(1.+surfaceWet*.13);
 }
 `;
function naturalMaterial(root,lo){
 if(!naturalBlank){naturalBlank=new T.DataTexture(new Uint8Array([128,128,128,255]),1,1);naturalBlank.needsUpdate=true}
 const u={
  uSurface:{value:surfaceAtlas()},uWorldMap:{value:cruiseTex||naturalBlank},uIndoMap:{value:indoTex||naturalBlank},uWorldReady:{value:cruiseTex?1:0},uIndoReady:{value:indoTex?1:0},
  uDetail:{value:naturalBlank},uDetailBounds:{value:new T.Vector4(-180,-90,180,90)},uDetailReady:{value:0},uPhoto:{value:0},uNear:{value:naturalBlank},uWide:{value:naturalBlank},uNearBounds:{value:new T.Vector4(-180,-90,180,90)},uWideBounds:{value:new T.Vector4(-180,-90,180,90)},uNearReady:{value:0},uWideReady:{value:0},
  uGeo:{value:new T.Vector4(lo.centerLat,lo.centerLon,rad(lo.heading||0),Math.max(.02,Math.cos(rad(lo.centerLat))))},
  ...cityLighting(),uCoarse:{value:terrainField?.source==='DEM offline kasar'?1:0},uWet:{value:weatherWet},uTerrainTime:{value:0}
 };
 const cover=root.userData.cover;
 u.uCover={value:naturalBlank};u.uCoverBounds={value:new T.Vector4(-180,-90,180,90)};u.uCoverReady={value:0};
 if(cover?.rgba){const [s,w,n,e]=cover.bounds,t=new T.DataTexture(cover.rgba(),SkyCover.N,SkyCover.N);t.flipY=true;t.needsUpdate=true;u.uCover.value=t;u.uCoverBounds.value.set(w,s,e,n);u.uCoverReady.value=1}
 root.userData.natural={uniforms:u,textures:cover?.rgba?[u.uCover.value]:[],near:false,wide:false};
 const mat=new T.MeshStandardMaterial({color:0xffffff,roughness:.96,metalness:0});
 mat.customProgramCacheKey=()=>'skyways-natural-v457';
 mat.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,u);
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 terrainMeta;\nvarying vec3 vLandPos; varying vec3 vLandNormal; varying vec2 vLandMeta;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvLandPos=position; vLandNormal=normal; vLandMeta=terrainMeta;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
 varying vec3 vLandPos; varying vec3 vLandNormal; varying vec2 vLandMeta;
 uniform sampler2D uSurface,uWorldMap,uIndoMap,uNear,uWide,uDetail,uCover;
 uniform vec4 uCoverBounds;uniform float uCoverReady;
 uniform vec4 uNearBounds,uWideBounds,uDetailBounds,uGeo;
 uniform float uDetailReady,uPhoto,uNearReady,uWideReady,uWorldReady,uIndoReady,uWet,uTerrainTime,uCoarse;
 vec3 linColor(vec3 c){return pow(max(c,vec3(.0001)),vec3(2.2));}
 float landHash(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453);}
 float landNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(landHash(i),landHash(i+vec2(1.,0.)),f.x),mix(landHash(i+vec2(0.,1.)),landHash(i+vec2(1.)),f.x),f.y);}
 vec3 landTile(vec2 p,vec2 quadrant){return linColor(texture2D(uSurface,quadrant+(.012+.476*fract(p))).rgb);}
 vec2 imageUV(vec2 geo,vec4 b){return (geo-b.xy)/max(b.zw-b.xy,vec2(.00001));}
 float imageMask(vec2 t){vec2 edge=min(t,1.-t);return smoothstep(0.,.035,min(edge.x,edge.y));}
 ${cityShader}
 `)
  .replace('#include <map_fragment>',`
   // Shared metres-based shading aligns both terrain LOD meshes without seams.
   vec2 p=vLandPos.xz;float height=vLandMeta.x,airfield=clamp(vLandMeta.y,0.,1.);
   float slope=1.-clamp(normalize(vLandNormal).y,0.,1.);
   float macro=landNoise(p*.00085);float detail=landNoise(p*.008);
   float forest=smoothstep(.30,.66,macro+min(.31,max(0.,height-150.)/5200.)+slope*.25)*(1.-airfield);
   float rock=clamp(smoothstep(.075,.34,slope)*.82+smoothstep(2200.,4300.,height)*.42,0.,.94)*(1.-airfield);
   vec3 turf=landTile(p/21.,vec2(0.,.5));
   vec3 canopy=landTile(p/112.,vec2(.5,.5));
   vec3 stone=landTile(p/47.,vec2(0.,0.));
   vec3 grain=landTile(p/13.,vec2(.5,0.));
   vec3 natural=mix(mix(turf,canopy,forest),stone,rock);
   // Patchwork cultivated land is a procedural offline visual only, restricted to gentle lowland.
   vec2 parcel=mat2(.94,-.34,.34,.94)*p/vec2(145.,94.)+vec2(macro-.5,detail-.5)*.15;vec2 f=fract(parcel);
   float crop=step(.56,landHash(floor(parcel)))*(1.-smoothstep(.018,.07,slope))*(1.-smoothstep(900.,1500.,height))*(1.-airfield);
   float furrow=.90+.10*sin(parcel.y*94.2478)*mix(.30,1.,detail);float boundary=smoothstep(.012,.055,min(min(f.x,1.-f.x),min(f.y,1.-f.y)));
   vec3 field=mix(vec3(.062,.085,.029),vec3(.13,.19,.061),landHash(floor(parcel)+.7))*furrow;
   vec3 irrigation=mix(vec3(.038,.061,.027),vec3(.027,.053,.054),step(.67,landHash(floor(parcel)+3.1)));natural=mix(natural,mix(irrigation,field,boundary),crop*.83);
   natural*=mix(.69,1.24,macro)*(.87+.23*detail);
   // Geographical colors from the existing NASA composites (coarse offline).
   float c=cos(uGeo.z),s=sin(uGeo.z);
   vec2 geo=vec2(uGeo.y+(p.x*c-p.y*s)/(111195.08*uGeo.w),uGeo.x+(-p.y*c-p.x*s)/111195.08);
   geo.x=mod(geo.x+180.,360.)-180.;
   vec3 globe=linColor(texture2D(uWorldMap,vec2((geo.x+180.)/360.,(geo.y+90.)/180.)).rgb);
   float indonesia=step(90.,geo.x)*step(geo.x,150.)*step(-16.,geo.y)*step(geo.y,12.)*uIndoReady;
   vec3 localMap=linColor(texture2D(uIndoMap,clamp(vec2((geo.x-90.)/60.,(geo.y+16.)/28.),0.,1.)).rgb);
   globe=mix(globe,localMap,indonesia);
   float globalWeight=uWorldReady*mix(.52,.72,smoothstep(2000.,13000.,length(p)))*(1.-airfield);
   natural=mix(natural,globe,globalWeight);
   // Sea level from DEM; in coarse mode require corroborating blue NASA pixels.
   float sea=(1.-smoothstep(-4.,.5,height))*(1.-airfield);
   float coarseBlue=step(globe.r*.95,globe.b)*step(globe.g*.73,globe.b)*uWorldReady;
   sea*=mix(1.,coarseBlue,uCoarse);
   vec3 deep=vec3(.011,.055,.083),shallow=vec3(.025,.145,.151);
   float littoral=1.-smoothstep(0.,45.,max(0.,-height));
   float waves=.92+.12*sin(p.x*.12+p.y*.09+uTerrainTime*.7)+.045*sin(p.y*.31-uTerrainTime*.49);
   vec3 waterColor=mix(deep,shallow,littoral)*waves;
   natural=mix(natural,waterColor,sea);
   vec2 coverUV=imageUV(geo,uCoverBounds);
   float cc=floor(texture2D(uCover,clamp(coverUV,0.,1.)).r*255.+.5);
   float mapW=imageMask(coverUV)*uCoverReady*step(.5,cc)*(1.-airfield);
   vec3 coverLand=turf;
   if(cc==1.||cc==10.)coverLand=canopy;
   if(cc==2.)coverLand=mix(turf,canopy,.42);
   if(cc==4.)coverLand=mix(irrigation,field,boundary);
   if(cc==5.)coverLand=mix(grain,stone,.53)*.87;
   if(cc==6.)coverLand=stone;
   if(cc==7.)coverLand=vec3(.71,.78,.82)*(.8+.2*detail);
   if(cc==8.)coverLand=waterColor;
   if(cc==9.)coverLand=mix(turf,shallow,.60);
   natural=mix(natural,coverLand*(.88+.18*detail),mapW*.94);
   // Sentinel-2 historical color is the dominant material wherever it is available.
   vec2 nearUV=imageUV(geo,uNearBounds),wideUV=imageUV(geo,uWideBounds);
   float wideW=imageMask(wideUV)*uWideReady,nearW=imageMask(nearUV)*uNearReady;
   vec3 widePhoto=linColor(texture2D(uWide,clamp(wideUV,0.,1.)).rgb);
   vec3 nearPhoto=linColor(texture2D(uNear,clamp(nearUV,0.,1.)).rgb);
   float grainWeight=clamp(.78+length(grain)*.55,.77,1.19);
   float distanceToEye=length(cameraPosition-vLandPos);
   float aerial=smoothstep(80.,1450.,distanceToEye);
   float fine=1.-smoothstep(65.,450.,distanceToEye);
   vec3 localDetail=natural;
   vec3 closeTurf=landTile(p/5.5,vec2(0.,.5))*(.82+.32*landNoise(p*.028));
   localDetail=mix(localDetail,closeTurf,airfield*.93);
   localDetail*=.92+.16*landNoise(p*.43)*fine;
   // Real color / coast / forest location; procedural microtexture is aesthetic only.
   natural=mix(natural,widePhoto*mix(mix(1.,grainWeight,.26),1.,uPhoto),wideW*mix(.97,1.,uPhoto));
   natural=mix(natural,nearPhoto*mix(mix(1.,grainWeight,.18),1.,uPhoto),nearW);
   vec2 detailUV=imageUV(geo,uDetailBounds);float detailW=imageMask(detailUV)*uDetailReady;
   vec3 photoDetail=linColor(texture2D(uDetail,clamp(detailUV,0.,1.)).rgb);
   natural=mix(natural,photoDetail*mix(mix(1.,grainWeight,.15),1.,uPhoto),detailW);
   // Nearby surfaces use metre-scale detail instead of enlarged satellite pixels.
   // Aerial/photo mode retains historical geographic imagery.
   natural=mix(localDetail,natural,mix(.16+.84*aerial,1.,uPhoto));
   float mow=.97+.03*sin(p.x*.095);
   natural=mix(natural,mix(closeTurf,turf,aerial)*mow,airfield*.76*(1.-uPhoto));
   float photoCoverage=max(max(wideW,nearW),detailW);diffuseColor.rgb*=natural*(1.-uWet*.15*(1.-uPhoto))*mix(1.,.63,uPhoto*photoCoverage)*(1.-uCityNight*.52);
  `).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
   if(uCityNight>.001){
    float knownWater=mapW*step(7.5,cc)*step(cc,10.);
    float blocked=max(knownWater,sea*(1.-mapW));
    vec2 grid=coverUV*32.-.5,cell=floor(grid),f=fract(grid);f=f*f*(3.-2.*f);
    vec4 labels=vec4(texture2D(uCover,clamp((cell+vec2(.5,.5))/32.,0.,1.)).r,
     texture2D(uCover,clamp((cell+vec2(1.5,.5))/32.,0.,1.)).r,
     texture2D(uCover,clamp((cell+vec2(.5,1.5))/32.,0.,1.)).r,
     texture2D(uCover,clamp((cell+vec2(1.5,1.5))/32.,0.,1.)).r)*255.;
    vec4 urbanCells=1.-step(vec4(.25),abs(labels-5.));
    float urban=mapW*mix(mix(urbanCells.x,urbanCells.y,f.x),mix(urbanCells.z,urbanCells.w,f.x),f.y);
    float observed=nightDensity(geo);float density=observed*mix(.77,1.,urban);
    totalEmissiveRadiance+=cityEmission(geo,density,blocked,airfield,uWet);
   }
  `);
  if(typeof SkyRealismBoost!=='undefined')SkyRealismBoost.terrain(shader);
  SkyProUltra.terrain(shader,T);
 };
 root.userData.natural.material=mat;
 return mat
}
// Original compact airport tow tractor; all dimensions are game-scale.
function makePushbackTug(root){
 const group=new T.Group(),body=new T.Group();root.add(group);group.add(body);group.name='G6 pushback tractor';
 const white=material(0xe5e7e5,.62),yellow=material(0xffbd32,.65),rubber=material(0x172024,.89),glass=material(0x365d6e,.26),metal=material(0x6e787c,.61,.22),dark=material(0x2b363b,.8),red=new T.MeshBasicMaterial({color:0xfe2828}),lamp=new T.MeshBasicMaterial({color:0xfff1c5}),amber=new T.MeshBasicMaterial({color:0xffa528});
 box(body,0,.74,0,3.4,.72,6.5,white);box(body,0,.36,0,3.5,.27,6.65,dark);
 box(body,0,1.16,1.32,3.18,.36,3.35,yellow);box(body,0,1.44,-1.62,3.05,1.22,2.52,white);
 box(body,0,1.79,-2.90,2.75,.75,.09,glass);box(body,0,2.17,-1.64,3.14,.19,2.62,white);
 for(const side of [-1,1]){
  box(body,side*1.54,1.78,-1.56,.08,.71,1.93,glass);
  box(body,side*1.66,1.16,-.17,.14,.42,.82,metal);
  for(let j=0;j<5;j++)box(body,side*1.71,1.28,.45+j*.38,.05,.21,.18,dark);
  box(body,side*1.33,.94,-3.28,.48,.30,.07,lamp);box(body,side*1.34,.87,3.28,.43,.25,.07,red);
  for(let j=0;j<4;j++){const q=box(body,side*(.25+j*.39),.61,3.31,.20,.32,.06,yellow);q.rotation.z=side*.45}
 }
 const wheels=[];for(const side of [-1,1])for(const z of [-1.96,1.84]){
  const w=new T.Group();body.add(w);w.position.set(side*1.54,.64,z);const tire=cyl(w,0,0,0,.64,.64,.48,rubber,20);tire.rotation.z=Math.PI/2;const hub=cyl(w,side*.26,0,0,.29,.29,.05,metal,12);hub.rotation.z=Math.PI/2;for(let j=0;j<6;j++){const a=j*Math.PI/3;const bolt=cyl(w,side*.29,Math.cos(a)*.19,Math.sin(a)*.19,.035,.035,.035,dark,6);bolt.rotation.z=Math.PI/2}wheels.push(w)
 }
 cyl(body,0,2.28,-1.5,.17,.23,.28,metal,10);const beacon=cyl(body,0,2.46,-1.5,.16,.2,.18,amber,10);
 box(body,0,.55,3.35,.72,.30,.46,metal);
 const decal=tex(128,32,(c,w,h)=>{c.fillStyle='#f0e9ce';c.fillRect(0,0,w,h);c.font='bold 21px Arial';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#233446';c.fillText('PUSHBACK',w/2,h/2)});
 for(const side of [-1,1]){const o=mesh(body,new T.PlaneGeometry(2.4,.58),new T.MeshBasicMaterial({map:decal,side:T.DoubleSide}),side*1.72,1.15,1.25);o.rotation.y=side*Math.PI/2}
 const towbar=cyl(group,0,.55,0,.085,.12,1,yellow,12);towbar.visible=false;
 const fork=box(group,0,.55,0,.68,.22,.40,metal);fork.visible=false;
 return {group,body,wheels,towbar,fork,beacon,last:null}
}
// A game-only visual runway guide. It follows every runway's actual stored
// geometry (including secondary runway rotations); unlit/unknown runways get
// the same explicitly SIM aid without claiming they have operating real lights.
function runwayVisualLightPlan(runways){
 const groups={edge:[],center:[],green:[],red:[],approach:[],warm:[]},summary=[];
 const valid=runways.filter(r=>Number.isFinite(r.length)&&r.length>0&&Number.isFinite(r.width)&&r.width>0);
 for(const r of valid){
  const L=r.length,B=r.width,H=L/2,a=r.angle||0,C=Math.cos(a),S=Math.sin(a),ox=r.x||0,oz=r.z||0;
  const add=(kind,x,z,approach=false)=>{
   const wx=ox+C*x+S*z,wz=oz-S*x+C*z;
   // Illustrative approach bars must not run across another modeled runway.
   if(approach&&valid.some(q=>{if(q===r)return false;const dx=wx-(q.x||0),dz=wz-(q.z||0),c=Math.cos(q.angle||0),ss=Math.sin(q.angle||0);return Math.abs(c*dx-ss*dz)<q.width/2+12&&Math.abs(ss*dx+c*dz)<q.length/2+12}))return;
   groups[kind].push({x:wx,z:wz,approach,runway:String(r.le)+'/'+String(r.he)});
  };
  const before=Object.values(groups).reduce((n,v)=>n+v.length,0),step=Math.max(20,Math.min(55,L/16));
  // Parallel white edge rows and centerline remain legible from high altitude.
  for(let z=-H+Math.min(8,H*.08);z<H;z+=step)for(const x of [-B/2-1.5,B/2+1.5])add('edge',x,z);
  for(let z=-H+Math.min(30,L*.12);z<H-Math.min(30,L*.12);z+=Math.max(20,Math.min(45,L/18)))add('center',0,z);
  for(const side of [-1,1]){
   const displaced=clamp(side===1?(r.leThreshold||0):(r.heThreshold||0),0,L*.33);
   const threshold=H-displaced-Math.min(3,L*.015),count=Math.max(6,Math.min(15,Math.round(B/3)));
   for(let j=0;j<count;j++){const x=(j/(count-1)-.5)*B*.90;add('green',x,side*threshold);add('red',x,side*(H+4))}
   const extent=Math.min(690,Math.max(240,L*.24)),rows=Math.max(5,Math.min(13,Math.floor(extent/48)));
   for(let k=0;k<rows;k++){const z=side*(H+28+k*48);add('approach',0,z,true);if(k%2===0)for(const x of [-Math.min(5,B*.16),Math.min(5,B*.16)])add('approach',x,z,true);
    if(k===3||k===rows-2)for(let j=-4;j<=4;j++)add('approach',j*Math.min(4,B*.09),z,true)}
   for(let z=H-Math.min(210,L*.18);z<H-18;z+=65)for(const x of [-B*.35,B*.35])add('warm',x,side*z);
  }
  summary.push({id:String(r.le)+'/'+String(r.he),publishedLighted:!!r.lighted,points:Object.values(groups).reduce((n,v)=>n+v.length,0)-before});
 }
 return {groups,summary};
}
function buildRunwayGuidance(root,runways){
 const plan=runwayVisualLightPlan(runways),group=new T.Group();group.name='Runway lights SIM';root.add(group);
 const palette={edge:0xf8faff,center:0xfffdf3,green:0x29ff90,red:0xff3e3e,approach:0xffffff,warm:0xffd065};
 const texture=tex(64,64,(c,w,h)=>{const q=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);q.addColorStop(0,'rgba(255,255,255,1)');q.addColorStop(.17,'rgba(255,255,255,1)');q.addColorStop(.38,'rgba(255,255,255,.62)');q.addColorStop(.70,'rgba(255,255,255,.16)');q.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=q;c.fillRect(0,0,w,h)});
 const materials=[];
 for(const [kind,points] of Object.entries(plan.groups)){
  if(!points.length)continue;
  const xyz=[];for(const p of points)xyz.push(p.x,(p.approach?Math.max(0,terrainY(p.x,p.z)):0)+.65,p.z);
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  for(const halo of [true,false]){
   const m=new T.PointsMaterial({map:texture,color:palette[kind],size:halo?8:4,sizeAttenuation:false,transparent:true,opacity:halo?.6:.95,depthTest:true,depthWrite:false,blending:halo?T.AdditiveBlending:T.NormalBlending,toneMapped:false,fog:false});
   const o=new T.Points(geo,m);o.name=kind+(halo?' halo':' core');o.renderOrder=halo?6:(kind==='green'||kind==='red'?9:7);group.add(o);materials.push({m,halo,kind});
  }
 }
 root.userData.runwayLights={group,materials,summary:plan.summary};
}
function updateRunwayGuidance(){
 const lights=airportRoot?.userData.runwayLights;if(!lights||!camera)return;
 const range=Math.hypot(camera.position.x,camera.position.y,camera.position.z),night=clamp(1-weatherSun,0,1);
 const vis=Math.max(120,Number(wxData?.vis)||20000),inside=photoMode()?0:clamp(skyArt.inside||0,0,1);
 // Night/low-light visibility is deliberately strong; terrain still occludes
 // the marks and dense cloud reduces them. Photo mode retains just the guide.
 const visibility=clamp(vis/Math.max(1500,range*.6),.24,1)*(1-inside*.72);
 // Keep dots separated at high altitude instead of a blown-out white stripe.
 const pixelsPerMetre=innerHeight/(2*Math.max(250,range)*Math.tan(rad(camera.fov||66)/2));
 const size=clamp(Math.min(3.5,54*pixelsPerMetre*.68,45*pixelsPerMetre*.48),1.55,3.5);
 for(const {m,halo,kind} of lights.materials){
  const colored=kind==='green'||kind==='red';
  m.size=halo?size*1.75:size*(colored?1.30:kind==='approach'?1.08:1);
  m.opacity=halo?clamp((.19+.48*night)*visibility,.05,.70):clamp((.83+.17*night)*visibility,.15,1);
 }
}
function makeAirport(root=scene,layout=null){
 const mapped=SkyAirportDetail.project(window.SKY_AIRPORT_DETAIL?.[airport?.[0]],N,layout)||SkyAirportLayout.project(SkyAirportLayout.get(airport),N,layout,SkyAirportDetail);
 mappedBounds=mapped?SkyAirportDetail.airsideBounds(mapped):null;
 const at=new T.Group();root.add(at);
 const primary=layout||{length:3400,width:52,le:'36',he:'18',surface:'ASP',lighted:true,leThreshold:0,heThreshold:0,actual:false,other:[]};
 const runways=[{...primary,x:0,z:0,angle:0},...(primary.other||[])];
 // Only the surveyed runway dimensions and relative position come from OurAirports.
 // Airport grounds, buildings, taxiways, coast and fittings remain game illustrations.
 const footprint=(x,z,pad=0)=>runways.some(r=>{
  const dx=x-r.x,dz=z-r.z,C=Math.cos(r.angle),S=Math.sin(r.angle);
  return Math.abs(C*dx-S*dz)<r.width/2+pad&&Math.abs(S*dx+C*dz)<r.length/2+pad;
 });
 const rzScale=clamp(primary.length/3400,.35,1.6);
 const decorSide=runways.slice(1).filter(r=>r.x>0).length>runways.slice(1).filter(r=>r.x<0).length?-1:1;
 // Leave surveyed runways unobstructed. The terminal/taxi complex is moved to the
 // nearest modeled clear side (not claiming a surveyed terminal location).
 let decorOffset=0;
 let foundClear=false;
 for(let k=0;k<23;k++){const x=decorSide*(450+k*220);if(![-1050,-750,-300,0,300,750,1050].some(z=>footprint(x,z,270))){decorOffset=x-decorSide*450;foundClear=true;break}}
 if(!foundClear){const boundary=Math.max(...runways.map(r=>decorSide*r.x+Math.abs(Math.sin(r.angle))*r.length/2+r.width/2));decorOffset=decorSide*Math.max(0,boundary+180);}
 const decor=new T.Group();root.add(decor);decor.position.x=decorOffset;decor.rotation.y=decorSide<0?Math.PI:0;flatDecor={x:decorOffset+decorSide*410,z:Math.max(1750,1600*rzScale+180)};

 // Generic coastal airport scenery in game metres, not a surveyed real-world airfield.
 // Underlying runway collision dimensions and terrainY are unchanged.
 // DEM stays unchanged, while the near and far meshes share the same material.
 const size=32000,seg=graphicsMode==="pro"?320:240,step=size/seg,baseY=(x,z)=>(footprint(x,z,420)?0:terrainY(x,z))-.18;
 const groundAt=(x,z)=>{const u=(x+size/2)/step,v=(z+size/2)/step,i=Math.floor(u),j=Math.floor(v),f=u-i,h=v-j,x0=i*step-size/2,z0=j*step-size/2;const a=baseY(x0,z0),b=baseY(x0+step,z0),c=baseY(x0,z0+step),d=baseY(x0+step,z0+step);return f+h<=1?a+(b-a)*f+(c-a)*h:d+(c-d)*(1-f)+(b-d)*(1-h)};
 root.userData.groundAt=groundAt;
 const turfMat=naturalMaterial(root,layout);
 const gt=grassTexture();gt.wrapS=gt.wrapT=T.RepeatWrapping;gt.repeat.set(4,4);
 function meta(geo,outer=false){
  const p=geo.attributes.position,arr=[];
  for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);p.setY(i,outer?terrainY(x,z)-.20:baseY(x,z));arr.push(absoluteTerrain(x,z),footprint(x,z,190)||(mappedBounds?SkyAirportDetail.inBounds(mappedBounds,x,z,60):(Math.abs(x-flatDecor.x)<470&&Math.abs(z)<flatDecor.z))?1:0)}
  geo.setAttribute('terrainMeta',new T.Float32BufferAttribute(arr,2));geo.computeVertexNormals();
 }
 const tg=new T.PlaneGeometry(size,size,seg,seg);tg.rotateX(-Math.PI/2);meta(tg);const nearGround=mesh(root,tg,turfMat);nearGround.name='Natural terrain near';
 const outer=new T.PlaneGeometry(80000,80000,120,120);outer.rotateX(-Math.PI/2);const oi=[],os=121;
 for(let j=0;j<120;j++)for(let i=0;i<120;i++){const x=(i+.5)*80000/120-40000,z=(j+.5)*80000/120-40000;if(Math.abs(x)<16000&&Math.abs(z)<16000)continue;const a=j*os+i,b=a+os;oi.push(a,b,a+1,b,b+1,a+1)}
 outer.setIndex(oi);meta(outer,true);const farGround=mesh(root,outer,turfMat);farGround.name='Natural terrain far';
 // Local, original pavement art: micro-aggregate samples, concrete slabs and
 // faded painted markings. Repeating tiles supply fine grain; separate runway
 // overlays add non-repeating wear over the actual physical dimensions.
 const asphalt=tex(512,512,(c,w,h)=>{
  const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'#52585a');g.addColorStop(.5,'#494f50');g.addColorStop(1,'#53585a');c.fillStyle=g;c.fillRect(0,0,w,h);
  for(let i=0;i<18500;i++){const v=25+Math.floor(rnd()*120);c.fillStyle='rgba('+v+','+(v+1)+','+(v+2)+',.32)';c.fillRect(rnd()*w,rnd()*h,.45+rnd()*2.3,.45+rnd()*2.3)}
  for(let i=0;i<125;i++){const x=rnd()*w,y=rnd()*h,r=4+rnd()*17,g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,i%2?'#101a2021':'#afb0a419');g.addColorStop(1,'#77777700');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)}
 });
 asphalt.wrapS=asphalt.wrapT=T.RepeatWrapping;
 const pavement=new T.MeshStandardMaterial({map:asphalt,color:0x9c9e96,roughness:.96,metalness:0});
 // Reuse the aggregate and slab relief maps for raking sunlight.
 pavement.bumpMap=asphalt;pavement.bumpScale=.009;
 const taxiMat=new T.MeshStandardMaterial({map:asphalt,color:0xb9bdb8,roughness:.95});
 const concrete=tex(512,512,(c,w,h)=>{
  c.fillStyle='#a3a6a0';c.fillRect(0,0,w,h);
  for(let i=0;i<13000;i++){let v=104+Math.floor(rnd()*85);c.fillStyle='rgba('+v+','+v+','+(v-4)+',.14)';c.fillRect(rnd()*w,rnd()*h,.4+rnd()*2,.4+rnd()*2)}
  for(let i=0;i<10;i++){const x=rnd()*w,y=rnd()*h,r=25+rnd()*50,g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'#4d514e25');g.addColorStop(1,'#44444400');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)}
  c.strokeStyle='#525958';c.lineWidth=3;c.strokeRect(0,0,w,h);c.strokeStyle='#d7d8cf';c.lineWidth=1;c.strokeRect(3,3,w-6,h-6);
  c.strokeStyle='#8d9189';c.lineWidth=1;c.beginPath();c.moveTo(w*.30,0);c.lineTo(w*.31,h*.10);c.lineTo(w*.35,h*.17);c.stroke()
 });
 concrete.wrapS=concrete.wrapT=T.RepeatWrapping;
 const apronMat=new T.MeshStandardMaterial({map:concrete,color:0x858a85,roughness:.93});
 apronMat.bumpMap=concrete;apronMat.bumpScale=.012;
 taxiMat.bumpMap=asphalt;taxiMat.bumpScale=.007;
 const paintTex=tex(128,128,(c,w,h)=>{c.fillStyle='#f6f5e9';c.fillRect(0,0,w,h);for(let i=0;i<800;i++){c.fillStyle=i%3?'#9a9c9355':'#d0cec870';c.fillRect(rnd()*w,rnd()*h,1+rnd()*2,1+rnd()*3)}});
 const stripTex=gt.clone();stripTex.repeat.set(1,1);stripTex.needsUpdate=true;
 const hard=material(0x858985,.91),shoulder=new T.MeshStandardMaterial({map:asphalt,color:0x858c84,roughness:.98}),greenStrip=new T.MeshStandardMaterial({map:stripTex,color:0x879575,roughness:1}),paintWhite=new T.MeshStandardMaterial({map:paintTex,color:0xece9dc,roughness:.97}),yellow=new T.MeshStandardMaterial({map:paintTex,color:0xeec74b,roughness:.95}),safetyRed=material(0xc35b46,.96);
 // Set physical UV dimensions on planes rather than mutating shared map repeat.
 // Thus asphalt grain, concrete slab sizes and taxiway width remain consistent.
 const surfacePlane=(parent,x,y,z,width,length,mat,tile=8)=>{const o=plane(parent,x,y,z,width,length,mat),uv=o.geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*width/tile,uv.getY(i)*length/tile);uv.needsUpdate=true;return o};
 const lampMaterials={
  edge:new T.MeshBasicMaterial({color:0xe7f2ff}),green:new T.MeshBasicMaterial({color:0x46e692}),
  red:new T.MeshBasicMaterial({color:0xff4748}),blue:new T.MeshBasicMaterial({color:0x3e9ff5}),
  warm:new T.MeshBasicMaterial({color:0xffebaf}),white:new T.MeshBasicMaterial({color:0xffffff})
 };
 // Material handles for weather and night-time scene updates after batchStatic.
 makeAirport.weatherSurfaces={runway:pavement,apron:apronMat,taxiway:taxiMat,shoulder,lights:Object.values(lampMaterials)};
 const waterMat=SkyProUltra.ocean(SkyRealism.ocean(T));
 const west=terrainField?-40000:Math.min(-4300,...runways.map(r=>r.x-Math.abs(Math.sin(r.angle))*r.length/2-Math.abs(Math.cos(r.angle))*r.width/2-750));
 water=plane(root,west-6500,-.03,0,13000,32000,waterMat);if(terrainField)water.visible=false;
 // Actual primary and secondary runway shapes; full published lengths in metres.
 // Terrain and all runway surfaces lie at a simplified common game datum.
 const whitePaint=[],yellowPaint=[],redPaint=[];
 const add=(list,x,z,w,d,y=.102,a=0)=>list.push([x,y,z,w,.016,d,a]);
 const rubberTex=tex(512,2048,(c,w,h)=>{
  // Translucent weathering across the runway: wheel lanes, aggregate repair seams,
  // slightly dirty shoulders, and irregular deposits concentrated at touchdowns.
  const edge=c.createLinearGradient(0,0,w,0);edge.addColorStop(0,'#151d2260');edge.addColorStop(.055,'#151d2222');edge.addColorStop(.22,'#151d2200');edge.addColorStop(.78,'#151d2200');edge.addColorStop(.945,'#151d2222');edge.addColorStop(1,'#151d2260');c.fillStyle=edge;c.fillRect(0,0,w,h);
  for(let k=0;k<12;k++){const y=rnd()*h,x=w*(.13+rnd()*.74),pw=45+rnd()*120,ph=25+rnd()*85;c.fillStyle=k%2?'#171d2115':'#b1b2a01c';c.fillRect(x-pw/2,y-ph/2,pw,ph);c.strokeStyle='#282e3030';c.lineWidth=1;c.strokeRect(x-pw/2,y-ph/2,pw,ph)}
  for(const sd of [-1,1])for(const side of [-1,1]){
   const center=w*(.5+side*.107),y0=h*(.5-sd*.405);const y1=h*(.5-sd*.18),g=c.createLinearGradient(0,y0,0,y1);
   g.addColorStop(0,'#171b1f00');g.addColorStop(.16,'#14181c55');g.addColorStop(.42,'#11151966');g.addColorStop(1,'#12161900');
   c.fillStyle=g;c.fillRect(center-w*.045,Math.min(y0,y1),w*.09,Math.abs(y1-y0));
   for(let i=0;i<410;i++){const v=rnd(),z=sd*(.455-v*v*.26),px=center+(rnd()-.5)*w*.094,py=(.5-z)*h;c.fillStyle='rgba(8,12,16,'+(.035+rnd()*.18)+')';c.fillRect(px,py,.8+rnd()*3.8,2+rnd()*29)}
  }
  for(let i=0;i<130;i++){const x=w*(.19+rnd()*.62),y=rnd()*h;c.strokeStyle='#12181b20';c.lineWidth=.6+rnd()*.8;c.beginPath();c.moveTo(x,y);c.lineTo(x+(rnd()-.5)*3,y+6+rnd()*28);c.stroke()}
 });

 const rubberMat=new T.MeshBasicMaterial({map:rubberTex,transparent:true,opacity:.88,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
 const concreteRunway=new T.MeshStandardMaterial({map:concrete,color:0x70756f,roughness:.97,metalness:0});
 // Retain all weather material handles, including optional concrete.
 makeAirport.weatherSurfaces.secondaryRunway=concreteRunway;
 const numberCache=new Map();
 function runwayNumber(name){const key=String(name||'—');if(numberCache.has(key))return numberCache.get(key);
  const n=tex(256,128,(c,w,h)=>{c.clearRect(0,0,w,h);c.fillStyle='#eeeadd';c.font='bold '+(key.length>2?'85':'108')+'px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText(key,w/2,h/2);c.globalCompositeOperation='destination-out';for(let i=0;i<430;i++){c.fillStyle='rgba(0,0,0,.26)';c.fillRect(rnd()*w,rnd()*h,1+rnd()*2,1+rnd()*3)}});
  const m=new T.MeshBasicMaterial({map:n,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});numberCache.set(key,m);return m;
 }
 function drawRunway(r,index){
  const q=new T.Group();at.add(q);q.name='runway-'+String(r.le)+'-'+String(r.he);q.position.set(r.x,index*.004,r.z);q.rotation.y=r.angle;q.userData.runway=r;
  const L=r.length,B=r.width,H=L/2,paint=[],points={edge:[],green:[],red:[],white:[],warm:[]},bases=[];
  const mark=(x,z,w,d,y=.102)=>paint.push([x,y,z,w,.016,d]);
  const surf=/CON|PEM/i.test(r.surface)?concreteRunway:pavement;
  surfacePlane(q,0,.015,0,B+84,L+110,greenStrip,80);
  surfacePlane(q,0,.036,0,B+16,L+32,shoulder,12);surfacePlane(q,0,.065,0,B,L,surf,/CON|PEM/i.test(r.surface)?6:12);
  const tyre=plane(q,0,.081,0,B,L,rubberMat);tyre.renderOrder=1;
  for(let z=-H+Math.min(140,L*.15);z<=H-Math.min(140,L*.15);z+=50)mark(0,z,Math.min(1.05,B*.035),Math.min(30,L*.07));
  for(const x of [-B*.475,B*.475])mark(x,0,Math.min(.85,B*.022),Math.max(1,L-12));
  for(const sd of [-1,1]){
   const displaced=clamp(sd===1?(r.leThreshold||0):(r.heThreshold||0),0,L*.33);
   const threshold=H-displaced-Math.min(38,L*.04),stripe=Math.min(32,L*.065),count=Math.max(4,Math.min(12,Math.round(B/4)));
   for(let j=0;j<count;j++)mark((j-(count-1)*.5)*(B*.76/count),sd*threshold,B*.54/count,stripe);
   if(displaced>25)for(let z=H-20;z>H-displaced+12;z-=36)mark(0,sd*z,Math.min(1.1,B*.03),20);
   for(const x of [-B*.24,B*.24])mark(x,sd*(threshold-Math.min(260,L*.14)),Math.min(5.1,B*.105),Math.min(44,L*.07));
   // Touchdown zone grows from paired rectangles to single ones. Only visual
   // conventions here, not airport-specific certification or approach guidance.
   for(let k=0;k<3;k++)if(L>1000)for(const side of [-1,1])for(let j=0;j<3-k;j++)mark(side*(B*.17+j*B*.056),sd*(threshold-Math.min(125+k*140,L*.16+k*20)),B*.035,Math.min(21,L*.035));
   if(displaced>25){mark(0,sd*(H-displaced),B*.83,1.15);for(let z=H-44;z>H-displaced+36;z-=72){paint.push([-2.1,.103,sd*z,.6,.016,7.5,-sd*.39],[2.1,.103,sd*z,.6,.016,7.5,sd*.39])}}

   const num=plane(q,0,.124,sd*(threshold-Math.min(64,L*.07)),Math.min(18,B*.55),Math.min(24,L*.085),numberCache.has(sd===1?r.le:r.he)?numberCache.get(sd===1?r.le:r.he):runwayNumber(sd===1?r.le:r.he));num.rotation.z=sd===1?0:Math.PI;num.renderOrder=2;
   if(r.lighted){for(let j=0;j<Math.max(7,Math.min(17,Math.round(B/3)));j++){const n=Math.max(7,Math.min(17,Math.round(B/3))),x=(j-(n-1)/2)*B*.88/n;points.green.push([x,.19,sd*(H-displaced-3),.25,.18,.25]);points.red.push([x,.19,sd*(H+4),.25,.18,.25]);bases.push([x,.09,sd*(H+4),.36,.07,.36])}
    // Short illustrative approach-bar array with low-profile fixtures, clipped
    // when it would cross another real runway to avoid fake obstructions.
    for(let k=0;k<11;k++){const z=sd*(H+35+k*34),wx=r.x+Math.sin(r.angle)*z,wz=r.z+Math.cos(r.angle)*z;
     if(footprint(wx,wz,12))continue;
     for(const x of [-2.3,0,2.3])points.white.push([x,.38,z,.27,.20,.27]);
     bases.push([0,.11,z,5.2,.12,.32]);if(k===4||k===9)for(let j=-5;j<=5;j++)points.white.push([j*2.5,.42,z,.27,.20,.27])}
   }
  }
  if(r.lighted)for(let z=-H+20;z<H;z+=54)for(const x of [-B/2-2,B/2+2]){points.edge.push([x,.25,z,.25,.18,.25]);bases.push([x,.11,z,.36,.20,.36])}
  if(r.lighted&&L>1200)for(let z=-H+130;z<H-130;z+=32){const k=Math.abs(z)>H-350?'warm':'edge';points[k].push([0,.104,z,.10,.033,.10])}
  instanced(q,new T.BoxGeometry(1,1,1),hard,bases);
  instanced(q,new T.BoxGeometry(1,1,1),paintWhite,paint);
  const geo=new T.SphereGeometry(1,6,5);
  for(const k of Object.keys(points))instanced(q,geo,lampMaterials[k],points[k]);
 }
 runways.forEach(drawRunway);
 buildRunwayGuidance(root,runways);
 if(mapped){buildMappedAirport(root,mapped,{footprint,apronMat,taxiMat,groundAt,primary,west,runways});makeAirport.weatherSurfaces.turf=turfMat;return}
 // Everything below is an illustrated terminal/apron/taxiway layout, not measured.
 const terminalRoot=decor;
 // Unmapped airports are explicitly SIM. Vary illustrative apron/stand capacity
 // by available runway scale without claiming a real airport gate count.
 const standIndices=primary.length<1800?[4,5,6]:primary.length<2700?[3,4,5,6,7]:[0,1,2,3,4,5,6,7,8],apronHalf=standIndices.length<9?450:710,terminalHalf=standIndices.length<9?330:465;
 // Taxiway network, sweeping corner arcs, hold bars, apron gate stand lead-ins.
 surfacePlane(terminalRoot,177,.043,0,38,3200*rzScale,taxiMat,12);
 for(const x of [158.8,195.2])add(yellowPaint,x,0,.20,3180*rzScale,.094);
 add(yellowPaint,177,0,.55,3200*rzScale,.105);
 function taxiLine(points,mat=yellow,width=.45,y=.105){
  for(let i=1;i<points.length;i++){const [x0,z0]=points[i-1],[x1,z1]=points[i],d=Math.hypot(x1-x0,z1-z0),ang=Math.atan2(x1-x0,z1-z0);const p=plane(terminalRoot,(x0+x1)*.5,y,(z0+z1)*.5,width,d+.05,mat);p.rotation.z=-ang}
 }
 for(const z of [-1340,-700,0,700,1340].map(z=>z*rzScale)){
  surfacePlane(terminalRoot,106,.041,z,155,34,taxiMat,12);
  surfacePlane(terminalRoot,152,.042,z,48,65,taxiMat,12);
  taxiLine([[29,z],[55,z],[142,z]]);for(const turn of [-1,1]){const path=[];for(let i=0;i<=16;i++){const a=i*Math.PI/32;path.push([142+35*Math.sin(a),z+turn*35*(1-Math.cos(a))])}taxiLine(path)}
  for(const xx of [49,51.2])add(yellowPaint,xx,z,.55,29);
  for(const xx of [53.4,55.6])for(let k=0;k<8;k++)add(yellowPaint,xx,z+(k-3.5)*3.6,.55,2.2);
  for(const side of [-1,1])add(yellowPaint,113,z+side*16,.32,125,.1,Math.PI/2);
 }
 surfacePlane(terminalRoot,350,.038,20,330,apronHalf*2,apronMat,8);
 // Concrete stand seams, equipment lanes, stand markings and pedestrian lanes.
 for(const j of standIndices){
  const z=-425+j*105;add(yellowPaint,337,z,125,.58,.115);
  for(let k=0;k<5;k++)add(yellowPaint,306+k*13,z-32,6,.27,.115);
  add(redPaint,350,z-46,174,.55,.12);
  add(whitePaint,439,z,1.0,8,.12);
  add(whitePaint,449,z,1.0,8,.12);
  for(let n=0;n<6;n++)add(whitePaint,444,z-3+n*1.2,6,.35,.12);
 }
 for(const x of [252,267,280])add(whitePaint,x,0,.35,apronHalf*1.88,.115);
 for(const x of [289,307,329])for(let z=-apronHalf+50;z<=apronHalf-50;z+=20)add(yellowPaint,x,z,.22,8,.119);
 for(const j of standIndices){const z=-425+j*105;for(const x of [378,412])add(redPaint,x,z,.29,62,.123);for(let q=0;q<5;q++)add(whitePaint,405+q*1.1,z+18,.55,7,.126)}

 for(let z=-apronHalf+55;z<apronHalf-30;z+=24)add(whitePaint,259.5,z,.4,9,.118);
 // Procedural, readable apron stand identifiers and stop zones.
 const standTex=tex(256,128,(c,w,h)=>{c.fillStyle='#6c736f';c.fillRect(0,0,w,h);c.strokeStyle='#e8c54b';c.lineWidth=5;c.strokeRect(7,7,w-14,h-14);c.fillStyle='#e9e5d3';c.font='bold 35px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText('STOP',w/2,h/2)});
 const standMat=new T.MeshBasicMaterial({map:standTex,polygonOffset:true,polygonOffsetFactor:-2});
 for(const j of standIndices){const z=-425+j*105;plane(terminalRoot,320,.13,z+5,9,5,standMat).rotation.z=Math.PI/2;for(let i=0;i<6;i++)add(yellowPaint,390+i*5,z-20,.65,8,.125,.70);add(yellowPaint,364,z,12,.38,.125);add(yellowPaint,376,z,12,.38,.125)}
 const geoPaint=new T.BoxGeometry(1,1,1);
 instanced(terminalRoot,geoPaint,paintWhite,whitePaint);instanced(terminalRoot,geoPaint,yellow,yellowPaint);instanced(terminalRoot,geoPaint,safetyRed,redPaint);
 // Elevated edge fixtures, blue taxiway and green center lamps, guard lights;
 // each color is one instanced draw call, not hundreds of individual lights.
 const lamps={edge:[],green:[],red:[],blue:[],warm:[],white:[]},supports=[];
 function lamp(k,x,y,z,s=.22){lamps[k].push([x,y,z,s,s*.72,s]);}
 for(const x of [156,198])for(let z=-1580*rzScale;z<=1580*rzScale;z+=40){lamp('blue',x,.22,z,.23);supports.push([x,.11,z,.20,.14,.20])}
 for(let z=-1540*rzScale;z<=1540*rzScale;z+=28)lamp('green',177,.098,z,.095);
 for(const z of [-1340,-700,0,700,1340].map(z=>z*rzScale)){
  for(const x of [46,155])for(const sd of [-1,1])lamp('warm',x,.26,z+sd*17.8,.27);
  for(let x=73;x<145;x+=18)lamp('green',x,.11,z,.12);
 }
 const fixtureGeo=new T.SphereGeometry(1,8,6);
 for(const k of Object.keys(lamps))instanced(terminalRoot,fixtureGeo,lampMaterials[k],lamps[k]);
 instanced(terminalRoot,new T.BoxGeometry(1,1,1),material(0x566469,.8),supports);
 // Wayfinding signs, runway designation and taxi IDs use reusable procedural sign textures.
 function sign(text,back,fg,x,z,rot=0,w=6,h=1.3){
  const tx=tex(256,64,(c,W,H)=>{c.fillStyle=back;c.fillRect(0,0,W,H);c.strokeStyle='#20272b';c.lineWidth=5;c.strokeRect(2,2,W-4,H-4);c.fillStyle=fg;c.font='bold 39px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText(text,W/2,H/2)});
  const o=mesh(terminalRoot,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tx,side:T.DoubleSide}),x,h*.5+.28,z);o.rotation.y=rot;box(terminalRoot,x,.15,z,w+.2,.2,.55,hard);
 }
 for(const [i,z] of [-1340,-700,0,700,1340].map(z=>z*rzScale).entries()){
  sign('A'+(i+1)+'  →','#e6bb36','#22272a',73,z-20,Math.PI/2,6);
  sign(primary.le+' / '+primary.he,'#b42c32','#f6f1e7',49,z-21,Math.PI/2,7);
 }
 // Terminal and concourse. Repeated structural modules, curtain glass, opaque floors,
 // layered roofs and covered passenger bridges. No external architectural reproduction.
 const frame=material(0xb6c4c6,.46,.3),wall=material(0xb8c6c9,.81),glass=material(0x2b5068,.25,.32),roof=material(0x405665,.6,.15),dark=material(0x38474f,.74),warmWall=material(0xbcae8b,.75);
 box(terminalRoot,520,2.1,0,121,4.2,terminalHalf*2,hard);box(terminalRoot,520,13,0,113,22,terminalHalf*2-30,wall);
 box(terminalRoot,520,25.1,0,142,2.2,terminalHalf*2-11,roof);box(terminalRoot,520,26.8,0,131,1.2,terminalHalf*2-22,frame);
 // Receding roof volumes create a stepped modern terminal profile rather than a flat cube.
 for(let z=-terminalHalf+90;z<=terminalHalf-90;z+=150){
  box(terminalRoot,521,29,z,112,5,139,roof);box(terminalRoot,521,32.1,z,122,1.2,143,frame);
  box(terminalRoot,520,34,z,93,2.6,13,glass);
  // Rooftop service equipment, glass skylights and a staggered ventilation bank.
  for(const x of [486,510,540,557]){box(terminalRoot,x,33.1,z+28,14,1.6,17,dark);box(terminalRoot,x,34,z+28,13.2,.3,16.2,frame);for(const sd of [-1,1])cyl(terminalRoot,x+sd*3.4,34.25,z+28,2.3,2.3,.32,roof,12)}
  for(let j=0;j<4;j++)box(terminalRoot,493+j*17,32.85,z-34,15,.25,24,glass);

 }
 const glazing=[],mullions=[],floors=[],roofFraming=[];
 for(const xx of [462,578])for(let z=-terminalHalf+21;z<=terminalHalf-21;z+=6){
  for(const y of [9.1,18.2])glazing.push([xx,y,z,.50,7.45,5.7]);
  mullions.push([xx+(xx===462?-.32:.32),13.4,z,.48,18,.26]);
 }
 for(const xx of [461.5,578.5])for(const yy of [4.8,13.55,22.7])floors.push([xx,yy,0,.53,.44,terminalHalf*2-37]);
 for(let z=-terminalHalf+15;z<=terminalHalf-15;z+=15)roofFraming.push([450,24.2,z,17,1.05,.55]);
 instanced(terminalRoot,new T.BoxGeometry(1,1,1),glass,glazing);instanced(terminalRoot,new T.BoxGeometry(1,1,1),frame,mullions);
 instanced(terminalRoot,new T.BoxGeometry(1,1,1),frame,floors);instanced(terminalRoot,new T.BoxGeometry(1,1,1),frame,roofFraming);
 const terminalName=tex(512,96,(c,w,h)=>{c.fillStyle='#e2e8e7';c.fillRect(0,0,w,h);c.fillStyle='#174e65';c.font='bold 48px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText((airport?.[0]||'SKY')+' • TERMINAL',w/2,h/2)});
 const logo=mesh(terminalRoot,new T.PlaneGeometry(55,10),new T.MeshBasicMaterial({map:terminalName,side:T.DoubleSide}),448,28.4,0);logo.rotation.y=-Math.PI/2;
 for(const i of standIndices){const z=-425+i*105;
  // Gate portico and boarding bridges with supported pivot, canopy, frames and accordion hood.
  box(terminalRoot,449,8.6,z,36,9.8,23,wall);box(terminalRoot,447,14.1,z,45,1.7,29,roof);
  box(terminalRoot,418,7.8,z,44,4.8,6.7,glass);box(terminalRoot,418,10.65,z,45,.86,7.9,frame);box(terminalRoot,418,5.1,z,45,.77,7.9,frame);
  for(let x=398;x<=436;x+=4.4)for(const zz of [z-3.55,z+3.55])box(terminalRoot,x,7.8,zz,.22,4.9,.25,frame);
  cyl(terminalRoot,406,2.56,z,1.0,1.1,4.8,frame);
  if(i===5){
   const movable=new T.Group();terminalRoot.add(movable);movable.name='G6 articulated jetbridge';
   function segment(width){const g=new T.Group();movable.add(g);box(g,0,0,0,1,3.2,width,glass);box(g,0,1.72,0,1,.25,width+.25,frame);box(g,0,-1.72,0,1,.25,width+.25,frame);return g}
   const tunnel=segment(3.5),head=segment(3.1),hood=box(movable,0,0,0,3.2,3.1,.9,dark),support=box(movable,0,2,0,.7,1,1.4,frame),bogie=new T.Group();movable.add(bogie);
   box(bogie,0,.52,0,3,.55,2.2,hard);for(const d of [-1,1]){const wheel=cyl(bogie,d*1.15,.42,0,.42,.42,.35,dark,12);wheel.rotation.z=Math.PI/2}
   gateScene={movable,tunnel,head,hood,support,bogie,tug:makePushbackTug(root),taxiMat,offset:decorOffset,side:decorSide,length:primary.length};poseBridge(0);poseTug(null);
  }else{box(terminalRoot,388,6.8,z,12,4.6,8.1,wall);box(terminalRoot,381.4,6.8,z,2.0,3.9,6.3,dark)}
  const gate=tex(128,64,(c,W,H)=>{c.fillStyle='#174e65';c.fillRect(0,0,W,H);c.font='bold 43px Arial';c.fillStyle='#f2ebe0';c.textAlign='center';c.textBaseline='middle';c.fillText('SIM '+(i+1),W/2,H/2)});
  const gp=mesh(terminalRoot,new T.PlaneGeometry(8,4),new T.MeshBasicMaterial({map:gate,side:T.DoubleSide}),424.1,14.7,z);gp.rotation.y=-Math.PI/2;
  // Static parked jet and ground equipment at every secondary gate.
  if(i%2===0||i===3){const variant=i===2?'B737-800':i===6?'A220':'A320';const p=buildAircraft(terminalRoot,.90,0xf0f1ef,variant);p.position.set(347,2.98,z);p.rotation.y=-Math.PI/2}
  box(terminalRoot,412,1.0,z+11,4,2,6,hard);box(terminalRoot,412,2.18,z+11,4.2,.36,6.2,roof);
  for(let k=0;k<3;k++){box(terminalRoot,392+k*4,1.12,z-12,3.4,1.8,3.3,k%2?warmWall:wall);box(terminalRoot,392+k*4,.23,z-12,4,.35,4,dark)}
 }
 // Tower: flared operations cab with wraparound glazing and distinctive overhang roof.
 const tower=material(0x9da8a5,.7);cyl(terminalRoot,686,18.4,-490,6.8,8.1,36.8,tower,12);
 cyl(terminalRoot,686,37,-490,13,7.5,8.4,frame,12);cyl(terminalRoot,686,43,-490,15.5,13.5,5.6,glass,12);
 cyl(terminalRoot,686,47,-490,17,17,1.8,roof,12);cyl(terminalRoot,686,49.2,-490,5.5,7,2.8,frame,12);cyl(terminalRoot,686,54,-490,.18,.3,8,frame);
 for(let j=0;j<12;j++){const a=j*Math.PI/6;box(terminalRoot,686+Math.sin(a)*14.2,43,-490+Math.cos(a)*14.2,.29,5,.29,frame)}
 // Hangar bays: ribbed doors, sloped side roof panels, service sheds and floodlight masts.
 for(let i=0;i<4;i++){const z=580+i*90;box(terminalRoot,570,12,z,90,24,70,wall);box(terminalRoot,570,25,z,96,3.2,73,roof);
  box(terminalRoot,523.8,11,z,1.7,20,53,dark);for(let j=0;j<11;j++)box(terminalRoot,522.8,11,z-25+j*5,.8,19.2,.23,frame);
  box(terminalRoot,521.8,20.5,z,.85,2,57,glass);box(terminalRoot,548,26.8,z,30,1.8,54,frame)
 }
 for(const z of [-650,-430,-210,10,230,450,650]){cyl(terminalRoot,285,10,z,.25,.55,20,frame,8);
  box(terminalRoot,285,20.1,z,7.8,.32,.55,frame);for(const x of [282,288])box(terminalRoot,x,19.9,z,.9,.7,1.4,lampMaterials.warm)
 }
 // Animated fictional traffic and ground-service scenery are built separately.
 // Actual runway geometry remains authoritative; actor routes are checked against it.
 buildAirportLife(root,terminalRoot,{runways,primary,footprint,decorOffset,decorSide,glass,roof,frame,hard,dark,wall,lampMaterials,rzScale});
 root.userData.landscapeOptions={footprint,west,decorOffset,decorSide,runways,primary,groundAt};
 buildLandscape(root,root.userData.landscapeOptions);
 makeAirport.weatherSurfaces.turf=turfMat;
// Small flare around the lamps at night/low visibility, using scene-scaled geometry for the actual fixtures.
 const glowTexture=tex(32,32,(c,w,h)=>{let q=c.createRadialGradient(16,16,0,16,16,16);q.addColorStop(0,'rgba(255,255,255,1)');q.addColorStop(.2,'rgba(255,255,255,.8)');q.addColorStop(.5,'rgba(255,255,255,.22)');q.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=q;c.fillRect(0,0,w,h)});
 const glows=[];function glowPoints(positions,c){let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));let m=new T.PointsMaterial({color:c,map:glowTexture,size:3.4,sizeAttenuation:false,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});let p=new T.Points(g,m);at.add(p);glows.push(m)}
 const gb=[];for(let z=-1580*rzScale;z<=1580*rzScale;z+=40){gb.push(decorOffset+decorSide*156,.25,decorSide*z,decorOffset+decorSide*198,.25,decorSide*z)}
 glowPoints(gb,0x5ea9f5);
 makeAirport.weatherSurfaces.terminalGlass=glass;makeAirport.weatherSurfaces.glows=glows;
}
function buildMappedAirport(root,m,opts){
 const {footprint,apronMat,taxiMat,groundAt,primary,west,runways}=opts, group=new T.Group();root.add(group);group.name='Geographic airport scenery';
 const lineMat=material(0xd2a535,.85),edgeMat=material(0x464a45,.91),wallMat=material(0x727b7d,.77),glassMat=material(0x203b4b,.42,.18),silver=material(0x68757d,.62,.18),tileRoof=material(0x805e4d,.9);
 const geo=(v,uv,mat,parent=group)=>{if(!v.length)return;const a=new T.BufferGeometry();a.setAttribute('position',new T.Float32BufferAttribute(v,3));a.setAttribute('uv',new T.Float32BufferAttribute(uv,2));a.computeVertexNormals();return mesh(parent,a,mat)};
 const av=[],au=[],tv=[],tu=[],mv=[],mu=[],sv=[],su=[],lights=[];
 const vert=(arr,uv,p,y)=>{arr.push(p.x,y,p.z);uv.push(p.x/8,p.z/8)};
 for(const poly of m.apron){
  const pts=poly.slice(0,-1),faces=T.ShapeUtils.triangulateShape(pts.map(p=>new T.Vector2(p.x,-p.z)),[]);
  for(const f of faces)for(const i of f){const p=pts[i];vert(av,au,p,groundAt(p.x,p.z)+.28)}
 }
 apronMat.side=T.DoubleSide;geo(av,au,apronMat);
 function strips(points,w,height,arr,uv,skipRunway=true){
  for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i],d=Math.hypot(a.x-b.x,a.z-b.z);if(d<.2)continue;
   const x=(a.x+b.x)/2,z=(a.z+b.z)/2;if(skipRunway&&footprint(x,z,1))continue;
   const dx=(b.z-a.z)/d*w/2,dz=-(b.x-a.x)/d*w/2;
   const v=[{x:a.x+dx,z:a.z+dz},{x:a.x-dx,z:a.z-dz},{x:b.x+dx,z:b.z+dz},{x:b.x-dx,z:b.z-dz}];
   for(const k of [0,1,2,2,1,3]){const p=v[k];vert(arr,uv,p,groundAt(p.x,p.z)+height)}
  }
 }
 for(const l of m.taxi){
  strips(l,35,.30,sv,su);strips(l,30,.34,tv,tu);strips(l,.42,.39,mv,mu);
  // Fill joins between segments so corners do not expose the ground.
  for(const q of l.slice(1,-1)){if(footprint(q.x,q.z,20))continue;for(let j=0;j<12;j++){const a=j*Math.PI/6,b=(j+1)*Math.PI/6;for(const p of [q,{x:q.x+15*Math.cos(a),z:q.z+15*Math.sin(a)},{x:q.x+15*Math.cos(b),z:q.z+15*Math.sin(b)}])vert(tv,tu,p,groundAt(p.x,p.z)+.34)}}
  for(let i=1;i<l.length;i++){const a=l[i-1],b=l[i],d=Math.hypot(b.x-a.x,b.z-a.z);if(d<28)continue;for(let v=18;v<d-7;v+=48)for(const k of [-1,1]){const x=mix(a.x,b.x,v/d)+k*(b.z-a.z)/d*16.7,z=mix(a.z,b.z,v/d)-k*(b.x-a.x)/d*16.7;if(!footprint(x,z,10)&&!m.apron.some(p=>SkyAirportDetail.contains({x,z},p)))lights.push([x,groundAt(x,z)+.54,z,.22,.24,.22])}}
 }
 edgeMat.side=T.DoubleSide;geo(sv,su,edgeMat);instanced(group,new T.SphereGeometry(1,6,5),new T.MeshBasicMaterial({color:0x387abf}),lights.slice(0,2000));
 strips(m.stand,.65,.43,mv,mu,false);
 // All mapped parking positions are visible; node-only stops use a small ring rather
 // than an invented aircraft lead-in. Apron data can be incomplete.
 for(const s of m.stands||[]){const p=s.points.at(-1);if(!p||footprint(p.x,p.z,8))continue;strips(s.points,.55,.43,mv,mu,false);const n=12;for(let i=0;i<n;i++){const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n;strips([{x:p.x+2.5*Math.cos(a),z:p.z+2.5*Math.sin(a)},{x:p.x+2.5*Math.cos(b),z:p.z+2.5*Math.sin(b)}],.30,.45,mv,mu,false)}}taxiMat.side=lineMat.side=T.DoubleSide;geo(tv,tu,taxiMat);geo(mv,mu,lineMat);
 const windowPanels=[],frames=[],bands=[],cornices=[];
 // Terminal footprints follow mapped outline; heights and facade art are estimated.
 for(const b of m.terminal){
  const pts=b.points.slice(0,-1),shape=new T.Shape(pts.map(p=>new T.Vector2(p.x,-p.z))),base=pts.reduce((n,p)=>n+groundAt(p.x,p.z),0)/pts.length+.2;
  const g=new T.ExtrudeGeometry(shape,{depth:b.height,bevelEnabled:false,curveSegments:1});g.rotateX(-Math.PI/2);g.translate(0,base,0);
  const roof=b.name.includes('Terminal 3')?silver:tileRoof;mesh(group,g,[roof,wallMat]);
  // Roof edge trim, layered facade and shaded glazing; not a surveyed facade.
  for(let i=1;i<b.points.length;i++){const a=b.points[i-1],q=b.points[i],d=Math.hypot(q.x-a.x,q.z-a.z);if(d<3)continue;const ang=Math.atan2(q.x-a.x,q.z-a.z),x=(a.x+q.x)/2,z=(a.z+q.z)/2;
   cornices.push([x,base+b.height-.45,z,2.5,.9,d,ang]);bands.push([x,base+b.height*.63,z,1.5,.95,d,ang]);bands.push([x,base+2.2,z,1.3,1.25,d,ang]);
  }
  // Repeated rooftop light wells inside the footprint, bounded for mobile.
  if(b.name.includes('Terminal 3'))for(let x=Math.min(...pts.map(p=>p.x))+14;x<Math.max(...pts.map(p=>p.x))-14;x+=44)for(let z=Math.min(...pts.map(p=>p.z))+14;z<Math.max(...pts.map(p=>p.z))-14;z+=38)if(SkyAirportDetail.contains({x,z},b.points)&&[[9,7],[-9,7],[9,-7],[-9,-7]].every(([a,b1])=>SkyAirportDetail.contains({x:x+a,z:z+b1},b.points)))cornices.push([x,base+b.height+.45,z,16,.9,10,0]);
  for(let i=1;i<b.points.length;i++){
   const a=b.points[i-1],q=b.points[i],d=Math.hypot(a.x-q.x,a.z-q.z);if(d<7)continue;
   const ang=Math.atan2(q.x-a.x,q.z-a.z),n=Math.ceil(d/8);
   for(let j=0;j<n;j++){const f=(j+.5)/n,x=mix(a.x,q.x,f),z=mix(a.z,q.z,f);windowPanels.push([x,base+b.height*.47,z,.95,4.8,d/n*.82,ang]);windowPanels.push([x,base+b.height*.79,z,.95,3.5,d/n*.82,ang]);frames.push([x,base+b.height*.54,z,1.10,b.height*.80,.30,ang])}
  }
 }
 instanced(group,new T.BoxGeometry(1,1,1),glassMat,windowPanels);instanced(group,new T.BoxGeometry(1,1,1),silver,frames);instanced(group,new T.BoxGeometry(1,1,1),wallMat,bands);instanced(group,new T.BoxGeometry(1,1,1),silver,cornices);
 const fixedBridge=[];
 for(const l of m.bridges)for(let i=1;i<l.length;i++){const a=l[i-1],b=l[i],d=Math.hypot(a.x-b.x,a.z-b.z);if(d<2||d>100)continue;fixedBridge.push([(a.x+b.x)/2,groundAt(a.x,a.z)+6,(a.z+b.z)/2,4.2,3.9,d,Math.atan2(b.x-a.x,b.z-a.z)])}
 instanced(group,new T.BoxGeometry(1,1,1),glassMat,fixedBridge);
 if(m.routes.length){
 const gateRoot=new T.Group(),theta=Math.PI/2-m.h;gateRoot.rotation.y=theta;const origin=SkyAirportDetail.toWorld(m,0,0);gateRoot.position.set(origin.x,0,origin.z);root.add(gateRoot);
 const anchor=m.bridge.length?SkyAirportDetail.toLocal(m,m.bridge.at(-1)):{x:396,z:100},floor=terrainY(m.gate.x,m.gate.z);gateRoot.position.y=floor;
 const frame=material(0xb8c2c1,.44,.25),dark=material(0x2d383b,.80);
 const movable=new T.Group();gateRoot.add(movable);movable.name='SIM movable jetbridge';movable.visible=!m.remote;
 function section(width){const g=new T.Group();movable.add(g);box(g,0,0,0,1,3.2,width,glassMat);box(g,0,1.72,0,1,.25,width+.25,frame);box(g,0,-1.72,0,1,.25,width+.25,frame);
  for(const side of [-1,1]){box(g,0,-1.05,side*width*.51,1,.9,.12,frame);box(g,0,.95,side*width*.51,1,.12,.12,frame);for(let i=0;i<8;i++)box(g,-.46+i*.13,.1,side*width*.515,.012,2.3,.11,frame)}return g}
 const tunnel=section(3.8),head=section(3.3),hood=box(movable,0,0,0,3.2,3.1,.9,dark),support=box(movable,0,2,0,.7,1,1.4,frame),bogie=new T.Group();movable.add(bogie);
 box(bogie,0,.52,0,3,.55,2.2,dark);for(const d of [-1,1]){const wheel=cyl(bogie,d*1.15,.42,0,.42,.42,.35,dark,12);wheel.rotation.z=Math.PI/2}
 // A fixed boarding portal connects the mapped building to the articulated corridor.
 if(!m.remote){box(gateRoot,anchor.x,7.8,anchor.z,5,4.8,5.5,glassMat);box(gateRoot,anchor.x,10.4,anchor.z,6,1,6,frame);cyl(gateRoot,anchor.x,3.8,anchor.z,.85,1,7.5,frame);}
 // A bounded playable stand pad covers missing pavement strips, not terminal walls.
 if(!m.generic){const pad=plane(gateRoot,291,.31,100,154,75,apronMat);const uv=pad.geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*19,uv.getY(i)*9);uv.needsUpdate=true;}
 const gateSign=tex(256,96,(c,w,h)=>{c.fillStyle='#174e65';c.fillRect(0,0,w,h);c.fillStyle='#f3efde';c.font='bold 43px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText(m.label||'T3 • SIM',w/2,h/2)});
 const sign=mesh(gateRoot,new T.PlaneGeometry(8,3),new T.MeshBasicMaterial({map:gateSign,side:T.DoubleSide}),anchor.x-3,11.5,anchor.z);sign.rotation.y=-Math.PI/2;
 // Painted stop box and stand guidance identify the playable parking position.
 plane(gateRoot,353,.45,100,10,1.1,lineMat);for(const z of [70,130])plane(gateRoot,335,.44,z,74,.35,lineMat);
 const red=material(0x9b4034,.92),white=material(0xc4c8bd,.9);for(const z of [67,133]){plane(gateRoot,314,.44,z,84,.55,red);for(let x=276;x<355;x+=5)plane(gateRoot,x,.45,z+1.1,2.5,.30,white)}
 for(const z of [71,129])for(let x=280;x<345;x+=10)plane(gateRoot,x,.45,z,4,.22,white);
 for(let i=0;i<3;i++){const x=352+i*5;box(gateRoot,x,1,132,3.6,1.8,3.4,i%2?frame:wallMat);box(gateRoot,x,.2,132,4,.3,4,dark);for(const dx of [-1.15,1.15])for(const z of [130.35,133.65]){const w=cyl(gateRoot,x+dx,.4,z,.38,.38,.28,dark,10);w.rotation.x=Math.PI/2}}
 const bus=new T.Group();gateRoot.add(bus);bus.position.set(285,0,134);box(bus,0,1.55,0,9.6,2.3,3,wallMat);box(bus,-.2,2.25,0,8,1.1,3.06,glassMat);box(bus,0,2.78,0,9.7,.18,3.1,frame);
 for(const x of [-3.3,3.3])for(const z of [-1.55,1.55]){const w=cyl(bus,x,.58,z,.56,.56,.36,dark,12);w.rotation.x=Math.PI/2}

 gateScene={mapped:m,offset:0,side:1,length:primary.length,label:m.label||'T3 SIM',remote:!!m.remote,anchor:{x:anchor.x,y:7.8,z:anchor.z},movable,tunnel,head,hood,support,bogie,tug:makePushbackTug(root),taxiMat};poseBridge(0);poseTug(null);
 }
 // Keep neighborhood geometry off mapped airside surfaces. Real coordinates are decorative.
 const environment=buildMappedEnvironment(root,m,{footprint,groundAt,apronMat,taxiMat});
 const polygons=[...m.apron,...m.terminal.map(b=>b.points),...environment.buildings.map(b=>b.points),...m.environment.parking,...m.environment.water],bounds=polygons.map(p=>({p,x0:Math.min(...p.map(q=>q.x)),x1:Math.max(...p.map(q=>q.x)),z0:Math.min(...p.map(q=>q.z)),z1:Math.max(...p.map(q=>q.z))}));
 const roadBounds=m.environment.roads.map(a=>({points:a.points,x0:Math.min(...a.points.map(q=>q.x)),x1:Math.max(...a.points.map(q=>q.x)),z0:Math.min(...a.points.map(q=>q.z)),z1:Math.max(...a.points.map(q=>q.z))}));
 const noBuilding=(x,z,pad=0)=>footprint(x,z,pad)||bounds.some(b=>x>b.x0-pad&&x<b.x1+pad&&z>b.z0-pad&&z<b.z1+pad)||roadBounds.some(a=>SkyAirportDetail.inBounds(a,x,z,pad+8)&&SkyAirportDetail.padded({x,z},a.points,pad+8,false));
 root.userData.landscapeOptions={footprint:noBuilding,west,decorOffset:0,decorSide:1,runways,primary,groundAt};buildLandscape(root,root.userData.landscapeOptions);
 makeAirport.weatherSurfaces.terminalGlass=glassMat;
 root.userData.airportDetail=m;
}

// Actual public OSM footprints & road alignments, with illustrative textures and simulated life.
function buildMappedEnvironment(root,m,opt){
 const {footprint,groundAt}=opt,e=m.environment,plan=SkyAirportDetail.environmentPlan(m,footprint),g=new T.Group();root.add(g);g.name='Mapped airport environment';
 const life=root.userData.mappedLife={moving:[],actors:[],beacons:[],pools:[],time:0,last:null,counts:{}};
 const shadowGeometry=new T.BufferGeometry();shadowGeometry.setAttribute("position",new T.Float32BufferAttribute([],3));const sunShadow=new T.MeshBasicMaterial({color:0x26313b,transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
 const shadows=mesh(g,shadowGeometry,sunShadow);shadows.name='Building sunlight shadows';life.moving.push(shadows);shadows.visible=false;
 life.sunShadows={object:shadows,mat:sunShadow,polygons:[...m.terminal,...plan.buildings],groundAt,key:''};
 const concrete=material(0x747a76,.9),roadMat=material(0x45494a,.94),paint=material(0xc2c2a8,.92),waterMat=material(0x42695e,.69,.12),glass=material(0x294c60,.42,.18),steel=material(0x66717a,.68),white=material(0xc6c9c3,.77),black=material(0x222b30,.91),yellow=material(0xd19c38,.72),blue=material(0x37677c,.7),amber=new T.MeshBasicMaterial({color:0xffbd46,toneMapped:false});
 const bins=new Map();
 const quad=(mat,a,b,c,d)=>{let v=bins.get(mat);if(!v){v=[];bins.set(mat,v)}v.push(...a,...b,...c,...a,...c,...d)};
 const tri=(mat,a,b,c)=>{let v=bins.get(mat);if(!v){v=[];bins.set(mat,v)}v.push(...a,...b,...c)};
 const xyz=(p,h)=>[p.x,groundAt(p.x,p.z)+h,p.z];
 const safe=(p,r=4)=>!footprint(p.x,p.z,r)&&!m.terminal.some(b=>SkyAirportDetail.padded(p,b.points,r,true));
 const apron=p=>m.apron.some(a=>SkyAirportDetail.contains(p,a));
 const strip=(a,b,w,mat,h)=>{const d=Math.hypot(b.x-a.x,b.z-a.z);if(d<.1)return;const dx=(b.z-a.z)/d*w/2,dz=-(b.x-a.x)/d*w/2;quad(mat,xyz({x:a.x+dx,z:a.z+dz},h),xyz({x:a.x-dx,z:a.z-dz},h),xyz({x:b.x-dx,z:b.z-dz},h),xyz({x:b.x+dx,z:b.z+dz},h))};
 const surface=(poly,mat,h)=>{const a=poly.slice(0,-1);if(a.length<3||a.some(p=>!safe(p,4)||apron(p)))return false;for(const f of T.ShapeUtils.triangulateShape(a.map(p=>new T.Vector2(p.x,-p.z)),[]))tri(mat,...f.map(i=>xyz(a[i],h)));return true};
 for(const p of e.water)surface(p,waterMat,.045);
 const cars=[],windows=[],trees=[],crowns=[],posts=[],lamps=[];
 for(const p of e.parking){
  if(!surface(p,concrete,.12))continue;
  const x0=Math.min(...p.map(q=>q.x))+4,x1=Math.max(...p.map(q=>q.x))-4,z0=Math.min(...p.map(q=>q.z))+5,z1=Math.max(...p.map(q=>q.z))-5;
  // Car rows and painted bays on the actual parking footprint; occupancy is fictional.
  for(let x=x0;x<x1&&cars.length<220;x+=3.1)for(let z=z0;z<z1&&cars.length<220;z+=13){
   const a={x,z},b={x,z:z+4.6};if(![a,b,{x:x+2.5,z:z+4.6},{x:x+2.5,z}].every(q=>SkyAirportDetail.contains(q,p)))continue;
   strip(a,b,.105,paint,.15);if(Math.round(x+z)%4!==0)cars.push([x+1.25,groundAt(x,z)+.80,z+2.3,1.9,1.30,4.2,0])
  }
 }
 const roadCount={count:0},streetLamps=[];
 for(const r of e.roads){const w=r.kind===3?13:r.kind===2?8:5.8;
  for(let i=1;i<r.points.length;i++){const a=r.points[i-1],b=r.points[i],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/14));for(let k=0;k<n;k++){
   const f=k/n,q=(k+1)/n,u={x:mix(a.x,b.x,f),z:mix(a.z,b.z,f)},v={x:mix(a.x,b.x,q),z:mix(a.z,b.z,q)};
   if(!safe(u,w*.55)||!safe(v,w*.55)||apron(u)||apron(v))continue;
   strip(u,v,w,roadMat,.16);if(r.kind>1&&(k%2===0))strip(u,v,.17,paint,.185);roadCount.count++;
   if(r.kind>1&&roadCount.count%4===0&&streetLamps.length<1200){
    const d=Math.max(.1,Math.hypot(v.x-u.x,v.z-u.z)),sign=roadCount.count%8===0?-1:1,x=(u.x+v.x)*.5+sign*(v.z-u.z)/d*(w*.55+1),z=(u.z+v.z)*.5-sign*(v.x-u.x)/d*(w*.55+1);
    if(safe({x,z},3)&&!apron({x,z}))streetLamps.push([x,groundAt(x,z)+8,z]);
   }
  }}
 }
 const wall=[material(0x9b9b91,.84),material(0x858f91,.78),material(0x8b9495,.8)],roof=[material(0x886654,.86),material(0x667782,.79),material(0x57656f,.74)];
 for(const b of plan.buildings){
  const a=b.points.slice(0,-1),h=b.height,kind=b.kind;
  if(a.length<3)continue;
  const base=a.reduce((n,p)=>n+groundAt(p.x,p.z),0)/a.length+.08;
  for(const f of T.ShapeUtils.triangulateShape(a.map(p=>new T.Vector2(p.x,-p.z)),[]))tri(roof[kind],...f.map(i=>[a[i].x,base+h,a[i].z]));
  for(let i=0;i<a.length;i++){const p=a[i],q=a[(i+1)%a.length],d=Math.hypot(q.x-p.x,q.z-p.z);if(d<.1)continue;
   quad(wall[kind],[p.x,base,p.z],[q.x,base,q.z],[q.x,base+h,q.z],[p.x,base+h,p.z]);
   if(d>9&&kind!==0)for(let j=0;j<Math.ceil(d/6);j++){
    const f=(j+.5)/Math.ceil(d/6),x=mix(p.x,q.x,f),z=mix(p.z,q.z,f),angle=Math.atan2(q.x-p.x,q.z-p.z);
    for(let y=3.2;y<h-1.5;y+=3.7)windows.push([x,base+y,z,.28,1.8,Math.min(4.9,d/Math.ceil(d/6)*.82),angle])
   }
  }
 }
 for(const row of e.trees)for(let i=1;i<row.length;i++){const a=row[i-1],b=row[i],d=Math.hypot(b.x-a.x,b.z-a.z);for(let v=7;v<d&&trees.length<480;v+=12){
  const p={x:mix(a.x,b.x,v/d),z:mix(a.z,b.z,v/d)};if(!safe(p,5)||apron(p)||m.taxi.some(l=>SkyAirportDetail.padded(p,l,23,false)))continue;const y=groundAt(p.x,p.z),h=4.1+(trees.length%4)*.57;
  trees.push([p.x,y+h*.43,p.z,.31,h*.86,.31]);crowns.push([p.x,y+h,p.z,2.4,1.5,2.2,(trees.length%7)*.64]);
 }}
 // Floodlights around occupied stands (illustrative fixtures, not actual positions).
 const poolTex=tex(64,64,(c,w,h)=>{const a=c.createRadialGradient(32,32,0,32,32,32);a.addColorStop(0,'#fff2bb77');a.addColorStop(.5,'#ffe6aa28');a.addColorStop(1,'#ffeeaa00');c.fillStyle=a;c.fillRect(0,0,w,h)});
 const poolMat=new T.MeshBasicMaterial({map:poolTex,transparent:true,depthWrite:false,opacity:0,blending:T.AdditiveBlending,toneMapped:false});
 const shadowMat=new T.MeshBasicMaterial({color:0x182025,transparent:true,opacity:.24,depthWrite:false});
 for(const [i,p] of plan.stands.entries()){
  // Decorative parked aircraft at selected mapped stand positions, never real traffic tracking.
  const v=buildAircraft(g,.86,i%3===0?0xe2e6df:i%3===1?0xe9e7e0:0xdce2e7,'A320');v.name='Parked airliner SIM';v.position.set(p.x,groundAt(p.x,p.z)+3.31*.86,p.z);v.rotation.y=-p.h;
  const sh=plane(g,p.x,groundAt(p.x,p.z)+.46,p.z,31,29,shadowMat);sh.rotation.z=p.h;
  // The stand line and service equipment stay outside the reserved player route.
  const a={x:p.x+Math.sin(p.h)*18,z:p.z-Math.cos(p.h)*18},b={x:p.x-Math.sin(p.h)*23,z:p.z+Math.cos(p.h)*23};
  strip(a,b,.35,paint,.42);
  const q={x:p.x+Math.cos(p.h)*27,z:p.z+Math.sin(p.h)*27};
  if(safe(q,6)&&apron(q)){const y=groundAt(q.x,q.z);posts.push([q.x,y+7.5,q.z,.28,15,.28]);lamps.push([q.x,y+15,q.z,3.4,.55,1.3]);const light=plane(g,q.x,y+.45,q.z,46,46,poolMat);life.pools.push(light)}
 }
 // Low-cost equipment with wheel hubs, cab glass, metal racks and flashers.
 function vehicle(kind){
  const v=new T.Group();g.add(v);const bus=kind===0,fuel=kind===1,cargo=kind===2,L=bus?10.8:fuel?8.3:cargo?6.8:4.9,W=bus?2.55:2.2,H=bus?3.0:2.45,body=bus?white:fuel?white:cargo?blue:yellow;
  box(v,0,.79,0,W,.62,L,body);box(v,0,H*.57,-L*.31,W,H*.75,L*.33,body);box(v,0,H*.79,-L*.48,W*.84,.65,.07,glass);
  for(const sign of [-1,1]){box(v,sign*W*.51,H*.78,-L*.30,.06,.68,L*.20,glass);for(const z of [-L*.34,L*.33]){const w=cyl(v,sign*W*.49,.47,z,.47,.47,.29,black,12);w.rotation.z=Math.PI/2;const hub=cyl(v,sign*W*.57,.47,z,.23,.23,.06,steel,9);hub.rotation.z=Math.PI/2}}
  if(bus){box(v,0,1.89,L*.12,W,1.97,L*.66,white);for(const sign of [-1,1])for(let i=0;i<6;i++)box(v,sign*W*.51,2.18,-L*.11+i*L*.092,.07,.89,L*.077,glass)}
  else if(fuel){const tank=cyl(v,0,1.65,L*.12,.86,.86,L*.55,white,14);tank.rotation.x=Math.PI/2;for(const z of [0,L*.28]){const r=cyl(v,0,1.65,z,.89,.89,.12,yellow,14);r.rotation.x=Math.PI/2}}
  else if(cargo){box(v,0,1.67,L*.15,W,1.48,L*.53,white);for(let i=0;i<5;i++)box(v,0,1.7+i*.14,L*.421,W*.91,.035,.07,steel)}
  else {box(v,0,1.18,L*.19,W,.58,L*.52,yellow);box(v,0,1.54,L*.24,W,.12,L*.49,steel)}
  for(const sign of [-1,1]){box(v,sign*.67,1.01,-L*.501,.24,.20,.05,white);box(v,sign*.67,.95,L*.502,.24,.2,.05,amber)}
  const beacon=box(v,0,H+.10,-L*.31,.30,.19,.25,amber);life.beacons.push(beacon);life.moving.push(v);
  return {v,beacon}
 }
 const paths=[...plan.apronPaths.slice(0,7),...plan.roadPaths.slice(0,7)];
 for(const [i,path] of paths.entries()){
  const {v,beacon}=vehicle(i%4),pose=SkyAirportDetail.shuttle(path,i*21);v.position.set(pose.x,groundAt(pose.x,pose.z)+.2,pose.z);v.rotation.y=-pose.h;
  life.actors.push({v,beacon,path,speed:i<7?4.5:7.2,phase:i*21,groundAt});batchStatic(v,new Set([beacon]),true);
 }
 // Merge geometric surfaces by material, not by individual building, to keep mobile draw calls bounded.
 for(const [mat,v] of bins){if(!v.length)continue;const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.computeVertexNormals();mat.side=T.DoubleSide;mesh(g,geo,mat)}
 const windowMat=glass.clone();windowMat.emissive.set(0xffcf88);windowMat.emissiveIntensity=0;life.cityWindows=windowMat;
 instanced(g,new T.BoxGeometry(1,1,1),windowMat,windows);
 const streetGeo=new T.BufferGeometry();streetGeo.setAttribute('position',new T.Float32BufferAttribute(streetLamps.flat(),3));
 const streetMat=new T.PointsMaterial({color:0xffd39a,size:8,map:poolTex,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
 const street=new T.Points(streetGeo,streetMat);street.name='Mapped road lights SIM';street.visible=false;g.add(street);life.street={object:street,mat:streetMat};
 // Parked cars have a body, glass cabin, roof, tyres and lamps rather than solid boxes.
 const colorCar=[0x879ba8,0xd5d9d2,0x464f58,0x8b5651,0xb7b3a5],bodyCars=[],cabins=[],tops=[],tyres=[],fronts=[],backs=[];
 for(const [i,q] of cars.entries()){
  const [x,y,z,w,h,d]=q,c=colorCar[i%5];bodyCars.push([x,y-.20,z,w*.53,.40,d*.51,0,c]);cabins.push([x,y+.28,z-.12,w*.407,.41,d*.27,0]);tops.push([x,y+.52,z-.13,w*.37,.14,d*.24,0,c]);
  for(const side of [-1,1])for(const zz of [-d*.32,d*.32])tyres.push([x+side*w*.44,y-.55,z+zz,.18,.28,.28]);
  for(const side of [-1,1]){fronts.push([x+side*w*.34,y-.12,z-d*.472,.25,.13,.04]);backs.push([x+side*w*.34,y-.12,z+d*.472,.25,.13,.04])}
 }
 const tint=(mesh,arr)=>{if(mesh){arr.forEach((q,i)=>mesh.setColorAt(i,new T.Color(q[7])));mesh.instanceColor.needsUpdate=true}};
 // One low-poly rounded geometry per batch; all vehicles share it.
 const roundedCar=new T.SphereGeometry(1,12,8);tint(instanced(g,roundedCar,white.clone(),bodyCars),bodyCars);
 instanced(g,new T.SphereGeometry(1,12,8),glass,cabins);tint(instanced(g,new T.SphereGeometry(1,10,6),white.clone(),tops),tops);
 const wheelGeo=new T.CylinderGeometry(1,1,1,10);wheelGeo.rotateZ(Math.PI/2);instanced(g,wheelGeo,black,tyres);
 instanced(g,new T.BoxGeometry(1,1,1),white,fronts);instanced(g,new T.BoxGeometry(1,1,1),material(0x842f27,.66),backs);
 instanced(g,new T.CylinderGeometry(.75,1,1,6),material(0x786747,.95),trees);
 const foliage=[];for(const [i,q] of crowns.entries()){const [x,y,z,w,h,d]=q;for(let j=0;j<3;j++){const a=j*Math.PI*2/3+i*.71;foliage.push([x+Math.cos(a)*w*.40,y+(j%2)*.51,z+Math.sin(a)*d*.40,w*.74,h*(.74+(i%5)*.05),d*.71,a,[0x365b37,0x486f3c,0x385f36,0x5f7e41][(i+j)%4]])}}
 tint(instanced(g,new T.IcosahedronGeometry(1,2),material(0xffffff,.96),foliage),foliage);
 instanced(g,new T.CylinderGeometry(.7,1,1,8),steel,posts);instanced(g,new T.BoxGeometry(1,1,1),white,lamps);
 life.poolMat=poolMat;life.counts={buildings:plan.buildings.length,roads:roadCount.count,trees:trees.length,parkedCars:cars.length,parkedAircraft:plan.stands.length,vehicles:life.actors.length};
 return plan
}
function updateProjectedShadows(life,dir,sunlight,cloud){
 const a=life?.sunShadows;if(!a||!dir)return;
 a.object.visible=sunlight>.10&&dir.y>.10;a.mat.opacity=clamp(sunlight*(1-cloud*.78)*.31,0,.31);
 if(!a.object.visible)return;
 const dx=-dir.x/Math.max(.18,dir.y),dz=-dir.z/Math.max(.18,dir.y),key=Math.round(dx*12)+'/'+Math.round(dz*12);if(a.key===key)return;a.key=key;
 const v=[];
 for(const b of a.polygons){const p=b.points,n=p.length-1,h=b.height;let area=0;for(let i=0;i<n;i++)area+=p[i].x*p[i+1].z-p[i].z*p[i+1].x;
  const sign=area>=0?1:-1;
  for(let i=0;i<n;i++){const A=p[i],B=p[i+1],ex=B.x-A.x,ez=B.z-A.z;if((ez*dx-ex*dz)*sign<=0)continue;
   const len=Math.min(110,h*Math.hypot(dx,dz)),k=len/Math.max(.0001,Math.hypot(dx,dz)),C={x:B.x+dx*k,z:B.z+dz*k},D={x:A.x+dx*k,z:A.z+dz*k};
   for(const q of [A,B,C,A,C,D])v.push(q.x,a.groundAt(q.x,q.z)+.51,q.z);
  }
 }
 const geo=a.object.geometry;geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.computeBoundingSphere();
}
function updateMappedEnvironment(t){
 const life=airportRoot?.userData.mappedLife;if(!life)return;
 if(airportRoot.visible===false||freeSector||routeSession?.phase==='cruise'){life.last=t;return}
 const dt=life.last===null?0:clamp((t-life.last)/1000,0,.2);life.last=t;if(!paused)life.time+=dt;
 for(const a of life.actors){const q=SkyAirportDetail.shuttle(a.path,a.phase+life.time*a.speed);a.v.position.set(q.x,a.groundAt(q.x,q.z)+.20,q.z);a.v.rotation.y=-q.h;a.v.visible=!state||Math.hypot(q.x-state.x,q.z-state.z)>32;a.beacon.visible=(life.time*2+a.phase)%1<.48}
 life.poolMat.opacity=(1-weatherSun)*.64;const darkness=cityNight(weatherSun);if(life.street){life.street.object.visible=darkness>.015;life.street.mat.opacity=darkness*.9;}if(life.cityWindows)life.cityWindows.emissiveIntensity=darkness*.46;updateProjectedShadows(life,sky?.material.uniforms.sunDir.value,weatherSun,skyArt.coverage)
}

// Artist-built surroundings; layouts are not cadastral or surveyed building data.
// Continuous surface sample matches PlaneGeometry's triangle split; not a change to flight physics.
function buildLandscape(root,{footprint,west,decorOffset,decorSide,runways,primary,groundAt}){
 const g=new T.Group();root.add(g);g.name='Landscape';root.userData.landscapeGroup=g;
 const tropical=Math.abs(airport?.[4]||0)<28,cover=root.userData.cover;
 const coverAt=(x,z)=>{if(!cover)return 0;const loc=N.geo(layout,x,z);return cover.at(loc.lat,loc.lon)};
 const landAllowed=(x,z)=>{const c=coverAt(x,z);return c!==8&&c!==9&&c!==10&&c!==7};
 const safe=(x,z,p=0)=>x>west+p&&landAllowed(x,z)&&(!terrainField||terrainField.source==='DEM offline kasar'||((coverAt(x,z)>0||absoluteTerrain(x,z)>-3)&&Math.abs(terrainY(x+40,z)-terrainY(x-40,z))<22&&Math.abs(terrainY(x,z+40)-terrainY(x,z-40))<22))&&!footprint(x,z,p+95)&&!(Math.abs(x-(decorOffset+decorSide*430))<560+p&&Math.abs(z)<1700+p);
 const rndColor=a=>a[Math.floor(rnd()*a.length)];
 const batches=new Map();
 const add=(name,x,y,z,w,h,d,a=0,c=0xffffff)=>{
  if(!batches.has(name))batches.set(name,[]);batches.get(name).push([x,y,z,w,h,d,a,c])
 };
 const emit=(name,geo,mat)=>{
  const items=batches.get(name)||[],m=instanced(g,geo,mat,items);
  if(m){items.forEach((p,i)=>m.setColorAt(i,new T.Color(p[7])));m.instanceColor.needsUpdate=true;m.name='Landscape '+name;return m}
 };
 // Roof tiles and wall textures are original canvas artwork, at a mobile-friendly resolution.
 const roofTex=tex(256,256,(c,w,h)=>{
  c.fillStyle='#bab5ac';c.fillRect(0,0,w,h);
  for(let y=0;y<h;y+=16){for(let x=-16;x<w;x+=24){const xx=x+(y/16%2)*12,v=115+Math.floor(rnd()*55);c.fillStyle='rgb('+v+','+v+','+v+')';c.fillRect(xx,y,23,15);c.fillStyle='#4c49484f';c.fillRect(xx,y+13,23,2);c.fillStyle='#f3eade45';c.fillRect(xx+1,y+1,21,2)}}
  for(let i=0;i<1200;i++){c.fillStyle=i%2?'#11111117':'#ffffff1d';c.fillRect(rnd()*w,rnd()*h,1+rnd()*2,1+rnd()*2)}
 });
 const houseTex=tex(256,128,(c,w,h)=>{
  c.fillStyle='#e6dfcd';c.fillRect(0,0,w,h);
  for(let i=0;i<1200;i++){c.fillStyle=i%2?'#8c877413':'#ffffff38';c.fillRect(rnd()*w,rnd()*h,1+rnd()*4,1)}
  c.fillStyle='#babab1';c.fillRect(0,112,w,16);c.fillStyle='#807c70';c.fillRect(0,111,w,2);
  for(const x of [29,102,176]){c.fillStyle='#9b9d8d';c.fillRect(x-3,32,47,53);c.fillStyle='#e9e0c8';c.fillRect(x,34,41,48);let gg=c.createLinearGradient(x,34,x+41,82);gg.addColorStop(0,'#8598a2');gg.addColorStop(.51,'#536b78');gg.addColorStop(1,'#223749');c.fillStyle=gg;c.fillRect(x+3,38,35,41);c.fillStyle='#c8c9bb';c.fillRect(x+19,37,3,43);c.fillRect(x+3,57,35,2);c.fillStyle='#827e70';c.fillRect(x-4,82,49,3)}
  c.fillStyle='#989986';c.fillRect(0,13,w,3);
 });
 const officeTex=tex(128,128,(c,w,h)=>{
  c.fillStyle='#c0c3bd';c.fillRect(0,0,w,h);
  for(let y=0;y<h;y+=32){for(let x=0;x<w;x+=32){const gg=c.createLinearGradient(x,y,x+30,y+28);gg.addColorStop(0,'#7d9aa8');gg.addColorStop(.5,'#4d687b');gg.addColorStop(1,'#93a3a8');c.fillStyle=gg;c.fillRect(x+3,y+3,26,23);c.fillStyle='#d5dad8';c.fillRect(x+15,y+3,1,23);c.fillStyle='#333f49';c.fillRect(x+3,y+25,26,2)}c.fillStyle='#a8aca7';c.fillRect(0,y+29,w,3)}
 });
 // Faceted hip / gable roofs with actual sloped faces and texture coordinates.
 function roofGeometry(hip){
  const v=[],uv=[];const q=(a,b,c,d)=>{for(const [p,u,t] of [[a,0,0],[b,1,0],[c,1,1],[a,0,0],[c,1,1],[d,0,1]]){v.push(...p);uv.push(u,t)}};
  const a=[-.5,0,-.5],b=[.5,0,-.5],c=[.5,0,.5],d=[-.5,0,.5],e=[0,1,hip?-.30:-.5],f=[0,1,hip?.30:.5];
  q(a,e,f,d);q(b,c,f,e);q(a,b,e,e);q(d,f,c,c);
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.computeVertexNormals();return geo
 }
 const shades=tropical?[0xe7dad1,0xd6c7a3,0xe6e6d5,0xc0c7c0,0xdcc7af]:[0xd7d5c8,0xb9a296,0xe6dfc9,0xbec5cb,0xdbc3a0];
 const roofs=tropical?[0x98624b,0xba7457,0x8c6251,0x71695e,0x53646b]:[0x8d5550,0x805b53,0x5d6167,0x847975];
 const greens=tropical?[0x486d39,0x56783e,0x638849,0x395c37]:[0x536d3f,0x658346,0x718b50,0x445e36];
 const groundBins={road:[],walk:[],field:[],stripe:[],shadow:[]};
 function patch(kind,x,z,w,d,c,offset=.055){
  const ar=groundBins[kind],n=Math.max(1,Math.ceil(w/48)),m=Math.max(1,Math.ceil(d/48));
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){
   const x1=x-w/2+w*i/n,x2=x-w/2+w*(i+1)/n,z1=z-d/2+d*j/m,z2=z-d/2+d*(j+1)/m;
   for(const [px,pz] of [[x1,z1],[x1,z2],[x2,z1],[x2,z1],[x1,z2],[x2,z2]])ar.push(px,groundAt(px,pz)+offset,pz,c)
  }
 }
 const blocks=[],yards=[];
 // A coherent neighborhood grid: parallel roads, individual lots, yards and mixed roof types.
 // Keep whole lots away from all runway rectangles and the apron / terminal envelope.
 for(const side of [-1,1])for(let i=0;i<9;i++)for(let j=0;j<12;j++){
  const x=side*(1150+i*242),z=-3000+j*548+(side===-1?140:0);
  if(!safe(x,z,310)||[[116,260],[-116,260],[116,-260],[-116,-260]].some(([dx,dz])=>!landAllowed(x+dx,z+dz)))continue;
  const density=.5+.5*Math.sin(i*.72+j*.37+(side+1)),c=coverAt(x,z);
  // Suppress fictional neighborhoods in mapped forest, water, grass and bare terrain.
  if(c&&c!==4&&c!==5)continue;
  if(!c&&cover&&cover.rgba)continue;
  if(!c&&rnd()>.63+density*.31)continue;
  const commercial=c!==4&&Math.abs(x)>2250&&Math.abs(z)<2350&&rnd()<.27;
  const farm=c===4||(!c&&!commercial&&rnd()<.18);
  if(farm){
   patch('field',x,z,205,480,rndColor([0x778c49,0x8a9b5d,0x9a8a50,0x657f43]));
   for(let s=0;s<12;s++)patch('stripe',x-93+s*16.8,z,2.8,470,rndColor([0x536c35,0x6b803f]),.081);
   continue;
  }
  blocks.push([x,z]);
  for(const sd of [-1,1]){patch('walk',x+sd*105,z,3.3,520,0x9a9a88,.068);patch('walk',x,z+sd*254,210,3.4,0x9a9a88,.07)}
  patch('road',x-116,z,15,548,0x535957,.10);patch('road',x+116,z,15,548,0x535957,.10);
  patch('road',x,z-265,242,15,0x565957,.105);patch('road',x,z+265,242,15,0x565957,.105);
  for(let k=0;k<10;k++)patch('stripe',x-116,z-242+k*53.2,.52,10,0xc3bfa6,.125);
  for(let k=0;k<4;k++)patch('stripe',x-90+k*60,z-265,13,.52,0xc3bfa6,.13);
  if(commercial){
   for(let a=-1;a<=1;a++)for(let b=-2;b<=2;b++){
    const bx=x+a*67,bz=z+b*94;const w=31+rnd()*20,d=28+rnd()*23,h=12+Math.floor(rnd()*10)*3.5;
    const y=groundAt(bx,bz);if(!safe(bx,bz,Math.hypot(w,d)/2)||(coverAt(bx,bz)&&!SkyCover.urban(coverAt(bx,bz))))continue;
    add('office',bx,y+(h-4)/2,bz,w,h+4,d,0,rndColor([0xe5e5df,0xc0cbd0,0xd8ccb7]));
    add('slab',bx,y+h+.35,bz,w+1,.7,d+1,0,0xc5c7bd);
    add('mechanical',bx+w*.17,y+h+1.7,bz,d*.22,2.8,w*.26,0,0x7d898c);
    patch('shadow',bx+3,bz+2,w+7,d+7,0x737868,.072);
   }
  }else{
   for(let a=-1;a<=1;a++)for(let b=-4;b<=4;b++){
    if(rnd()<.12)continue;const bx=x+a*68+(rnd()-.5)*7,bz=z+b*53+(rnd()-.5)*5;
    const w=14+rnd()*16,d=16+rnd()*17,h=4.5+Math.floor(rnd()*4)*2.6,rh=2.2+rnd()*2.5,a0=rnd()<.40?Math.PI/2:0;
    const y=groundAt(bx,bz);if(!safe(bx,bz,Math.hypot(w,d)/2+5)||(coverAt(bx,bz)&&!SkyCover.urban(coverAt(bx,bz))))continue;
    patch('field',bx,bz,50+rnd()*5,40+rnd()*4,rndColor([0x607b39,0x527237,0x6f864a,0x75864b]),.075);
    patch('walk',bx-17,bz+16,4.5,19,0x9c9580,.09);
    patch('shadow',bx+2,bz+2,w+5,d+5,0x6a715a,.085);
    add('house',bx,y+(h-3)/2,bz,w,h+3,d,a0,rndColor(shades));
    add(rnd()<.65?'hip':'gable',bx,y+h,bz,w+1.8,rh,d+1.8,a0,rndColor(roofs));
    add('annex',bx-13,y+.65,bz+11,5,3.3,6,0,0xb5b6ae);
    yards.push([bx+15,bz-13]);
   }
  }
 }
 // Roads and field geometry use shared batches; conform to terrain, not floating planes.
 const groundDetail=tex(128,128,(c,w,h)=>{c.fillStyle='#d6d7cf';c.fillRect(0,0,w,h);for(let i=0;i<7500;i++){const n=120+Math.floor(rnd()*110);c.fillStyle='rgba('+n+','+n+','+n+',.46)';c.fillRect(rnd()*w,rnd()*h,1+rnd()*2,1+rnd()*2)}});groundDetail.wrapS=groundDetail.wrapT=T.RepeatWrapping;
 for(const [name,ar] of Object.entries(groundBins)){
  if(!ar.length)continue;
  const p=[],colors=[],uv=[],co=new T.Color();for(let i=0;i<ar.length;i+=4){p.push(ar[i],ar[i+1],ar[i+2]);uv.push(ar[i]/35,ar[i+2]/35);co.setHex(ar[i+3]).multiplyScalar(name==='road'?.38:name==='walk'?.53:name==='field'?.52:name==='shadow'?.37:name==='stripe'?.80:1);colors.push(co.r,co.g,co.b)}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.computeVertexNormals();const o=mesh(g,geo,new T.MeshStandardMaterial({vertexColors:true,map:groundDetail,roughness:.98,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));o.name='Landscape '+name;
 }
 const houseMat=new T.MeshStandardMaterial({map:houseTex,color:0xcac8bd,roughness:.87});
 const roofMat=new T.MeshStandardMaterial({map:roofTex,color:0xaf9e94,roughness:.90,side:T.DoubleSide});
 const officeMat=new T.MeshStandardMaterial({map:officeTex,roughness:.48,metalness:.12});
 const boxGeo=new T.BoxGeometry(1,1,1);
 emit('house',boxGeo,houseMat);emit('hip',roofGeometry(true),roofMat);emit('gable',roofGeometry(false),roofMat);
 emit('office',boxGeo,officeMat);for(const k of ['mechanical','slab','annex'])emit(k,boxGeo,material(0xffffff));
 // Trees combine layered natural crowns, trunks, and smaller planted garden shrubs.
 const planted=(x,z,h,palm=false)=>{
  if(!safe(x,z,10)||rnd()>SkyCover.treeChance(coverAt(x,z))||blocks.some(b=>Math.abs(x-b[0])<123&&Math.abs(z-b[1])<276))return;
  const y=groundAt(x,z),col=rndColor(greens);
  add('trunk',x,y+h*.31,z,h*.072,h*.67,h*.072,0,0x716249);
  if(palm){add('palm',x,y+h*.82,z,h*.52,h*.32,h*.52,rnd()*6.28,col)}
  else {add('crown',x,y+h*.75,z,h*.62,h*.70,h*.55,rnd()*6.28,col);add('crown',x+h*.16,y+h*.80,z-h*.12,h*.46,h*.52,h*.43,rnd()*6.28,rndColor(greens))}
 };
 for(let i=0;i<1250;i++){const x=(rnd()-.5)*9000,z=(rnd()-.5)*12600;planted(x,z,5+rnd()*8,tropical&&rnd()<.25)}
 for(let i=0;i<yards.length;i+=2){const [x,z]=yards[i];if(!safe(x,z,8))continue;const y=groundAt(x,z),h=2.7+rnd()*4;add('crown',x,y+h*.72,z,h*.86,h,h*.74,0,rndColor(greens));add('trunk',x,y+h*.3,z,.35,h*.63,.35,0,0x70614b)}
 emit('trunk',new T.CylinderGeometry(.38,.54,1,5),material(0xffffff));
 emit('crown',new T.IcosahedronGeometry(.76,1),material(0xffffff,.97));
 // Palm fronds: seven curved tapered silhouettes, shared geometry.
 const pv=[];for(let i=0;i<8;i++){const a=i*Math.PI/4;for(let j=0;j<5;j++){const t=j/5,u=(j+1)/5;const V=(f,s)=>[Math.sin(a)*f*.84+Math.cos(a)*s,Math.sin(f*Math.PI)*.39-f*.4,Math.cos(a)*f*.84-Math.sin(a)*s];const w=t=>.16*Math.sin(Math.PI*t);pv.push(...V(t,-w(t)),...V(t,w(t)),...V(u,w(u)),...V(t,-w(t)),...V(u,w(u)),...V(u,-w(u)))}}
 const pg=new T.BufferGeometry();pg.setAttribute('position',new T.Float32BufferAttribute(pv,3));pg.computeVertexNormals();emit('palm',pg,new T.MeshStandardMaterial({color:0xffffff,roughness:.95,side:T.DoubleSide}));
 // Low tufts (not trees) at runway margins. Shared blade geometry; stay clear of runway
 // pavement, lights, terminal and taxiway side. Performance bounded independently of airport size.
 const bv=[];for(let i=0;i<4;i++){const a=i*Math.PI/2+.3,o=.10+i*.02;bv.push(Math.cos(a)*o,0,Math.sin(a)*o,Math.cos(a+1.3)*o,0,Math.sin(a+1.3)*o,Math.cos(a)*.27,1,Math.sin(a)*.27)}
 const bg=new T.BufferGeometry();bg.setAttribute('position',new T.Float32BufferAttribute(bv,3));bg.computeVertexNormals();
 for(let i=0;i<4400;i++){
  const z=(rnd()-.5)*primary.length*1.07,x=-decorSide*(primary.width/2+17+rnd()*78),p=runwayAt(x,z,12);
  if(p||x<west||Math.abs(x-(decorOffset+decorSide*430))<340&&Math.abs(z)<1600)continue;
  const y=groundAt(x,z),h=.17+rnd()*.25;add('turf',x,y+.025,z,.72+rnd()*.6,h,.72+rnd()*.6,rnd()*6.28,rndColor([0x57793a,0x77964b,0x93a65e,0x607e42]));
 }
 emit('turf',bg,new T.MeshStandardMaterial({color:0xffffff,roughness:1,side:T.DoubleSide}));
 root.userData.landscape={source:cover?.source||'Lingkungan prosedural (EST)',blocks:blocks.length,houses:(batches.get('house')||[]).length,offices:(batches.get('office')||[]).length,trees:(batches.get('trunk')||[]).length,tufts:(batches.get('turf')||[]).length};
}
// === Ambient airport life (fictional, not real aircraft tracking) ===
function buildAirportLife(root,decor,opt){
 const {primary,footprint,decorOffset,decorSide,glass,roof,frame,hard,dark,wall,lampMaterials}=opt;
 const life=airportLife={time:0,last:null,actors:[],moving:[],beacons:[],windowLights:[],wind:[],people:[],air:[],shadows:[],decor,decorOffset,decorSide};
 const asphalt=material(0x454e51,.91),lane=material(0xe0dbc1,.9),vest=material(0xe1c449,.72),skin=material(0xb8916c,.85),uniform=material(0x334453,.9),trim=material(0x344b5c,.7),tyre=material(0x262c2f,.95),vehicleGlass=material(0x355565,.31,.21);
 const blue=material(0x357594,.65),white=material(0xe5e9e6,.67),yellow=material(0xe1ad3f,.62),red=material(0xb84b36,.65);
 const headlamp=new T.MeshBasicMaterial({color:0xfff3cc,toneMapped:false}),rearLamp=new T.MeshBasicMaterial({color:0xed4b42,toneMapped:false});
 const amber=new T.MeshBasicMaterial({color:0xffca32,toneMapped:false}),navRed=new T.MeshBasicMaterial({color:0xff4035,toneMapped:false}),navGreen=new T.MeshBasicMaterial({color:0x43ef80,toneMapped:false});
 function world(x,z,inDecor){return inDecor?{x:decorOffset+decorSide*x,z:decorSide*z}:{x,z}}
 function curve(points,clearance,inDecor){
  const c=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(p[0],0,p[1])),true,'centripetal');
  const len=c.getLength(),n=Math.ceil(len/12);
  for(let k=0;k<=n;k++){const p=c.getPointAt(k/n),w=world(p.x,p.z,inDecor);if(footprint(w.x,w.z,clearance))return null}
  return c;
 }
 const shadowTex=tex(64,64,(c,w,h)=>{const g=c.createRadialGradient(32,32,3,32,32,32);g.addColorStop(0,'#101a2377');g.addColorStop(.48,'#101a2348');g.addColorStop(1,'#101a2300');c.fillStyle=g;c.fillRect(0,0,w,h)});
 const shadowMat=new T.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false,opacity:.72,polygonOffset:true,polygonOffsetFactor:-1});
 function shadow(parent,w,d){const sh=plane(parent,0,.16,0,w,d,shadowMat);life.moving.push(sh);life.shadows.push(sh);return sh}
 function actor(v,c,speed,phase,height=0,w=4,d=7){
  if(!c){discardRoot(v);return null}life.moving.push(v);
  const a={v,c,len:c.getLength(),speed,phase,height,sh:shadow(v.parent,w,d)};life.actors.push(a);
  // Actor-local static batching; moving group never becomes baked into airport geometry.
  const skip=new Set(life.beacons.filter(o=>o.parent===v));batchStatic(v,skip,true);return a;
 }
 function lit(v,mat,x,y,z,w,h,d){const o=box(v,x,y,z,w,h,d,mat);return o}
 function vehicle(parent,kind){
  const v=new T.Group();parent.add(v);
  const isBus=kind==='bus',isTug=kind==='tug',isFuel=kind==='fuel',isCargo=kind==='cargo';
  const len=isBus?12:isFuel?8.4:isCargo?7.4:isTug?4.1:5.4,vm=isBus?white:isFuel?white:isTug?yellow:isCargo?blue:yellow;
  const W=isBus?2.62:2.25,H=isBus?3.1:isTug?1.7:2.55;
  box(v,0,.8,0,W,.72,len,vm);box(v,0,1.38,0,W*.97,.45,len*.98,trim);
  box(v,0,H*.58,-len*.30,W*.97,H*.77,len*.31,vm);
  box(v,0,H*.79,-len*.47,W*.82,H*.31,.08,vehicleGlass);
  for(const side of [-1,1]){
   box(v,side*(W*.49),H*.78,-len*.32,.065,H*.33,len*.19,vehicleGlass);
   for(const z of [-len*.34,len*.32]){let w=cyl(v,side*W*.47,.43,z,.46,.46,.29,tyre,12);w.rotation.z=Math.PI/2;let hub=cyl(v,side*W*.54,.43,z,.22,.22,.05,frame,9);hub.rotation.z=Math.PI/2}
   lit(v,headlamp,side*W*.34,1.12,-len*.5,.37,.24,.06);lit(v,rearLamp,side*W*.36,1.1,len*.5,.31,.23,.06);
  }
  if(isBus){
   box(v,0,1.96,len*.10,W,2.1,len*.69,vm);box(v,0,3.04,len*.07,W+.03,.22,len*.73,white);
   for(const side of [-1,1]){for(let j=0;j<7;j++)box(v,side*(W*.50+.01),2.22,-len*.14+j*len*.087,.07,1.01,len*.077,vehicleGlass);box(v,side*W*.511,1.42,.35,.08,1.8,.82,trim);box(v,side*W*.52,1.98,.35,.09,.76,.66,vehicleGlass)}
  }else if(isFuel){const tank=cyl(v,0,1.83,len*.12,.89,.89,len*.54,white,16);tank.rotation.x=Math.PI/2;for(const zz of [-len*.04,len*.24]){const b=cyl(v,0,1.83,zz,.92,.92,.13,blue,16);b.rotation.x=Math.PI/2}box(v,0,.92,len*.20,W+.02,.24,len*.67,trim)}
  else if(isCargo){box(v,0,1.68,len*.15,W,1.55,len*.55,blue);for(let j=0;j<4;j++)box(v,0,1.9,len*.431,W*.85,.06,.08,frame)}
  else if(isTug){box(v,0,.9,len*.32,W*.89,.7,len*.35,hard);box(v,0,1.72,-len*.25,W*.8,.14,len*.27,trim);box(v,0,.45,len*.53,.5,.24,.75,frame)}
  else {box(v,0,1.23,len*.20,W*.91,.66,len*.53,yellow);for(let j=0;j<3;j++)box(v,0,1.64,len*.08+j*.72,W*.82,.55,.66,hard)}
  const beacon=lit(v,amber,0,H+.09,-len*.30,.36,.24,.32);life.beacons.push(beacon);
  return {v,len};
 }
 // Ground equipment loops through dedicated service lanes, with no runway crossings.
 const routes=[
  ['bus',[[267,-580],[267,580],[282,580],[282,-580]],7,0.08],
  ['cargo',[[291,-610],[291,605],[306,605],[306,-610]],4.8,.55],
  ['fuel',[[260,-560],[260,548],[275,548],[275,-560]],5.7,.72],
  ['tug',[[315,-560],[315,568],[329,568],[329,-560]],3.5,.40]
 ];
 for(const [kind,points,speed,phase] of routes){const c=curve(points,8,true);if(c){const {v,len}=vehicle(decor,kind);actor(v,c,speed,phase,0,4.1,len*1.3)}}
 // A maintenance service road by the primary runway, independent of the terminal location.
 // For airports with intersecting/parallel runway conflict, the route is omitted.
 const H=primary.length*.5;let service=null;
 for(const side of [decorSide,-decorSide]){const x=side*(primary.width*.5+53),edge=H-110;
  if(edge<200)continue;const points=[[x,-edge],[x,edge],[x+side*15,edge],[x+side*15,-edge]];
  const c=curve(points,10,false);if(c){service={c,side,x,edge};break}
 }
 if(service){const {c,side,x,edge}=service; // curve corridor rendered as a strip, no fake runway lines.
  const n=Math.max(10,Math.ceil(c.getLength()/24)),positions=[],norm=[],uv=[],indices=[];
  for(let i=0;i<=n;i++){const t=i/n,p=c.getPointAt(t),d=c.getTangentAt(t),nx=-d.z,nz=d.x;for(const sd of [-1,1]){const px=p.x+nx*3.3*sd,pz=p.z+nz*3.3*sd;positions.push(px,terrainY(px,pz)+.08,pz);uv.push((sd+1)/2,t*15)}if(i<n){const j=i*2;indices.push(j,j+2,j+1,j+1,j+2,j+3)}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();const mat=material(0x646c66,.98);mat.side=T.DoubleSide;mesh(root,g,mat);
  const {v,len}=vehicle(root,'service');actor(v,c,8,.15,.0,3.3,len*1.25);
  const second=vehicle(root,'tug');actor(second.v,c,6,.68,0,3.3,second.len*1.25);
 }
 // A taxiing narrow-body on a loop through the illustrative apron, leaving real strips free.
 const taxi=curve([[195,-525],[195,505],[236,535],[249,490],[249,-490],[225,-535]],23,true);
 if(taxi){
  const v=buildAircraft(decor,.80,0xf0f1ef,'A320');v.name='NPC-taxi';const a=actor(v,taxi,7.5,.37,2.64,36,43);if(a){a.aircraft=true}
 }
 // Two distant airliners continuously circle away from the main runway: animated scenery only.
 // They never alter the player's flight or represent an actual airline/flight.
 for(let i=0;i<2;i++){
  const v=buildAircraft(root,i===0?1.12:.95,0xf0f1ef,'A320');v.name='NPC-air-'+i;v.userData.wheels.visible=false;
  life.moving.push(v);batchStatic(v,new Set([v.userData.wheels]),true);
  const light=new T.Group();v.add(light);const bl=mesh(light,new T.SphereGeometry(.52,8,6),navRed,0,2.4,0);const wr=mesh(light,new T.SphereGeometry(.32,8,6),navRed,-17.8,.8,3),wg=mesh(light,new T.SphereGeometry(.32,8,6),navGreen,17.8,.8,3);
  life.air.push({v,bl,wr,wg,phase:i*.49,radius:i?1720:1200,offset:decorSide*(i?1900:900),alt:i?670:285,speed:i?82:61})
 }
 // Crews in marked apron zones. Small articulated silhouettes, not billboards.
 const crewRoute=[[[394,-398],[407,-398],[407,-387],[394,-387]],[[394,-188],[405,-188],[405,-177],[394,-177]],[[394,123],[406,123],[406,134],[394,134]],[[394,333],[406,333],[406,344],[394,344]]];
 for(let i=0;i<crewRoute.length;i++){const c=curve(crewRoute[i],4,true);if(!c)continue;
  const v=new T.Group();decor.add(v);box(v,0,1.22,0,.53,.65,.28,uniform);box(v,0,1.27,-.01,.57,.46,.31,vest);mesh(v,new T.SphereGeometry(.19,10,8),skin,0,1.78,0);mesh(v,new T.SphereGeometry(.21,8,6,0,Math.PI*2,0,Math.PI/2),yellow,0,1.86,0);
  const legs=[],arms=[];for(const sd of [-1,1]){const leg=new T.Group();leg.position.set(sd*.135,.88,0);v.add(leg);box(leg,0,-.38,0,.20,.73,.20,uniform);box(leg,0,-.75,-.08,.23,.17,.35,tyre);legs.push(leg);const arm=new T.Group();arm.position.set(sd*.36,1.47,0);v.add(arm);box(arm,0,-.30,0,.16,.57,.17,uniform);box(arm,0,-.62,0,.16,.15,.17,skin);arms.push(arm)}
  life.moving.push(v);const sh=shadow(decor,1.15,1.1);life.people.push({v,c,len:c.getLength(),phase:i*.19,legs,arms,sh})
 }
 // Terminal occupancy windows and night lights (fictional, driven by simulated daylight).
 const amberWindow=new T.MeshStandardMaterial({color:0xe5bb76,emissive:0xffbf70,emissiveIntensity:.08,roughness:.36});
 const coolWindow=new T.MeshStandardMaterial({color:0xa4c9d8,emissive:0xd6e7ff,emissiveIntensity:.04,roughness:.38});
 const pts=[[],[]];
 for(let z=-423;z<=423;z+=12)for(const y of [8.9,18.1]){if(Math.round(z/12+50+y)%5!==1)pts[Math.abs(Math.round(z/12+50+y))%2].push([461.66,y,z,.07,3.8,4.4])}
 instanced(decor,new T.BoxGeometry(1,1,1),amberWindow,pts[0]);instanced(decor,new T.BoxGeometry(1,1,1),coolWindow,pts[1]);life.windowLights.push(amberWindow,coolWindow);
 // Ramp floodlight pools, dark at noon and warm at night; no costly real light sources.
 const poolTex=tex(64,64,(c,w,h)=>{let g=c.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'#ffe4a05a');g.addColorStop(.5,'#ffeeaa22');g.addColorStop(1,'#fff6cd00');c.fillStyle=g;c.fillRect(0,0,w,h)});
 const poolMat=new T.MeshBasicMaterial({map:poolTex,transparent:true,depthWrite:false,opacity:0,blending:T.AdditiveBlending,toneMapped:false});
 for(const z of [-650,-430,-210,10,230,450,650])plane(decor,295,.15,z,60,60,poolMat);life.poolMat=poolMat;
 // Wind sock beside the strip, chosen only if clear of actual runway footprints.
 const windX=primary.width*.5+30,windZ=-primary.length*.33;
 for(const side of [decorSide,-decorSide])if(!footprint(side*windX,windZ,12)){
  const x=side*windX;const pole=cyl(root,x,3,windZ,.10,.15,6,frame,8),v=new T.Group();root.add(v);v.position.set(x,5.75,windZ);life.moving.push(v);
  const clothMat=[new T.MeshStandardMaterial({color:0xf1f1e7,side:T.DoubleSide,roughness:1}),new T.MeshStandardMaterial({color:0xe26c2c,side:T.DoubleSide,roughness:1})],segments=[];
  for(let j=0;j<6;j++){const g=new T.CylinderGeometry(.61-j*.07,.68-j*.07,.62,12,1,true);const q=mesh(v,g,clothMat[j%2],0,0,-(j+.5)*.60);q.rotation.x=Math.PI/2;segments.push(q)}
  life.wind.push({v,segments});break
 }
 updateAirportLife(0,true);
}
function updateAirportLife(t,force=false){
 const life=airportLife;if(!life)return;const activeLocal=airportRoot?.visible!==false&&!freeSector&&(!routeSession||routeSession.phase!=='cruise');
 if(!activeLocal&&!force){life.last=t;return}
 const dt=life.last===null?0:clamp((t-life.last)/1000,0,.20);life.last=t;
 if(!paused||force||!started)life.time+=dt;
 const sec=life.time;
 for(const a of life.actors){
  const u=(a.phase+sec*a.speed/a.len)%1,p=a.c.getPointAt(u),d=a.c.getTangentAt(u);
  const wp=a.v.parent===life.decor?{x:life.decorOffset+life.decorSide*p.x,z:life.decorSide*p.z}:p;
  const y=terrainY(wp.x,wp.z);a.v.position.set(p.x,y+a.height,p.z);a.v.rotation.y=Math.atan2(-d.x,-d.z);
  a.sh.position.set(p.x,y+.17,p.z);a.sh.rotation.z=-a.v.rotation.y;const yieldGate=!!groundArrival&&Math.hypot(wp.x-state.x,wp.z-state.z)<62;a.v.visible=!yieldGate;a.sh.visible=!yieldGate;
 }
 for(const [i,a] of life.air.entries()){
  const theta=a.phase*Math.PI*2+sec*a.speed/a.radius,x=a.offset+a.radius*Math.cos(theta),z=a.radius*Math.sin(theta)-950;
  const y=a.alt+55*Math.sin(theta*.9+i),dx=-Math.sin(theta),dz=Math.cos(theta);a.v.position.set(x,y,z);a.v.rotation.order='YXZ';a.v.rotation.set(.025*Math.cos(theta),Math.atan2(-dx,-dz),-.16,'YXZ');
  a.bl.visible=(sec+i*.27)%1.25<.20;a.wr.visible=a.wg.visible=true;
 }
 for(const [i,b] of life.beacons.entries())b.visible=(sec+i*.13)%1.1<.30;
 for(const a of life.people){
  const u=(a.phase+sec*1.05/a.len)%1,p=a.c.getPointAt(u),d=a.c.getTangentAt(u);a.v.position.set(p.x,0,p.z);a.v.rotation.y=Math.atan2(-d.x,-d.z);
  for(let i=0;i<2;i++){const g=Math.sin(sec*6.6+i*Math.PI+a.phase)*.39;a.legs[i].rotation.x=g;a.arms[i].rotation.x=-g*.65}
  a.sh.position.set(p.x,.18,p.z)
 }
 const night=1-weatherSun;life.windowLights.forEach((m,i)=>{m.emissiveIntensity=.05+night*(i?.63:.90)*( .94+.06*Math.sin(sec*.18+i))});life.poolMat.opacity=night*.70;for(const sh of life.shadows)sh.material.opacity=.24+weatherSun*.48;
 for(const w of life.wind){const speed=wxData?.wind??5,dir=rad((wxData?.windDir??45)+180-(W.heading||0));w.v.rotation.y=-dir;
  for(let j=0;j<w.segments.length;j++){const q=w.segments[j],span=clamp(speed/12,.2,1),drop=(1-span)*(j*.24+j*j*.043),wave=Math.sin(sec*3.2+j*.68)*(.035+.015*span)*j;q.position.set(wave,-drop,-(j+.5)*.60*span);q.rotation.x=Math.PI/2+(1-span)*.48}
 }
}
// Sky and cloud positions are generated scenery, not observed cloud photographs.
// Weather inputs remain the existing model/METAR measurements and manual choices.
const skyArt={coverage:.15,storm:0,day:1,dusk:0,windX:0,windZ:0,driftX:0,driftZ:0,last:null,baseFog:.00006,effectiveBase:.00006,inside:0,airInside:0,vis:20000,profile:null,datum:0,rainFactor:0};
function cloudField(seed){
 const sample=(x,y,n)=>{const ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy,hash=(a,b)=>{a=((a%n)+n)%n;b=((b%n)+n)%n;let k=(Math.imul(a+seed,374761393)^Math.imul(b+seed,668265263))|0;k=Math.imul(k^(k>>>13),1274126177);return ((k^(k>>>16))>>>0)/4294967296},smooth=t=>t*t*(3-2*t);return mix(mix(hash(ix,iy),hash(ix+1,iy),smooth(u)),mix(hash(ix,iy+1),hash(ix+1,iy+1),smooth(u)),smooth(v))};
 return (x,y)=>sample(x*5,y*5,5)*.47+sample(x*11,y*11,11)*.29+sample(x*23,y*23,23)*.16+sample(x*47,y*47,47)*.08;
}
let graphicsMode="pro";
function cloudDensityMap(){
 const n=cloudField(1109),t=tex(1024,1024,(c,w,h)=>{const im=c.createImageData(w,h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=(y*w+x)*4,a=Math.max(0,Math.min(255,Math.round(n(x/w,y/h)*255)));im.data[p]=a;im.data[p+1]=a;im.data[p+2]=a;im.data[p+3]=255}c.putImageData(im,0,0)});
 t.wrapS=t.wrapT=T.RepeatWrapping;t.encoding=T.LinearEncoding;return t;
}
function cloudPuffTexture(index,flat){
 const n=cloudField(617+index*37),n2=cloudField(998+index*61),lobes=[];
 // Broad undersides and smaller rounded rising turrets, with a few ragged wisps.
 for(let i=0;i<12;i++){const px=.12+i*.068,py=(flat?.55:.52)+Math.sin(i*1.83+index)*.12,rx=(flat?.18:.12)+.035*Math.cos(i*.9),ry=(flat?.20:.29)+.08*Math.sin(i*1.54);lobes.push([px,py,rx,ry])}
 for(let i=0;i<9;i++)lobes.push([.15+i*.085,.37+Math.sin(i*2.2+index)*.10,.09+.025*Math.cos(i*1.3),.18+(flat?-.05:0)]);
 // Smaller curls break up the silhouette rather than making a uniform cotton strip.
 for(let i=0;i<7;i++)lobes.push([.23+i*.089,.30+Math.sin(i*2.7+index)*.075,.068,.105+(flat?-.025:0)]);
 const t=tex(512,256,(c,w,h)=>{const im=c.createImageData(w,h),density=new Float32Array(w*h),fall=(x,a,b)=>clamp((x-a)/(b-a),0,1);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const u=x/(w-1),v=y/(h-1);let d=0;for(const [px,py,rx,ry] of lobes){const k=1-Math.hypot((u-px)/rx,(v-py)/ry);d=Math.max(d,k)}const edge=fall(u,0,.09)*fall(1-u,0,.09)*fall(v,0,.09)*fall(1-v,0,.09),q=clamp((d+(n(u,v)-.49)*.76)*2.65,0,1);density[y*w+x]=q*edge}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*w+x,u=x/(w-1),v=y/(h-1),alpha=density[p];const top=density[Math.max(0,y-4)*w+Math.max(0,x-4)],side=density[y*w+Math.min(w-1,x+4)],rim=Math.max(0,alpha-top),core=alpha*(.45+.55*v),base=clamp(.60+.40*(1-v)+.22*rim-.15*core+.11*(alpha-side)+.15*(n2(u,v)-.5),.48,1);im.data[4*p]=Math.round(255*base);im.data[4*p+1]=Math.round(255*base);im.data[4*p+2]=Math.round(255*Math.min(1,base+.018));im.data[4*p+3]=Math.round(alpha*255)}c.putImageData(im,0,0)
 });
 return t;
}
function buildSky(){
 // One inexpensive atmosphere sphere: sun disc, wide scattering, warm horizon
 // at dusk, and two weather-weighted cloud sheets using a small reusable map.
 const cloudMap=cloudDensityMap();
 const sm=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{
  zenith:{value:color(SkyRealism.zenith)},horizon:{value:color(SkyRealism.horizon)},sunTint:{value:color(0xffe8af)},sunDir:{value:new T.Vector3(-.5,.45,-.7).normalize()},
  cloudMap:{value:cloudMap},cloudCover:{value:.15},storm:{value:0},day:{value:1},dusk:{value:0},cloudShift:{value:new T.Vector2()},cloudDark:{value:color(0x8b9aa3)},cloudLight:{value:color(0xeef1ee)},cameraHeight:{value:0},cloudTop:{value:4500}
 },vertexShader:'varying vec3 vWorld;void main(){vWorld=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:`
 varying vec3 vWorld;uniform vec3 zenith,horizon,sunTint,sunDir,cloudDark,cloudLight;
 uniform sampler2D cloudMap;uniform vec2 cloudShift;uniform float cloudCover,storm,day,dusk,cameraHeight,cloudTop;
 void main(){
  vec3 d=normalize(vWorld);float up=max(d.y,0.0),h=pow(smoothstep(-.075,.98,d.y),.65),s=max(0.0,dot(d,normalize(sunDir)));
  float altitude=smoothstep(200.0,11000.0,cameraHeight);
  float above=smoothstep(3000.0,8500.0,cameraHeight);
  vec3 high=mix(zenith,zenith*vec3(.47,.65,.90),altitude*.78*day);
  high=mix(high,mix(vec3(.025,.045,.10),vec3(.10,.30,.61),day),above*day*.94);
  vec3 hz=mix(horizon,mix(vec3(.08,.12,.22),vec3(.66,.79,.91),day),above*cloudCover*.82);
  vec3 col=mix(hz,high,h);
  // Wide blue scattering, a bright horizon and directional aerosol haze.
  col=mix(col,hz,exp(-up*13.0)*(.11+.13*cloudCover));
  float halo=pow(s,6.0)*.11+pow(s,42.0)*.17+pow(s,180.0)*.27;
  float disk=smoothstep(.99972,.99991,s);
  col+=(sunTint+vec3(.68,.52,.28)*above*cloudCover*day*.50)*(halo+disk*.85);
  col+=sunTint*dusk*pow(max(0.0,1.0-abs(d.y)*2.7),4.0)*pow(s,3.0)*.17;
  // The projected sheets are illustrative and driven by cloud cover, not live imagery.
  vec2 p=d.xz/(up+.21);
  float n1=texture2D(cloudMap,p*.34+cloudShift).r;
  float n2=texture2D(cloudMap,p*.95+cloudShift*1.6+vec2(.27,.61)).r;
  float n3=texture2D(cloudMap,p*.105+cloudShift*.5+vec2(.45,.16)).r;
  float n=n1*.57+n2*.28+n3*.15;
  float low=smoothstep(.74-cloudCover*.47,.92-cloudCover*.52,n);
  float veil=smoothstep(.31,.68,cloudCover)*(.34+.36*n);
  // As rain cover approaches 100%, cloud base is gray, dense and broad.
  float highCloud=1.0-smoothstep(cloudTop-400.0,cloudTop+800.0,cameraHeight);
  float alpha=clamp((low*.72+veil)*smoothstep(-.05,.10,d.y)*highCloud,0.0,.94);
  vec3 cl=mix(cloudDark,cloudLight,clamp(n*1.18+pow(s,10.0)*.12,0.0,1.0));
  cl*=1.0-storm*.13;
  col=mix(col,cl,alpha);
  // Small moon-like night disc is a decorative approximation, not an ephemeris.
  float moon=dot(d,normalize(vec3(-sunDir.x,.46,-sunDir.z)));float m=smoothstep(.99975,.9999,moon)*(1.0-day)*(1.0-alpha);
  col+=vec3(.31,.36,.42)*m;
  gl_FragColor=vec4(col,1.0);
 }`});
 if(typeof SkyRealismBoost!=='undefined')SkyRealismBoost.atmosphere(sm);
 SkyProUltra.sky(sm);
 sky=mesh(scene,new T.SphereGeometry(26000,32,20),sm);sky.renderOrder=-100;
 skyArt.deck=buildCloudDeck(cloudMap);
 // Distant soft cloud sprites remain a cheap horizon representation. The
 // nearest clouds are actual bounded 3D volumes, sharing geometry and noise.
 const maps=Array.from({length:6},(_,i)=>cloudPuffTexture(i,i>=3)),rows=6,cols=6,boxGeo=new T.BoxGeometry(2,2,2);
 for(let i=0;i<rows*cols;i++){
  const j=i%cols,k=Math.floor(i/cols),layer=i%4===0?2:i%3===0?1:0,ix=(j-2.5)*4050+(rnd()-.5)*2400,iz=(k-2.5)*4300+(rnd()-.5)*2400,y=layer===0?760+rnd()*480:layer===1?1900+rnd()*850:4400+rnd()*1900,w=(layer===2?3100:layer===1?2600:1900)*(1+rnd()*.7),h=w*(layer===2?.19:layer===1?.40:.60),depth=w*(layer===2?.62:.84);
  const s=new T.Sprite(new T.SpriteMaterial({map:maps[layer===2?3+i%3:i%3],transparent:true,depthWrite:false,opacity:.75,color:0xffffff}));
  s.position.set(ix,y,iz);s.scale.set(w,h,1);const a={x:ix,z:iz,originalX:ix,originalZ:iz,y,layer,w,h,depth,gate:((i*17)%36)/36,active:false};
  s.userData.skyArt=a;scene.add(s);clouds.push(s);
  a.volume=mesh(scene,boxGeo,cloudVolumeMaterial(cloudMap,i),ix,y,iz);
  a.volume.scale.set(w*.5,h*.5,depth*.5);a.volume.visible=false;
 }

}
// A single soft distant cloud-top layer supplements the five near 3D volumes.
// Its weather coverage and altitude follow forecast bands, never a cloud photo.
function buildCloudDeck(noise){
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,depthTest:true,side:T.DoubleSide,uniforms:{
  noiseMap:{value:noise},shift:{value:new T.Vector2()},cover:{value:0},strength:{value:0},
  cloudDark:{value:color(0x8b9aa3)},cloudLight:{value:color(0xeef1ee)},sunDir:{value:new T.Vector3()},day:{value:1},wet:{value:0}
 },vertexShader:`varying vec2 worldXZ,deckUV;void main(){deckUV=uv;worldXZ=(modelMatrix*vec4(position,1.)).xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`
 varying vec2 worldXZ,deckUV;uniform sampler2D noiseMap;uniform vec2 shift;uniform float cover,strength,day,wet;uniform vec3 cloudDark,cloudLight,sunDir;
 void main(){
  vec2 p=(worldXZ+shift)/26000.;
  float large=texture2D(noiseMap,p*.72).r;
  float middle=texture2D(noiseMap,p*2.4+vec2(.31,.19)).r;
  float fine=texture2D(noiseMap,p*7.2+vec2(.73,.51)).r;
  float billow=texture2D(noiseMap,p*3.7+vec2(.51,.83)).r;
  float n=large*.50+middle*.27+fine*.11+billow*.12;
  float threshold=mix(.79,.29,clamp(cover,0.,1.));
  float density=smoothstep(threshold-.045,threshold+.085,n);
  float body=smoothstep(threshold,threshold+.24,n);
  float sunward=texture2D(noiseMap,p*.72+sunDir.xz*.025).r;
  float sunDetail=texture2D(noiseMap,p*2.4+vec2(.31,.19)+sunDir.xz*.065).r;
  float ridge=clamp(.52+(middle-fine)*.70+(large-middle)*.45+(large-sunward)*2.2+(middle-sunDetail)*1.6,0.,1.);
  float silver=smoothstep(.32,.9,ridge)*(1.-body)*day*(1.-wet*.62);
  vec3 cloud=mix(cloudDark,cloudLight,clamp(.23+body*.40+ridge*.36,0.,1.));
  cloud+=cloudLight*silver*.11;
  float edge=1.-smoothstep(.59,.995,length(2.*(deckUV-.5)));
  float alpha=density*edge*strength;
  if(alpha<.008)discard;
  gl_FragColor=vec4(cloud,alpha*.93);
 }`});
 SkyProUltra.deck(m);
 const o=mesh(scene,new T.PlaneGeometry(86000,86000),m);o.name='Distant weather cloud tops';o.rotation.x=-Math.PI/2;o.renderOrder=-10;o.visible=false;return o;
}
function updateCloudDeck(st){
 const o=st.deck;if(!o)return;
 const bands=st.profile?.layers||[],eligible=bands.filter(b=>b.cover>10&&camera.position.y>b.top-st.datum+900).sort((a,b)=>b.top-a.top);
 const layer=eligible[0],u=o.material.uniforms;
 o.visible=!!layer&&!photoMode()&&st.coverage>.10;
 if(!o.visible){u.strength.value=0;return}
 const height=layer.top-st.datum,delta=camera.position.y-height;
 const t=clamp((delta-900)/3500,0,1);
 u.strength.value=t*t*(3-2*t)*clamp((layer.cover-10)/35,0,1)*.95;
 u.cover.value=clamp(layer.cover/100,0,1);u.day.value=st.day;u.wet.value=st.storm;
 u.cloudDark.value.copy(sky.material.uniforms.cloudDark.value);u.cloudLight.value.copy(sky.material.uniforms.cloudLight.value);u.sunDir.value.copy(sky.material.uniforms.sunDir.value);
 u.shift.value.set(-(st.driftX+(st.travelX||0)),-(st.driftZ+(st.travelZ||0)));
 o.position.set(camera.position.x,height,camera.position.z);
}
function cloudVolumeMaterial(noise,index){
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{
  eye:{value:new T.Vector3()},inside:{value:0},shapeSeed:{value:index*.137},phase:{value:0},sunLocal:{value:new T.Vector3(-.5,.65,-.5)},noiseMap:{value:noise},cloudDark:{value:color(0x899eac)},cloudLight:{value:color(0xf4f5f3)},thickness:{value:1},fade:{value:1},convective:{value:0},sampleSteps:{value:32}
 },vertexShader:'varying vec3 localPos;void main(){localPos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:`
 varying vec3 localPos;uniform vec3 eye,sunLocal,cloudDark,cloudLight;
 uniform sampler2D noiseMap;uniform float inside,shapeSeed,phase,thickness,fade,convective,sampleSteps;
 float field(vec3 p){
  vec3 q=p;float n=texture2D(noiseMap,p.xz*.42+p.y*.19+vec2(shapeSeed,phase*.018)).r;
  float n2=texture2D(noiseMap,p.xy*.96+p.z*.33+vec2(.31+shapeSeed,phase*.026)).r;
  float base=1.0-length((q-vec3(0.,-.20,0.))*vec3(1.14,1.72,1.15));
  float first=1.0-length((q-vec3(-.36,.14,.06))*vec3(1.96,1.65,1.83));
  float top=1.0-length((q-vec3(.27,.24,-.08))*vec3(1.85,1.63,1.78));
  float small=1.0-length((q-vec3(.06,.43,.23))*vec3(2.25,2.10,2.18));
  float lobe=1.0-length((q-vec3(-.56,.04,-.15))*vec3(2.7,2.45,2.28));
  float cap=1.0-length((q-vec3(.43,.01,.28))*vec3(2.6,2.2,2.7));
  float n3=texture2D(noiseMap,p.yz*1.7+p.x*.4+vec2(.67+shapeSeed,.15)).r;
  float f=max(max(max(base,first),max(top,small)),max(lobe,cap))+(n-.51)*.87+(n2-.5)*.34+(n3-.5)*.14;
  // Tower and broad anvil are an illustrative convective cell in the model-derived vertical band.
  float tower=1.0-length(vec3(p.x*2.2,(p.y+.08)*1.18,p.z*2.05));
  float anvil=1.0-length(vec3(p.x*1.18,(p.y-.59)*4.9,p.z*1.30));
  float cells=max(max(tower,anvil),f*.72)+(n-.5)*.43;
  f=mix(f,cells,convective);
  return smoothstep(-.09,.40,f)*smoothstep(-.94,-.69,p.y)*(1.0-smoothstep(.84,1.0,max(max(abs(p.x),abs(p.y)),abs(p.z))));
 }
 void main(){
  if((inside>.5&&gl_FrontFacing)||(inside<.5&&!gl_FrontFacing))discard;
  vec3 rd=normalize(localPos-eye),inv=sign(rd+vec3(.000001))/max(abs(rd),vec3(.000001));
  vec3 a=(-vec3(1.)-eye)*inv,b=(vec3(1.)-eye)*inv,lo=min(a,b),hi=max(a,b);
  float nearT=max(max(lo.x,lo.y),max(lo.z,0.)),farT=min(min(hi.x,hi.y),hi.z);
  if(farT<=nearT)discard;
  const int STEPS=32;float stepLen=(farT-nearT)/sampleSteps;
  vec4 sum=vec4(0.);float jitter=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
  for(int i=0;i<STEPS;i++){
   if(float(i)>=sampleSteps)break;
   vec3 p=eye+rd*(nearT+(float(i)+.35+jitter*.3)*stepLen);
   float den=field(p);if(den>.009){
    float lightDen=field(p+sunLocal*.20);
    float lightDepth=field(p+sunLocal*.42);
    float transmission=exp(-(lightDen*1.75+lightDepth*.85)*thickness);
    float exposure=clamp(.24+.30*p.y+.64*transmission,.03,.98);
    vec3 lit=mix(cloudDark,cloudLight,exposure);
    float silver=pow(max(0.,dot(rd,sunLocal)),8.)*(1.0-smoothstep(.08,.65,den))*transmission*.55;
    lit+=cloudLight*silver;
    float alpha=1.0-exp(-den*stepLen*6.2*thickness);
    sum.rgb+=(1.-sum.a)*alpha*lit;sum.a+=(1.-sum.a)*alpha;
    if(sum.a>.985)break;
   }
  }
  if(sum.a<.005)discard;gl_FragColor=vec4(sum.rgb/max(sum.a,.001),sum.a*fade);
 }`});
 if(typeof SkyRealismBoost!=='undefined')SkyRealismBoost.cloud(mat);
 return SkyProUltra.cloud(mat);
}
// A continuous weather-density estimate evaluated in real scene coordinates
// for the aircraft and camera independently. It is a visual effect, not a
// simulated collision or change to flight dynamics.
function cloudProximity(point,a,center){
 const v=a.volume,p=center||v.position,k=v.scale;
 const x=(point.x-p.x)/k.x,y=(point.y-p.y)/k.y,z=(point.z-p.z)/k.z;
 const dist=(dx,dy,dz,rx,ry,rz)=>1-Math.hypot((x-dx)*rx,(y-dy)*ry,(z-dz)*rz);
 const f=Math.max(dist(0,-.20,0,1.14,1.72,1.15),dist(-.36,.14,.06,1.96,1.65,1.83),dist(.27,.24,-.08,1.85,1.63,1.78),dist(.06,.43,.23,2.25,2.10,2.18));
 const cb=a.cb?Math.max(dist(0,-.08,0,2.2,1.18,2.05),dist(0,.59,0,1.18,4.9,1.30)):f;const r=clamp((Math.max(f,cb)+.12)/.48,0,1);return r*r*(3-2*r)*clamp((y+.94)/.25,0,1);
}
function setSkyWeather(d,daylight,dusk,amount,storm){
 const u=sky.material.uniforms,wet=storm?1:d.kind==='rain'?.65:0;skyArt.coverage=amount;skyArt.storm=wet;skyArt.day=daylight;skyArt.dusk=dusk;
 u.cloudCover.value=amount;u.storm.value=wet;u.day.value=daylight;u.dusk.value=dusk;
 u.cloudDark.value.copy(new T.Color(0x8d9fab).lerp(new T.Color(0x39434f),wet).lerp(new T.Color(0x202e45),1-daylight));
 u.cloudLight.value.copy(new T.Color(0xf2f2ec).lerp(new T.Color(0xa1a6ad),wet).lerp(new T.Color(0xe8b28d),dusk*.42).lerp(new T.Color(0x465773),1-daylight));
 skyArt.vis=Math.max(120,Number(d.vis)||20000);
 // The pressure-layer forecast determines vertical bands. METAR bases are
 // observations; cloud tops and cell diameters are only estimates.
 const datum=freeSector||routeSession?.phase==='cruise'?0:airportDatum;
 const profile=WX.resolveProfile(d,datum);skyArt.profile=profile;skyArt.datum=datum;
 const bands=profile.layers.filter(l=>!l.cb),upper=Math.max(profile.ground,...profile.layers.map(l=>l.top),profile.cb?.top||0)-datum;
 u.cloudTop.value=Math.max(100,upper);
 clouds.forEach((s,i)=>{const a=s.userData.skyArt,v=a.volume,cb=profile.cb&&i%12===0;
  const band=cb?profile.cb:bands.length?bands[i%bands.length]:null;
  a.cb=!!cb;a.active=!!band&&(cb||i<=bands.length||a.gate<clamp(band.cover/100,.03,1));s.visible=a.active;
  if(!band){v.visible=false;a.target=null;return}
  const h=Math.max(80,band.top-band.base),w=cb?band.diameter*(.88+(i%5)*.06):WX.cloudWidth(band,.80+(i%7)*.09);
  const y=(band.base+band.top)*.5-datum,depth=cb?w*.9:w*clamp(a.depth/a.w,.55,.95),flow=WX.localWind(WX.windAt(d,(band.base+band.top)*.5),W.heading||0);
  a.target={y,w,h,depth,vx:flow.x,vz:flow.z};
  if(!a.ready){s.position.y=y;s.scale.set(w,h,1);v.scale.set(w*.5,h*.5,depth*.5);a.vx=flow.x;a.vz=flow.z;a.ready=true}
  s.material.opacity=clamp(.54+band.cover*.003-(a.layer===2?.12:0),.30,.90);
  s.material.color.copy(new T.Color(0xe8edf0).lerp(new T.Color(0x8c97a2),wet).lerp(new T.Color(0xf3c3a4),dusk*.32).lerp(new T.Color(0x526482),1-daylight));
  const vu=v.material.uniforms;vu.convective.value=cb?1:0;
  vu.cloudDark.value.copy(u.cloudDark.value);vu.cloudLight.value.copy(u.cloudLight.value);
  vu.sunLocal.value.copy(u.sunDir.value).divide(v.scale).normalize();vu.thickness.value=.72+band.cover*.0052+wet*.55+(cb?.35:0);
 });

}
function updateSky(t){
 if(!camera||!sky)return;const st=skyArt,dt=st.last==null?0:clamp((t-st.last)*.001,0,.17);st.last=t;
 // Model winds at the aircraft and cloud levels are independent. Maintain the
 // cloud field when the geographic scene recenters during long flights.
 const pos=navPosition(),prior=st.geoPrev;
 if(started&&pos&&state){
  if(prior){const geo=N.local({centerLat:prior.lat,centerLon:prior.lon,heading:W.heading||0},pos.lat,pos.lon);
   if(Number.isFinite(geo.x)&&Number.isFinite(geo.z)&&Math.hypot(geo.x,geo.z)<100000){st.travelX=((st.travelX||0)+state.x-prior.x-geo.x)%26000;st.travelZ=((st.travelZ||0)+state.z-prior.z-geo.z)%26000}}
  st.geoPrev={...pos,x:state.x,z:state.z}
 }
 const flightWind=WX.windAt(wxData,Math.max(0,state?.y||0)+st.datum),wind=WX.localWind(flightWind,W.heading||0);st.flightWind=flightWind;st.windX=wind.x;st.windZ=wind.z;
 const lowest=st.profile?.layers?.[0],sheet=WX.localWind(WX.windAt(wxData,lowest?(lowest.base+lowest.top)*.5:st.datum+650),W.heading||0);
 st.driftX=(st.driftX+sheet.x*dt)%26000;st.driftZ=(st.driftZ+sheet.z*dt)%26000;
 sky.material.uniforms.cloudShift.value.set(-(st.driftX+(st.travelX||0))/22000,-(st.driftZ+(st.travelZ||0))/22000);
 sky.material.uniforms.cameraHeight.value=camera.position.y;sky.material.uniforms.proDetail.value=graphicsMode==="pro"?1:0;st.deck.material.uniforms.proDetail.value=sky.material.uniforms.proDetail.value;SkyProUltra.update(T,graphicsMode,st);updateCloudDeck(st);
 st.rainFactor=WX.rainAt(st.profile,Math.max(0,state?.y||0)+st.datum);
 const span=26000,wrapNear=(x,c)=>c+((x-c+span*.5)%span+span)%span-span*.5,photo=photoMode()&&!state?.ground;
 const near=[],air=state?new T.Vector3(state.x,state.y,state.z):camera.position;
 let camDensity=0,airDensity=0,cbDensity=0;
 for(const s of clouds){const a=s.userData.skyArt,v=a.volume,q=a.target;
  if(q){const u=1-Math.exp(-dt*1.5);a.vx=mix(a.vx??q.vx,q.vx,u);a.vz=mix(a.vz??q.vz,q.vz,u);
   a.driftX=((a.driftX||0)+a.vx*dt)%span;a.driftZ=((a.driftZ||0)+a.vz*dt)%span;
   s.position.y=mix(s.position.y,q.y,u);s.scale.x=mix(s.scale.x,q.w,u);s.scale.y=mix(s.scale.y,q.h,u);
   v.scale.set(s.scale.x*.5,s.scale.y*.5,mix(v.scale.z,q.depth*.5,u))}
  s.position.x=wrapNear(a.x+(a.driftX||0)+(st.travelX||0),camera.position.x);s.position.z=wrapNear(a.z+(a.driftZ||0)+(st.travelZ||0),camera.position.z);v.position.copy(s.position);
  s.visible=a.active&&!photo;v.visible=false;
  if(!a.active)continue;
  const distance=camera.position.distanceTo(v.position),cd=cloudProximity(camera.position,a);
   // Collision is anchored to the aircraft, even when camera offset crosses a tiled cell boundary.
   const airCenter={x:wrapNear(a.x+(a.driftX||0)+(st.travelX||0),air.x),y:v.position.y,z:wrapNear(a.z+(a.driftZ||0)+(st.travelZ||0),air.z)},ad=cloudProximity(air,a,airCenter);
  camDensity=Math.max(camDensity,cd);airDensity=Math.max(airDensity,ad);if(a.cb)cbDensity=Math.max(cbDensity,ad);
  if(!photo&&(distance<SkyProUltra.preset(graphicsMode).cloudRadius||cd>.001||ad>.001))near.push([distance,a,s]);
 }
 // At most six expensive volumes; distant puffs remain low-cost sprites.
 near.sort((a,b)=>a[0]-b[0]);for(const [distance,a,s] of near.slice(0,SkyProUltra.preset(graphicsMode).cloudVolumes)){
  const v=a.volume,u=v.material.uniforms;v.visible=true;s.visible=false;
  u.eye.value.copy(camera.position).sub(v.position).divide(v.scale);
  const e=u.eye.value;u.inside.value=Math.max(Math.abs(e.x),Math.abs(e.y),Math.abs(e.z))<1?1:0;
  // Retain opaque aircraft/terrain occlusion even inside the volume;
  // world fog and the light mist overlay handle the nearby air.
  v.material.depthTest=true;u.phase.value=t*.001%3600;u.fade.value=1;u.sampleSteps.value=SkyProUltra.preset(graphicsMode).cloudSteps;u.proDetail.value=graphicsMode==="pro"?1:0;
 }
 st.cbRaw=cbDensity;st.airRaw=airDensity;const smooth=1-Math.exp(-dt*3.8);st.inside=mix(st.inside,photo?0:camDensity,smooth);st.airInside=mix(st.airInside,airDensity,smooth);st.cbInside=mix(st.cbInside||0,cbDensity,smooth);
 if(scene.fog){
  const top=st.profile?Math.max(st.profile.ground,...st.profile.layers.map(l=>l.top),st.profile.cb?.top||0)-st.datum:4500;const a=clamp((camera.position.y-top)/1600,0,1);st.effectiveBase=mix(st.baseFog,Math.min(st.baseFog,mix(.000021,.000039,st.storm)),a*a*(3-2*a));
  scene.fog.density=mix(st.effectiveBase,Math.max(st.effectiveBase,.0024),photo?0:st.inside);
  scene.fog.color.copy(sky.material.uniforms.horizon.value).lerp(new T.Color(0xb2cadf),a*st.day*.48).lerp(sky.material.uniforms.cloudLight.value,photo?0:st.inside*.75);
 }
}

// Flight stages: manual departure, accelerated geographical cruise, manual arrival.
function trueH(h){return wrap(h+rad(W.heading||0))}
function navPosition(){if(routeSession&&routeSession.phase==='cruise')return {lat:routeSession.lat,lon:routeSession.lon};if(freeGeo)return freeGeo;return layout&&state?N.geo(layout,state.x,state.z):null}
function routeGuide(p=navPosition()){return routePlan&&p?R.guide(routePlan,p):null}
function navCloudState(p){
 const tracks=[];for(const s of clouds){const a=s.userData.skyArt,q=a.target;if(!a.active||!q)continue;
  const c=N.cloudTrack(p,state,{x:a.x+(a.driftX||0)+(skyArt.travelX||0),z:a.z+(a.driftZ||0)+(skyArt.travelZ||0),vx:a.vx??q.vx,vz:a.vz??q.vz,w:s.scale.x,depth:a.volume.scale.z*2,base:s.position.y-s.scale.y/2+skyArt.datum,top:s.position.y+s.scale.y/2+skyArt.datum,cb:a.cb},W.heading||0);if(c)tracks.push(c)}
 const st=WX.status,model=wxData?.modelTime,actual=WX.mode==='live'&&wxData?.source!=='manual'&&st!=='offline';
 const label=actual?(st==='loading'||st==='cached'?'MODEL TERAKHIR':model?'MODEL':'METAR / EST')+(model?' '+new Date(model).toISOString().slice(11,16)+' UTC':''):'SIM '+(WX.mode==='live'?'OFFLINE':'MANUAL');
 return {clouds:tracks,cloudWeather:label};
}
function routeDestinationLayout(){return routePlan?.to?(routePlan.destinationLayout||(routePlan.destinationLayout=AF.get(routePlan.to))):null}
function navState(includeClouds=true){const p=navPosition(),localScene=!freeSector&&routeSession?.phase!=='cruise',preview=!localScene&&!!routePlan?.to;return p?{...p,started,heading:deg(trueH(state.h)),speed:speedGS(state),alt:state.y,airport:preview?routePlan.to:airport,layout:preview?routeDestinationLayout():localScene?layout:null,targetPreview:preview,airportMap:localScene?airportRoot?.userData.airportDetail?.map:null,route:routePlan,guide:routeGuide(p),trail,taxi:includeClouds&&groundArrival?(['pushback','tug-away','released'].includes(groundArrival.phase)?groundArrival.push:groundArrival.path).points.map(q=>N.geo(layout,q.x,q.z)):null,...(started&&includeClouds?navCloudState(p):{})}:null}
function discardRoot(root){
 if(!root)return;for(const t of root.userData.natural?.textures||[])t.dispose();const keep=new Set(Object.values(mats));for(const a of aircraftMaterials.values())for(const m of a)keep.add(m);const geos=new Set(),materials=new Set();
 root.traverse(o=>{if(o.geometry)geos.add(o.geometry);if(o.material){for(const m of Array.isArray(o.material)?o.material:[o.material])if(!keep.has(m))materials.add(m)}});
 root.parent?.remove(root);for(const g of geos)g.dispose();for(const m of materials){for(const k of ['map','normalMap','roughnessMap','alphaMap'])if(m[k])m[k].dispose();m.dispose()}
}
function satelliteTexture(im){
 const t=new T.Texture(im.image),w=im.image.naturalWidth||im.image.width,h=im.image.naturalHeight||im.image.height,pot=w>0&&h>0&&(w&(w-1))===0&&(h&(h-1))===0;
 t.encoding=T.sRGBEncoding;t.anisotropy=Math.min(graphicsMode==="pro"?16:8,renderer.capabilities.getMaxAnisotropy());t.generateMipmaps=pot;t.minFilter=pot?T.LinearMipmapLinearFilter:T.LinearFilter;t.needsUpdate=true;return t;
}
function satelliteGround(im,root,lo,wide=false,detail=false){
 if(!im||root!==airportRoot||!root.userData.natural)return;const b=im.bounds,d=root.userData.natural,u=d.uniforms;
 const texture=satelliteTexture(im);
 const k=detail?'Detail':wide?'Wide':'Near',old=u['u'+k].value;if(old&&old!==naturalBlank){old.dispose();d.textures=d.textures.filter(t=>t!==old)}
 d.textures.push(texture);u['u'+k].value=texture;u['u'+k+'Bounds'].value.set(b.west,b.south,b.east,b.north);u['u'+k+'Ready'].value=1;
 d[detail?'detail':wide?'wide':'near']=im;if(water)water.visible=false;groundSatellite=d;
 if(!wide&&!detail&&!root.userData.cover&&root.userData.landscapeOptions){
  const local=SkyCover.imageMap(im);
  if(local){const old=root.userData.landscapeGroup;discardRoot(old);root.userData.cover=local;
   const previousSeed=seed;seed=[...airport[0]].reduce((n,c)=>n*31+c.charCodeAt(0),7261)>>>0;
   buildLandscape(root,root.userData.landscapeOptions);seed=previousSeed}
 }
 if(root.visible&&!freeSector&&routeSession?.phase!=='cruise')$('geo-credit').hidden=false;if(!wide&&!detail)N.setImage(im);
}
function resetDownScene(){
 downRequestAt=0;downRequestSeq++;downPending=false;
}
function photoMode(){return view===3&&downPhoto}
function photoGround(){return !freeSector&&routeSession?.phase!=='cruise'&&state?terrainY(state.x,state.z):0}
function photoBaseFov(){return innerWidth<innerHeight?88:84}
function photoFov(){return clamp(photoBaseFov()/cameraViews[3].zoom,24,108)}
function photoCameraHeight(){
 const aspect=Math.max(.25,innerWidth/Math.max(1,innerHeight));
 // In portrait, an aircraft-height camera crops most of a satellite raster and
 // massively enlarges its ~10 m pixels. Frame a useful geographic area instead.
 // It is an external observation camera; aircraft altitude and physics do not move.
 const minWidth=aspect<1?2600:3000;
 const target=minWidth/(2*Math.tan(rad(photoBaseFov()/2))*aspect);
 return Math.max(150,(state?.y||0)-photoGround()+12,target)
}
function currentAerialSpan(){
 const aspect=Math.max(.25,innerWidth/Math.max(1,innerHeight)),h=photoCameraHeight(),width=2*h*Math.tan(rad(photoFov()/2))*Math.max(1,aspect),sceneSpan=width/111195*1.18*(1+Math.abs(cameraViews[3].pitch)*.75);
 return sceneSpan<=.035?.035:sceneSpan<=.061?.06:sceneSpan<=.121?.12:.24
}
function localDownImage(){
 const art=airportRoot?.userData.natural,group=airportRoot?.userData.landscapeGroup;
 if(!art)return;
 const loc=navPosition(),isPhoto=photoMode()&&!freeSector&&routeSession?.phase!=='cruise';
 const usable=loc&&(N.covers(art.detail,loc.lat,loc.lon,0)||N.covers(art.near,loc.lat,loc.lon,0)||N.covers(art.wide,loc.lat,loc.lon,0));
 art.uniforms.uPhoto.value=isPhoto?1:0;
 // When a real historical image covers the aircraft, keep the terrain unobstructed:
 // all illustrative terminal/apron/house models (and decorative runway mesh) are
 // hidden only in the airborne photographic view. Ground mode and physics stay intact.
 const clearView=isPhoto&&usable&&state&&!state.ground;
 const root=airportRoot;
 if(clearView&&!root.userData.photoHidden){
  const saved=new Map();for(const o of root.children){if(o.name==='Natural terrain near'||o.name==='Natural terrain far'||o===water||o===root.userData.runwayLights?.group)continue;saved.set(o,o.visible);o.visible=false}
  root.userData.photoHidden=saved;
 }else if(clearView&&root.userData.photoHidden){for(const o of root.userData.photoHidden.keys())o.visible=false}
 else if(!clearView&&root.userData.photoHidden){
  for(const [o,visible] of root.userData.photoHidden)o.visible=visible;delete root.userData.photoHidden
 }
 if(group&&!clearView&&group.visible===false&&!root.userData.photoHidden)group.visible=true;
 if(!started||!loc||freeSector||routeSession?.phase==='cruise')return;
 const span=N.scenerySpan(Math.max(0,state.y-terrainY(state.x,state.z)),isPhoto?currentAerialSpan():null),now=performance.now();
 if(art.detail?.bounds.span===span&&N.covers(art.detail,loc.lat,loc.lon,.18))return;
 if(downPending||(downRequestAt&&now-downRequestAt<12000))return;
 downPending=true;downRequestAt=now;const seq=++downRequestSeq,lo=layout;
 N.imageAt(loc.lat,loc.lon,span).then(im=>{if(im&&seq===downRequestSeq&&root===airportRoot&&!freeSector&&routeSession?.phase!=='cruise'){const p=navPosition();if(p&&N.covers(im,p.lat,p.lon,0))satelliteGround(im,root,lo,false,true)}}).finally(()=>{if(seq===downRequestSeq)downPending=false})
}
function rebuildAirport(ap,refresh=false){
 ap=ap||R.byCode.get('CGK');if(!ap)return;freeSector=false;
 const field=E?.airport(ap[0])||null;
 if(airportRoot&&airport&&airport[0]===ap[0]&&!refresh&&terrainField?.source===field?.source&&(!SkyAirportLayout.get(ap)||airportRoot.userData.airportDetail)){airportRoot.visible=true;return}
 const oldDatum=airportDatum,keepHeight=refresh&&airport?.[0]===ap[0]&&started&&state;
 const epoch=++airportEpoch;resetDownScene();gateScene=null;taxiRibbon=null;discardRoot(airportRoot);airport=ap;layout=AF.get(ap);Object.assign(W,layout);
 terrainField=field;airportDatum=field?Math.max(0,field.sample(layout.centerLat,layout.centerLon)):0;
 if(keepHeight){if(!state.ground)state.y+=oldDatum-airportDatum;if(Number.isFinite(state.apAlt))state.apAlt+=oldDatum-airportDatum;}
 seed=[...ap[0]].reduce((n,c)=>n*31+c.charCodeAt(0),7261)>>>0;
 vehicles=[];airportLife=null;groundSatellite=null;airportRoot=new T.Group();scene.add(airportRoot);airportRoot.userData.cover=SkyCover.grid(window.SKY_LANDCOVER?.[ap[0]]);makeAirport(airportRoot,layout);batchStatic(airportRoot,new Set([water,...vehicles.map(a=>a.v),...(airportLife?.moving||[]),...(airportRoot.userData.mappedLife?.moving||[]),gateScene?.movable,gateScene?.tug?.group,airportRoot.userData.landscapeGroup]));SkyRealism.groundShadows(airportRoot,makeAirport.weatherSurfaces);airportObjects=[airportRoot];
 $('geo-credit').hidden=true;
 if(wxData&&wxLoc)applyWeather(wxData,wxLoc,wxStatus);
 const span=layout.other.some(r=>Math.hypot(r.x,r.z)+r.length/2>5500)?.24:.12;
 N.imageAt(layout.centerLat,layout.centerLon,span).then(im=>{if(im&&epoch===airportEpoch&&airportRoot){satelliteGround(im,airportRoot,layout)}});
 // Actual OSM airport geometry on demand, cached for the session. A failed or late
 // response retains the current marked SIM layout; never reset an active taxi/landing.
 if(!refresh&&!window.SKY_AIRPORT_DETAIL?.[ap[0]]&&!SkyAirportLayout.get(ap))SkyAirportLayout.load(ap).then(raw=>{
  if(!raw||airport?.[0]!==ap[0]||airportRoot?.userData.airportDetail||freeSector||routeSession?.phase==='cruise'||groundArrival)return;
  const safe=!started||!state||state.ground&&Math.abs(state.x)<layout.width/2&&state.v<1||!state.ground&&state.y>terrainY(state.x,state.z)+180;
  if(safe)rebuildAirport(ap,true);
 });
 // One regional historical image adds forest, fields and coast color to distant hills.
 N.imageAt(layout.centerLat,layout.centerLon,.48).then(im=>{if(im&&epoch===airportEpoch&&airportRoot)satelliteGround(im,airportRoot,layout,true)});
 // Apply a downloaded field only when no unsafe height change to the player's aircraft
 // would occur. Otherwise keep it cached for the next mission. No resetting controls.
 if(!refresh&&E&&field?.source!=='DEM online')E.loadAirport(ap[0],layout.centerLat,layout.centerLon).then(f=>{
  if(!f||epoch!==airportEpoch||freeSector||routeSession?.phase==='cruise')return;
  const datum=Math.max(0,f.sample(layout.centerLat,layout.centerLon)),safe=!started||!state||(state.ground&&!!runwayAt(state.x,state.z,160))||(!state.ground&&state.y+airportDatum-datum>terrainWith(state.x,state.z,f,datum)+110);
  if(safe&&!groundArrival)rebuildAirport(ap,true);
 });
}
function speedAltitude(s){return Math.max(0,s.y-3.31+(freeSector||routeSession?.phase==='cruise'?0:airportDatum))}
function speedIAS(s){return SkyPerformance.indicated(SkyPerformance.get(variant),s.v,speedAltitude(s))}
function speedGS(s){return s.ground?s.v:(Number.isFinite(s.gs)?s.gs:s.v)}
function profileSpeedText(id){const p=SkyPerformance.get(id);return '~'+Math.round(SkyPerformance.cruiseTAS(p)/SkyPerformance.KT)+' KT TAS jelajah • SIM'}
function selectAircraft(v,id=$('airline-select')?.value||'sky',force=false){
 const carrier=SkyAirlines.get(id);v=SkyAirlines.choose(carrier.id,v||'A320');if(jet&&variant===v&&operator===carrier.id&&!force)return;
 if(jet){jet.parent?.remove(jet);const geo=new Set();jet.traverse(o=>{if(o.geometry)geo.add(o.geometry)});for(const g of geo)g.dispose();const key=jet.userData.materialKey,old=aircraftMaterials.get(key);if(old){for(const m of old){m.map?.dispose();m.dispose()}aircraftMaterials.delete(key)}}
 operator=carrier.id;variant=v;jet=buildAircraft(scene,1,0xe8ecee,v,carrier);SkyRealism.aircraftShadows(jet);$('airline-code').textContent=operator==='sky'?'SOFIA & ALI':carrier.code;$('aircraft-label').textContent=v;$('brand').title=SkyAirlines.nameFor(carrier.id,v)+' • '+SkyAirlines.names[v]+' (SIM)';pilotType();
}
function initSelectors(){
 const sel=$('practice-airport'),search=$('practice-search'),carrier=$('airline-select'),fleet=$('fleet-select');
 // Existing all-aircraft default remains accessible. Airline options constrain available families only.
 for(const group of ['Simulasi','Indonesia','Internasional']){
  const opt=document.createElement('optgroup');opt.label=group;
  for(const r of SkyAirlines.rows.filter(x=>group==='Internasional'?!['Simulasi','Indonesia'].includes(x.country):x.country===group)){const o=document.createElement('option');o.value=r.id;o.textContent=r.name+(group==='Internasional'?' • '+r.country:'');opt.append(o)}
  carrier.append(opt);
 }
 carrier.value='sky';
 function filter(){const r=SkyAirlines.get(carrier.value),keep=SkyAirlines.choose(r.id,fleet.value);fleet.replaceChildren();for(const type of r.types){const o=document.createElement('option');o.value=type;o.textContent=SkyAirlines.names[type];fleet.append(o)}fleet.value=keep;note()}
 function fill(){const keep=sel.value||'CGK',q=search.value.toLowerCase().trim(),rows=window.SKY_AIRPORTS.filter(a=>!q||a.slice(0,4).join(' ').toLowerCase().includes(q)||a[6].toLowerCase().includes(q));sel.replaceChildren();if(!rows.some(a=>a[0]===keep))rows.unshift(R.byCode.get(keep));for(const a of rows){if(!a)continue;const o=document.createElement('option');o.value=a[0];o.textContent=a[0]+' · '+a[1]+' ('+a[3]+')';sel.append(o)}sel.value=keep;note()}
 function note(){const a=R.byCode.get(sel.value)||R.byCode.get('CGK'),lo=AF.get(a),v=fleet.value,r=SkyAirlines.get(carrier.value),dp=SkyDeck.get(v);$('fleet-info').textContent=SkyAirlines.nameFor(r.id,v)+' • '+r.types.length+' tipe game • '+dp.engines+' mesin • '+dp.description+' • '+profileSpeedText(v)+' • '+a[0]+' RWY '+lo.le+'/'+lo.he+' '+Math.round(lo.length).toLocaleString('id-ID')+' m × '+Math.round(lo.width)+' m';$('airline-palette').style.setProperty('--fleet-trim',r.trim||'#174e81');$('airline-palette').style.setProperty('--fleet-accent',r.accent||'#5aaec0');const img=$('airline-logo'),key=SkyAirlines.brandKey(r.id,v),mark=brandImages.get(key)?.logo;img.hidden=!mark;if(mark){img.src=mark.src;img.alt='Logo '+SkyAirlines.nameFor(r.id,v)}else{img.removeAttribute('src');img.alt=''}$('airline-palette').textContent=SkyAirlines.nameFor(r.id,v)+' · '+(SkyAirlines.names[v]||'');}
 carrier.addEventListener('change',filter);search.addEventListener('input',fill);sel.addEventListener('change',note);fleet.addEventListener('change',note);fill();filter();
}
// Recenter the scene when leaving local scenery; keep real geographic position,
// attitude, speed, altitude, pilot settings and elapsed flight time intact.
// Choose the selected destination by its own runway layout, not the origin.
// Hysteresis (10 km entry / 11.5 km exit) prevents swapping at a boundary.
function manualDestination(p,s){
 if(!p||!routePlan?.to||routeSession||s.ground||s.done||(!freeSector&&airport?.[0]===routePlan.to[0]))return null;
 const target=routeDestinationLayout(),xy=N.local(target,p.lat,p.lon),range=Math.hypot(xy.x,xy.z);
 if(!Number.isFinite(range)||range>10000)return null;
 if(!freeSector&&range+500>=Math.hypot(s.x,s.z))return null;
 return {ap:routePlan.to,xy,range}
}
function enterManualDestination(s,p,target){
 const oldDatum=freeSector?0:airportDatum,msl=s.y+oldDatum,hdg=trueH(s.h);
 const apAlt=Number.isFinite(s.apAlt)?s.apAlt+oldDatum:null,apH=Number.isFinite(s.apHeading)?trueH(s.apHeading):null;
 rebuildAirport(target.ap);cruiseScenery(false);
 const xy=N.local(layout,p.lat,p.lon);s.x=xy.x;s.z=xy.z;s.y=msl-airportDatum;s.h=wrap(hdg-rad(W.heading||0));
 if(apAlt!==null)s.apAlt=apAlt-airportDatum;if(apH!==null)s.apHeading=wrap(apH-rad(W.heading||0));
 freeGeo=null;freeSector=false;mission='landing';s.stage=0;incident.runway=null;
 // Manual flight stays manual: no reset('landing'), teleport, forced gear,
 // speed or automatic approach. Track the selected destination through taxi.
 const r=R.route(routePlan.from,routePlan.to);
 r.phase='arrival';r.manual=true;r.lat=p.lat;r.lon=p.lon;r.progress=R.guide(routePlan,p)?.progress||0;routeSession=r;
 R.setFlight(r);sync();if(WX)WX.locationChanged();say('BANDARA TUJUAN '+target.ap[0]+' • '+target.ap[1]+' • runway siap, lanjut kendali manual (SIM).',10);
}
function updateFreeGeo(s,prevX,prevZ){
 if(!layout||routeSession?.phase==='cruise')return;
 if(!freeSector){
   const p=N.geo(layout,s.x,s.z),dest=manualDestination(p,s);
   if(dest){enterManualDestination(s,p,dest);return}
   if(mission==='free'&&!routeSession)freeGeo=p;
   if(Math.hypot(s.x,s.z)>LOCAL_EXIT&&!s.ground){
    const continuing=mission!=='free'||!!routeSession;
    freeGeo=p;
    if(continuing){routeSession=null;mission='free';s.stage=0;R.setFlight(null);$('route-mission').hidden=true}
    // Local coordinates store height above airport datum; global uses MSL.
    s.y+=airportDatum;if(Number.isFinite(s.apAlt))s.apAlt+=airportDatum;
    freeSector=true;cruiseScenery(true);s.x=0;s.z=0;
    if(WX)WX.locationChanged();
    if(continuing)say('LANJUT TERBANG BEBAS • wilayah baru, posisi pesawat tetap.',6);
   }
 }else{
   const dx=s.x-prevX,dz=s.z-prevZ,dist=Math.hypot(dx,dz);
   if(dist>0)freeGeo=N.step(freeGeo.lat,freeGeo.lon,deg(trueH(Math.atan2(dx,-dz))),dist);
   s.x=0;s.z=0;
   const target=manualDestination(freeGeo,s);if(target){enterManualDestination(s,freeGeo,target);return}
   const pos=N.local(layout,freeGeo.lat,freeGeo.lon);
   if(Math.hypot(pos.x,pos.z)<LOCAL_RETURN){freeSector=false;s.x=pos.x;s.z=pos.z;s.y-=airportDatum;if(Number.isFinite(s.apAlt))s.apAlt-=airportDatum;cruiseScenery(false);if(WX)WX.locationChanged()}
 }
}
// Reduce positive vertical speed smoothly as the game ceiling approaches.
// The plane can level out, turn and descend; no forced reset or done flag.
function integrateAltitude(s,dt,floor=-Infinity){
 if(s.vs>0)s.vs=Math.min(s.vs,Math.max(0,(SIM_CEILING-s.y)*.24));
 s.y=clamp(s.y+s.vs*dt,floor,SIM_CEILING);
 if((s.y>=SIM_CEILING&&s.vs>0)||(s.y<=floor&&s.vs<0))s.vs=0;
}
// The bridge components are excluded from static mesh batching.
function poseBridge(amount){
 const g=gateScene;if(!g)return;const d=jet?.userData.gateDoor||{forward:13.2,side:2.05,height:4.1},p=SkyGround.bridgeTargets(d,amount,g.anchor);
 function segment(o,a,b){const v=new T.Vector3(b.x-a.x,b.y-a.y,b.z-a.z);o.position.set((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);o.quaternion.setFromUnitVectors(new T.Vector3(1,0,0),v.clone().normalize());o.scale.x=v.length()}
 segment(g.tunnel,p.base,p.elbow);segment(g.head,p.elbow,p.head);g.hood.position.set(p.head.x,p.head.y,p.head.z-.45);g.support.position.set(p.elbow.x,p.elbow.y/2-.3,p.elbow.z);g.support.scale.y=Math.max(.5,p.elbow.y-1);g.bogie.position.set(p.elbow.x,0,p.elbow.z);
}
function poseTug(arrival,s=state){
 const scene=gateScene,t=scene?.tug;if(!t)return;
 const nose=jet?.userData.noseGear||13,stage=SkyGround.world(scene,scene.mapped?363:383,128),p=arrival&&s?SkyGround.tugPose(arrival,s,nose):{...stage,h:scene.mapped?scene.mapped.h+Math.PI/2:scene.side*Math.PI,bar:0,moving:false};
 const d=t.last?Math.hypot(p.x-t.last.x,p.z-t.last.z):0;t.last=p;
 t.body.position.set(p.x,terrainY(p.x,p.z),p.z);t.body.rotation.y=-p.h;
 for(const w of t.wheels)w.rotation.x+=d/.64;
 t.beacon.visible=p.moving?Math.floor((arrival?.clock||0)*5)%2===0:true;
 if(p.bar>0){
  const a=new T.Vector3(p.hitch.x,terrainY(p.hitch.x,p.hitch.z)+.55,p.hitch.z),b=new T.Vector3(p.hook.x,terrainY(p.hook.x,p.hook.z)+.48,p.hook.z);b.lerpVectors(a,b,p.bar);
  const v=b.clone().sub(a);t.towbar.position.copy(a).lerp(b,.5);t.towbar.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.clone().normalize());t.towbar.scale.y=v.length();t.towbar.visible=true;t.fork.position.copy(b);t.fork.rotation.y=-p.h;t.fork.visible=p.bar>.95;
 }else{t.towbar.visible=t.fork.visible=false}
}
function clearArrival(){
 groundArrival=null;poseBridge(0);poseTug(null);if(taxiRibbon){taxiRibbon.parent?.remove(taxiRibbon);taxiRibbon.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose()});taxiRibbon=null}
}
function arrivalRibbon(path){
 const root=new T.Group(),road=gateScene?.taxiMat?.clone()||material(0x42484a,.94),mark=new T.MeshBasicMaterial({color:0xe9bc39,side:T.DoubleSide,toneMapped:false});airportRoot.add(root);taxiRibbon=root;road.color.multiplyScalar(.89);road.roughness=.96;
 const roads=[],marks=[],uv=[],n=Math.max(1,Math.ceil(path.length/4)),surface=(x,z)=>airportRoot.userData.groundAt?.(x,z)??terrainY(x,z);
 const sample=d=>{const p=SkyGround.at(path,d),a=SkyGround.at(path,Math.max(0,d-2)),b=SkyGround.at(path,Math.min(path.length,d+2));const h=Math.atan2(b.x-a.x,-(b.z-a.z));return {...p,nx:Math.cos(h),nz:Math.sin(h)}};
 function strip(arr,a,b,left,right,height,tex){
  const q=[{x:a.x+a.nx*left,z:a.z+a.nz*left},{x:a.x+a.nx*right,z:a.z+a.nz*right},{x:b.x+b.nx*left,z:b.z+b.nz*left},{x:b.x+b.nx*right,z:b.z+b.nz*right}];
  for(const i of [0,1,2,2,1,3]){const p=q[i];arr.push(p.x,surface(p.x,p.z)+height,p.z);if(tex)uv.push(p.x/12,p.z/12)}
 }
 let a=sample(0);
 for(let i=1;i<=n;i++){
  const b=sample(path.length*i/n),mid={x:(a.x+b.x)/2,z:(a.z+b.z)/2,nx:(a.nx+b.nx)/2,nz:(a.nz+b.nz)/2};
  // Never cover the existing runway or recreate a broad ribbon over apron/concrete.
  if(!runwayAt(mid.x,mid.z,3)){
   const mapped=gateScene?.mapped;
   // Cover the whole simulated corridor except established apron and runway.
   // The prior broad padded centerline test falsely reported pavement where grass was visible.
   const missing=mapped?!SkyAirportDetail.apronCovers(mapped,mid,mid.nx,mid.nz,17):![-16,0,16].every(d=>SkyGround.paved(gateScene,{x:mid.x+mid.nx*d,z:mid.z+mid.nz*d},1.5));
   if(missing){strip(roads,a,b,-17,17,.37,true);for(const edge of [-15.7,15.7]){strip(marks,a,b,edge-.14,edge+.14,.46,false);strip(marks,a,b,edge-.65,edge-.40,.46,false)}}
   strip(marks,a,b,-.23,.23,.47,false)
  }
  a=b;
 }
 for(const [v,m,tex] of [[roads,road,true],[marks,mark,false]])if(v.length){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));if(tex)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();m.side=T.DoubleSide;mesh(root,g,m)}
}
function readyArrival(s){
 if(!gateScene||freeSector||!s.ground||s.stage!==2||incident.result&&incident.result.kind!=='recovered')return false;
 groundArrival=SkyGround.create(s,gateScene,jet?.userData.noseGear||13);s.done=true;s.v=0;s.thr=SkyPanels.setCommon(panelState,0);s.brake=true;sync();
 if(routeSession?.phase==='arrival'){routeSession.progress=1;routeSession.phase='taxi-ready';R.setFlight(routeSession)}
 say('Landing berhasil • skor '+s.score+'/100. Tekan TAXI KE GATE '+(gateScene.label||'G6')+'.',999);return true
}
function startGroundArrival(){
 const a=groundArrival,s=state;if(!a)return false;
 if(a.phase==='ready'){a.phase='taxi';s.done=false;s.brake=false;s.flaps=0;s.spoiler=0;arrivalRibbon(a.path);if(routeSession)routeSession.phase='taxi';releasePilot();sync();say('Taxi menuju terminal '+(gateScene.label||'G6')+' • ikuti garis kuning SIM.',8);return true}
 if(a.phase==='parked'){a.phase='retract';s.done=false;s.brake=true;view=1;Object.assign(cameraViews[1],{yaw:rad(-105),pitch:rad(12),zoom:.60});updateCameraUI();$('view').textContent='Kamera: Belakang';$('cockpit').style.display='none';$('crosshair').style.display='none';say('Garbarata mundur • traktor bersiap menjemput roda depan.',8);return true}
 if(a.phase==='released'){clearArrival();s.done=true;for(let i=0;i<panelState.n;i++)SkyPanels.setEngine(panelState,i,true);return continueSuccessfulLanding()}
 togglePause();return true
}
function simGroundArrival(dt,s){
 const a=groundArrival,prior=a.phase,p=SkyGround.advance(a,dt);
 s.h=wrap(p.h);a.clock=(a.clock||0)+dt;
 Object.assign(s,{x:p.x,z:p.z,y:terrainY(p.x,p.z)+3.31,v:p.v,vs:0,p:0,r:0,gear:true,flaps:0,spoiler:0,ap:false,ground:true,thr:SkyPanels.setCommon(panelState,a.phase==='taxi'?clamp(.06+p.v*.012,.06,.17):0),brake:p.v<.01});
 if(freeGeo)freeGeo=N.geo(layout,s.x,s.z);poseBridge(a.bridge);poseTug(a,s);
 if(a.phase!==prior){
  if(a.phase==='docking'){s.brake=true;for(let i=0;i<panelState.n;i++)SkyPanels.setEngine(panelState,i,false);if(view===0||(gateScene.mapped&&view===1)){view=1;Object.assign(cameraViews[1],{yaw:rad(75),pitch:rad(18),zoom:.58});updateCameraUI();$('view').textContent='Kamera: Belakang';$('cockpit').style.display='none';$('crosshair').style.display='none'}say('Parkir '+(gateScene.label||'G6')+(gateScene.remote?' • mesin mati • parkir apron.':' • mesin mati • garbarata merapat.'),12)}
  if(a.phase==='parked'){s.done=true;if(routeSession){routeSession.phase='complete';routeSession.score=s.score;R.setFlight(routeSession)}say((gateScene.label||'G6')+(gateScene.remote?' • Parkir apron selesai. Selamat datang!':' • Garbarata terhubung ke terminal. Selamat datang!'),999)}
  if(a.phase==='tug-approach')say('Traktor pushback mendekati pesawat.',12);
  if(a.phase==='couple')say('Traktor menyambung towbar ke roda depan.',4);
  if(a.phase==='pushback')say('Pushback • traktor mendorong dan membelokkan pesawat.',8);
  if(a.phase==='tug-away')say('Towbar dilepas, traktor menyingkir dari jalur taxi.',8);
  if(a.phase==='released'){s.done=true;s.brake=true;say('Traktor terlepas • pesawat siap taxi. Tekan LANJUT BEBAS.',999)}
  sync()
 }
}
function continueSuccessfulLanding(){
 if(!started||!state||!state.done||state.stage!==2||!state.ground)return false;
 if(incident.result?.kind==='recovered'){incident.result=null;$('incident-result').hidden=true}
 const s=state;routeSession=null;routePlan=null;mission='free';s.done=false;s.stage=0;s.ap=false;s.thr=0;
 freeGeo=N.geo(layout,s.x,s.z);R.setFlight(null);$('route-mission').hidden=true;
 releasePilot();sync();SkyAudio.reset();SkySystems.reset(true);if(WX)WX.locationChanged();
 say('Misi selesai • lanjut bebas dari posisi berhenti. Lepaskan rem bila ingin bergerak.',6);return true
}
function updateTrail(t){if(!started||paused||t-lastTrailAt<1000)return;const p=navPosition();if(p){trail.push({...p});if(trail.length>240)trail.shift();lastTrailAt=t}}
function makeCruiseSurface(){
 const blank=naturalBlank, u={uMovingNear:{value:blank},uMovingWide:{value:blank},uMovingNearBounds:{value:new T.Vector4(-180,-90,180,90)},uMovingWideBounds:{value:new T.Vector4(-180,-90,180,90)},uMovingNearReady:{value:0},uMovingWideReady:{value:0},uMovingGeo:{value:new T.Vector4(0,0,6,6)},uHorizonFade:{value:1},...cityLighting()};
 const mat=new T.MeshStandardMaterial({map:cruiseTex,color:0xffffff,roughness:1,transparent:true,depthWrite:true});
 mat.customProgramCacheKey=()=>'skyways-moving-satellite-v457';
 mat.onBeforeCompile=sh=>{
  Object.assign(sh.uniforms,u);
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute float cruiseElev;\nvarying vec2 vAerialUv;varying float vCruiseElev;varying float vCruiseUp;').replace('#include <begin_vertex>','#include <begin_vertex>\nvAerialUv=uv;vCruiseElev=cruiseElev;vCruiseUp=normal.z;');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
  varying vec2 vAerialUv;varying float vCruiseElev,vCruiseUp;uniform sampler2D uMovingNear,uMovingWide;
  uniform vec4 uMovingNearBounds,uMovingWideBounds,uMovingGeo;
  uniform float uMovingNearReady,uMovingWideReady,uHorizonFade;
  vec2 aerialUv(vec2 a,vec4 b){return (a-b.xy)/max(b.zw-b.xy,vec2(.00001));}
  float aerialEdge(vec2 t){vec2 e=min(t,1.-t);return smoothstep(0.,.04,min(e.x,e.y));}
  ${cityShader}
  `).replace('#include <map_fragment>',`#include <map_fragment>
  vec2 aGeo=vec2(mod(uMovingGeo.x+(vAerialUv.x-.5)*uMovingGeo.z+180.,360.)-180.,uMovingGeo.y+(vAerialUv.y-.5)*uMovingGeo.w);
  vec2 aWide=aerialUv(aGeo,uMovingWideBounds),aNear=aerialUv(aGeo,uMovingNearBounds);
  vec3 wPhoto=pow(max(texture2D(uMovingWide,clamp(aWide,0.,1.)).rgb,vec3(.0001)),vec3(2.2));
  vec3 nPhoto=pow(max(texture2D(uMovingNear,clamp(aNear,0.,1.)).rgb,vec3(.0001)),vec3(2.2));
  diffuseColor.rgb=mix(diffuseColor.rgb,wPhoto,aerialEdge(aWide)*uMovingWideReady);
  diffuseColor.rgb=mix(diffuseColor.rgb,nPhoto,aerialEdge(aNear)*uMovingNearReady);
  diffuseColor.rgb*=mix(1.,.63,max(aerialEdge(aWide)*uMovingWideReady,aerialEdge(aNear)*uMovingNearReady));
  float originalSea=step(diffuseColor.r*1.15,diffuseColor.b)*step(diffuseColor.g*.92,diffuseColor.b);
  float blueSea=mix(originalSea,max(1.-smoothstep(-35.,-2.,vCruiseElev),step(diffuseColor.r*1.10,diffuseColor.b)*step(diffuseColor.g*.88,diffuseColor.b)*(1.-smoothstep(3.,130.,vCruiseElev))),uHorizonFade);
  // Artistic terrain microtexture follows geographical position and DEM slope.
  // Actual satellite imagery remains primary; photo mode is untouched.
  float actualPhoto=max(aerialEdge(aWide)*uMovingWideReady,aerialEdge(aNear)*uMovingNearReady);
  float land3D=(1.-blueSea)*uHorizonFade;
  float steep=1.-clamp(vCruiseUp,0.,1.);
  vec2 texelGeo=aGeo*vec2(850.,850.);
  vec2 cell=floor(texelGeo),f=fract(texelGeo);f=f*f*(3.-2.*f);
  float broad=mix(mix(cityHash(cell),cityHash(cell+vec2(1.,0.)),f.x),mix(cityHash(cell+vec2(0.,1.)),cityHash(cell+vec2(1.,1.)),f.x),f.y);
  float grain=cityHash(floor(texelGeo*4.));grain=mix(grain,.5,smoothstep(.30,1.4,length(fwidth(texelGeo*4.))));
  float forest=smoothstep(.06,.20,diffuseColor.g/(max(.001,diffuseColor.r+diffuseColor.g+diffuseColor.b))-.30);
  float exposed=smoothstep(.025,.24,steep)*smoothstep(250.,1550.,vCruiseElev);
  float snowLine=mix(4850.,1500.,smoothstep(22.,67.,abs(aGeo.y)));
  float snow=smoothstep(snowLine,snowLine+850.,vCruiseElev)*(1.-smoothstep(.21,.58,steep));
  float highland=smoothstep(650.,2400.,vCruiseElev);
  vec3 textured=diffuseColor.rgb*(.72+.48*broad+.10*grain);
  textured=mix(textured,textured*vec3(.80,.92,.79),highland*.43);
  textured=mix(textured,textured*vec3(.90,1.04,.87),forest*.34);
  textured=mix(textured,mix(textured,vec3(.18,.17,.15),.29+.18*broad),exposed*.79);
  textured=mix(textured,vec3(.66,.72,.77)*(.86+.14*broad),snow*.85);
  diffuseColor.rgb=mix(diffuseColor.rgb,textured,land3D*mix(.75,.14,actualPhoto));
  // Muted slope micro-contrast on live imagery without replacing its colors.
  diffuseColor.rgb*=1.-land3D*steep*(.17+.14*actualPhoto);
  diffuseColor.rgb*=1.-uCityNight*.63;
  `).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
  if(uCityNight>.001)totalEmissiveRadiance+=cityEmission(aGeo,nightDensity(aGeo),blueSea,0.,0.);
  `).replace('#include <fog_fragment>',`#include <fog_fragment>
  // Feather the finite satellite patch into the actual sky behind it.
  // Circular distance hides all four square map edges, including diagonal views.
  float rim=smoothstep(.61,.995,length(2.*(vAerialUv-.5)))*uHorizonFade;
  if(rim>.998)discard;
  gl_FragColor.a*=1.-rim;
  `);
  SkyProUltra.terrain(sh,T,true);
 };
 cruiseAerial={uniforms:u,near:null,wide:null,nearAt:0,wideAt:0,seq:0,pendingNear:false,pendingWide:false};
 return mat
}
function clearCruiseImages(){
 const d=cruiseAerial;if(!d)return;d.seq++;
 for(const k of ['Near','Wide']){const tex=d.uniforms['uMoving'+k].value;if(tex&&tex!==naturalBlank)tex.dispose();d.uniforms['uMoving'+k].value=naturalBlank;d.uniforms['uMoving'+k+'Ready'].value=0;}
 d.near=d.wide=null;d.nearAt=d.wideAt=0;d.pendingNear=d.pendingWide=false
}
function updateCruiseImages(lat,lon,latSpan,lonSpan){
 const d=cruiseAerial;if(!d)return;const u=d.uniforms;
 u.uMovingGeo.value.set(lon,lat,lonSpan,latSpan);if(u.uHorizonFade)u.uHorizonFade.value=photoMode()?0:1;
 u.uMovingNearReady.value=d.near?1:0;u.uMovingWideReady.value=d.wide?1:0;
 if(d.lastPhoto!==photoMode()){
  if(d.lastPhoto!==undefined){d.seq++;d.pendingNear=d.pendingWide=false;d.nearAt=0;d.near=null}
  d.lastPhoto=photoMode();
 }
 const now=performance.now(),span=N.scenerySpan(state.y,photoMode()?currentAerialSpan():null),seq=d.seq;
 for(const k of ['Near','Wide']){
  const name=k.toLowerCase(),chosen=k==='Near'?span:1.2,period=k==='Near'?12000:28000,pending='pending'+k;
  if(d[name]?.bounds.span===chosen&&N.covers(d[name],lat,lon,.17))continue;
  if(d[pending]||(d[name+'At']&&now-d[name+'At']<period))continue;
  d[pending]=true;d[name+'At']=now;
  const applyImage=im=>{
   if(!im||seq!==d.seq||!cruisePlane.visible)return;
   const p=navPosition();if(!p||!N.covers(im,p.lat,p.lon,0))return;
   const tex=satelliteTexture(im);
   const old=u['uMoving'+k].value;if(old&&old!==naturalBlank)old.dispose();u['uMoving'+k].value=tex;
   const b=im.bounds;u['uMoving'+k+'Bounds'].value.set(b.west,b.south,b.east,b.north);u['uMoving'+k+'Ready'].value=1;d[name]=im;
  };
  N.imageAt(lat,lon,chosen).then(async im=>{
   applyImage(im);
   // Keep the local scene visible during optional refinement of coarse tiles.
   if(k!=='Near'||im?.source!=='ultra'||d[name]!==im||!photoMode()||navigator.onLine===false)return;
   const region=window.SkyUltra.regions().find(tile=>tile.id===im.region);
   if(!region||region.width>=4096||window.SkyUltra.pixels(region,N.bounds(lat,lon,chosen))>=650)return;
   const better=await N.imageAt(lat,lon,chosen,true);
   if(photoMode()&&better?.source==='live'&&d[name]===im)applyImage(better);
  }).finally(()=>{if(seq===d.seq)d[pending]=false})
 }
 $('geo-credit').hidden=!(d.near||d.wide)
}
function cruiseGeometry(){const seg=SkyProUltra.preset(graphicsMode).cruiseSegments,g=new T.PlaneGeometry(76000,76000,seg,seg);g.setAttribute("cruiseElev",new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count),1));return g}
function initGeo(){
 airportObjects=airportRoot?[airportRoot]:[];
 cruiseTex=new T.TextureLoader().load('earth.webp');cruiseTex.encoding=T.sRGBEncoding;cruiseTex.wrapS=T.RepeatWrapping;cruiseTex.wrapT=T.ClampToEdgeWrapping;cruiseTex.anisotropy=4;indoTex=new T.TextureLoader().load('indonesia.webp');indoTex.encoding=T.sRGBEncoding;indoTex.wrapS=indoTex.wrapT=T.ClampToEdgeWrapping;indoTex.generateMipmaps=false;indoTex.minFilter=T.LinearFilter;indoTex.anisotropy=4;
 if(airportRoot?.userData.natural){const u=airportRoot.userData.natural.uniforms;u.uWorldMap.value=cruiseTex;u.uIndoMap.value=indoTex;u.uWorldReady.value=1;u.uIndoReady.value=1;}
 const g=cruiseGeometry();
 cruisePlane=mesh(scene,g,makeCruiseSurface());cruisePlane.rotation.x=-Math.PI/2;cruisePlane.position.y=-35;cruisePlane.renderOrder=-20;cruisePlane.visible=false;
}
function cruiseScenery(on){
 if(!cruisePlane)return;resetDownScene();clearCruiseImages();phoneFrames?.cancel();reliefKey=null;geoRelief=null;reliefReq++;reliefAsked=0;for(const o of airportObjects)o.visible=!on;cruisePlane.visible=on;$('geo-credit').hidden=on||!groundSatellite;
}
let pilotName='';
function capturePilot(field){
 const input=$(field),name=SkySystems.cleanPilot(input.value);
 input.setCustomValidity(name?'':'Isi nama pilot (1–32 huruf; boleh spasi, titik, tanda hubung).');
 input.placeholder=name?'Masukkan nama pilot':'Isi nama pilot dulu untuk mulai';input.style.outline=name?'':'2px solid #ffb347';
 if(!name){input.reportValidity();input.scrollIntoView({block:'nearest'});input.focus();return false}
 pilotName=name;$('pilot-name').value=name;$('route-pilot-name').value=name;$('radio-pilot').textContent='KAPTEN '+name;return true;
}
function resetRoute(){
 routeSession=null;routePlan=null;freeGeo=null;freeSector=false;trail=[];cruiseScenery(false);if(R)R.setFlight(null);$('route-mission').hidden=true;
}
function beginRoute(r){
 setCameraDrawer(false);
 resetCamera();routeSession=r;routePlan={from:r.from,to:r.to,km:r.km};freeGeo=null;freeSector=false;trail=[];selectAircraft($('fleet-select').value);rebuildAirport(r.from);cruiseScenery(false);reset('takeoff');paused=false;started=true;$('overlay').hidden=true;$('pause').textContent='Jeda';
 routeSession.phase='departure';if(WX)WX.locationChanged();armScenario();$('route-mission').hidden=false;R.setFlight(r);routeHud(0,true);
 say('Berangkat '+r.from[0]+' • '+r.from[1]+'. Naikkan daya dan lepas landas.',14);
}
function beginCruise(){
 const r=routeSession;if(!r||r.phase!=='departure')return;r.phase='cruise';r.progress=0;
 const a=R.point(r.from,r.to,0),b=R.point(r.from,r.to,.001);
 const prof=SkyPerformance.get(variant),alt=SkyPerformance.routeAltitude(prof,r.km),v=SkyPerformance.normalTAS(prof,alt);
 // Existing accelerated route transition represents the climb; no manual flight reset.
 Object.assign(state,{x:0,z:0,y:alt,h:wrap(R.bearing(a,b)-rad(W.heading||0)),p:0,r:0,v,gs:v,vs:0,thr:.76,gear:false,flaps:0,ground:false,stage:0,ap:false,spoiler:0});SkyPanels.setCommon(panelState,.76);
 cruiseScenery(true);sync();R.setFlight(r);if(WX)WX.locationChanged();say('JELAJAH • mengikuti rute geografis dengan waktu dipercepat. PETA / RUTE memperlihatkan lokasi.',9);
}
function beginApproach(){
 const r=routeSession;if(!r||r.phase!=='cruise')return;r.phase='arrival';r.progress=1;r.lat=r.to[4];r.lon=r.to[5];rebuildAirport(r.to);cruiseScenery(false);reset('landing',true);R.setFlight(r);paused=false;sync();if(WX)WX.locationChanged();
 say('TIBA DI '+r.to[0]+' • '+r.to[1]+'. Pendaratan manual; gunakan rem setelah menyentuh landasan.',11);
}
function routeHud(t,force=false){
 if(!force&&t-routeHudAt<350)return;routeHudAt=t;
 const p=navPosition(),guide=routeGuide(p),el=$('route-mission'),toKm=routePlan&&p?R.distance([0,0,0,0,p.lat,p.lon],routePlan.to):null;
 if(!routeSession){el.hidden=!guide;if(guide)el.textContent=routePlan.from[0]+' → '+routePlan.to[0]+' | MANUAL • '+guide.label+' (SIM) • TUJUAN '+toKm.toFixed(1)+' km';if(guide)el.dataset.offRoute=String(guide.offRoute);return}
 el.dataset.offRoute=String(!!guide?.offRoute);
 const r=routeSession;if(r.manual&&r.phase==='arrival'&&guide){r.progress=guide.progress;r.lat=p.lat;r.lon=p.lon}
 const phase={departure:'BERANGKAT',cruise:'JELAJAH ×'+(photoMode()?Math.round(r.speedup*.25):r.speedup),arrival:r.manual?'PENDARATAN MANUAL':'PENDARATAN','taxi-ready':'TAXI SIAP',taxi:'TAXI KE GATE',complete:'MISI SELESAI',incident:'INSIDEN SIM'}[r.phase]||'PENERBANGAN';
 $('route-mission').hidden=false;$('route-mission').textContent=r.from[0]+' → '+r.to[0]+'  |  '+phase+'  |  '+Math.round(r.progress*100)+'%  |  '+R.formatKm(r.manual&&r.phase==='arrival'&&toKm!==null?toKm:r.km*(1-r.progress))+' tersisa'+(guide?.offRoute?' • KELUAR JALUR (SIM)':'');
 if(!$('route-panel').hidden)R.refresh();
}
function cruiseSim(dt,availableThr=SkyPanels.effective(panelState)){
 const s=state,r=routeSession;let {pitch,roll}=pilotAxes();
 s.p=clamp(pitch?s.p+pitch*rad(10)*dt:mix(s.p,0,dt*.8),rad(-12),rad(12));s.r=clamp(roll?s.r-roll*rad(22)*dt:mix(s.r,0,dt*1.4),rad(-32),rad(32));
 const prof=SkyPerformance.get(variant);s.v=SkyPerformance.airStep(prof,s.v,speedAltitude(s),availableThr,s.flaps,s.gear,s.spoiler,dt);
 const stall=clamp((prof.lowIAS-speedIAS(s))/(prof.lowIAS*.25),0,1);s.vs=mix(s.vs,s.v*Math.sin(s.p)-stall*12+(incident.cb?Math.sin(incident.time*4)*incident.shake*3:0),dt*1.1);integrateAltitude(s,dt,1100);
 const wind=wxData?WX.localWind(WX.windAt(wxData,speedAltitude(s)),W.heading||0):{x:0,z:0};s.gs=SkyPerformance.trackSpeed(s.v,s.h,s.p,wind);R.advance(r,s.gs,dt*(photoMode()?.25:1));const a={lat:r.lat,lon:r.lon},b=R.point(r.from,r.to,Math.min(1,r.progress+.0015));if(r.progress<.9999)s.h=wrap(R.bearing(a,b)-rad(W.heading||0));s.airTime+=dt;
 if(r.progress>=1)beginApproach();if(showMsg>0)showMsg-=dt;
}
function updateCruiseMap(){
 const r=routeSession&&routeSession.phase==='cruise'?routeSession:freeSector?freeGeo:null;if(!r||!cruiseTex)return;
 const lat=clamp(r.lat,-84,84),aerial=photoMode();
 const diagonal=aerial?2*(photoCameraHeight()+100)*Math.tan(rad(photoFov()/2))*Math.hypot(1,innerWidth/Math.max(1,innerHeight)):0;
 const {width,latSpan,lonSpan}=N.sceneExtent(lat,aerial,diagonal*(1.06+Math.abs(cameraViews[3].pitch)));
 const now=performance.now(),k=latSpan+':'+(geoRelief?.source||'offline')+':'+aerial,center=lat+':'+r.lon;
 const refreshGrid=reliefKey!==k||(now-reliefAt>1250&&cruisePlane.userData.demCenter!==center);
 if(phoneFrames&&reliefKey===k){
  if(refreshGrid||phoneFrames.busy()){
   const snapshot=phoneFrames.stage(cruisePlane.geometry,k,center,lat,r.lon,latSpan,lonSpan,width,aerial,
    ()=>geoRelief?.sample||E?.sampler?.(lat,r.lon,latSpan,lonSpan)||E?.scenery||E?.global||(()=>0));
   if(snapshot!==null){reliefAt=now;cruisePlane.userData.demCenter=snapshot}
  }
 }else if(refreshGrid){
  // Establish a valid mesh immediately on first load or after a scale change.
  phoneFrames?.cancel();
  reliefKey=k;reliefAt=now;cruisePlane.userData.demCenter=center;const g=cruisePlane.geometry,pa=g.attributes.position,uv=g.attributes.uv;
  const height=geoRelief?.sample||E?.sampler?.(lat,r.lon,latSpan,lonSpan)||E?.scenery||E?.global||(()=>0),datum=Math.max(0,height(lat,r.lon)),elev=g.attributes.cruiseElev;
  for(let i=0;i<pa.count;i++){const yy=lat+(uv.getY(i)-.5)*latSpan,xx=r.lon+(uv.getX(i)-.5)*lonSpan;
   // Keep geographic scale continuous between cockpit and exterior. The elevation
   // mesh is visual only and centred on local terrain, not part of flight physics.
   const absolute=height(yy,xx);const y=(Math.max(0,absolute)-datum)*76000/width*(aerial?.60:1);pa.setZ(i,y);elev.setX(i,absolute)
  }pa.needsUpdate=true;elev.needsUpdate=true;g.computeVertexNormals();
 }
 if(E&&(!geoRelief||!geoRelief.contains(lat,r.lon)||(aerial&&geoRelief.span>1))&&(!reliefAsked||now-reliefAsked>45000)){
  reliefAsked=now;const seq=++reliefReq;E.loadField(lat,r.lon,aerial?.52:1.2,true).then(f=>{const p=navPosition();if(f&&seq===reliefReq&&cruisePlane.visible&&p&&f.contains(p.lat,p.lon)){geoRelief=f;reliefKey=null}})
 }
 // The actual view uses the same metre scale as the projected raster.
 cruisePlane.scale.setScalar(width/76000);cruisePlane.rotation.z=rad(W.heading||0);
 const useIndo=indoTex&&indoTex.image&&r.lon-lonSpan/2>=90&&r.lon+lonSpan/2<=150&&lat-latSpan/2>=-16&&lat+latSpan/2<=12;
 const tex=useIndo?indoTex:cruiseTex;
 if(cruisePlane.material.map!==tex){cruisePlane.material.map=tex;cruisePlane.material.needsUpdate=true}
 if(useIndo){tex.repeat.set(lonSpan/60,latSpan/28);tex.offset.set((r.lon-90)/60-lonSpan/120,(lat+16)/28-latSpan/56)}
 else{tex.repeat.set(lonSpan/360,latSpan/180);tex.offset.set((r.lon+180)/360-lonSpan/720,(lat+90)/180-latSpan/360)}
 cruisePlane.position.set(state.x,-35,state.z);updateCruiseImages(lat,r.lon,latSpan,lonSpan);
}
let lastAirframeVisual=0,lastShadowModel=null;
function createReflectionSky(){
 if(typeof SkyRealismBoost!=='undefined'&&SkyRealismBoost.environment)return SkyRealismBoost.environment(T,()=>document.createElement('canvas'));
 // Small original 6-face environment texture: horizon, light sky and ground color.
 const faces=[];
 for(let side=0;side<6;side++){const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),g=x.createLinearGradient(0,0,0,64);
  if(side===2){g.addColorStop(0,'#9bbddc');g.addColorStop(1,'#6899c7')}
  else if(side===3){g.addColorStop(0,'#797d72');g.addColorStop(1,'#50554c')}
  else{g.addColorStop(0,'#699bc8');g.addColorStop(.39,'#bad4e5');g.addColorStop(.51,'#dbe7e6');g.addColorStop(.58,'#858d79');g.addColorStop(1,'#535949')}
  x.fillStyle=g;x.fillRect(0,0,64,64);if(side!==2&&side!==3){x.fillStyle='rgba(241,244,242,.28)';x.fillRect(0,20,64,3)}faces.push(c)
 }
 const cube=new T.CubeTexture(faces);cube.encoding=T.sRGBEncoding;cube.needsUpdate=true;return cube
}
function shadowForType(dim,variant){
 const L=dim.length,B=dim.span,groundWidth=B+7,groundLength=L+11;
 const t=tex(256,256,(c,w,h)=>{
  const X=x=>w/2+x/groundWidth*w,Z=z=>h/2+z/groundLength*h;
  c.fillStyle='rgba(16,23,28,.83)';c.shadowColor='rgba(12,18,20,.58)';c.shadowBlur=3;
  const width=(variant.startsWith('ATR')?2.8:variant==='A380'?7.2:variant.startsWith('B7')&&L>55?6.2:L>55?5.9:4.0);
  c.beginPath();c.ellipse(X(0),Z(0),width/groundWidth*w*.52,L/groundLength*h*.49,0,0,Math.PI*2);c.fill();
  const poly=pts=>{c.beginPath();pts.forEach(([x,z],i)=>i?c.lineTo(X(x),Z(z)):c.moveTo(X(x),Z(z)));c.closePath();c.fill()};
  for(const side of [-1,1]){if(variant.startsWith('ATR'))poly([[0,-L*.12],[side*B*.50,-L*.085],[side*B*.50,L*.005],[0,L*.075]]);else poly([[0,-L*.145],[side*B*.105,-L*.126],[side*B*.50,L*.13],[side*B*.49,L*.17],[side*B*.25,L*.087],[0,L*.13]]);
   poly([[0,L*.29],[side*B*.20,L*.40],[side*B*.20,L*.46],[0,L*.43]]);
   for(const frac of ((variant==='B747'||variant==='A380')?[.165,.30]:[.186])){c.beginPath();c.ellipse(X(side*B*frac),Z(-L*.065),B*.037/groundWidth*w,L*.075/groundLength*h,0,0,Math.PI*2);c.fill()}
  }
 });return {texture:t,width:groundWidth,length:groundLength}
}
function updateAirframeVisual(s,t){
 const u=jet.userData,dt=lastAirframeVisual?clamp((t-lastAirframeVisual)/1000,0,.08):0;lastAirframeVisual=t;
 if(!paused){for(const q of u.wheelSpin||[])if(s.ground&&s.gear)q.spin.rotation.x=(q.spin.rotation.x-s.v*dt/q.r)%(Math.PI*2)}
 for(const q of u.spoilers||[])q.rotation.x=-s.spoiler*.39;
 for(const q of u.wingRig||[]){const target=s.ground?0:q.side*q.flex*(.010+clamp(s.v/140,0,1)*.012+Math.sin(t*.0011)*.002);q.rig.rotation.z=mix(q.rig.rotation.z,target,clamp(dt*4,0,1))}
 if(jetShadow&&lastShadowModel!==u.variant){const sh=shadowForType(u.visualDimensions,u.variant),old=jetShadow.material.map;jetShadow.material.map=sh.texture;jetShadow.material.needsUpdate=true;old?.dispose();jetShadow.geometry.dispose();jetShadow.geometry=new T.PlaneGeometry(sh.width,sh.length);lastShadowModel=u.variant}
}
function applyGraphicsMode(){
 const next=$('graphics-quality').value,previous=graphicsMode;graphicsMode=['pro','ultra','auto'].includes(next)?next:'ultra';
 SkyProUltra.setMode(graphicsMode,renderer.capabilities.maxTextureSize);
 renderer.setPixelRatio(SkyProUltra.pixelRatio(graphicsMode,devicePixelRatio||1,innerWidth,innerHeight,renderer.capabilities.maxTextureSize));
 const shadowSize=Math.min(SkyProUltra.preset(graphicsMode).shadowSize,renderer.capabilities.maxTextureSize);
 if(sun.shadow.mapSize.x!==shadowSize){sun.shadow.mapSize.set(shadowSize,shadowSize);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}}
 if(previous!==graphicsMode&&cruisePlane){if(jet)selectAircraft(variant,operator,true);const old=cruisePlane.geometry;cruisePlane.geometry=cruiseGeometry();old.dispose();reliefKey=null;clearCruiseImages();if(cruisePlane.visible)updateCruiseMap()}
 resize();
}
function init(){renderer=new T.WebGLRenderer({canvas:$('scene'),antialias:true,alpha:false,powerPreference:'high-performance'});SkyRealism.configure(T,renderer);SkyProUltra.setMode(graphicsMode,renderer.capabilities.maxTextureSize);renderer.setPixelRatio(SkyProUltra.pixelRatio(graphicsMode,devicePixelRatio||1,innerWidth,innerHeight,renderer.capabilities.maxTextureSize));scene=new T.Scene();reflectionSky=createReflectionSky();scene.fog=new T.FogExp2(0xc4dce8,.000057);camera=new T.PerspectiveCamera(66,1,.5,65000);hemi=new T.HemisphereLight(0xe2f4ff,0x69754f,1.15);scene.add(hemi);sun=new T.DirectionalLight(0xffedcb,1.45);sun.position.set(-6000,7000,-8000);scene.add(sun);SkyRealism.shadowLight(sun,scene);buildSky();rebuildAirport(R.byCode.get('CGK'));jet=buildAircraft(scene,1,0xe8ecee,'A320');SkyRealism.aircraftShadows(jet);const shTex=tex(256,256,(c,w,h)=>{c.translate(w/2,h/2);c.fillStyle='rgba(0,0,0,.53)';c.shadowColor='rgba(0,0,0,.7)';c.shadowBlur=7;c.beginPath();c.ellipse(0,0,12,101,0,0,Math.PI*2);c.fill();c.beginPath();c.moveTo(0,-21);c.lineTo(111,18);c.lineTo(111,34);c.lineTo(0,18);c.lineTo(-111,34);c.lineTo(-111,18);c.closePath();c.fill();c.beginPath();c.moveTo(0,62);c.lineTo(48,82);c.lineTo(48,91);c.lineTo(0,82);c.lineTo(-48,91);c.lineTo(-48,82);c.closePath();c.fill()});jetShadow=plane(scene,0,.23,0,43,44,new T.MeshBasicMaterial({map:shTex,transparent:true,depthWrite:false,opacity:.65}));initGeo();applyGraphicsMode();$('graphics-quality').addEventListener('change',applyGraphicsMode);window.SkyUltra.bind($('pro-atlas-files'),$('pro-atlas-status'),()=>{
  reliefKey=null;clearCruiseImages();resetDownScene();if(airportRoot?.userData?.natural)airportRoot.userData.natural.detail=null;if(cruisePlane?.visible)updateCruiseMap();
 });reset('takeoff');initSelectors();N.init({state:navState});if(R)R.init({start:beginRoute,free:ap=>start('free',ap),beforeStart:()=>capturePilot('route-pilot-name'),open:()=>{mapPaused=paused;paused=true;SkyAudio.silence();releasePilot()},close:()=>{paused=mapPaused},approach:beginApproach,newRoute:()=>{resetRoute();started=false;paused=true;$('overlay').hidden=false;$('resume').hidden=true}});if(WX){WX.init({location:weatherLocation,altitude:()=>Math.max(0,state?.y||0)+skyArt.datum,apply:queueWeather,started:()=>started,open:()=>{weatherPaused=paused;paused=true;SkyAudio.silence();releasePilot()},close:()=>{paused=weatherPaused}});WX.locationChanged()}requestAnimationFrame(loop)}
// Camera-only controls: never mutate aircraft position, attitude or throttle.
let cockpitWide=true,cameraDrawerOpen=false; // Display preferences only; flight state is untouched.
const cameraViews=Array.from({length:4},()=>({yaw:0,pitch:0,zoom:1}));
const cameraPointers=new Map();
let cameraGesture=null;
function cameraBaseFov(){return innerWidth<innerHeight?74:62}
function setCameraDrawer(open){cameraDrawerOpen=!!open;const panel=$('camera-tools'),button=$('camera-toggle');panel.hidden=!cameraDrawerOpen;button.setAttribute('aria-expanded',String(cameraDrawerOpen));button.textContent=cameraDrawerOpen?'Kamera ▴':'Kamera ▾';}
function updateCameraUI(){
 const q=cameraViews[view]; document.body.dataset.camera=String(view);document.body.dataset.cockpit=cockpitWide?'wide':'full';const wideButton=$('camera-wide');wideButton.hidden=view!==0;wideButton.setAttribute('aria-pressed',String(cockpitWide));wideButton.textContent=cockpitWide?'LUAS':'STD';wideButton.title=cockpitWide?'Kembali ke kokpit lengkap':'Aktifkan pandangan kokpit luas';$('camera-photo').hidden=view!==3;$('camera-photo').textContent=downPhoto?'CITRA':'3D';$('camera-photo').setAttribute('aria-pressed',String(downPhoto));$('camera-hint').textContent=photoMode()?'Pandangan peta · cubit untuk zoom':'Geser untuk putar · cubit untuk zoom'; $('camera-zoom-value').textContent=q.zoom.toFixed(1)+'×';
 $('camera-reset').setAttribute('aria-label','Kembalikan sudut kamera dan zoom');
 $('camera-minus').disabled=q.zoom<=.45; $('camera-plus').disabled=q.zoom>=2.5;
}
function resetCamera(){Object.assign(cameraViews[view],{yaw:0,pitch:0,zoom:1});cameraPointers.clear();cameraGesture=null;updateCameraUI()}
function cameraZoom(factor){const q=cameraViews[view];q.zoom=clamp(q.zoom*factor,.45,2.5);updateCameraUI()}
function cameraRotate(dx,dy){
 const q=cameraViews[view];
 q.yaw=view===0?clamp(q.yaw+dx,-rad(82),rad(82)):Math.atan2(Math.sin(q.yaw+dx),Math.cos(q.yaw+dx));
 q.pitch=view===0?clamp(q.pitch+dy,-rad(30),rad(35)):view===3?clamp(q.pitch+dy,rad(-77),0):clamp(q.pitch+dy,rad(-85),rad(78));
}
function cameraMeasure(){
 const a=[...cameraPointers.values()];
 if(a.length===1)return {count:1,x:a[0].x,y:a[0].y};
 if(a.length===2)return {count:2,x:(a[0].x+a[1].x)/2,y:(a[0].y+a[1].y)/2,d:Math.hypot(a[1].x-a[0].x,a[1].y-a[0].y),angle:Math.atan2(a[1].y-a[0].y,a[1].x-a[0].x)};
 return null;
}
function cameraInput(){
 const el=$('scene');
 const refresh=()=>{cameraGesture=cameraMeasure()};
 el.addEventListener('pointerdown',e=>{
  if(!started||!$('overlay').hidden||!$('route-panel').hidden||!$('weather-panel').hidden||(e.pointerType==='mouse'&&e.button!==0)||cameraPointers.size>=2)return;
  e.preventDefault();if(cameraDrawerOpen)setCameraDrawer(false);cameraPointers.set(e.pointerId,{x:e.clientX,y:e.clientY});el.setPointerCapture(e.pointerId);refresh();
 });
 el.addEventListener('pointermove',e=>{
  if(!cameraPointers.has(e.pointerId))return;e.preventDefault();cameraPointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  const a=cameraGesture,b=cameraMeasure();cameraGesture=b;if(!a||!b||a.count!==b.count)return;
  if(b.count===1)cameraRotate((b.x-a.x)*.008,(b.y-a.y)*.006);
  else if(a.d>8&&b.d>8){cameraZoom(b.d/a.d);let turn=b.angle-a.angle;cameraRotate(Math.atan2(Math.sin(turn),Math.cos(turn)),(b.y-a.y)*.004)}
 });
 for(const n of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(n,e=>{cameraPointers.delete(e.pointerId);refresh()});
 el.addEventListener('wheel',e=>{if(!started||!$('overlay').hidden||!$('route-panel').hidden||!$('weather-panel').hidden)return;e.preventDefault();cameraZoom(Math.exp(-clamp(e.deltaY,-300,300)*.002))},{passive:false});
 el.addEventListener('dblclick',()=>{if(started)resetCamera()});
 for(const [id,fn] of [['camera-minus',()=>cameraZoom(1/1.22)],['camera-plus',()=>cameraZoom(1.22)],['camera-left',()=>cameraRotate(-rad(20),0)],['camera-right',()=>cameraRotate(rad(20),0)],['camera-reset',resetCamera]])$(id).addEventListener('click',fn);
 $('camera-toggle').addEventListener('click',()=>setCameraDrawer(!cameraDrawerOpen));$('camera-close').addEventListener('click',()=>setCameraDrawer(false));setCameraDrawer(false);
 $('camera-wide').addEventListener('click',()=>{if(view!==0)return;cockpitWide=!cockpitWide;cameraPointers.clear();cameraGesture=null;updateCameraUI()});
 $('camera-photo').addEventListener('click',()=>{downPhoto=!downPhoto;resetDownScene();reliefKey=null;updateCameraUI()});
 window.addEventListener('blur',()=>{cameraPointers.clear();refresh()});updateCameraUI();
}
function positionCamera(s,front,right){
 const q=cameraViews[view], scale=jet.userData.cameraDistance||1;
 const fov=photoMode()?photoFov():view===0?SkyDeck.cameraFov(innerWidth,innerHeight,q.zoom,cockpitWide):cameraBaseFov();
 if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
 if(view===0){
  camera.position.set(s.x,s.y+(jet.userData.cockpit?.up||1.38),s.z);
  camera.position.addScaledVector(front,jet.userData.cockpit?.forward||14.4);
  const yaw=s.h+q.yaw,pitch=clamp(s.p-rad(cockpitWide?12:17)+q.pitch,-rad(75),rad(70));
  const dir=new T.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
  camera.up.set(Math.sin(s.r)*Math.cos(s.h),Math.cos(s.r),Math.sin(s.r)*Math.sin(s.h));
  camera.lookAt(camera.position.clone().add(dir));return;
 }
 if(view===3){
  const angle=rad(W.heading||0)+q.yaw, tilt=-q.pitch;
  if(photoMode()&&!s.ground){
   const ground=photoGround(),height=photoCameraHeight();camera.position.set(s.x,ground+height,s.z);
   camera.up.set(-Math.sin(angle)*Math.cos(tilt),Math.sin(tilt),-Math.cos(angle)*Math.cos(tilt));
   const offset=Math.tan(clamp(tilt,0,rad(65)))*height;camera.lookAt(s.x-Math.sin(angle)*offset,ground,s.z-Math.cos(angle)*offset);return;
  }
  const distance=(s.ground?108:85)*scale/q.zoom;
  camera.position.set(s.x+Math.sin(angle)*Math.sin(tilt)*distance,s.y+Math.cos(tilt)*distance,s.z+Math.cos(angle)*Math.sin(tilt)*distance);
  camera.up.set(-Math.sin(angle)*Math.cos(tilt),Math.sin(tilt),-Math.cos(angle)*Math.cos(tilt));
  camera.lookAt(jet.position);return;
 }
 const base=view===1?Math.PI:Math.atan2(36,-8), baseHeight=view===1?13:7, baseHorizontal=view===1?45:Math.hypot(36,8);
 // In the chase/wing views the camera orbits the aircraft's vertical axis.
 const azimuth=s.h+base+q.yaw, elevation=clamp(Math.atan2(baseHeight,baseHorizontal)+q.pitch,-rad(65),rad(83));
 // Frame both wingtips in portrait instead of cropping the aircraft.
 const fit=innerWidth<innerHeight?Math.max(1,Math.min(1.95,.80*innerHeight/innerWidth)):1;
 const distance=Math.hypot(baseHeight,baseHorizontal)*scale*fit/q.zoom;
 const x=s.x+Math.sin(azimuth)*Math.cos(elevation)*distance,z=s.z-Math.cos(azimuth)*Math.cos(elevation)*distance;
 camera.up.set(0,1,0);camera.position.set(x,Math.max(s.y+Math.sin(elevation)*distance,terrainY(x,z)+1.2),z);
 const at=groundArrival&&['docking','parked','retract'].includes(groundArrival.phase)&&view===1?jet.position.clone().addScaledVector(front,18):jet.position;
 camera.lookAt(at);
}
function resize(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=view===0?SkyDeck.cameraFov(w,h,cameraViews[view].zoom,cockpitWide):cameraBaseFov();camera.updateProjectionMatrix();let c=$('cockpit'),r=Math.min(devicePixelRatio||1,1.7);c.width=Math.round(w*r);c.height=Math.round(h*r)}
function weatherLocation(){
 const r=routeSession,cruise=r?.phase==='cruise'||freeSector,ap=r?(r.phase==='departure'?r.from:r.to):airport||R.byCode.get('CGK');
 const label=r?'Jelajah '+r.from[0]+' → '+r.to[0]:'Area terbang bebas';
 return WX.locationFor(started?navPosition():null,ap,!cruise&&(!started||state?.ground||state?.y<600),label);
}
let wxTransition=null,wxPaintAt=0;
function queueWeather(d,loc,status){
 if(!wxData||WX.mode!=='live'){wxTransition=null;applyWeather(d,loc,status);return}
 wxTransition={from:wxData,target:d,loc,status,start:performance.now()};
}
function updateLocalWeather(t){
 if(wxTransition&&t-wxPaintAt>=250){
  const q=wxTransition,u=clamp((t-q.start)/3000,0,1);applyWeather(WX.blend(q.from,q.target,u),q.loc,q.status);wxPaintAt=t;if(u>=1)wxTransition=null;
 }else if(!wxTransition&&wxData&&wxLoc&&WX.mode==='live'&&t-wxPaintAt>=12000){applyWeather(wxData,wxLoc,wxStatus);wxPaintAt=t}
}
function applyWeather(d,loc,status){
 if(!d||!loc)return;wxData=d;wxLoc=loc;wxStatus=status;
 const actual=weatherLocation();let solar=WX.sunPos(actual.lat,actual.lon);
 if(d.manual){if(d.manual==='night')solar={elevation:-20,azimuth:280};else if(d.manual==='evening')solar={elevation:3,azimuth:265};else solar={elevation:43,azimuth:140}}
 const elevation=solar.elevation,az=rad(solar.azimuth-(W.heading||0)),el=rad(elevation),direction=new T.Vector3(Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el));
 const daylight=clamp((elevation+7)/27,0,1),night=1-daylight,dusk=clamp(1-Math.abs(elevation-3)/12,0,1),overcast=clamp(d.cloud/100,0,1),storm=d.kind==='storm',rain=d.kind==='rain'||storm;
 weatherSun=daylight;if(cityUniforms)cityUniforms.uCityNight.value=cityNight(daylight);
 const light=SkyRealism.lighting(daylight,overcast),colors=SkyRealism.skyColors(T,daylight,overcast,storm),zen=colors.zenith,hor=colors.horizon;
 sky.material.uniforms.zenith.value.copy(zen);sky.material.uniforms.horizon.value.copy(hor);sky.material.uniforms.sunDir.value.copy(direction);
 sky.material.uniforms.sunTint.value.copy(new T.Color(dusk>.4?0xffb362:0xffedc7).multiplyScalar(daylight*(1-overcast*.91)));
 scene.fog.color.copy(hor);scene.fog.density=clamp(1.35/Math.max(d.vis,120),light.minFog,.009);if(routeSession&&routeSession.phase==='cruise')scene.fog.density=Math.min(scene.fog.density,.00017);skyArt.baseFog=scene.fog.density;
 sun.position.copy(direction.clone().multiplyScalar(8000));if(sun.position.y<100)sun.position.y=100;
 sun.color.copy(SkyRealism.timeColor(T,daylight,0x90a0b0,0xff8855,0xfffaf0));sun.intensity=light.sun;
 hemi.color.copy(SkyRealism.timeColor(T,daylight,0x3a5a7a,0xffaa88,0xf8fcff));hemi.groundColor.copy(SkyRealism.timeColor(T,daylight,0x1a2a1a,0x3a2a20,0x5c6c4c));hemi.intensity=light.hemi;
 renderer.toneMappingExposure=light.exposure;if(water){water.material.uniforms.day.value=daylight;water.material.uniforms.proDetail.value=graphicsMode==="pro"?1:0;water.material.uniforms.sunDir.value.copy(direction)}setSkyWeather(d,daylight,dusk,overcast,storm);
 weatherWet=rain?clamp(.52+d.precip*.4,.55,1):d.kind==='snow'?.34:0;
 const surf=makeAirport.weatherSurfaces||{};for(const m of [surf.runway,surf.secondaryRunway,surf.apron,surf.taxiway,surf.shoulder]){if(!m)continue;if(!m.userData.weatherBase)m.userData.weatherBase={color:m.color.clone(),roughness:m.roughness,metalness:m.metalness};const base=m.userData.weatherBase;m.color.copy(base.color).multiplyScalar(1-weatherWet*.29);m.roughness=mix(base.roughness,.23,weatherWet);m.metalness=mix(base.metalness,.12,weatherWet);m.envMapIntensity=mix(.10,.56,weatherWet);if(reflectionSky&&!m.envMap){m.envMap=reflectionSky;m.needsUpdate=true}}
 for(const m of (surf.lights||[])){if(!m.userData.weatherLight)m.userData.weatherLight=m.color.clone();m.color.copy(m.userData.weatherLight).multiplyScalar(1+night*1.8+overcast*.16);if(m.toneMapped!==(daylight>.65)){m.toneMapped=daylight>.65;m.needsUpdate=true}}
 for(const m of (surf.glows||[]))m.opacity=clamp(night*.83+(d.vis<4500?.25:0),0,.95);
 if(airportRoot?.userData.natural)airportRoot.userData.natural.uniforms.uWet.value=weatherWet;
 if(surf.terminalGlass){surf.terminalGlass.emissive.set(0xe6b77a);surf.terminalGlass.emissiveIntensity=night*.49;surf.terminalGlass.envMapIntensity=(.12+daylight*.24)*light.reflection}
 if(jet){const parts=aircraftMaterials.get(jet.userData.materialKey)||[];SkyProUltra.environment(T,parts,sky.material,daylight,overcast,graphicsMode,()=>document.createElement('canvas'));if(typeof SkyRealismBoost!=='undefined')SkyRealismBoost.aircraftWeather(parts,light,daylight,overcast,weatherWet);else for(const m of parts)if(m.envMap){m.envMapIntensity=(.16+daylight*.44)*light.reflection*(1-overcast*.30);if(m.isMeshPhysicalMaterial&&m.clearcoat>0)m.clearcoat=light.clearcoat}}

}
function drawNadirPhoto(ctx,w,h){
 const q=cameraViews[3],pos=navPosition();
 if(!pos||Math.abs(q.pitch)>.0001)return false;
 const layer=freeSector||routeSession?.phase==='cruise'?cruiseAerial:airportRoot?.userData.natural;
 if(!layer)return false;
 const footprint=2*photoCameraHeight()*Math.tan(rad(photoFov()/2));
 const plan=SkyProUltra.photoPlan([layer.detail,layer.near,layer.wide],pos.lat,pos.lon,w,h,q.yaw,footprint,q.zoom);
 if(!plan)return false;
 ctx.save();
 ctx.translate(w/2,h/2);ctx.rotate(-q.yaw);
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
 ctx.drawImage(plan.image,plan.x,plan.y,plan.width,plan.height);
 ctx.restore();
 return true;
}
function weatherFX(t){
 const f=$('weatherfx'),w=innerWidth,h=innerHeight,scale=Math.min(devicePixelRatio||1,1.4);if(f.width!==Math.round(w*scale)||f.height!==Math.round(h*scale)){f.width=Math.round(w*scale);f.height=Math.round(h*scale)}const ctx=f.getContext('2d');ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,w,h);
 if(photoMode()&&!state.ground){
  const photo=drawNadirPhoto(ctx,w,h);
  f.dataset.nadir=photo?'atlas':'terrain';
  return photo;
 }
 if(f.dataset.nadir)delete f.dataset.nadir;
 if(!photoMode()&&skyArt.inside>.012){
  const q=skyArt.inside,sec=t*.001,base=weatherSun>.35?'214,226,235':'104,120,143';
  // Soft wisps pass over the scene before the cockpit panel is drawn, so HUD
  // and controls stay readable. The world fog already hides distant terrain.
  for(let i=0;i<5;i++){const xx=((i*.381+sec*.37+2)%1)*w,yy=(.12+(i*.277+sec*.06)% .71)*h,rr=Math.max(w,h)*(.29+i*.045),g=ctx.createRadialGradient(xx,yy,0,xx,yy,rr);
   g.addColorStop(0,'rgba('+base+','+(q*.105)+')');g.addColorStop(1,'rgba('+base+',0)');ctx.fillStyle=g;ctx.fillRect(0,0,w,h)}
 }
 if(!wxData)return;const d=wxData,kind=d.kind,storm=kind==='storm',wet=skyArt.rainFactor,rain=(kind==='rain'||storm)&&wet>.01,snow=kind==='snow'&&wet>.01;const sec=t*.001;
 if(weatherSun<.17&&!rain&&!snow&&d.cloud<70){ctx.fillStyle='rgba(195,222,252,.65)';for(let i=0;i<52;i++){const x=((i*928.17)%w),y=((i*342.83)%(h*.32));if(i%3===0)ctx.fillRect(x,y,1.5,1.5);else ctx.fillRect(x,y,.8,.8)}}
 if(!rain&&!snow)return;
 const force=clamp(.5+Math.max(d.precip,d.snow)*.55,.4,1.5),count=Math.round((rain?95:65)*force*wet),drift=clamp((skyArt.windX*Math.cos(state.h)+skyArt.windZ*Math.sin(state.h))*.85,-30,30);
 if(rain){ctx.strokeStyle='rgba(206,225,240,'+(weatherSun>.3?.34:.2)+')';ctx.lineWidth=1;ctx.beginPath();for(let i=0;i<count;i++){const speed=350+(i%7)*53,x=((i*131.791+sec*drift*10)%w+w)%w,y=((i*91.31+sec*speed)%h+h)%h;ctx.moveTo(x,y);ctx.lineTo(x-drift*.55,y+11+(i%4)*5)}ctx.stroke();
 if(view===0&&wet>.12){const yMax=h*.54;ctx.save();ctx.beginPath();ctx.rect(w*.12,0,w*.76,yMax);ctx.clip();for(let i=0;i<Math.round(38*wet);i++){const x=w*.14+((i*73.91+sec*drift*.5)%Math.max(1,w*.72)+w*.72)%(w*.72),y=(i*51.93+sec*(12+i%8))%yMax,r=.9+i%4*.58;ctx.fillStyle='rgba(180,205,222,.22)';ctx.beginPath();ctx.ellipse(x,y,r,r*1.8,0,0,2*Math.PI);ctx.fill();ctx.strokeStyle='rgba(224,243,254,.35)';ctx.beginPath();ctx.moveTo(x-r*.5,y-r);ctx.lineTo(x-r*.6,y+r*.3);ctx.stroke()}const phase=(Math.sin(sec*(panelState.wiper==='HIGH'?6:panelState.wiper==='LOW'?2:3.5))+1)/2,anchorX=w*.24,anchorY=yMax+1,a=rad(212+phase*102),length=Math.min(w*.29,yMax*.82);if(panelState.wiper!=='OFF'){ctx.lineWidth=3;ctx.strokeStyle='rgba(25,35,43,.74)';ctx.beginPath();ctx.moveTo(anchorX,anchorY);ctx.lineTo(anchorX+Math.cos(a)*length,anchorY+Math.sin(a)*length);ctx.stroke()}ctx.restore()}
 }else{ctx.fillStyle='rgba(235,247,255,.64)';for(let i=0;i<count;i++){const x=((i*103.61+sec*(drift*2+8)*Math.sin(i))%w+w)%w,y=(i*59.37+sec*(35+i%5*9))%h,r=1+i%4*.48;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()}}
 if(storm&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches&&Math.sin(sec*.74)>.997){ctx.fillStyle='rgba(223,236,255,.22)';ctx.fillRect(0,0,w,h)}
}
// Fictional incidents are independent of instrument/navigation data and use the
// existing arcade state. No live aircraft or airport operations are affected.
// Mobile-bounded world-space effects: one shared texture, 30 billboard particles,
// one small skid mesh and a single line geometry for an illustrative CB lightning bolt.
function clearIncidentDust(){
 if(!incidentDust)return;const f=incidentDust;f.root.parent?.remove(f.root);
 for(const p of f.items)p.node.material.dispose();f.map.dispose();
 for(const node of [f.skid,f.bolt])if(node){node.geometry.dispose();node.material.dispose()}
 incidentDust=null
}
function getIncidentFX(){
 if(incidentDust)return incidentDust;
 const root=new T.Group();root.name='Incident visual FX';scene.add(root);
 const noise=cloudField(721),map=tex(96,96,(c,w,h)=>{const im=c.createImageData(w,h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const n=noise(x/w,y/h),r=Math.hypot((x-w/2)/(w/2),(y-h/2)/(h/2)),a=Math.max(0,1-r)*Math.max(0,1-r)*(.55+n*.85);const o=(y*w+x)*4;im.data[o]=im.data[o+1]=im.data[o+2]=255;im.data[o+3]=Math.round(255*clamp(a,0,1))}c.putImageData(im,0,0)});
 const items=Array.from({length:30},()=>{const node=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,opacity:0}));node.visible=false;root.add(node);return {node,born:-1,life:0,vx:0,vy:0,vz:0,size:1,grow:1,alpha:1,aspect:1}});
 const boltGeo=new T.BufferGeometry();boltGeo.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(18*3*2),3));
 const bolt=new T.LineSegments(boltGeo,new T.LineBasicMaterial({color:0xd9e8ff,transparent:true,opacity:0,depthWrite:false}));bolt.visible=false;bolt.frustumCulled=false;root.add(bolt);
 return incidentDust={root,map,items,bolt,skid:null,index:0,last:0,next:0,burst:false,lightAt:0,lightNext:0,seed:7324,origin:null}
}
function fxRandom(f){f.seed=(Math.imul(f.seed,1664525)+1013904223)>>>0;return f.seed/4294967296}
function emitIncident(f,t,pos,style,front){
 const item=f.items[f.index++%f.items.length],r=()=>fxRandom(f)-.5;
 const specs={engine:[0x62666b,2.7,2.5,4.1,.83,1],brake:[0xc0b7a8,1.7,2.6,3.7,.67,1],dust:[0xad9475,2.7,4.9,6.5,.82,.72],scrape:[0x979797,2.1,2.6,3.0,.62,.72],smoke:[0x666b70,4.8,4.0,5.0,.86,1],spark:[0xffbd63,.43,.50,.17,1,.30],mist:[0xe2edf6,1.2,2.9,4.1,.45,.75]};
 const [col,life,size,grow,alpha,aspect]=specs[style];item.born=t;item.life=life*(.72+fxRandom(f)*.45);item.size=size*(.75+fxRandom(f)*.55);item.grow=grow;item.alpha=alpha;item.aspect=aspect;
 item.node.position.copy(pos);item.node.position.x+=r()*size*.9;item.node.position.z+=r()*size*.7;item.node.material.color.setHex(col);
 item.node.material.rotation=r()*Math.PI;item.node.material.blending=style==='spark'?T.AdditiveBlending:T.NormalBlending;
 item.vx=r()*(style==='spark'?19:6)+skyArt.windX*.13;item.vz=r()*(style==='spark'?19:6)+skyArt.windZ*.13;
 item.vy=style==='spark'?2+fxRandom(f)*5:style==='dust'?.5+fxRandom(f)*2:1+fxRandom(f)*3;
 if(style==='engine'||style==='mist'){item.vx-=front.x*10;item.vz-=front.z*10}
 item.node.scale.set(item.size,item.size*aspect,1);item.node.material.opacity=alpha;item.node.visible=true
}
function makeSkid(f,s,front,right){
 const verts=[];for(const side of [-1,1])for(let j=0;j<9;j++){
  const k=j*5,span=4*(jet.userData.cameraDistance||1),dx=right.x*side*span,dz=right.z*side*span;
  const x=s.x-front.x*k+dx,z=s.z-front.z*k+dz,x2=s.x-front.x*(k+5)+dx,z2=s.z-front.z*(k+5)+dz;
  const pts=[[x-right.x*.32,z-right.z*.32],[x+right.x*.32,z+right.z*.32],[x2-right.x*.32,z2-right.z*.32],[x2+right.x*.32,z2+right.z*.32]];
  for(const i of [0,2,1,1,2,3]){const [px,pz]=pts[i];verts.push(px,terrainY(px,pz)+.16,pz)}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));f.skid=new T.Mesh(g,new T.MeshBasicMaterial({color:0x252b2e,transparent:true,opacity:.64,side:T.DoubleSide,depthWrite:false}));f.root.add(f.skid)
}
function cbLightning(f,t,reduce){
 if(reduce||!skyArt.profile?.cb||!skyArt.storm||photoMode()){f.bolt.visible=false;return}
 const secs=t*.001;
 if(secs>=f.lightNext){
  const cells=clouds.filter(c=>c.userData.skyArt.active&&c.userData.skyArt.cb);
  if(cells.length){
   // Choose the nearest visible cell; decorative flashes are not live lightning observations.
   cells.sort((a,b)=>a.position.distanceToSquared(stateVector)-b.position.distanceToSquared(stateVector));
   const c=cells[0],a=c.userData.skyArt,v=a.volume,p=v.position,attr=f.bolt.geometry.attributes.position;let x=p.x,z=p.z,y=p.y+v.scale.y*.30,n=0;
   for(let j=0;j<9;j++){const ny=y-v.scale.y*.15,nx=x+(fxRandom(f)-.5)*v.scale.x*.20,nz=z+(fxRandom(f)-.5)*v.scale.z*.20;attr.setXYZ(n++,x,y,z);attr.setXYZ(n++,nx,ny,nz);attr.setXYZ(n++,nx,ny,nz);attr.setXYZ(n++,nx+(fxRandom(f)-.5)*v.scale.x*.18,ny-v.scale.y*.04,nz);x=nx;y=ny;z=nz}attr.needsUpdate=true;f.lightAt=secs;
  }
  f.lightNext=secs+8+fxRandom(f)*7
 }
 const age=secs-f.lightAt;f.bolt.visible=f.lightAt>0&&age<.42;f.bolt.material.opacity=f.bolt.visible?.68*Math.max(0,1-age/.42):0
}
const stateVector=new T.Vector3();
function armScenario(){
 if(incidentWeather!==null&&incident.selected!=='cb'){const old=incidentWeather;incidentWeather=null;if(WX.mode==='storm'){if(old==='live')WX.live();else WX.manual(old)}}
 if(incident.selected==='cb'){
  if(incidentWeather===null)incidentWeather=WX.mode;WX.manual('storm');
  // An intentionally placed fictional storm cell in the free-flight challenge.
  // The player may fly around it; collision still requires actual 3D proximity.
  if(mission==='free'&&!cbPlaced){const a=clouds.find(c=>c.userData.skyArt.cb)?.userData.skyArt;
   if(a){const s=state;const p=skyArt.profile.cb;s.y=Math.max(s.y,(p.base+p.top)*.5-skyArt.datum-250);a.x=s.x+Math.sin(s.h)*(p.diameter*.32+500)-(a.driftX||0)-(skyArt.travelX||0);a.z=s.z-Math.cos(s.h)*(p.diameter*.32+500)-(a.driftZ||0)-(skyArt.travelZ||0);cbPlaced=true}}
 }
}
function incidentTick(dt,s){
 for(const e of SkyIncidents.advance(incident,dt,{ground:s.ground,speed:speedIAS(s),lowSpeed:SkyPerformance.get(variant).lowIAS*.77,brake:s.brake,cbDensity:skyArt.cbInside||0})){
  if(e.id==='engine'){if(routeSession?.phase==='cruise')manualControl();SkyPanels.setEngine(panelState,0,false);sync()}
  if(e.id==='control'){if(routeSession?.phase==='cruise')manualControl();else apOff()}
  say(e.text,5)
 }
 if(incident.fault==='engine'&&panelState.engines[0]?.on)SkyPanels.setEngine(panelState,0,false);
 if(incident.fault==='control'&&s.ap)apOff()
}
function incidentReport(){
 const r=incident.result;if(!r)return;
 $('incident-title').textContent=r.title+' • SIM';$('incident-retry').textContent=r.kind==='recovered'?'Lanjut bebas':'Coba ulang';
 $('incident-summary').textContent='Durasi '+Math.round(r.time)+' dtk · Kecepatan terakhir '+r.speed+' kt · Skor game '+r.score+'/100';
 $('incident-log').textContent=incident.log.map(e=>Math.floor(e.time)+' dtk · '+e.text).join('\n');
 $('incident-result').hidden=false
}
function stopIncident(kind,s){
 cbHaptics?.finish();const speed=s.v;SkyIncidents.finish(incident,kind,{speed});incidentAt=performance.now();incidentEffectAt=incidentAt;incidentRevealAt=incidentAt+1550;
 s.score=0;s.stage=3;s.done=true;s.ap=false;s.thr=0;s.v=0;s.vs=0;s.brake=true;s.ground=true;s.y=terrainY(s.x,s.z)+3.31;
 SkyPanels.setCommon(panelState,0);SkyAudio.incident();releasePilot();sync();
 if(routeSession){routeSession.phase='incident';routeSession.score=0;R.setFlight(routeSession)}
 view=1;resetCamera();$('view').textContent='Kamera: Belakang';$('cockpit').style.display='none';$('crosshair').style.display='none';
 say(incident.result.title+' • SIMULASI SELESAI',999);clearIncidentDust()
}
function renderIncident(t,front,right){
 const s=state;if(!started)return;
 const reduce=!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,age=incidentEffectAt?Math.max(0,(t-incidentEffectAt)/1000):0;
 const plan=SkyIncidents.visualPlan(incident,{ground:s.ground,brake:s.brake,speed:s.v,age,reduce});
 document.body.dataset.incidentFx=plan.mode;
 if(incidentRevealAt&&t>=incidentRevealAt){incidentRevealAt=0;if($('overlay').hidden)incidentReport()}
 if(!reduce&&!photoMode()&&plan.shake>.015){camera.rotateZ(Math.sin(t*.023)*plan.shake*.035);camera.position.y+=Math.sin(t*.029)*plan.shake*.48;if(!plan.ended){jet.rotation.z+=Math.sin(t*.027)*plan.shake*.028;jet.rotation.x+=Math.cos(t*.019)*plan.shake*.016}}
 // The frozen plane settles visually; no damage physics or real accident reconstruction.
 if(plan.ended&&plan.scrape){const settle=reduce?1:clamp(age*2,0,1);jet.rotation.x+=.045*settle;jet.rotation.z+=(plan.kind==='impact'?.11:.035)*settle;if(plan.kind==='gear-up'||plan.kind==='impact')jet.userData.wheels.visible=false}
 if(!incidentDust&&!plan.engine&&!plan.movingBrake&&!plan.cb&&!plan.ended&&!skyArt.profile?.cb)return;
 const f=getIncidentFX(),dt=f.last?clamp((t-f.last)/1000,0,.12):0;f.last=t;
 stateVector.set(s.x,s.y,s.z);
 // Scene recentering during global flight invalidates old world coordinates.
 if(f.origin&&f.origin.distanceToSquared(stateVector)>2e6){for(const i of f.items){i.node.visible=false;i.born=-1}}
 if(!f.origin)f.origin=new T.Vector3();f.origin.copy(stateVector);jet.updateMatrixWorld(true);
 if(plan.ended&&!f.burst){f.burst=true;if(plan.dirt||plan.scrape)makeSkid(f,s,front,right);const at=stateVector.clone();
  for(let j=0;j<(reduce?5:14);j++){const p=at.clone().addScaledVector(right,(fxRandom(f)-.5)*10).addScaledVector(front,(fxRandom(f)-.5)*12);emitIncident(f,t/1000,p,plan.dirt?'dust':j<6&&plan.spark?'spark':'scrape',front)}
 }
 if(!paused&&t>=f.next){
  f.next=t+(plan.engine?110:plan.smoke?190:plan.movingBrake?140:240);
  if(plan.engine){const at=jet.userData.exhausts?.[0]?.getWorldPosition(new T.Vector3())||stateVector;emitIncident(f,t/1000,at,'engine',front)}
  if(plan.movingBrake){for(const sign of [-1,1])emitIncident(f,t/1000,stateVector.clone().addScaledVector(right,sign*4).setY(terrainY(s.x,s.z)+1),'brake',front)}
  if(plan.cb&&!reduce)emitIncident(f,t/1000,stateVector.clone().addScaledVector(right,(fxRandom(f)-.5)*24),'mist',front);
  if(plan.smoke){const at=stateVector.clone().addScaledVector(front,-5).addScaledVector(right,(fxRandom(f)-.5)*7);emitIncident(f,t/1000,at,plan.dirt?(age<3?'dust':'scrape'):'smoke',front)}
  if(plan.spark&&!reduce)emitIncident(f,t/1000,stateVector.clone().setY(terrainY(s.x,s.z)+.6),'spark',front)
 }
 for(const i of f.items){if(i.born<0)continue;const a=t/1000-i.born;if(a>=i.life){i.node.visible=false;i.born=-1;continue}
  if(!paused){i.node.position.x+=i.vx*dt;i.node.position.y+=i.vy*dt;i.node.position.z+=i.vz*dt}
  const k=clamp(a/i.life,0,1),size=i.size+i.grow*a;i.node.scale.set(size,size*i.aspect,1);i.node.material.opacity=i.alpha*(1-k)*(1-k);i.node.visible=!(photoMode()&&!s.ground)
 }
 cbLightning(f,t,reduce)
}
function say(s,seconds=4){msg=s;showMsg=seconds}
function reset(m,keepRadio=false){cbHaptics?.stop();clearArrival();skyArt.geoPrev=null;skyArt.travelX=skyArt.travelZ=0;if(!keepRadio){incident=SkyIncidents.create($('incident-mode').value);incidentAt=0;incidentEffectAt=0;incidentRevealAt=0;document.body.dataset.incidentFx='normal';cbPlaced=false;for(const c of clouds){const a=c.userData.skyArt;if(Number.isFinite(a.originalX)){a.x=a.originalX;a.z=a.originalZ;a.driftX=a.driftZ=0;a.ready=false}}clearIncidentDust();$('incident-result').hidden=true;skyArt.cbInside=skyArt.cbRaw=skyArt.airRaw=0}alertMemory=SkyAlerts.create();lastAlert=null;$('flight-alert').hidden=true;SkyAudio.reset();SkySystems.reset(keepRadio);mission=m;releasePilot();$('flight-extra').hidden=true;$('flight-panel-toggle').setAttribute('aria-expanded','false');state={x:0,y:3.31,z:Math.max(20,W.length/2-190),h:0,p:0,r:0,v:0,vs:0,thr:0,gear:true,flaps:1,assist:true,brake:false,ground:true,score:0,done:false,stage:0,airTime:0,lastLanding:0,spoiler:0,trim:0,ap:false,apHeading:0,apAlt:100,apConfigured:false,apSpeed:100,apSpeedHold:false,apVS:0,apMode:'ALT'};const prof=SkyPerformance.get(variant);if(m==='landing')Object.assign(state,{z:W.length/2+2650,y:Math.max(167,terrainY(0,W.length/2+2650)+135),v:SkyPerformance.toTAS(prof.approach,167+airportDatum),p:rad(-2.8),vs:-3.6,thr:SkyPerformance.landingThrottle(prof,167+airportDatum),flaps:2,ground:false});if(m==='free')Object.assign(state,{z:-W.length/2*.55,y:Math.max(435,terrainY(350,-W.length/2*.55)+435),x:350,v:SkyPerformance.target(prof,435+airportDatum,.61),p:rad(1),thr:.61,gear:false,flaps:0,ground:false});state.gs=state.v;state.apSpeed=speedIAS(state);if(!keepRadio||panelState.model!==SkyDeck.get(variant).name)panelState=SkyPanels.create(SkyDeck.get(variant),state.thr);else SkyPanels.setCommon(panelState,state.thr);SkyPanelUI.close();$('throttle').value=Math.round(state.thr*100);say(m==='takeoff'?'Naikkan THRUST ke 100%. Lepas landas setelah kecepatan cukup.':m==='landing'?'Sejajarkan pesawat dengan runway. Kecepatan dan tinggi memengaruhi penilaian.':'Jelajahi bandara dan pesisir. Ubah kamera, cuaca, atau kendali pesawat.',12);sync()}
function syncThrust(){if(!state)return;SkyPanels.externalCommand(panelState,state.thr);const grip=$('thrust-levers');grip.style.setProperty('--thrust',state.thr);[...grip.children].forEach((n,i)=>{const e=panelState.engines[i];n.style.setProperty('--thrust',e?.power||0);n.classList.toggle('engine-off',!e?.on)})}
function sync(){
 const s=state;
 $('gear').classList.toggle('on',s.gear);$('gear-text').textContent=s.gear?'DOWN':'UP';$('gear').setAttribute('aria-pressed',String(s.gear));
 $('flaps').classList.toggle('on',s.flaps>0);$('flaps').style.setProperty('--flap',s.flaps);$('flaps-text').textContent=String(s.flaps);
 $('spoiler').classList.toggle('on',s.spoiler>0);$('spoiler').style.setProperty('--spoiler',s.spoiler);$('spoiler-text').textContent=['RET','HALF','FULL'][s.spoiler]||'RET';
 $('assist').classList.toggle('on',s.assist);$('assist').textContent='BANTU '+(s.assist?'ON':'OFF');
 $('brake').classList.toggle('on',s.brake);$('brake').textContent=s.brake?'REM ON':'REM';
 $('power').textContent=Math.round(s.thr*100)+'%';$('throttle').value=Math.round(s.thr*100);syncThrust();updateFCU();
}
function start(m,ap){setCameraDrawer(false);resetCamera();resetRoute();selectAircraft($('fleet-select').value);rebuildAirport(ap||R.byCode.get($('practice-airport').value));reset(m);if(m==='free')freeGeo=N.geo(layout,state.x,state.z);paused=false;started=true;if(WX)WX.locationChanged();armScenario();$('overlay').hidden=true;$('pause').textContent='Jeda'}
function togglePause(){if(!started)return;paused=!paused;if(paused){SkyAudio.silence();cbHaptics?.stop()}releasePilot();$('pause').textContent=paused?'Lanjut':'Jeda';say(groundArrival?(paused?'Operasi darat dijeda.':'Operasi darat dilanjutkan.'):(paused?'Penerbangan dijeda.':'Lanjut terbang.'),2)}
function action(k){if(groundArrival&&k!=='view')return;if(state?.done&&k!=='view')return;if(k==='gear')state.gear=!state.gear;else if(k==='flaps')state.flaps=(state.flaps+1)%3;else if(k==='assist')state.assist=!state.assist;else if(k==='brake')state.brake=!state.brake;else if(k==='spoiler')state.spoiler=(state.spoiler+1)%3;else if(k==='view'){view=(view+1)%4;cameraPointers.clear();cameraGesture=null;updateCameraUI();$('view').textContent='Kamera: '+['Kokpit','Belakang','Sayap','Bawah'][view];$('cockpit').style.display=view===0?'block':'none';$('crosshair').style.display=view===0?'block':'none'}sync()}
// Analogue game controller and an optional simplified heading/altitude hold.
const pilot={x:0,y:0,id:null,arrows:false};
const active=k=>held.has(k)||keys.has(k);
function drawStick(){
 const handle=$('pilot-handle'),el=$('pilot-stick'),radius=Math.max(10,el.clientWidth*.25);
 handle.style.setProperty('--jx',(pilot.x*radius).toFixed(1)+'px');
 handle.style.setProperty('--jy',(pilot.y*radius).toFixed(1)+'px');
 handle.style.setProperty('--jroll',(pilot.x*22).toFixed(1)+'deg');
}
function releasePilot(){held.clear();keys.clear();pilot.x=pilot.y=0;pilot.id=null;drawStick();document.querySelectorAll('[data-hold]').forEach(b=>b.classList.remove('on'))}
function pilotType(){const p=SkyDeck.get(variant),yoke=p.control==='yoke';if(panelState.model!==p.name)panelState=SkyPanels.create(p,state?.thr||0);document.querySelector('.pilot-module').dataset.yoke=yoke?'1':'0';$('pilot-type').textContent=pilot.arrows?'TOMBOL':yoke?'YOKE':'SIDE-STICK';document.body.dataset.deckBrand=yoke?'boeing':'airbus';document.body.dataset.deckModel=variant;document.body.style.setProperty('--deck-console',p.color[1]);document.body.style.setProperty('--deck-engines',p.engines);$('deck-fc-name').textContent=p.fc;document.querySelector('#center-buttons>.module-title').firstChild.textContent=p.fc+' / PEDESTAL ';const grip=$('thrust-levers');grip.replaceChildren();for(let i=0;i<p.engines;i++){const n=document.createElement('span');n.append(document.createElement('i'));grip.append(n)}const labels=p.detents?['TOGA','FLX','CLB','IDLE']:['MAX','70','40','IDLE'];[...$('deck-thrust-scale').children].forEach((el,i)=>el.textContent=labels[i]);$('flight-panel-toggle').textContent='PANEL';document.querySelector('[data-sys-tab="fcu"]').textContent=p.fc+' / TRIM';$('throttle').setAttribute('aria-label',p.engines+' tuas daya mesin terhubung (simulasi)');}
function pilotAxes(){
 const pitch=clamp(pilot.y+(active('down')?1:0)-(active('up')?1:0),-1,1);
 const roll=clamp(pilot.x+(active('right')?1:0)-(active('left')?1:0),-1,1);
 return {pitch,roll,yaw:(active('yawR')?1:0)-(active('yawL')?1:0)};
}
function apAvailable(){return !!state&&started&&!state.done&&!state.ground&&state.y>120&&!routeSession&&incident.fault!=='control'}
function updateFCU(){
 if(!state)return;const s=state,enabled=apAvailable();if(s.ap&&!enabled)s.ap=false;
 const autoRoute=routeSession?.phase==='cruise',auto=autoRoute||s.ap||s.assist;
 $('ap-indicator').textContent=autoRoute?'LEPAS RUTE':s.ap?'MANUAL':s.assist?'MANUAL':'MANUAL ✓';$('ap-indicator').setAttribute('aria-pressed',String(!!auto));$('ap-indicator').disabled=!started||s.done;
 $('ap-toggle').textContent=autoRoute?'LEPAS RUTE AUTO':'AP SIM • '+(s.ap?'ON':'OFF');$('ap-toggle').classList.toggle('on',!!s.ap||autoRoute);$('ap-toggle').disabled=!enabled&&!s.ap&&!autoRoute;
 const h=s.ap||s.apConfigured?s.apHeading:s.h,alt=s.ap||s.apConfigured?s.apAlt:s.y;
 $('ap-hdg').textContent=String(Math.round(deg(trueH(h)))%360).padStart(3,'0')+'°';
 $('ap-alt').textContent=String(Math.max(0,Math.round((alt-3.31)*3.28))).padStart(5,'0');
 $('trim-value').textContent=(s.trim||0).toFixed(1);
 for(const id of ['hdg-minus','hdg-plus','alt-minus','alt-plus'])$(id).disabled=!started||s.done||autoRoute;
 $('deck-ap').disabled=$('ap-toggle').disabled;$('deck-ap').setAttribute('aria-pressed',String(!!s.ap||autoRoute));$('deck-ap').textContent=autoRoute?'LEPAS':s.ap?'AP ON':s.apConfigured?'RESUME':'AP';$('deck-hdg').textContent=$('ap-hdg').textContent;$('deck-alt').textContent=$('ap-alt').textContent;$('deck-spd').textContent=Math.round((s.apSpeedHold?s.apSpeed:speedIAS(s))*1.94384);for(const b of document.querySelectorAll('[data-deck-act]:not(#deck-ap)'))b.disabled=$(b.dataset.deckAct).disabled;
 $('ap-status').textContent=autoRoute?'Lepas rute otomatis untuk terbang bebas secara manual dari posisi saat ini.':s.ap?'Menahan arah/tinggi simulasi. Gerakkan kemudi untuk kembali manual.':enabled?'Aktifkan penahan arah dan tinggi saat terbang bebas.':'Tersedia di udara pada misi bebas (bukan fase rute otomatis).';
}
function apOff(notice=false){if(state&&state.ap){state.ap=false;if(notice)say('AP simulasi nonaktif • kendali manual.',3);updateFCU()}}
// Release the game autopilot and optional auto-level assistance; no actual aviation logic.
function manualControl(){
 if(!started||!state||state.done)return;
 const s=state,wasRoute=routeSession?.phase==='cruise',wasAP=s.ap;
 if(wasRoute){
  // Keep current geographic location, heading, speed and altitude. The assisted
  // route is ended, not credited as completed, and real-time free flight continues.
  const r=routeSession;freeGeo={lat:r.lat,lon:r.lon};freeSector=true;routeSession=null;mission='free';s.stage=0;
  R.setFlight(null);$('route-mission').hidden=true;if(WX)WX.locationChanged();
 }
 if(wasRoute){setAPCurrent(s)}else if(wasAP)s.apConfigured=true;
 s.ap=false;s.apResumeMode='MANUAL';s.assist=false;sync();SkySystems.notify('manual');
 say(wasRoute?'RUTE AUTO DILEPAS • tujuan tetap aktif, lanjut terbang manual.':wasAP?'AP dilepas • kendali manual.':'KENDALI MANUAL • bantuan otomatis nonaktif.',5);
}
// All targets refer to the fictional game model. Manual keeps the selected targets
// so the player can resume a hold without resetting position or the flight.
function setAPCurrent(s){s.apHeading=s.h;s.apAlt=clamp(s.y,125,AP_CEILING);s.apSpeed=clamp(speedIAS(s),SkyPerformance.get(variant).idleIAS,SkyPerformance.get(variant).lowMaxIAS);s.apVS=0;s.apMode='ALT';s.apConfigured=true}
function apEngage(resume=false){
 if(!apAvailable())return false;
 const s=state;if(!resume||!s.apConfigured)setAPCurrent(s);
 releasePilot();s.ap=true;s.apResumeMode=resume?'RESUME':'CURRENT';s.assist=false;s.apConfigured=true;updateFCU();
 say(resume?'AUTO SIM DILANJUTKAN • target tersimpan.':'AUTO SIM • menahan arah / tinggi saat ini.',4);return true
}
function adjustAP(id,amount=0){
 if(!state||!started||state.done||routeSession?.phase==='cruise')return false;const s=state;if(!s.apConfigured)setAPCurrent(s);
 if(id==='heading')s.apHeading=wrap(s.apHeading+amount);
 else if(id==='alt')s.apAlt=clamp(s.apAlt+amount,125,AP_CEILING);
 else if(id==='speed')s.apSpeed=clamp((s.apSpeed||speedIAS(s))+amount,SkyPerformance.get(variant).idleIAS,SkyPerformance.get(variant).lowMaxIAS);
 else if(id==='vs')s.apVS=clamp((s.apVS||0)+amount,-7,7);
 else if(id==='speed-hold')s.apSpeedHold=!s.apSpeedHold;
 else if(id==='alt-mode')s.apMode='ALT';
 else if(id==='vs-mode')s.apMode='VS';
 else return false;updateFCU();return true
}
function apToggle(){if(routeSession?.phase==='cruise'||state?.ap){manualControl();return}apEngage(!!state?.apConfigured)}
function apControls(s,axis){
 if(!s.ap)return axis;
 if(!apAvailable()){apOff(true);return axis}if(Math.abs(axis.pitch)>.06||Math.abs(axis.roll)>.06||Math.abs(axis.yaw)>.06){manualControl();return axis}
 const hdgError=Math.atan2(Math.sin(s.apHeading-s.h),Math.cos(s.apHeading-s.h));
 const desiredBank=clamp(-hdgError*1.25,-rad(24),rad(24));
 const climb=s.apMode==='VS'?clamp(s.apVS||0,-7,7):clamp((s.apAlt-s.y)*.14,-8,8);
 const desiredPitch=clamp(Math.asin(clamp((climb-(s.thr-.45)*1.5+s.spoiler*.8)/Math.max(s.v,35),-.22,.22)),rad(-12),rad(12));
 // Output goes through the same game input integrator; this is not actual flight software.
 return {pitch:clamp((desiredPitch-s.p)*3.6,-.75,.75),roll:clamp((s.r-desiredBank)*2.5,-.7,.7),yaw:0};
}
function pilotInput(){
 const stick=$('pilot-stick');
 const move=e=>{const r=stick.getBoundingClientRect(),dx=(e.clientX-(r.left+r.width/2))/Math.max(1,r.width*.40),dy=(e.clientY-(r.top+r.height/2))/Math.max(1,r.height*.40),m=Math.max(1,Math.hypot(dx,dy));pilot.x=Math.abs(dx/m)<.045?0:dx/m;pilot.y=Math.abs(dy/m)<.045?0:dy/m;drawStick()};
 stick.addEventListener('pointerdown',e=>{if(!started||paused||state.done||pilot.id!==null||(e.pointerType==='mouse'&&e.button!==0))return;e.preventDefault();pilot.id=e.pointerId;stick.setPointerCapture(e.pointerId);move(e)});
 stick.addEventListener('pointermove',e=>{if(pilot.id===e.pointerId){e.preventDefault();move(e)}});
 for(const t of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(t,e=>{if(pilot.id===e.pointerId){pilot.id=null;pilot.x=pilot.y=0;drawStick()}});
 $('control-mode').addEventListener('click',()=>{releasePilot();pilot.arrows=!pilot.arrows;$('pilot-stick').hidden=pilot.arrows;$('pilot-arrows').hidden=!pilot.arrows;$('control-mode').setAttribute('aria-label',pilot.arrows?'Ganti ke kontrol analog':'Ganti ke tombol arah');pilotType()});
 const extra=open=>{$('flight-extra').hidden=!open;$('flight-panel-toggle').setAttribute('aria-expanded',String(open));if(open)updateFCU()};
 $('flight-panel-toggle').addEventListener('click',()=>SkyPanelUI.open('autopilot'));$('flight-panel-close').addEventListener('click',()=>extra(false));
 $('ap-toggle').addEventListener('click',apToggle);$('ap-indicator').addEventListener('click',manualControl);
 for(const [id,k,delta] of [['hdg-minus','apHeading',-rad(10)],['hdg-plus','apHeading',rad(10)],['alt-minus','apAlt',-152.4],['alt-plus','apAlt',152.4],['trim-minus','trim',-.2],['trim-plus','trim',.2]])$(id).addEventListener('click',()=>{
  if(k==='trim'){state.trim=clamp(Math.round((state.trim+delta)*10)/10,-1,1)}else adjustAP(k==='apHeading'?'heading':'alt',delta)
  updateFCU()
 });
 for(const b of document.querySelectorAll('[data-deck-act]'))b.addEventListener('click',()=>{if(!started||paused||state.done)return;$(b.dataset.deckAct).click()});$('deck-overhead').addEventListener('click',()=>SkyPanelUI.open('overhead'));
 pilotType();
 SkyPanelUI.init({
  snapshot:()=>({profile:SkyDeck.get(variant),panel:panelState,game:state,ias:speedIAS(state),started,paused,lights:SkySystems.lights,radio:SkySystems.status(),alarm:SkyAudio.status().alarms,auto:!!state?.ap||routeSession?.phase==='cruise',apAvailable:apAvailable(),autoRoute:routeSession?.phase==='cruise'}),
  release:releasePilot,ack:()=>{panelState.ack=SkyPanels.derived(panelState,state).alerts},
  command:(act,id)=>{if(!state||!started)return;const p=panelState;
   if(act==='light'){SkySystems.setLight(id,!SkySystems.lights[id]);return}
   if(act==='flag'){SkyPanels.toggle(p,id);return}
   if(act==='pulse'){if(!p.flags[id]){SkyPanels.toggle(p,id);SkyAudio.cabinChime();say('CABIN CHIME • SIM',2);setTimeout(()=>{if(panelState===p&&p.flags[id])SkyPanels.toggle(p,id)},850)}return}
   if(act==='auto'){if(state.done)return;if(id==='auto-manual')manualControl();else if(id==='auto-current')apEngage(false);else if(id==='auto-resume')apEngage(true);else if(id==='auto-set'){setAPCurrent(state);updateFCU()}else if(id==='auto-alt')adjustAP('alt-mode');else if(id==='auto-vs')adjustAP('vs-mode');else if(id==='auto-speed-hold')adjustAP('speed-hold');else if(id==='spd-minus')adjustAP('speed',-5/1.94384);else if(id==='spd-plus')adjustAP('speed',5/1.94384);else if(id==='vs-minus')adjustAP('vs',-200/197);else if(id==='vs-plus')adjustAP('vs',200/197);return}
   if(act==='engine'){if(state.done)return;if(routeSession?.phase==='cruise')manualControl();state.apSpeedHold=false;const n=+id.split(':')[1];if(p.engines[n]){SkyPanels.setEngine(p,n,!p.engines[n].on);p.ack=0;sync();say('ENG '+(n+1)+(p.engines[n].on?' ON':' OFF')+' • daya simulasi berubah',3)}return}
   if(act==='legacy'){const dest=id==='manual'?'ap-indicator':id;if($(dest)&&!$(dest).disabled)$(dest).click()}
  },
  choose:(id,val)=>{if(!state||!started)return;if(id==='flap'||id==='spoiler'){if(state.done)return;state[id==='flap'?'flaps':'spoiler']=clamp(+val,0,2);sync();return}SkyPanels.choose(panelState,id,val)},
  range:(id,val)=>{if(!state||!started)return;if(id==='common'||id.startsWith('eng:')){if(state.done)return;if(routeSession?.phase==='cruise')manualControl();state.apSpeedHold=false;state.thr=id==='common'?SkyPanels.setCommon(panelState,val/100):SkyPanels.setIndividual(panelState,+id.split(':')[1],val/100);sync()}else SkyPanels.choose(panelState,id,val)}
 });
}
function sim(dt){let s=state;if(!started||paused)return;if(groundArrival&& !s.done){simGroundArrival(dt,s);return}if(s.done)return;
 incidentTick(dt,s);
 if(active('more')){s.apSpeedHold=false;s.thr=SkyPanels.setCommon(panelState,clamp(s.thr+.30*dt,0,1))}if(active('less')){s.apSpeedHold=false;s.thr=SkyPanels.setCommon(panelState,clamp(s.thr-.30*dt,0,1))}
 if(s.ap&&s.apSpeedHold&&Number.isFinite(s.apSpeed)){s.thr=SkyPanels.setCommon(panelState,clamp(s.thr+(s.apSpeed-speedIAS(s))*dt*.006,0,1))}
 const availableThr=SkyPanels.motion(panelState,dt,s.thr);
 if(routeSession&&routeSession.phase==='cruise'){const a=pilotAxes();if(Math.max(Math.abs(a.pitch),Math.abs(a.roll),Math.abs(a.yaw))>.12)manualControl();else{cruiseSim(dt,availableThr);return}}
 let {pitch,roll,yaw}=apControls(s,pilotAxes());if(incident.fault==='control'){pitch*=.50;roll*=.50;yaw*=.65}if(incident.cb&&!s.ground){pitch+=Math.sin(incident.time*6)*incident.shake*.27;roll+=Math.cos(incident.time*5)*incident.shake*.28}
 const prof=SkyPerformance.get(variant),groundY=terrainY(s.x,s.z)+3.31; const currentRunway=!freeSector&&runwayAt(s.x,s.z),onRunway=!!currentRunway;if(s.ground&&currentRunway)incident.runway=currentRunway;
 if(s.ground){
  s.v=SkyPerformance.groundStep(prof,s.v,availableThr,s.brake,s.spoiler,dt,incident.fault==='brake');s.h=wrap(s.h+clamp(roll+yaw,-1,1)*rad(17)*Math.min(1,s.v/15)*dt);s.r=mix(s.r,0,dt*6);s.p=mix(s.p,clamp(Math.max(0,pitch)*rad(9)+(s.assist&&speedIAS(s)>prof.rotation*1.08&&pitch===0?rad(9):0),0,rad(11)),dt*1.8);s.y=groundY;
  if(speedIAS(s)>prof.rotation-s.flaps*prof.rotation*.045&&s.p>rad(4)&&availableThr>.60&&s.gear&&!s.brake){s.ground=false;s.y+=.3;s.vs=2.2;say('Pesawat mengudara! Naikkan roda bila sudah stabil.',6)}
  if(!onRunway&&s.v>38){s.v*=Math.max(0,1-dt*.8);say('Keluar dari landasan. Kurangi daya dan arahkan kembali.',1)}
 }else{
  s.airTime+=dt;const pitchTrim=s.assist?(mission==='landing'&&s.stage===0?rad(-2.6):rad(1.4)):0;
  s.p=clamp((pitch||s.ap)?s.p+pitch*rad(14)*dt:mix(s.p,pitchTrim+rad((s.trim||0)*3),dt*(s.assist?.8:.18)),rad(-20),rad(22));
  s.r=clamp((roll||s.ap)?s.r-roll*rad(36)*dt:mix(s.r,0,dt*(s.assist?1.9:1.0)),rad(-48),rad(48));s.h=wrap(s.h+(-Math.sin(s.r)*rad(13)+yaw*rad(7))*dt);
  s.v=SkyPerformance.airStep(prof,s.v,speedAltitude(s),availableThr,s.flaps,s.gear,s.spoiler,dt);const stall=clamp((prof.lowIAS*1.10-s.flaps*prof.lowIAS*.065-speedIAS(s))/(prof.lowIAS*.25),0,1);
  const vGoal=s.v*Math.sin(s.p)-stall*17+(availableThr-.45)*1.5-s.spoiler*.8+(incident.cb?Math.sin(incident.time*4)*incident.shake*3:0);s.vs=mix(s.vs,vGoal,dt*1.15);integrateAltitude(s,dt);
  if(stall>.25)say('KECEPATAN RENDAH • tambah daya, turunkan hidung.',1);
  const landY=terrainY(s.x,s.z)+3.31;
  if(s.y<=landY){const result=SkyIncidents.contact({onRunway,speed:speedIAS(s),safeSpeed:prof.approach*1.26,vertical:s.vs,bank:deg(s.r),gear:s.gear});const gentle=result==='safe';
   s.lastLanding=s.vs;s.y=landY;s.ground=true;apOff();s.vs=0;s.p=0;s.r=0;
   if(gentle){s.score=Math.max(0,Math.round(100-Math.abs(s.lastLanding)*7-Math.abs(s.x)*.7-Math.abs(Math.sin(s.h))*30));say('Mendarat! Skor '+s.score+'/100. Gunakan REM untuk berhenti.',10);s.stage=2;cbHaptics?.touchdown(s.lastLanding,result,performance.now())}
   else {stopIncident(result,s);cbHaptics?.touchdown(s.lastLanding,result,performance.now());return}
  }
  if(mission==='takeoff'&&s.y>175&&s.stage===0){if(routeSession&&routeSession.phase==='departure'){beginCruise();return}s.stage=1;say('MISI BERHASIL • pesawat naik melewati 175 m. Lanjut terbang bebas!',10)}
 }
 const prevX=s.x,prevZ=s.z,wind=!s.ground&&wxData?WX.localWind(WX.windAt(wxData,speedAltitude(s)),W.heading||0):{x:0,z:0},motion=SkyPerformance.groundVector(s.v,s.h,s.ground?0:s.p,wind,s.ground?0:s.assist?.065:.30);s.gs=motion.speed;s.x+=motion.x*dt;s.z+=motion.z*dt;
 if(s.ground&&incident.runway){const crossed=SkyIncidents.excursion(incident.runway,s.x,s.z,s.v);if(crossed){stopIncident(crossed,s);return}}
 updateFreeGeo(s,prevX,prevZ);if(s.stage===2&&s.ground&&s.v<2&&!readyArrival(s)){s.done=true;if(routeSession&&routeSession.phase==='arrival'){routeSession.progress=1;routeSession.phase='complete';routeSession.score=s.score;R.setFlight(routeSession);say('RUTE SELESAI • '+routeSession.from[0]+' → '+routeSession.to[0]+' • skor '+s.score+'/100.',999)}else say('MISI BERHASIL • skor '+s.score+'/100. Tekan LANJUT BEBAS untuk meneruskan.',999)}
 if(s.stage===2&&s.done&&incident.log.length&&!incident.result){SkyIncidents.finish(incident,'recovered',s);incidentReport()}
 if(s.stage===3&&s.ground&&s.v<2){s.done=true;say('Misi selesai. Tekan ULANG untuk mencoba lagi.',999)}
 if(showMsg>0)showMsg-=dt;
}
const c=$('cockpit');let g=c.getContext('2d');
let cockpitCache=null;
function path(points,fill,stroke,width=1){g.beginPath();points.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.closePath();if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.lineWidth=width;g.strokeStyle=stroke;g.stroke()}}
function rect(x,y,w,h,fill,stroke,r=4){g.beginPath();if(g.roundRect)g.roundRect(x,y,w,h,Math.max(0,Math.min(r,w/2,h/2)));else g.rect(x,y,w,h);if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.strokeStyle=stroke;g.lineWidth=1;g.stroke()}}
function txt(v,x,y,size=10,color='#cbdce3',align='left',bold=false){g.font=(bold?'600 ':'')+size+'px Arial,sans-serif';g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;g.fillText(String(v),x,y)}
function line(x,y,x2,y2,col='#9aa8af',w=1){g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.strokeStyle=col;g.lineWidth=w;g.stroke()}
function shade(x,y,x2,y2,stops){const gr=g.createLinearGradient(x,y,x2,y2);stops.forEach(([at,col])=>gr.addColorStop(at,col));return gr}
function disk(x,y,r,fill,stroke,w=1){g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=w;g.stroke()}}
function screw(x,y,r=2){disk(x+.5,y+.7,r+.4,'#101a21');disk(x,y,r,shade(x-r,y-r,x+r,y+r,[[0,'#b0b7b4'],[.49,'#6c777a'],[1,'#313d42']]),'#222b30',.6);line(x-r*.55,y-r*.38,x+r*.55,y+r*.38,'#20292d',.7)}
function knob(x,y,r,rot=0,label=''){disk(x,y+1.5,r+1.2,'#111a21','#70838a',.7);disk(x,y,r,shade(x-r,y-r,x+r,y+r,[[0,'#bcc4c4'],[.23,'#87979e'],[.53,'#657078'],[1,'#33444c']]),'#202d35',.7);g.save();g.translate(x,y);g.rotate(rot);for(let i=0;i<10;i++){let a=i*Math.PI/5;line(Math.cos(a)*r*.78,Math.sin(a)*r*.78,Math.cos(a)*r,Math.sin(a)*r,'#293841',.65)}line(0,-r*.75,0,-r*.35,'#eff4ef',1.2);g.restore();if(label)txt(label,x,y+r+5,6,'#d5e1df','center')}
function keycap(x,y,w,h,label,on=false){rect(x,y+1,w,h,'#0c1319','#293941',2);rect(x,y,w,h,on?shade(x,y,x,y+h,[[0,'#7fb29e'],[1,'#305a53']]):shade(x,y,x,y+h,[[0,'#566971'],[.35,'#33454d'],[1,'#1d2b32']]),on?'#9bc6b5':'#87949a',1.5);if(label)txt(label,x+w/2,y+h/2,Math.max(5,Math.min(7,h*.62)),on?'#edfff2':'#d9e2e2','center',true)}
let hudRailHeight=-1,headerStackBottom=-1;
function reserveFlightHeader(){
 const header=$('flight-header-stack'),portrait=innerHeight>innerWidth;
 const bottom=portrait?Math.ceil(header.getBoundingClientRect().bottom):0;
 if(bottom!==headerStackBottom){headerStackBottom=bottom;document.body.style.setProperty('--header-stack-bottom',bottom+'px')}
}
if(typeof ResizeObserver==='function')new ResizeObserver(reserveFlightHeader).observe($('flight-header-stack'));
window.addEventListener('resize',reserveFlightHeader);
reserveFlightHeader();
function reserveNoticeRail(){
 const nav=$('nav-panel'),credit=$('nav-credit'),rail=$('notice-rail'),mini=view===0&&!nav.classList.contains('expanded');
 if(mini&&credit.parentElement!==rail)rail.append(credit);else if(!mini&&credit.parentElement!==nav)nav.append(credit);
 credit.dataset.duplicate=String(mini&&!$('geo-credit').hidden);
 const h=Math.ceil($('notice-rail').getBoundingClientRect().height);
 if(h!==hudRailHeight){hudRailHeight=h;document.body.style.setProperty('--rail-reserve',h?h+4+'px':'0px')}
}
function cockpitLayout(w,h){
 reserveNoticeRail();reserveFlightHeader();const rects=['.pilot-module','.engine','#center-buttons'].map(q=>document.querySelector(q).getBoundingClientRect());
 const top=Math.min(...rects.map(r=>r.top)),L=SkyDeck.layout(variant,w,h,{controlsTop:top,wide:cockpitWide});
 document.body.dataset.cockpitInline=String(L.inline);document.body.style.setProperty('--windshield-center',Math.round(L.panelY*.58)+'px');
 const tools=$('camera-tools'),toolH=tools.hidden?0:(tools.getBoundingClientRect().height||60),topCard=$('flightinfo').getBoundingClientRect().top,msgEnd=$('message').getBoundingClientRect().bottom,headerEnd=L.portrait?Math.max(0,headerStackBottom):0;
 const wanted=cockpitWide?(L.portrait?Math.max(150,h*.20):62):(L.portrait?Math.max(240,h*.30):86),max=L.panelY-toolH-10;
 const cameraTop=Math.max(4,Math.min(max,Math.max(wanted,msgEnd+3,headerEnd+6)));
 document.body.style.setProperty('--camera-deck-top',Math.round(cameraTop)+'px');
 const hudRoom=Math.max(29,Math.floor(L.panelY-topCard-7));document.body.style.setProperty('--hud-max-height',hudRoom+'px');document.body.dataset.hudTight=String(hudRoom<66);
 const navTop=L.portrait?Math.max(headerEnd+6,cameraTop+toolH+5,Math.min(298,L.panelY-86)):$('nav-panel').getBoundingClientRect().top;
 const room=Math.max(28,Math.floor(L.panelY-navTop-5)),nav=$('nav-panel');document.body.style.setProperty('--nav-deck-top',Math.round(navTop)+'px');document.body.style.setProperty('--nav-deck-height',room+'px');if(!nav.classList.contains('expanded')){const head=nav.querySelector('.nav-head').getBoundingClientRect().height,tight=room<head+(L.portrait?40:33)+45;nav.dataset.tight=String(tight);const read=tight?0:nav.querySelector('.nav-read').getBoundingClientRect().height+$('nav-rwy').getBoundingClientRect().height;document.body.style.setProperty('--mini-map-height',Math.max(18,Math.min(L.portrait?56:45,Math.floor(room-head-read-3)))+'px')}
 return L
}
function bezel(x,y,w,h,label){const rim=3.7,p=SkyDeck.get(variant);rect(x-rim,y-rim,w+2*rim,h+2*rim,shade(x,y-5,x+w,y+h,[[0,p.color[0]],[.12,p.color[1]],[.8,p.color[3]],[1,p.color[2]]]),'#101b22',4);rect(x-2.2,y-2.2,w+4.4,h+4.4,'#10181d','#0a1115',3.5);rect(x,y,w,h,'#050e11','#53656d',2);if(h>=40)txt(label,x+w/2,y-9,7.5,'#d9e1de','center',true);for(const dx of [x-2.3,x+w+2.3])for(const dy of [y-2.3,y+h+2.3])screw(dx,dy,1.15)}
function glass(x,y,w,h){g.save();g.beginPath();g.rect(x+1,y+1,w-2,h-2);g.clip();const gl=shade(x,y,x+w,y+h,[[0,'rgba(154,212,218,.09)'],[.37,'rgba(154,212,218,.018)'],[.6,'rgba(0,0,0,0)'],[1,'rgba(45,100,105,.035)']]);g.fillStyle=gl;g.fillRect(x,y,w,h);g.restore()}
function compactPfd(x,y,w,h,s){
 bezel(x,y,w,h,'PFD');const side=Math.max(32,w*.28),cx=x+w*.5,cy=y+h*.39,fs=Math.max(7,Math.min(10,h*.21)),foot=Math.max(12,h*.29);
 const left=x+side,right=x+w-side,ay=y+3,ah=h-foot-5;g.save();g.beginPath();g.rect(left,ay,Math.max(1,right-left),ah);g.clip();g.translate(cx,cy);g.rotate(s.r);const hz=s.p*ah*1.4;g.fillStyle='#397ab8';g.fillRect(-w,-h,w*2,h+hz);g.fillStyle='#89613d';g.fillRect(-w,hz,w*2,h*2);line(-w,hz,w,hz,'#f2f4e7',1.2);g.restore();
 line(cx-9,cy,cx-3,cy,'#ffe36a',1.5);line(cx+3,cy,cx+9,cy,'#ffe36a',1.5);disk(cx,cy,1.8,'#ffe36a');
 txt('IAS',x+side*.5,y+7,fs*.82,'#b7d7df','center');txt(Math.round(speedIAS(s)*1.94384),x+side*.5,y+(h-foot)*.67,fs*1.25,'#a4ffb9','center',true);
 txt('FT',x+w-side*.5,y+7,fs*.82,'#b7d7df','center');txt(Math.round((s.y-3.31)*3.28084),x+w-side*.5,y+(h-foot)*.67,fs*1.20,'#a4ffb9','center',true);
 line(x+2,y+h-foot,x+w-2,y+h-foot,'#39525c',.8);txt('HDG '+String(Math.round(deg(trueH(s.h)))%360).padStart(3,'0'),x+5,y+h-foot*.49,fs*.85,'#a0efbd');txt('V/S '+Math.round(s.vs*197),x+w-5,y+h-foot*.49,fs*.85,'#a0efbd','right');glass(x,y,w,h)
}
function pfd(x,y,w,h,s){
 bezel(x,y,w,h,'PFD');const cy=y+h*.48,cx=x+w*.5,bar=Math.max(23,w*.22),foot=Math.max(12,h*.15),top=Math.max(10,h*.135),AH=h-top-foot,fs=Math.max(6,Math.min(10,w*.075));
 // Moving horizon with bank marks and pitch ladder. All values are game state.
 g.save();g.beginPath();g.rect(x+bar,y+top,w-2*bar,AH);g.clip();g.translate(cx,cy);g.rotate(s.r);
 const horizon=s.p*h*1.8,sky=shade(0,-h,0,horizon,[[0,'#183c72'],[1,'#498fc3']]),land=shade(0,horizon,0,h,[[0,'#b4814f'],[1,'#512f21']]);
 g.fillStyle=sky;g.fillRect(-w*2,-h*2,w*4,h*2+horizon);g.fillStyle=land;g.fillRect(-w*2,horizon,w*4,h*2);line(-w,horizon,w,horizon,'#edf2db',1.5);
 for(let n=-35;n<=35;n+=5){if(n===0)continue;const yy=horizon-n*h/75,len=n%10===0?w*.10:w*.055;line(-len,yy,len,yy,'#f2f5f0',.8);if(n%10===0){txt(Math.abs(n),-len-2,yy,fs*.7,'#fff','right');txt(Math.abs(n),len+2,yy,fs*.7,'#fff')}}
 g.restore();
 const sp=Math.max(0,Math.round(speedIAS(s)*1.94384)),ft=Math.max(0,Math.round((s.y-3.31)*3.28084)),tapeY=y+top,tapeH=AH,spX=x+2,altX=x+w-bar+1;
 txt('IAS',spX+(bar-2)/2,y+top*.52,fs*.72,'#b7d7df','center');rect(spX,tapeY,bar-2,tapeH,'#102029','#7a969e',1);rect(altX,tapeY,bar-3,tapeH,'#102029','#7a969e',1);
 const step=tapeH/7;for(let i=-3;i<=3;i++){let yy=cy+i*step;txt(Math.max(0,Math.round(sp/10)*10-i*10),spX+bar-6,yy,fs*.80,'#eff7f4','right');line(spX+bar-4,yy,spX+bar-1,yy,'#b7ced1',.85);txt(Math.max(0,Math.round(ft/100)*100-i*100),altX+bar-5,yy,fs*.75,'#eff7f4','right');line(altX,yy,altX+3,yy,'#b7ced1',.85)}
 // Numeric current-value boxes and reference wings with amber airplane symbol.
 rect(spX-1,cy-8,bar+4,16,'#0b161d','#edf4ec',1);txt(sp,spX+bar/2,cy,fs*1.12,'#a4ffb9','center',true);rect(altX-2,cy-8,bar+3,16,'#0b161d','#edf4ec',1);txt(ft,altX+bar*.5,cy,fs*1.02,'#a4ffb9','center',true);
 const arm=Math.max(5,w*.12);line(cx-arm,cy,cx-4,cy,'#ffe26a',2);line(cx+4,cy,cx+arm,cy,'#ffe26a',2);line(cx-arm,cy,cx-arm,cy+4,'#ffe26a',1);line(cx+arm,cy,cx+arm,cy+4,'#ffe26a',1);rect(cx-2,cy-2,4,4,'#ffed8c');
 const br=Math.min((w-2*bar)*.46,h*.30),by=y+top+br+2;g.strokeStyle='#f2f7ee';g.lineWidth=.8;g.beginPath();g.arc(cx,by,br,Math.PI*1.12,Math.PI*1.88);g.stroke();for(const a of [-60,-30,-20,-10,0,10,20,30,60]){const v=a*Math.PI/180;line(cx+Math.sin(v)*br,by-Math.cos(v)*br,cx+Math.sin(v)*(br-2.6),by-Math.cos(v)*(br-2.6),'#fff',.7)}
 const p=clamp(s.r,-1,1),rr=br-4;path([[cx+Math.sin(p)*rr,by-Math.cos(p)*rr],[cx+Math.sin(p)*rr-3,by-Math.cos(p)*rr-4],[cx+Math.sin(p)*rr+3,by-Math.cos(p)*rr-4]],'#fce16b');
 txt(s.assist?'ASSIST':'MANUAL',cx,y+top*.52,fs*.83,'#87ffc0','center',true);line(x+2,y+top-.5,x+w-2,y+top-.5,'#426873',.7);
 const hdg=String(Math.round(deg(trueH(s.h)))%360).padStart(3,'0');rect(cx-w*.34,y+h-foot+1,w*.68,foot-3,'#0b1820','#688894',1);txt('HDG '+hdg,cx,y+h-foot*.51,fs*.93,'#92f7b4','center',true);glass(x,y,w,h)
}
function nd(x,y,w,h,s){
 const mode=panelState.ndMode,full=mode!=='ARC';bezel(x,y,w,h,'ND / '+mode);const cx=x+w*.5,cy=y+h*(full?.54:.76),R=Math.min(w*.44,h*(full?.37:.52)),fs=Math.max(6,Math.min(10,w*.077));
 g.save();g.beginPath();g.rect(x+1,y+1,w-2,h-2);g.clip();
 txt(mode,x+5,y+7,fs*.85,'#8ff1b9');txt(panelState.ndRange+' NM',x+w-5,y+7,fs*.83,'#a1e9c4','right');
 for(let i=1;i<4;i++){g.strokeStyle='#496e72';g.lineWidth=.7;g.setLineDash(i===3?[]:[2,3]);g.beginPath();g.arc(cx,cy,R*i/3,full?0:Math.PI,2*Math.PI);g.stroke()}g.setLineDash([]);if(panelState.flags.terrain){const local=!freeSector&&routeSession?.phase!=='cruise';if(local){for(let i=0;i<12;i++){const a=s.h+(i-5.5)*Math.PI/12;const ground=terrainY(s.x+Math.sin(a)*900,s.z-Math.cos(a)*900),alpha=clamp(.20+(ground-s.y-20)/1800,.025,.40);g.fillStyle='rgba(74,143,80,'+alpha+')';g.beginPath();g.moveTo(cx,cy);g.arc(cx,cy,R,Math.PI+i*Math.PI/12,Math.PI+(i+1)*Math.PI/12);g.closePath();g.fill()}}txt('TERR SIM',x+w-4,y+h-8,fs*.65,'#aed6b6','right')}
 for(let i=-6;i<=6;i++){const a=i*Math.PI/12;line(cx+Math.sin(a)*R*.93,cy-Math.cos(a)*R*.93,cx+Math.sin(a)*R,cy-Math.cos(a)*R,'#d2e4dc',i%2===0?1:.65);if(i%2===0&&(!cockpitWide||h>=62)){const val=(Math.round(deg(trueH(s.h))/30)+i/2+12)%12*3;txt(String(val).padStart(2,'0'),cx+Math.sin(a)*R*.82,cy-Math.cos(a)*R*.82,fs*.73,'#d3e4df','center')}}
 const pos=navPosition(),guide=routeGuide(pos);
 if(guide&&pos){const span=panelState.ndRange*1.852,delta=Math.min(1,span*2/routePlan.km),center=guide.progress,lo=Math.max(0,center-delta),hi=Math.min(1,center+delta);
  g.save();g.strokeStyle='#75e9ff';g.lineWidth=1.6;g.setLineDash([4,3]);g.beginPath();
  for(let i=0;i<=24;i++){const q=window.SkyRoutes.point(routePlan.from,routePlan.to,lo+(hi-lo)*i/24),km=window.SkyRoutes.distance([0,0,0,0,pos.lat,pos.lon],[0,0,0,0,q.lat,q.lon]),b=window.SkyRoutes.bearing(pos,q)-(mode==='PLAN'?0:trueH(s.h)),d=R*km/span;const xx=cx+Math.sin(b)*d,yy=cy-Math.cos(b)*d;if(i===0)g.moveTo(xx,yy);else g.lineTo(xx,yy)}
  g.stroke();g.restore();
 }else{const bearing=Math.atan2(-s.x,s.z)-(mode==='PLAN'?0:s.h),rr=R*clamp(Math.hypot(s.x,s.z)/1852/panelState.ndRange,.10,.87),dx=Math.sin(bearing)*rr,dy=-Math.cos(bearing)*rr;line(cx,cy,cx+dx,cy+dy,'#db7bee',1.4);rect(cx+dx-11,cy+dy-5,22,10,'#13402a','#87dcab',1);txt('RWY',cx+dx,cy+dy,fs*.78,'#b0ffd0','center',true)}path([[cx,cy-12],[cx-4,cy-1],[cx-9,cy+3],[cx-2,cy+1],[cx,cy+6],[cx+2,cy+1],[cx+9,cy+3],[cx+4,cy-1]],'#eef4ee');line(cx,y+12,cx,y+19,'#ff9edf',1.3);
 g.restore();rect(x+2,y+h-12,w-4,10,'#0a1e25','#37545b',1);txt('TRK '+String(Math.round(deg(trueH(s.h)))%360).padStart(3,'0'),x+5,y+h-7,fs*.80,'#b0d5d6');if(panelState.flags.terrain)txt('TERR SIM',x+w-5,y+h-7,fs*.70,'#aed6b6','right');glass(x,y,w,h)
}
function engineDisplay(x,y,w,h,s,label='ENG / SYS'){
 if(h<38||(cockpitWide&&h<62)){bezel(x,y,w,h,label);const ec=SkyDeck.get(variant).engines,fs=Math.max(6,Math.min(10,h*.30));txt(SkyDeck.get(variant).prop?'TRQ':'N1',x+4,y+h*.25,fs,'#b1c9c5');for(let i=0;i<ec;i++){const e=panelState.engines[i];txt(e?.on?Math.round(25+e.power*72):'OFF',x+w*(i+.5)/ec,y+h*.65,fs,e?.on?'#92fcae':'#f3bd7b','center',true)};return}
 bezel(x,y,w,h,label);const ec=jet?.userData.engineCount===4?4:2,fs=Math.max(6,Math.min(10,w*.074)),cols=ec===4?2:ec,rows=ec===4?2:1,gh=h*(ec===4?.50:.40),gy=y+Math.max(11,h*.13);
 txt(SkyDeck.get(variant).prop?'TRQ %':'N1 %',x+w/2,y+7,fs*.86,'#a8c9cb','center');
 for(let i=0;i<ec;i++){const e=panelState.engines[i],n=e?.on?Math.round(25+e.power*72):0,cc=i%cols,rr=Math.floor(i/cols),cx=x+w*(cc+.5)/cols,cy=gy+gh*(rr+.50)/rows,r=Math.min(w*.17,gh/rows*.32);g.strokeStyle='#607b73';g.lineWidth=1.1;g.beginPath();g.arc(cx,cy,r,Math.PI*.8,Math.PI*2.2);g.stroke();for(let j=0;j<=5;j++){let a=Math.PI*(.8+j*1.4/5);line(cx+Math.cos(a)*r*.78,cy+Math.sin(a)*r*.78,cx+Math.cos(a)*r,cy+Math.sin(a)*r,'#91a59a',.65)}g.strokeStyle='#80f2a4';g.lineWidth=2;g.beginPath();g.arc(cx,cy,r,Math.PI*.8,Math.PI*(.8+1.4*n/100));g.stroke();txt(e?.on?n:'OFF',cx,cy,fs*1.35,e?.on?'#a1ffb6':'#ffca83','center',true);txt('ENG '+(i+1),cx,Math.min(y+h*.63,cy+r+4),fs*.66,'#b5d0ce','center')}
 const yy=y+h*.73;line(x+5,yy-6,x+w-5,yy-6,'#416269',.7);txt('GEAR '+(s.gear?'DOWN':'UP'),x+5,yy,fs*.76,'#8dffc1','left',true);txt('V/S '+Math.round(s.vs*197),x+w-5,yy,fs*.75,'#e2f5df','right');txt('FLAP '+s.flaps,x+5,y+h*.87,fs*.76,'#8dffc1','left',true);txt('FUEL '+Math.round(panelState.fuel)+'%',x+w-5,y+h*.87,fs*.74,'#d9f1e3','right');glass(x,y,w,h)
}
function cockpitShell(L,brightness){
 const {w,h,panelY:Y,portrait,py,p,wide}=L,roof=wide?.47:1,outer=wide?.46:1,hood=wide?.30:1,topH=h*(p.engines===4?.112:.09)*roof,frame=brightness>.5?p.frame:p.color[1],edge=p.color[3];
 // Laminated windscreen tint and soft reflected instrument bands,
 // drawn into the cached cockpit frame rather than the 3D world.
 g.save();
 const tint=g.createLinearGradient(0,0,0,Y);
 tint.addColorStop(0,'rgba(13,54,69,.20)');tint.addColorStop(.32,'rgba(34,78,86,.037)');
 tint.addColorStop(.75,'rgba(15,35,52,.008)');tint.addColorStop(1,'rgba(8,27,42,.16)');
 g.fillStyle=tint;g.fillRect(0,0,w,Y);
 for(const side of [-1,1]){
  g.save();if(side>0){g.translate(w,0);g.scale(-1,1)}
  g.beginPath();g.moveTo(.04*w,.1*Y);g.lineTo(.38*w,.06*Y);g.lineTo(.29*w,.16*Y);g.lineTo(.05*w,.23*Y);g.closePath();
  g.fillStyle='rgba(210,240,250,.052)';g.fill();
  g.translate(.12*w,.87*Y);g.rotate(-.08);g.globalAlpha=.05+.075*(1-brightness);
  g.fillStyle='#93c9c7';for(let i=0;i<13;i++)g.fillRect(i*w*.014,0,w*.009,1+i%3);
  g.restore();
 }
 g.restore();
 // Angled canopy, padded roof liners and individually shaded mullions.
 const top=shade(0,0,0,topH,[[0,p.color[3]],[.48,p.roof],[.8,p.color[2]],[1,p.color[3]]]);
 path([[0,0],[w,0],[w,topH],[w*.91,h*.047*roof],[w*.68,h*.033*roof],[w*.50,h*.025*roof],[w*.32,h*.033*roof],[w*.09,h*.047*roof],[0,topH]],top,edge,1.5);
 path([[w*.07,0],[w*.32,0],[w*.29,h*.045*roof],[w*.10,h*.065*roof]],'#384b54','#1d2d34');path([[w*.68,0],[w*.93,0],[w*.90,h*.065*roof],[w*.71,h*.045*roof]],'#384b54','#1d2d34');
 const left=shade(0,0,w*.165,0,[[0,'#1d2c35'],[.29,'#52646e'],[.62,frame],[.86,'#3e515d'],[1,'#202d36']]);
 const right=shade(w*.84,0,w,0,[[0,'#202e37'],[.26,frame],[.60,'#526873'],[1,'#1b2933']]);
 path([[0,h*.05*roof],[w*.035*outer,h*.046*roof],[w*.166*outer,Y],[w*.09*outer,Y+17],[0,Y+h*.07]],left,edge,1.8);
 path([[w,h*.05*roof],[w*(1-.035*outer),h*.046*roof],[w*(1-.166*outer),Y],[w*(1-.09*outer),Y+17],[w,Y+h*.07]],right,edge,1.8);
 const A=w*p.pillars[0],B=A+w*(portrait?.045:.029)*(wide?.43:1);
 path([[A,h*.024*roof],[B,h*.031*roof],[B+w*.012,Y],[A-w*.008,Y]],shade(A,0,B+15,0,[[0,'#182b35'],[.24,'#697e89'],[.54,'#4b616e'],[1,'#1b2832']]),'#16252e',1.4);line(A+3,h*.035*roof,A-w*.004+3,Y-3,'#9db0b655',1.3);line(B-2,h*.042*roof,B+w*.009,Y-2,'#14232d',1.5);
 // Narrow rubber windscreen gaskets and subtlest angled reflection, keeping view clear.
 line(w*.036*outer,h*.056*roof,w*.165*outer,Y-2,'#101e25',wide?2:3);line(w*(1-.036*outer),h*.056*roof,w*(1-.165*outer),Y-2,'#101e25',wide?2:3);
 if(!portrait&&!wide){for(const sd of [-1,1]){const xa=w*(sd<0?.025:.975),xb=w*(sd<0?.105:.895);line(xa,h*.066,xb,Y-4,p.color[3],sd<0?2.4:2.8)}}
 if(!wide)path([[w*.041,h*.061],[w*.053,h*.064],[w*.197,Y-7],[w*.169,Y-3]],'rgba(207,231,236,.055)');
 if(!wide)path([[w*.963,h*.061],[w*.949,h*.064],[w*.798,Y-7],[w*.831,Y-3]],'rgba(207,231,236,.05)');
 // Parked wiper blades sit low outside the pilot's central line of sight.
 for(const side of [-1,1]){
  g.save();if(side===1){g.translate(w,0);g.scale(-1,1)}
  const base=w*.136,tip=w*.305;
  line(base,Y,tip,Y-11,'#172630',3);line(base,Y-1,tip,Y-12,'#637982',.85);
  line(w*.212,Y-8,w*.401,Y-16,'#111f28',2.4);screw(tip,Y-11,1.55);
  g.restore();
 }
 // Broad rounded anti-glare hood; multiple depth planes and highlight edging.
 g.beginPath();g.moveTo(0,Y+3);g.bezierCurveTo(w*.13,Y-19*hood,w*.30,Y-25*hood,w*.50,Y-24*hood);g.bezierCurveTo(w*.74,Y-25*hood,w*.88,Y-18*hood,w,Y+3);g.lineTo(w,Y+33);g.lineTo(0,Y+33);g.closePath();g.fillStyle=shade(0,Y-24*hood,0,Y+33,[[0,'#71808a'],[.12,'#516570'],[.38,'#273944'],[.57,'#101d25'],[.69,'#172832'],[1,'#51636c']]);g.fill();g.strokeStyle='#14232c';g.lineWidth=1.5;g.stroke();
 // Leather-like stipple follows the glareshield surface. Cached, no frame RNG or cost.
 g.save();g.beginPath();g.rect(0,Y-4,w,25);g.clip();for(let i=0;i<1100;i++){const x=((i*193.73)%w),y=Y-3+(i*11.347)%25;g.fillStyle=i%2?'#94aca616':'#09141a23';g.fillRect(x,y,1.2,.6)}g.restore();
 // Front panel casing and seams.
 rect(0,Y+29,w,h-Y-29,shade(0,Y+29,0,h,[[0,p.color[0]],[.13,p.color[1]],[.44,p.color[2]],[.75,p.color[1]],[1,p.color[3]]]),p.color[3],0);
 for(let i=0;i<3;i++){const x=w*(i+1)/4;line(x,Y+36,x,h,'#1c2d36',.9);line(x+1,Y+36,x+1,h,'#71838b3f',.8)}
 line(0,Y+30,w,Y+30,'#91a4ad80',1.7);line(0,Y+34,w,Y+34,'#17262d',2);
 for(let x=9;x<w-8;x+=Math.max(26,w/15)){screw(x,Y+32,1.7);if(py<h-4)screw(x,Math.min(py+3,h-4),1.5)}
 // Lower pilot side consoles and pedestal with raised perimeter flanges.
 const p0=py-2;path([[w*.32,p0],[w*.68,p0],[w*.79,h],[w*.21,h]],shade(w*.21,p0,w*.79,h,[[0,'#6b7c84'],[.15,'#3e545f'],[.42,'#29414c'],[.75,'#405965'],[1,'#283c46']]),'#15262e',1.6);
 line(w*.323,p0,w*.217,h,'#93a3a780',1.2);line(w*.678,p0,w*.783,h,'#93a3a780',1.2);
 for(const sd of [-1,1]){const cx=w*(.5+sd*.37),rw=w*.18,ry=p0+7;rect(cx-rw/2,ry,rw,Math.max(8,h-ry),shade(cx,ry,cx,h,[[0,'#2d414b'],[1,'#182a32']]),'#0b202a',4);line(cx-rw*.5,ry+3,cx+rw*.5,ry+3,'#879b9d55',1)}
 // Panel‑mounted speaker grilles and data plate.
 for(const sd of [-1,1]){const x=w*(.5+sd*.39),y=Y+15;for(let i=0;i<5;i++)line(x-w*.043,y-4+i*2.3,x+w*.043,y-4+i*2.3,'#101e27',.9);txt(sd<0?'CAPT':'F/O',x,y+11,6,'#c3d3d4','center')}
 // Overhead panel visible above windshield, with no fictitious functioning switches.
 const ow=w*(p.engines===4?.36:p.pattern==='787'||p.pattern==='modern6'?.32:.25),ox=(w-ow)/2,oh=Math.max(12,topH*.78);
 rect(ox,1,ow,oh,shade(ox,0,ox,oh,[[0,p.color[1]],[1,p.color[3]]]),p.color[3],4);
 for(let i=0;i<9;i++){const xx=ox+5+(ow-10)*(i+.5)/9;rect(xx-3,oh*.30,6,oh*.30,'#111a20','#65737a',1);disk(xx,oh*.78,1.15,i===2||i===6?'#80dbad':'#657470')}
 if(p.hud&&!portrait){for(const side of (p.pattern==='787'?[.28,.78]:[.28])){const hx=w*side,hy=topH+4,hw=w*.18,hh=h*.24;path([[hx-hw/2,hy],[hx+hw/2,hy],[hx+hw*.45,hy+hh],[hx-hw*.45,hy+hh]],'rgba(107,202,166,.028)','#769d9270',1);rect(hx-hw*.18,hy-4,hw*.36,6,p.color[3],p.frame,2)}}
 if(brightness<.5){g.save();g.globalCompositeOperation='source-atop';g.fillStyle='rgba(12,23,40,.34)';g.fillRect(0,0,w,h);g.restore()}
}
function auxiliaryDisplay(x,y,w,h,role,s){
 bezel(x,y,w,h,role);const fs=Math.max(6,Math.min(11,h*.16,w*.075)),dy=Math.max(8,h*.20);
 if(h<33){txt('GEAR '+(s.gear?'DOWN':'UP'),x+4,y+h*.30,fs,'#a0f6bc');txt('FLAP '+s.flaps,x+w-4,y+h*.70,fs,'#addfe0','right');return}
 if(role==='OIS'||role==='FMS'||role==='MFD'){txt(role==='OIS'?'FLIGHT INFO':role==='FMS'?'ROUTE • SIM':'SYSTEMS • SIM',x+w*.5,y+dy*.7,fs,'#9dc9d6','center',true);line(x+5,y+dy*1.3,x+w-5,y+dy*1.3,'#56747d');txt(airport?.[0]||'—',x+5,y+dy*1.85,fs*1.1,'#d6f6ed');txt(Math.round(speedGS(s)*1.94384)+' GS',x+w-5,y+dy*1.85,fs,'#96f8b1','right');txt('HDG '+String(Math.round(deg(trueH(s.h)))%360).padStart(3,'0'),x+5,y+dy*3,fs,'#a8d9dd');txt('SKYWAYS SIM',x+w*.5,y+h-6,fs*.85,'#9facac','center');}
 else {const flags=[['GEAR',s.gear?'DOWN':'UP'],['FLAP',s.flaps],['SPD BRK',['RET','HALF','FULL'][s.spoiler]],['PANEL',SkySystems.lights.panel?'ON':'OFF']];for(let i=0;i<flags.length;i++){const yy=y+Math.max(7,(i+.5)*h/4);txt(flags[i][0],x+4,yy,fs,'#a5b7bd');txt(flags[i][1],x+w-4,yy,fs,'#8ff6b5','right')}}
 glass(x,y,w,h)
}
function displayRole(q,s){const {x,y,w,h,role}=q;const d=SkyPanels.derived(panelState,s),f=panelState.flags;const on=d.elec&&(role==='PFD'?f.pfd:role==='ND'||role==='NAV/CAS'||role==='ENG/NAV'?f.nd:f.sys);if(!on){bezel(x,y,w,h,role);txt(d.elec?'DISPLAY OFF':'ELEC OFF',x+w/2,y+h/2,Math.max(7,Math.min(10,w*.10)),'#9c9d97','center');return}
 if(role==='PFD'){if(cockpitWide&&h<62)compactPfd(x,y,w,h,s);else pfd(x,y,w,h,s);}
 else if(role==='ND')nd(x,y,w,h,s);
 else if(role==='ECAM'||role==='EICAS')engineDisplay(x,y,w,h,s,role);
 else if(role==='NAV/CAS'||role==='ENG/NAV'){const cut=w*.51;nd(x,y,cut-3,h,s);engineDisplay(x+cut+3,y,w-cut-3,h,s,role==='NAV/CAS'?'CAS / ENG':'ENG / NAV')}
 else auxiliaryDisplay(x,y,w,h,role,s);if(panelState.brightness<85){rect(x,y,w,h,'rgba(0,0,0,'+((85-panelState.brightness)/100)+')',null,1)}
}
function paintCockpit(){
 if(view!==0)reserveNoticeRail();const panel=$('deck-mcp');panel.hidden=view!==0||!started;
 if(view!==0)return;
 const w=innerWidth,h=innerHeight,L=phoneFrames?phoneFrames.deck(w,h,variant,cockpitWide,$('nav-panel').classList.contains('expanded'),$('camera-tools').hidden,cockpitLayout):cockpitLayout(w,h),p=L.p,day=Math.round(clamp(Math.max(weatherSun,SkySystems.lights.panel?.62:0,panelState.flags.dome?.78:0),0,1)*5)/5,key=[c.width,c.height,day,variant,L.wide,L.panelY,L.py].join('/'),live=c.getContext('2d');
 if(!cockpitCache||cockpitCache.key!==key){const shell=document.createElement('canvas');shell.width=c.width;shell.height=c.height;g=shell.getContext('2d');g.setTransform(shell.width/w,0,0,shell.height/h,0,0);cockpitShell(L,day);cockpitCache={key,shell}}
 const a=L.mcp,style=panel.style;style.left=a.x+'px';style.top=a.y+'px';style.width=a.w+'px';style.height=a.h+'px';
 g=live;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,c.width,c.height);g.drawImage(cockpitCache.shell,0,0);g.setTransform(c.width/w,0,0,c.height/h,0,0);
 // Decorative outer glareshield blocks; centre is an actual operable DOM panel.
 const y=L.panelY+3,bw=Math.min(w*.16,100);if(!L.portrait&&!L.wide){for(const sd of [-1,1]){const xx=sd<0?12:w-bw-12;rect(xx,y,bw,25,p.color[2],p.frame,3);for(let i=0;i<3;i++)knob(xx+(i+.5)*bw/3,y+11,4.5,0,['EFIS','RANGE','BARO'][i])}}
 L.screens.forEach(q=>displayRole(q,state));if(panelState.flags.clock){const tm=Math.floor(panelState.elapsed);txt('SIM '+String(Math.floor(tm/60)).padStart(2,'0')+':'+String(tm%60).padStart(2,'0'),w*.5,L.panelY-15,8,'#d4dedb','center',true)}if(!L.portrait)txt('BARO '+panelState.baro,w*.15,L.panelY-6,8,'#c5dfdd','center');
 if(p.hud&&panelState.flags.hud&&!L.portrait){for(const side of (p.pattern==='787'?[.28,.78]:[.28])){const hx=w*side,hy=h*.13,hh=h*.23,hw=w*.17,cy=hy+hh*.50;g.save();g.strokeStyle='#86ffb8b5';g.fillStyle='#91ffc6';line(hx-hw*.34,cy,hx-hw*.10,cy,'#86ffb8aa',1);line(hx+hw*.1,cy,hx+hw*.34,cy,'#86ffb8aa',1);disk(hx,cy,2,'#a2ffc7');txt(Math.round(speedIAS(state)*1.94384),hx-hw*.39,hy+9,8,'#9bf8bc','center',true);txt(Math.round((state.y-3.31)*3.28),hx+hw*.39,hy+9,8,'#9bf8bc','center',true);g.restore()}}
 const py=L.py;if(!L.wide&&L.q.center&&!L.portrait&&L.controlsTop-py>42){const ww=Math.min(w*.135,120),xx=w*.67-ww/2;auxiliaryDisplay(xx,py,ww,Math.min(52,L.controlsTop-py-5),L.q.center,state)}
 if(!L.wide&&py+32<L.controlsTop){const cx=w*.5,ww=Math.min(w*.25,180),height=Math.max(16,Math.min(57,L.controlsTop-py-6));
  rect(cx-ww/2,py,ww,height,p.color[3],p.frame,4);if(L.q.center)txt(L.q.center+' • SIM',cx,py+8,8,'#a8f5bf','center');else txt('PEDESTAL • '+p.engines+' ENG',cx,py+8,8,'#c1d5d4','center');
  for(let i=0;i<5;i++){const xx=cx-ww/2+8+(ww-16)*(i+.5)/5;keycap(xx-6,py+15,12,Math.min(9,height-16),'',false)}
 }
}
let fcuAt=0;
let lightPools=null;
function makeLightPools(){
 const map=tex(128,128,(c,w,h)=>{const gr=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);gr.addColorStop(0,'rgba(255,246,205,.88)');gr.addColorStop(.26,'rgba(255,244,202,.55)');gr.addColorStop(.65,'rgba(248,231,183,.13)');gr.addColorStop(1,'rgba(248,231,183,0)');c.fillStyle=gr;c.fillRect(0,0,w,h)});
 return [['landing',21,94],['taxi',11,41]].map(([kind,w,d])=>{const m=new T.MeshBasicMaterial({map,color:0xffe3af,transparent:true,opacity:0,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,blending:T.AdditiveBlending,toneMapped:false});const node=plane(scene,0,0,0,w,d,m);node.visible=false;node.renderOrder=3;return {kind,node,w,d}})
}
function updateForwardLampEffects(nodes,flags,weather){
 const dark=clamp(1-weather.sun,0,1),mist=clamp(weather.mist||0,0,1),night=.45+.55*dark;
 for(const lamp of nodes.forward||[]){
  const on=!!flags[lamp.kind];
  lamp.emit.visible=on;lamp.glare.material.opacity=clamp((.57+.39*dark)*(1-.32*mist),0,1);
  const size=lamp.glow*(.70+.30*night);lamp.glare.scale.set(size,size,1);
  // Beams are visible only in fog/rain/cloud, not painted opaque triangles in clear air.
  lamp.cone.visible=on&&mist>.075;
  lamp.cone.material.opacity=mist*(.025+.033*dark);
 }
}
function updateAircraftLights(t,s,front){
 const f=SkySystems.flags(t,s),n=jet.userData.lightNodes;
 for(const k of ['nav','strobe','landing','taxi'])for(const l of n?.[k]||[])l.visible=f[k];
 const vis=Number(wxData?.vis),fog=Number.isFinite(vis)&&vis>0?clamp(1-vis/6500,0,1):0;
 updateForwardLampEffects(n,f,{sun:weatherSun,mist:Math.max(skyArt.airInside||0,skyArt.rainFactor*.6||0,fog*.75)});
 jet.userData.beaconTop.visible=jet.userData.beaconBottom.visible=f.beacon;
 if(!lightPools)lightPools=makeLightPools();
 const altitude=Math.max(0,s.y-terrainY(s.x,s.z)-3.31),dark=clamp(.90-weatherSun,.035,.79),near=!freeSector&&routeSession?.phase!=='cruise'&&!photoMode();
 for(const p of lightPools){const limit=p.kind==='landing'?105:12,reach=p.kind==='landing'?48+altitude*.61:22+altitude*.4;
  p.node.visible=!!(f[p.kind]&&near&&altitude<=limit&&dark>.04);if(!p.node.visible)continue;
  const x=s.x+front.x*reach,z=s.z+front.z*reach;p.node.position.set(x,terrainY(x,z)+.18,z);p.node.rotation.z=s.h;p.node.scale.setScalar(1+altitude/95);p.node.material.opacity=dark*(1-altitude/(limit+15))*(p.kind==='landing'?.78:.48);
 }
}
function refreshAlerts(t){const s=state,ended=!!incident.result&&incident.result.kind!=='recovered',active=started&&!paused&&(!s.done||ended&&t-incidentAt<1200),automatic=!!s.ap||routeSession?.phase==='cruise';lastAlert=SkyAlerts.tick(alertMemory,{active,automatic,ground:s.ground,altitude:Math.max(0,s.y-terrainY(s.x,s.z)-3.31),speed:speedIAS(s),lowSpeed:SkyPerformance.get(variant).lowIAS*(1-s.flaps*.055),gearSpeed:SkyPerformance.get(variant).gearIAS,flapSpeed:SkyPerformance.get(variant).flapIAS,vs:s.vs,gear:s.gear,flaps:s.flaps,nearRunway:!freeSector&&!!runwayAt(s.x,s.z,180),stage:s.stage,incidentEnd:ended,cb:incident.cb,fault:!!incident.fault,systemFaults:SkyPanels.derived(panelState,s).alerts,offRoute:!s.ground&&!!routeGuide()?.offRoute},t);const box=$('flight-alert');box.hidden=!lastAlert.event;if(lastAlert.event){box.textContent=lastAlert.event.text;box.dataset.level=lastAlert.event.level}return lastAlert}
let radioTrafficAt=-Infinity,radioTraffic=null;
function radioSnapshot(s){
 const actual=weatherLocation(),d=WX.current,loc=WX.sample,pos=navPosition(),mode=WX.mode;
 const t=performance.now();if(t-radioTrafficAt>=500){radioTrafficAt=t;radioTraffic=SkyRadar.report(pos)}
 const plan=routePlan||routeSession,guide=plan&&pos?R.guide(plan,pos):null;
 const remaining=plan&&pos?R.distance([0,0,0,0,pos.lat,pos.lon],plan.to):null;
 const route=plan?{from:plan.from[0],to:plan.to[0],fromCity:plan.from[1],toCity:plan.to[1],progress:routeSession?.phase==='cruise'?routeSession.progress:guide?.progress,remainingKm:remaining,offRoute:!!guide?.offRoute,manual:!routeSession}:null;
 const area=actual.icao?actual.label:pos?pos.lat.toFixed(2)+'°, '+pos.lon.toFixed(2)+'°':actual.label;
 return {active:started&&!paused&&(!s.done||s.ground),lat:pos?.lat,lon:pos?.lon,route,pilotName,airline:SkyAirlines.nameFor(operator,variant),airportCity:airport?.[1],mission,phase:routeSession?.phase,ground:s.ground,stage:s.stage,groundPhase:groundArrival?.phase,gate:gateScene?.label,airport:airport?.[0],location:area,runway:!freeSector&&routeSession?.phase!=='cruise'?W.le+'/'+W.he:'',speed:s.v*1.94384,speedKind:s.ground?'GS':'TAS',altitude:speedAltitude(s)*3.28084,heading:(deg(trueH(s.h))+360)%360,automatic:!!s.ap||routeSession?.phase==='cruise',inCloud:skyArt.airInside>.18,incident:incident.cb?'turbulensi CB':incident.fault?SkyIncidents.labels[incident.fault]||'SIM':null,weather:{mode,status:WX.status,data:d,distance:WX.distance(actual,loc),flightWind:skyArt.flightWind},traffic:radioTraffic};
}
// Consume the new frame's aircraft-specific intersection, never camera mist.
function updateFlightHaptics(s,t){
 const density=Math.max(skyArt.cbRaw||0,skyArt.profile?.cb&&wxData?.kind==='storm'?(skyArt.airRaw||0)*.82:0);
 cbHaptics?.update(incident,{active:started&&!paused,hidden:document.hidden,done:s.done,ground:s.ground,density},t);
}
function render(t){if(t-fcuAt>350){fcuAt=t;updateFCU();syncThrust();SkyPanelUI.update(t)}const s=state,h=s.h,front=new T.Vector3(Math.sin(h),0,-Math.cos(h)),right=new T.Vector3(Math.cos(h),0,Math.sin(h));jet.position.set(s.x,s.y,s.z);jet.rotation.order='YXZ';jet.rotation.set(s.p,-h,s.r,'YXZ');jet.userData.wheels.visible=s.gear;
 // Exterior animation is cosmetic and follows the current simulation state.
 for(let i=0;i<jet.userData.fans.length;i++){const e=panelState.engines[i%panelState.n],rotor=jet.userData.fans[i];if(jet.userData.turboprop){const dt=rotor.userData.last?clamp((t-rotor.userData.last)/1000,0,.08):0;rotor.userData.last=t;if(!paused&&e?.on)rotor.rotation.z=(rotor.rotation.z-dt*(9+e.power*110))%(Math.PI*2)}else rotor.rotation.z=-(t*.003+(e?.on?e.power:0)*t*.025)%(Math.PI*2)}
 for(const f of jet.userData.flaps)f.part.rotation.x=rad(s.flaps*12);
 for(const a of jet.userData.ailerons)a.part.rotation.x=clamp(s.r*a.side*.55,-.22,.22);
 updateAircraftLights(t,s,front);updateAirframeVisual(s,t);
 jet.visible=view!==0&&(!photoMode()||s.ground);if(jetShadow){const ground=terrainY(s.x,s.z),height=Math.max(0,s.y-ground-3.31);jetShadow.visible=view!==0&&!freeSector&&(!routeSession||routeSession.phase!=='cruise')&&height<190;const d=sky.material.uniforms.sunDir.value,e=Math.max(.25,d.y),shift=Math.min(130,height/e);jetShadow.position.set(s.x-d.x*shift,ground+.50,s.z-d.z*shift);jetShadow.rotation.z=-s.h;jetShadow.scale.set(1+height*.0015,1+height*.002,1);jetShadow.material.opacity=clamp((.66-height*.0031)*(.25+.75*weatherSun)*(1-skyArt.coverage*.47),0,.70)}
 positionCamera(s,front,right);renderIncident(t,front,right);
 sky.position.copy(camera.position);updateLocalWeather(t);updateSky(t);updateFlightHaptics(s,t);updateRunwayGuidance();water.material.uniforms.time.value=t*.001;if(airportRoot?.userData.natural){const u=airportRoot.userData.natural.uniforms;u.uTerrainTime.value=t*.001;u.uWorldReady.value=cruiseTex?.image?1:0;u.uIndoReady.value=indoTex?.image?1:0;}updateAirportLife(t);updateMappedEnvironment(t);
 localDownImage();updateCruiseMap();updateCityMaps(t);refreshAlerts(t);
 if(phoneFrames&&weatherFX(t))phoneFrames.covered();
 else{
  SkyRealism.updateShadows(sun,jet,sky.material.uniforms.sunDir.value,weatherSun,graphicsMode==='pro'||(!freeSector&&routeSession?.phase!=='cruise'&&s.y-terrainY(s.x,s.z)<190));renderer.render(scene,camera);
  if(!phoneFrames)weatherFX(t);
 }
 paintCockpit();routeHud(t);updateTrail(t);N.tick(t);SkyRadar.tick(t,navState(false));const speed=Math.round(s.v*1.94384),alt=Math.max(0,Math.round((s.y-3.31)*3.28)),hdg=String(Math.round(deg(trueH(h)))%360).padStart(3,'0');
 SkyAudio.update({alertPlay:lastAlert?.play,active:started&&!paused&&(!s.done||s.ground&&s.stage===2||!!incidentAt&&t-incidentAt<1200),thr:SkyPanels.effective(panelState),v:speedIAS(s),ground:s.ground,gear:s.gear,flaps:s.flaps,brake:s.brake,landing:s.lastLanding,done:s.done,automatic:!!s.ap||routeSession?.phase==='cruise',view,engines:jet.userData.engineCount,turboprop:jet.userData.turboprop,wind:skyArt.flightWind?.speed||0,cloud:skyArt.airInside||0,precip:(wxData?.precip||0)*skyArt.rainFactor,rain:skyArt.rainFactor>.01&&(wxData?.kind==='rain'||wxData?.kind==='storm'),storm:skyArt.rainFactor>.01&&wxData?.kind==='storm'});
 SkySystems.update(radioSnapshot(s));
 $('metric-speed').textContent=speed;$('metric-alt').textContent=alt.toLocaleString('id-ID');$('metric-hdg').textContent=hdg+'°';$('metric-vs').textContent=Math.round(s.vs*197).toLocaleString('id-ID');
 const inCloud=skyArt.airInside>.18;const status=$('flight-status');status.textContent=groundArrival?({ready:'LANDING ✓ · TAXI SIAP',taxi:'TAXI '+(gateScene?.label||'G6'),docking:gateScene?.remote?'PARKIR APRON':'GARBARATA MERAPAT',parked:(gateScene?.label||'G6')+(gateScene?.remote?' · PARKIR':' · TERHUBUNG'),retract:'GARBARATA MUNDUR','tug-approach':'TRAKTOR MENDEKAT',couple:'TOWBAR TERHUBUNG',pushback:'PUSHBACK','tug-away':'TRAKTOR MENYINGKIR',released:'GATE CLEAR'}[groundArrival.phase]):incident.result&&incident.result.kind!=='recovered'?'INSIDEN SIM':incident.cb?'TURBULENSI CB · SIM':incident.fault?'GANGGUAN '+SkyIncidents.labels[incident.fault].split(' ').slice(1).join(' ').toUpperCase()+' · SIM':inCloud?'DALAM AWAN · SIM':s.ground?'DI DARAT':s.y>SIM_CEILING-125?'JELAJAH TINGGI · SIM':'MENGUDARA';status.classList.toggle('cloud',inCloud);
 $('reset').textContent=groundArrival?({ready:'TAXI KE GATE',parked:'LEPAS GARBARATA',released:'LANJUT BEBAS'}[groundArrival.phase]||(paused?'LANJUT TAXI':'JEDA TAXI')):s.done&&s.stage===2?'LANJUT BEBAS':'ULANG';
 $('message').dataset.passive=String(started&&!paused&&showMsg<=0);$('message').textContent=paused&&started?'Penerbangan dijeda.':showMsg>0?msg:(routeSession?(routeSession.phase==='cruise'?'Jelajah bumi • citra satelit / DEM':((routeSession.phase==='departure'?routeSession.from:routeSession.to)[0]+' • '+(routeSession.phase==='departure'?routeSession.from:routeSession.to)[1])):(groundArrival?(gateScene?.label||'G6')+' • '+(groundArrival.phase==='taxi'?'sisa '+(Math.max(0,groundArrival.path.length-groundArrival.distance)/1000).toFixed(2)+' km':'operasi terminal SIM'):(s.ground?('RWY '+W.le+'/'+W.he+' • '+airport[0]+(W.actual?'':' (latihan)')):('Terbang bebas • '+airport[0]))));$('power').textContent=Math.round(s.thr*100)+'%';$('throttle').value=Math.round(s.thr*100);syncThrust();
 if(phoneFrames&&$('flight-detail').hidden)return;
 const reliefSource=(freeSector||routeSession?.phase==='cruise')?(geoRelief?.source||E?.scenerySource?.(navPosition()?.lat,navPosition()?.lon)||'DEM offline kasar'):(terrainField?.source||'DEM tidak ada');
 const data=[SkyAirlines.nameFor(operator,variant)+' • '+SkyAirlines.names[variant]+' (SIM)', 'IAS EST '+Math.round(speedIAS(s)*1.94384)+' kt • TAS '+Math.round(s.v*1.94384)+' kt • GS '+Math.round(speedGS(s)*1.94384)+' kt • M '+SkyPerformance.mach(s.v,speedAltitude(s)).toFixed(2),profileSpeedText(variant)];if((airportLife||airportRoot?.userData.mappedLife)&&!freeSector&&(!routeSession||routeSession.phase!=='cruise'))data.push('TRAFIK SIM');
 if(wxData)data.push((WX.mode==='live'?(WX.status==='offline'?'SIMULASI':WX.status==='loading'||WX.status==='cached'?'TERAKHIR':wxData.source==='METAR'?'METAR':'MODEL'):'MANUAL')+' · '+Math.round(skyArt.flightWind?.speed||0)+' kt dari '+Math.round(skyArt.flightWind?.from||0)+'° · VIS '+(wxData.vis/1000).toFixed(1)+' km');
 if(inCloud)data.push('VIS SIM '+(1.35/mix(skyArt.baseFog,Math.max(skyArt.baseFog,.0024),skyArt.airInside)/1000).toFixed(1)+' km');data.push(reliefSource);if(wxData&&skyArt.profile){const p=skyArt.profile;const ft=m=>Math.round(m*3.28084/100)*100+' ft';if(p.cb)data.push('CB SIM '+ft(p.cb.base)+'–'+ft(p.cb.top)+' • Ø ~'+(p.cb.diameter/1000).toFixed(1)+' km (EST)');if(p.rainTop!==null)data.push('BATAS HUJAN/SALJU SIM '+ft(p.rainTop)+' MSL (EST)')}
 const art=airportRoot?.userData.natural;if(!freeSector&&routeSession?.phase!=='cruise'&&art)data.push(art.detail||art.near||art.wide?'CITRA EOX 2024':'CITRA NASA / SIM');else{const p=navPosition();data.push(p&&(N.covers(cruiseAerial?.near,p.lat,p.lon,0)||N.covers(cruiseAerial?.wide,p.lat,p.lon,0))?'CITRA EOX 2024':'CITRA NASA / SIM')}
 if(!freeSector&&routeSession?.phase!=='cruise'&&airportRoot?.userData.landscape)data.push(airportRoot.userData.landscape.source);if(!freeSector&&airportRoot?.userData.airportDetail){const m=airportRoot.userData.airportDetail;data.push('© OpenStreetMap contributors • '+(m.generic?(m.stands.length+' stand terpetakan · '+m.gates.length+' gate terpetakan'):(m.stands.length+' stand terpetakan · terminal CGK SIM')))}else if(!freeSector)data.push('Terminal/apron ilustrasi SIM');if(!freeSector&&routeSession?.phase!=='cruise'&&airportRoot?.userData.runwayLights)data.push('LAMPU RUNWAY SIM • '+airportRoot.userData.runwayLights.summary.length+' landasan • panduan visual, bukan status lampu aktual');
 if(cityNight(weatherSun)>.05){const p=navPosition(),j=selectNightRegion(p);data.push('LAMPU MALAM • NASA Black Marble 2016 '+(cityDetail&&nightContains(cityDetail,p)?'DETAIL GIBS':j>=0?'OFFLINE '+nightRegions[j][4]:'PETA GLOBAL')+' • visual SIM');if(j>=0&&nightRegions[j][5])data.push('JALAN UTAMA © OpenStreetMap contributors • lampu EST');}
 if(cbHaptics?.event){const k=cbHaptics.event.kind;data.push('GETAR '+(k==='test'?'TES':k.startsWith('touch-')?'LANDING':'AWAN BADAI')+' • '+($('cb-haptic-status')?.textContent||'permintaan')+' • SIM')}if(incident.log.length)data.push('INSIDEN SIM: '+incident.log.slice(-3).map(e=>e.text).join(' · '));
 const fps=phoneFrames?.stats().fps;if(fps!=null)data.unshift('HP LOKAL • '+fps+' FPS');
 $('flight-detail').textContent=data.join('\n');
}
$('focus-toggle').addEventListener('click',()=>{const active=document.body.classList.toggle('focus-ui');$('focus-toggle').setAttribute('aria-pressed',String(active));$('focus-toggle').textContent=active?'HUD lengkap':'Fokus'});
$('info-toggle').addEventListener('click',()=>{const d=$('flight-detail');d.hidden=!d.hidden;$('info-toggle').setAttribute('aria-expanded',String(!d.hidden))});
// Leave the DOM/HUD at native resolution. Adjust only after sustained GPU load.
let frameCost=0,frameCount=0;
function tuneResolution(ms){
 if(!started||paused||document.hidden||ms>350){frameCount=frameCost=0;return}
 frameCost+=ms;if(++frameCount<72)return;
 const cap=SkyProUltra.pixelRatio(graphicsMode,devicePixelRatio||1,innerWidth,innerHeight,renderer.capabilities.maxTextureSize);
 const current=renderer.getPixelRatio(),next=SkyProUltra.adjustRatio(current,cap,frameCost/frameCount);
 frameCost=frameCount=0;
 if(Math.abs(next-current)>.01)renderer.setPixelRatio(next);
}
function loop(t){requestAnimationFrame(loop);const dt=clamp((t-last)/1000,0,.12);last=t;acc+=dt;while(acc>=1/60){sim(1/60);acc-=1/60}if(phoneFrames ? !phoneFrames.due(t,document.hidden?'hidden':!started?'menu':paused?'paused':'flight') : t-lastFrame<28)return;tuneResolution(t-lastFrame);lastFrame=t;render(t)}
for(const id of ['pilot-name','route-pilot-name'])$(id).addEventListener('input',e=>{
 e.target.setCustomValidity('');e.target.style.outline='';$(id==='pilot-name'?'route-pilot-name':'pilot-name').value=e.target.value;
});
document.querySelectorAll('[data-mission]').forEach(b=>b.addEventListener('click',()=>{if(capturePilot('pilot-name'))start(b.dataset.mission)}));
document.querySelectorAll('[data-hold]').forEach(b=>{const k=b.dataset.hold;b.addEventListener('pointerdown',e=>{e.preventDefault();held.add(k);b.setPointerCapture(e.pointerId);b.classList.add('on')});for(const type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,()=>{held.delete(k);b.classList.remove('on')})});
for(const id of ['gear','flaps','assist','brake','spoiler','view'])$(id).addEventListener('click',()=>action(id));
$('throttle').addEventListener('input',e=>{if(groundArrival){e.target.value=0;return}state.apSpeedHold=false;state.thr=SkyPanels.setCommon(panelState,Number(e.target.value)/100);$('power').textContent=e.target.value+'%';syncThrust()});
$('incident-retry').addEventListener('click',()=>{$('incident-result').hidden=true;$('reset').click()});$('incident-home').addEventListener('click',()=>{$('incident-result').hidden=true;$('home').click()});$('incident-inspect').addEventListener('click',()=>{$('incident-result').hidden=true;if(incident.result&&incident.result.kind!=='recovered'){incidentEffectAt=performance.now();clearIncidentDust()}});
 $('pause').addEventListener('click',togglePause);$('reset').addEventListener('click',()=>{if(startGroundArrival()||continueSuccessfulLanding())return;if(routeSession){const r=R.route(routeSession.from,routeSession.to);beginRoute(r)}else start(mission,airport)});
$('home').addEventListener('click',()=>{incidentRevealAt=0;setCameraDrawer(false);SkyPanelUI.close();SkyRadar.toggle(false);paused=true;SkyAudio.silence();cbHaptics?.stop();releasePilot();$('overlay').hidden=false;$('flight-extra').hidden=true;$('flight-panel-toggle').setAttribute('aria-expanded','false');$('resume').hidden=!started});$('resume').addEventListener('click',()=>{$('overlay').hidden=true;paused=false;$('pause').textContent='Jeda'});
const km={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',a:'yawL',d:'yawR',w:'more',s:'less'};
window.addEventListener('keydown',e=>{if(SkyPanelUI.isOpen()||e.target?.matches?.('input,select,textarea,[contenteditable]'))return;let k=e.key.length===1?e.key.toLowerCase():e.key;if(km[k]){e.preventDefault();keys.add(km[k])}else if(!e.repeat){const a={g:'gear',f:'flaps',b:'brake',c:'view'}[k];if(a)action(a);else if(k==='Escape'){if(cameraDrawerOpen)setCameraDrawer(false);else if(!$('weather-panel').hidden)$('weather-close').click();else togglePause()}}});
window.addEventListener('keyup',e=>{let k=e.key.length===1?e.key.toLowerCase():e.key;keys.delete(km[k])});window.addEventListener('blur',()=>{releasePilot()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&started){paused=true;releasePilot();$('pause').textContent='Lanjut'}});
const gameTextEditable=e=>!!e.target?.closest?.('input,textarea,select,[contenteditable="true"]');
document.addEventListener('contextmenu',e=>{if(!gameTextEditable(e))e.preventDefault()},true);
document.addEventListener('selectstart',e=>{if(!gameTextEditable(e))e.preventDefault()},true);
document.addEventListener('pointerdown',e=>{if(!gameTextEditable(e)&&window.getSelection()?.rangeCount)window.getSelection().removeAllRanges()},true);
window.addEventListener('resize',()=>{if(renderer)resize()});$('scene').addEventListener('webglcontextlost',e=>{e.preventDefault();paused=true;SkyAudio.silence();cbHaptics?.stop();$('err').textContent='Grafis 3D dihentikan perangkat. Muat ulang simulator untuk melanjutkan.';$('err').hidden=false});
function startEngine(){loadBrandImages().then(()=>{cbHaptics=SkyIncidents.deviceHaptics();SkyAudio.init();SkySystems.init();SkySystems.configure({refreshWeather:()=>WX.request(weatherLocation(),true)});SkyRadar.init();cameraInput();pilotInput();init()}).catch(e=>{
 console.error(e);const err=$('err');err.hidden=false;
 const detail=String(e?.message||e||'');err.textContent=/WebGL|context creation/i.test(detail)?'Grafis 3D gagal diinisialisasi. Tutup dan buka kembali Skyways.':'Skyways gagal memuat sistem permainan. Muat ulang atau gunakan pembaruan APK terbaru. ('+detail.slice(0,100)+')';
});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',startEngine,{once:true});else startEngine();
})();
