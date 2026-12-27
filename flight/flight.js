/* Skyways: civil flight game, real-world route coordinates and historic NASA mosaic. */
'use strict';
(() => {
const $=id=>document.getElementById(id), clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), rad=n=>n*Math.PI/180, deg=n=>n*180/Math.PI;
const mix=(a,b,t)=>a+(b-a)*t, wrap=n=>(n+Math.PI*2)%(Math.PI*2);
let scene,camera,renderer,jet,sun,sky,water,clouds=[],vehicles=[],quality=1,view=0,weather=0,paused=true,started=false,last=0,acc=0;
const R=window.SkyRoutes;let routeSession=null,cruisePlane=null,cruiseTex=null,indoTex=null,airportObjects=[],mapPaused=true,routeHudAt=0;
let mission='takeoff', held=new Set(), keys=new Set(), msg='Pilih misi penerbangan.', showMsg=0, state, lastFrame=0;
const W={runwayZ:0,length:3400,width:52}, T=window.THREE;
if(!T){$('err').hidden=false;return}
let seed=7261; const rnd=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};
const color=c=>new T.Color(c);
function material(c,roughness=.78,metalness=.02){return new T.MeshStandardMaterial({color:c,roughness,metalness})}
const palette={grass:0x667f43,asphalt:0x353b3c,concrete:0x9b9d96,white:0xdce3e5,glass:0x355465,roof:0x657b89,metal:0x838f94,yellow:0xd9b54c};
const aircraftMaterials=new Map();
const mats={}; Object.keys(palette).forEach(k=>mats[k]=material(palette[k]));
function mesh(parent,g,m,x=0,y=0,z=0){let o=new T.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o}
function box(parent,x,y,z,w,h,d,m){return mesh(parent,new T.BoxGeometry(w,h,d),m,x,y,z)}
function plane(parent,x,y,z,w,d,m){const a=mesh(parent,new T.PlaneGeometry(w,d),m,x,y,z);a.rotation.x=-Math.PI/2;return a}
function cyl(parent,x,y,z,r1,r2,l,m,segments=12){return mesh(parent,new T.CylinderGeometry(r1,r2,l,segments),m,x,y,z)}
function tex(w,h,paint){const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');paint(ctx,w,h);let t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.anisotropy=4;return t}
function asphaltTexture(){return tex(256,256,(c,w,h)=>{c.fillStyle='#42494a';c.fillRect(0,0,w,h);for(let i=0;i<8500;i++){let v=40+Math.floor(rnd()*55);c.fillStyle='rgba('+v+','+v+','+v+',.24)';c.fillRect(rnd()*w,rnd()*h,1+rnd()*2,1+rnd()*2)}for(let j=0;j<4;j++){c.strokeStyle='#30383a44';c.beginPath();c.moveTo(0,j*64);c.lineTo(w,j*64+2);c.stroke()}})}
function grassTexture(){return tex(256,256,(c,w,h)=>{c.fillStyle='#718654';c.fillRect(0,0,w,h);for(let i=0;i<3500;i++){c.fillStyle=['#899d683b','#445b3288','#a3a56a44','#354b3044'][i%4];c.fillRect(rnd()*w,rnd()*h,1+rnd()*5,1+rnd()*5)}})}
function terrainY(x,z){const d=Math.max(0,Math.hypot((x-0)*.8,z*.35)-1800);return clamp(d/3100,0,1)*(150+90*Math.sin(x*.00054)+70*Math.cos(z*.00073)+105*Math.sin((x+z)*.00031))+Math.max(0,Math.sin(x*.00056+z*.0007))*100*clamp(d/2300,0,1)}
function instanced(parent,geo,mat,items){if(!items.length)return;let m=new T.InstancedMesh(geo,mat,items.length), o=new T.Object3D();items.forEach((p,i)=>{o.position.set(p[0],p[1],p[2]);o.scale.set(p[3]||1,p[4]||1,p[5]||1);o.rotation.set(0,p[6]||0,0);o.updateMatrix();m.setMatrixAt(i,o.matrix)});m.instanceMatrix.needsUpdate=true;parent.add(m);return m}
function buildAircraft(parent,scale=1,paint=0xe8ecee){
 // Original, non-type-specific twin-engine passenger jet. All dimensions are game-space metres;
 // nose remains -Z, gear datum remains y=-3.30 and the group remains independently poseable.
 const g=new T.Group();g.scale.setScalar(scale);parent.add(g);
 const key=String(paint);
 if(!aircraftMaterials.has(key)){
  const shell=material(paint,.34,.12),trim=material(0x174e81,.39,.14),dark=material(0x17232c,.54,.18),rubber=material(0x222427,.94,.03),metal=material(0x89959d,.31,.65),wingPaint=material(0xbdcad2,.46,.25),panel=material(0x81949f,.47,.26);
  // Draw decals directly onto the curved barrel UVs (one texture instead of dozens of window meshes).
  const bw=1024,bh=2048;
  const livery=tex(bw,bh,(c,w,h)=>{
   const zY=z=>(19-z)*h/38, aX=a=>a*w/(Math.PI*2);
   const col='#'+new T.Color(paint).getHexString();
   c.fillStyle=col;c.fillRect(0,0,w,h);
   const belly=c.createLinearGradient(w*.28,0,w*.72,0);belly.addColorStop(0,'#bec9d0');belly.addColorStop(.5,'#e2e8eb');belly.addColorStop(1,'#bec9d0');
   c.fillStyle=belly;c.fillRect(w*.30,0,w*.40,h);
   for(const u of [.28,.72]){
    c.fillStyle='#174e81';c.fillRect(w*u-4,zY(15.3),8,zY(-16.6)-zY(15.3));
    c.fillStyle='#5aaec0';c.fillRect(w*u+(u<.5?5:-7),zY(14.5),2,zY(-16)-zY(14.5));
   }
   const rounded=(x,y,ww,hh,r)=>{
    c.beginPath();c.moveTo(x+r,y);c.arcTo(x+ww,y,x+ww,y+hh,r);c.arcTo(x+ww,y+hh,x,y+hh,r);c.arcTo(x,y+hh,x,y,r);c.arcTo(x,y,x+ww,y,r);c.closePath();
   };
   for(const side of [-1,1]){
    const u=side===1?.207:.793,wx=w*u;
    for(let j=0;j<26;j++){
     let z=-11.4+j*.91;
     if(Math.abs(z+11)<.5||Math.abs(z-1)<.59||Math.abs(z-10.8)<.6)continue;
     const y=zY(z)-13;rounded(wx-17,y,34,26,9);c.fillStyle='#a0aeba';c.fill();
     rounded(wx-13,y+3,26,20,7);const glass=c.createLinearGradient(wx-13,y,wx+13,y);glass.addColorStop(0,'#132937');glass.addColorStop(.45,'#35556b');glass.addColorStop(1,'#14283a');c.fillStyle=glass;c.fill();
     c.fillStyle='rgba(199,227,240,.31)';c.fillRect(wx-9,y+7,16,2);
    }
    for(const z of [-13.2,-.05,12.3]){
     let y=zY(z);rounded(wx-31,y-25,98,50,8);c.strokeStyle='#94a2ac';c.lineWidth=2;c.stroke();
     rounded(wx-15,y-11,26,22,6);c.fillStyle='#263d50';c.fill();c.fillStyle='#9bacb6';c.fillRect(wx+38,y-4,8,3);
    }
    // Cockpit glazing follows curved nose instead of protruding rectangular blocks.
    const poly=(pts,fill)=>{c.beginPath();pts.forEach(([u,z],i)=>{const x=w*(side>0?u:1-u),y=zY(z);if(!i)c.moveTo(x,y);else c.lineTo(x,y)});c.closePath();c.fillStyle=fill;c.fill();c.strokeStyle='#829ba7';c.lineWidth=3;c.stroke()};
    const cockpit=c.createLinearGradient(0,zY(-16.6),0,zY(-13.9));cockpit.addColorStop(0,'#456c83');cockpit.addColorStop(.35,'#112c40');cockpit.addColorStop(1,'#172b37');
    poly([[.035,-16.55],[.104,-16.05],[.14,-14.85],[.063,-15.0]],cockpit);
    poly([[.112,-16.02],[.183,-15.24],[.19,-13.9],[.147,-14.81]],cockpit);
    poly([[.19,-15.18],[.223,-14.59],[.22,-13.68],[.199,-13.88]],cockpit);
    c.save();c.translate(w*(side>0?.116:.884),zY(-8.6));c.rotate(side>0?Math.PI/2:-Math.PI/2);c.scale(1,-1);c.textAlign='center';c.textBaseline='middle';c.fillStyle='#174e81';c.font='bold 43px Arial';c.fillText('SKYWAYS',0,0);c.fillStyle='#4c849b';c.font='18px Arial';c.fillText('I N D O N E S I A',0,43*side);c.restore();
    c.save();c.translate(w*(side>0?.34:.66),zY(12));c.rotate(side>0?Math.PI/2:-Math.PI/2);c.scale(1,-1);c.font='bold 25px Arial';c.fillStyle='#2e4f63';c.textAlign='center';c.fillText('PK-SKY',0,0);c.restore();
   }
   // Subtle radome seam, tailcone seam, cargo panels; no invented external image.
   c.strokeStyle='rgba(89,111,125,.26)';c.lineWidth=2;for(const z of [-16.8,16.4]){c.beginPath();c.moveTo(0,zY(z));c.lineTo(w,zY(z));c.stroke()}
   for(const z of [-8,9.6]){rounded(w*.295,zY(z)-29,94,58,6);c.stroke()}
  });
  livery.anisotropy=4;const skin=new T.MeshStandardMaterial({map:livery,roughness:.36,metalness:.12});
  const navL=new T.MeshBasicMaterial({color:0xff273e}),navR=new T.MeshBasicMaterial({color:0x31ec91}),beacon=new T.MeshBasicMaterial({color:0xff5c49}),whiteLight=new T.MeshBasicMaterial({color:0xf5f4dc});
  aircraftMaterials.set(key,[shell,trim,dark,rubber,metal,wingPaint,panel,skin,navL,navR,beacon,whiteLight]);
 }
 const [body,trim,dark,rubber,metal,wingPaint,panel,skin,navL,navR,beacon,whiteLight]=aircraftMaterials.get(key);
 // Indexed, smoothly shaded cross-sections. Cockpit, constant-diameter cabin and upswept tail.
 function barrel(sections,n=40){
  const pos=[],uv=[],idx=[];for(let j=0;j<sections.length;j++){
   const [z,rx,ry,cy=0]=sections[j];for(let i=0;i<=n;i++){const a=i/n*Math.PI*2;pos.push(Math.sin(a)*rx,cy+Math.cos(a)*ry,z);uv.push(i/n,(z+19)/38)}
   if(j){for(let i=0;i<n;i++){const a=(j-1)*(n+1)+i,b=j*(n+1)+i;idx.push(a,b,a+1,a+1,b,b+1)}}
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();
  // Match coincident normals at the longitudinal texture seam.
  const normals=geo.attributes.normal;for(let j=0;j<sections.length;j++){const i=j*(n+1),k=i+n,v=new T.Vector3(normals.getX(i)+normals.getX(k),normals.getY(i)+normals.getY(k),normals.getZ(i)+normals.getZ(k)).normalize();normals.setXYZ(i,v.x,v.y,v.z);normals.setXYZ(k,v.x,v.y,v.z)}
  return geo;
 }
 const profile=[[-19,.015,.015,-.22],[-18.85,.48,.48,-.16],[-18.45,.9,.84,-.07],[-17.9,1.25,1.16,.03],[-17.2,1.58,1.48,.08],[-16.4,1.78,1.74,.05],[-15.4,1.96,1.96,.02],[-13.8,2.05,2.09,0],[-10,2.05,2.09,0],[0,2.05,2.09,0],[9.6,2.05,2.09,0],[11.7,1.98,2.0,.07],[13.3,1.74,1.78,.23],[15.2,1.33,1.44,.48],[16.6,.9,1.02,.72],[17.8,.48,.55,.85],[18.6,.23,.28,.85],[19,.02,.02,.80]];
 mesh(g,barrel(profile,48),skin);
 // Loft a rounded leading edge and tapered trailing edge; all sections share the same winding.
 function foil(sections,side,vertical=false,mat=wingPaint){
  const pts=[],uv=[],idx=[],n=18;
  for(let i=0;i<sections.length;i++){
   const [span,y,lead,chord,th]=sections[i];
   for(let j=0;j<=n;j++){
    const theta=j/n*Math.PI*2,q=(1-Math.cos(theta))/2,shape=Math.sin(theta)*(.62+.38*(1-q));
    const h=th*shape*.5,zz=lead+chord*q,xx=vertical?h:span*side,yy=vertical?span:y+h;
    pts.push(xx,yy,zz);uv.push(q,i/(sections.length-1));
   }
   if(i)for(let j=0;j<n;j++){const a=(i-1)*(n+1)+j,b=i*(n+1)+j;const flip=!vertical&&side===1;if(flip)idx.push(a,a+1,b,a+1,b+1,b);else idx.push(a,b,a+1,a+1,b,b+1)}
  }
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(pts,3));geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geom.setIndex(idx);geom.computeVertexNormals();return mesh(g,geom,mat);
 }
 for(const side of [-1,1]){
  // Wing root fairing to slender swept tips and vertical sharklets.
  foil([[1.45,-.62,-5.2,10.25,1.18],[3.8,-.59,-4.8,9.4,1.04],[7.7,-.35,-2.3,7.0,.68],[12.6,.12,.45,4.6,.43],[16.8,.58,2.8,2.65,.24],[18.18,.81,3.8,1.65,.14]],side);
  // Separate outboard aileron and inboard flaps with narrow shadow gaps.
  foil([[3.8,-.48,3.12,1.25,.12],[7.7,-.23,3.52,1.08,.11],[11.4,.09,4.15,.76,.08]],side,false,panel);
  foil([[12.0,.23,4.33,.55,.08],[16.65,.65,5.04,.35,.05],[17.6,.75,5.15,.24,.04]],side,false,panel);
  foil([[18.05,.80,3.85,1.50,.13],[18.35,1.30,4.08,1.26,.12],[18.55,2.05,4.44,.82,.09],[18.6,2.85,4.73,.39,.06]],side,false,trim);
  foil([[1.08,1.0,11.15,5.85,.62],[3.4,1.05,12.6,4.45,.33],[6.9,1.35,14.45,2.12,.20],[7.6,1.45,15.05,1.35,.11]],side);
  // Engine pylons and nacelles: continuous swept pylons, hollow lip, fan disc and rear nozzle.
  const fair=mesh(g,new T.SphereGeometry(1,18,12),wingPaint,side*6.9,-.84,-1.7);fair.scale.set(.46,.92,2.15);
  const eg=new T.Group();eg.position.set(side*6.9,-1.35,-2.95);g.add(eg);
  function nacelle(profile,m){const points=profile.map(([r,z])=>new T.Vector2(r,z));const q=mesh(eg,new T.LatheGeometry(points,36),m);q.rotation.x=Math.PI/2;return q}
  nacelle([[1.16,-2.78],[1.37,-2.83],[1.54,-2.61],[1.62,-2.13],[1.61,-.75],[1.51,.65],[1.27,1.72],[.97,2.15],[.86,2.19]],body);
  nacelle([[1.17,-2.77],[1.26,-2.83],[1.38,-2.77],[1.52,-2.59],[1.46,-2.44],[1.29,-2.44],[1.17,-2.58]],metal);
  nacelle([[1.16,-2.78],[1.17,-2.52],[1.22,-1.7],[1.15,-1.27]],dark);
  let disc=cyl(eg,0,0,-1.48,1.16,1.16,.13,dark,32);disc.rotation.x=Math.PI/2;
  const blades=new T.InstancedMesh(new T.BoxGeometry(.125,.83,.12),metal,20),dummy=new T.Object3D();
  for(let i=0;i<20;i++){const a=i*Math.PI*2/20;dummy.position.set(Math.sin(a)*.69,Math.cos(a)*.69,-1.58);dummy.rotation.set(.11,.22,-a-.3);dummy.updateMatrix();blades.setMatrixAt(i,dummy.matrix)}
  eg.add(blades);
  const spinner=mesh(eg,new T.SphereGeometry(.30,18,12),metal,0,0,-1.72);spinner.scale.z=1.45;
  nacelle([[.83,2.15],[.79,2.42],[.56,2.65],[.45,2.65]],metal);
  let nozzle=cyl(eg,0,0,2.42,.52,.52,.10,dark,24);nozzle.rotation.x=Math.PI/2;
  // Flap-track fairings are teardrops under wings and navigation lights are flush-mounted.
  for(const [sx,yy,z,l] of [[4.7,-1.04,3.2,1.35],[8.8,-.55,4.0,.87],[13.0,-.08,4.80,.56]]){let a=mesh(g,new T.SphereGeometry(1,14,8),wingPaint,side*sx,yy,z);a.scale.set(.22,.18,l)}
  const light=mesh(g,new T.SphereGeometry(.14,10,6),side<0?navL:navR,side*18.27,.96,4.5);light.scale.set(1,.95,1.65);
 }
 // Full-volume swept vertical fin (not a paper triangle), with contrasting leading edge and rudder.
 foil([[.75,0,10.35,7.8,.78],[2.0,0,11.1,7.2,.59],[4.1,0,12.8,5.3,.42],[6.5,0,14.7,3.1,.26],[7.4,0,15.30,2.24,.18]],1,true,trim);
 foil([[1.7,0,17.42,.67,.13],[4.1,0,17.34,.63,.09],[7.1,0,17.05,.46,.05]],1,true,panel);
 mesh(g,new T.SphereGeometry(.12,10,6),whiteLight,0,7.3,17.35);
 const beaconTop=mesh(g,new T.SphereGeometry(.13,10,6),beacon,0,2.13,1);beaconTop.scale.y=.54;
 let beaconBottom=mesh(g,new T.SphereGeometry(.12,10,6),beacon,0,-2.1,2.7);beaconBottom.scale.y=.52;
 // Belly keel and retractable undercarriage remain grouped under the existing gear toggle.
 const belly=mesh(g,new T.SphereGeometry(1,22,12),body,0,-1.54,.5);belly.scale.set(1.86,.62,5.3);
 const wheels=new T.Group();g.add(wheels);
 for(const [x,z,nose] of [[0,-13,true],[-3.05,3,false],[3.05,3,false]]){
  const length=nose?.94:1.12,top=nose?-1.91:-1.68;
  cyl(wheels,x,top-length*.5,z,.12,.16,length,metal,10);
  cyl(wheels,x,-2.61,z,.18,.18,.42,metal,12);
  let cross=cyl(wheels,x,-2.82,z,.105,.105,nose?.78:1.03,metal,10);cross.rotation.z=Math.PI/2;
  for(const side of [-1,1]){const dx=nose?.29:.39;
   let tire=cyl(wheels,x+side*dx,-2.82,z,.48,.48,.25,rubber,20);tire.rotation.z=Math.PI/2;
   let hub=cyl(wheels,x+side*(dx+.13),-2.82,z,.24,.24,.055,metal,18);hub.rotation.z=Math.PI/2;
   let center=cyl(wheels,x+side*(dx+.16),-2.82,z,.105,.105,.035,dark,12);center.rotation.z=Math.PI/2;
  }
  const brace=mesh(wheels,new T.CylinderGeometry(.07,.07,.83,8),metal,x,-2.30,z+.28);brace.rotation.x=.75;
  // Body-colour wheel-well doors are part of the visible deployed group.
  for(const side of [-1,1]){const door=box(wheels,x+side*.36,top-.13,z,.13,.44,.95,body);door.rotation.z=side*.40}
 }
 g.userData.wheels=wheels;return g;
}
function batchStatic(root,skip){
 root.updateMatrixWorld(true);let bins=new Map();root.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||Array.isArray(o.material)||skip.has(o))return;let p=o;while(p){if(skip.has(p))return;p=p.parent}if(!bins.has(o.material))bins.set(o.material,[]);bins.get(o.material).push(o)});
 const pos=new T.Vector3(),normal=new T.Vector3(),nmat=new T.Matrix3();
 for(const [mat,list] of bins){if(list.length<4)continue;let p=[],n=[],u=[];for(const o of list){const geo=o.geometry,pa=geo.attributes.position,na=geo.attributes.normal,uv=geo.attributes.uv,idx=geo.index,count=idx?idx.count:pa.count;nmat.getNormalMatrix(o.matrixWorld);for(let i=0;i<count;i++){let j=idx?idx.getX(i):i;pos.fromBufferAttribute(pa,j).applyMatrix4(o.matrixWorld);p.push(pos.x,pos.y,pos.z);if(na)normal.fromBufferAttribute(na,j).applyMatrix3(nmat).normalize();else normal.set(0,1,0);n.push(normal.x,normal.y,normal.z);u.push(uv?uv.getX(j):0,uv?uv.getY(j):0)}o.parent.remove(o);geo.dispose()}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));mesh(root,g,mat)}
}
function makeAirport(){
 const at=new T.Group();scene.add(at);
 const gt=grassTexture();gt.wrapS=gt.wrapT=T.RepeatWrapping;gt.repeat.set(85,85);
 const tg=new T.PlaneGeometry(32000,32000,100,100);tg.rotateX(-Math.PI/2);let pos=tg.attributes.position;for(let i=0;i<pos.count;i++)pos.setY(i,terrainY(pos.getX(i),pos.getZ(i))-.18);tg.computeVertexNormals();mesh(scene,tg,new T.MeshStandardMaterial({map:gt,color:0xc4c8a7,roughness:1}));
 // Coastal water with gentle specular wave animation (simple shader, not reflection).
 const waterMat=new T.ShaderMaterial({uniforms:{time:{value:0},tint:{value:color(0x3c8d9b)}},vertexShader:'varying vec3 vP; void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 vP; uniform float time; uniform vec3 tint;void main(){float w=sin(vP.x*.021+vP.y*.042+time*.9)*sin(vP.y*.031-time*.6);float s=pow(max(0.,sin(vP.x*.071+vP.y*.025+time*.5)),16.);gl_FragColor=vec4(tint*(.87+.085*w)+vec3(.21)*s,1.);}'});
 water=plane(scene,-10800,2,0,13000,32000,waterMat);
 const asphalt=asphaltTexture();asphalt.wrapS=asphalt.wrapT=T.RepeatWrapping;asphalt.repeat.set(3,90);const runwayMat=new T.MeshStandardMaterial({map:asphalt,roughness:.95});
 plane(at,0,.06,0,74,3510,mats.concrete);plane(at,0,.11,0,52,3400,runwayMat);
 const mark=new T.MeshBasicMaterial({color:0xe7e7de}), yellow=new T.MeshBasicMaterial({color:0xe7bd4a});
 for(let z=-1600;z<=1600;z+=70)plane(at,0,.16,z,1.05,34,mark);
 for(const x of [-24,24])plane(at,x,.16,0,.7,3375,mark);
 for(const s of [-1,1]){for(let i=0;i<8;i++)plane(at,(i-3.5)*5.2,.17,s*1604,3.3,47,mark);
 for(const x of [-10.5,10.5]){plane(at,x,.17,s*1370,5,54,mark);for(let n=0;n<3;n++)plane(at,x,.17,s*(1500-n*105),2.1,27,mark)}
 const sign=tex(128,64,(c,w,h)=>{c.fillStyle='#33393b';c.fillRect(0,0,w,h);c.fillStyle='#f0eee4';c.font='bold 48px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText(s>0?'36':'18',64,33)});
 let m=plane(at,0,.18,s*1535,13,8,new T.MeshBasicMaterial({map:sign}));m.rotation.z=s>0?0:Math.PI;}
 // Shoulder, apron, parallel taxiway and centerline markings.
 plane(at,177,.07,0,36,3200,mats.asphalt);plane(at,177,.17,0,.72,3200,yellow);
 for(const z of [-1340,-700,0,700,1340]){plane(at,92,.08,z,185,34,mats.asphalt);plane(at,92,.18,z,.75,170,yellow).rotation.z=Math.PI/2}
 plane(at,350,.07,20,330,1420,mats.concrete);
 for(let i=0;i<12;i++)plane(at,305,.18,-645+i*118,155,.6,yellow);
 const lights=[];for(const x of [-29,29])for(let z=-1680;z<=1680;z+=50)lights.push([x,.25,z,.28,.28,.28]);instanced(at,new T.SphereGeometry(1,6,5),new T.MeshBasicMaterial({color:0xe9f4ff}),lights);
 const taxiLights=[];for(let z=-1580;z<1600;z+=43)for(const x of [157,197])taxiLights.push([x,.25,z,.25,.25,.25]);instanced(at,new T.SphereGeometry(1,5,4),new T.MeshBasicMaterial({color:0x49bff7}),taxiLights);
 for(const s of [-1,1]){for(let i=0;i<15;i++)plane(at,(i-7)*3.2,.2,s*1708,1.1,1.8,new T.MeshBasicMaterial({color:s>0?0x58f093:0xfc4e49}));for(let i=0;i<12;i++)box(at,0,.3,s*(1730+i*35),1.3,.24,1.3,new T.MeshBasicMaterial({color:0xe2e6df}))}
 // Terminal has concourse, curtain-wall glazing with frames, gates, covered jet bridges and rooftop plant.
 const frame=material(0xadb9b9), wall=material(0xcbd3d1), glass=material(0x426a7d,.27,.33), roof=material(0x4b626e);
 box(at,520,12,0,115,24,900,wall);box(at,520,25,0,138,4,920,roof);
 const glazing=[];for(let z=-440;z<440;z+=12){glazing.push([461,12.5,z,1,15,10.6]);glazing.push([579,12.5,z,1,15,10.6])}instanced(at,new T.BoxGeometry(1,1,1),glass,glazing);
 const pillar=[];for(let z=-450;z<=450;z+=12){pillar.push([459.6,12,z,.9,24,.8]);pillar.push([580.4,12,z,.9,24,.8])}instanced(at,new T.BoxGeometry(1,1,1),frame,pillar);
 for(let z=-425;z<450;z+=105){box(at,431,7,z,55,4,7,glass);box(at,401,6,z,22,4.4,8,wall);cyl(at,402,2.5,z,.9,.9,5,frame);plane(at,345,.21,z,27,11,yellow);
 const p=buildAircraft(at,.90,0xf0f1ef);p.position.set(347,3.4,z);p.rotation.y=-Math.PI/2;}
 for(let z=-400;z<450;z+=110){box(at,515,29,z,26,4,25,frame);box(at,548,28,z,18,2.5,20,frame)}
 // Tower, hangars, ground vehicles.
 box(at,685,19,-490,16,38,16,wall);box(at,685,39,-490,27,6,27,glass);box(at,685,43,-490,30,3,30,roof);cyl(at,685,48,-490,.2,.3,9,frame);
 for(let i=0;i<4;i++){let z=580+i*90;box(at,570,13,z,90,26,70,wall);box(at,570,27,z,96,4,73,roof);box(at,523,12,z,2,20,53,glass)}
 for(let i=0;i<9;i++){const v=new T.Group();at.add(v);box(v,0,1.1,0,2.4,1.5,5,material(i%2?0xf3eee0:0xd5ad36));box(v,0,1.7,-1.6,2.35,1,1.65,glass);for(const x of [-1.2,1.2])for(const z of [-1.4,1.4]){let a=cyl(v,x,.45,z,.42,.42,.35,material(0x29302f),8);a.rotation.z=Math.PI/2}vehicles.push({v,i});}
 // Road network, farm parcels, neighborhood blocks and trees.
 for(let x=900;x<3700;x+=410)plane(scene,x,.3,2200,20,5300,mats.asphalt);
 for(let z=-500;z<5000;z+=380)plane(scene,2300,.35,z,2800,16,mats.asphalt);
 const fieldm=[0x65894c,0x8c9e5d,0x96744b,0x739254,0x9fa56b].map(c=>material(c));for(let i=0;i<130;i++){let x=950+rnd()*2800,z=-5000+rnd()*4200;plane(scene,x,.1,z,190+rnd()*120,120+rnd()*140,fieldm[i%5])}
 const houses=[],roofs=[],city=[],windows=[],trees=[],trunks=[];
 for(let i=0;i<430;i++){let x=950+rnd()*3000,z=-400+rnd()*4700;let y=terrainY(x,z);let w=13+rnd()*20,d=15+rnd()*20,h=5+rnd()*10;houses.push([x,y+h/2,z,w,h,d]);roofs.push([x,y+h+1,z,w*1.15,2.4,d*1.15]);}
 for(let i=0;i<65;i++){let x=2400+rnd()*1600,z=1000+rnd()*1900,y=terrainY(x,z),h=26+rnd()*106,w=22+rnd()*38,d=25+rnd()*30;city.push([x,y+h/2,z,w,h,d]);for(let j=5;j<h-3;j+=5)windows.push([x,y+j,z-d/2-.05,w*.82,1.3,.1])}
 instanced(scene,new T.BoxGeometry(1,1,1),material(0xc9c3ac),houses);instanced(scene,new T.BoxGeometry(1,1,1),material(0x915c4c),roofs);instanced(scene,new T.BoxGeometry(1,1,1),material(0x8a9ca5),city);instanced(scene,new T.BoxGeometry(1,1,1),material(0x345a70,.35,.3),windows);
 for(let i=0;i<1050;i++){let x=(rnd()-.5)*8400,z=(rnd()-.5)*13200;if(Math.abs(x)<825&&Math.abs(z)<1900)continue;if(x<-4000)continue;let y=terrainY(x,z),h=3+rnd()*8;trunks.push([x,y+h*.25,z,.65,h*.5,.65]);trees.push([x,y+h*.74,z,h*.66,h*.75,h*.66,rnd()*6.28])}
 instanced(scene,new T.CylinderGeometry(.26,.44,1,6),material(0x75604a),trunks);instanced(scene,new T.IcosahedronGeometry(.72,1),material(0x416f3a),trees);
}
function buildSky(){
 const sm=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{zenith:{value:color(0x397dbb)},horizon:{value:color(0xd5e6ed)},sunTint:{value:color(0xffe8af)},sunDir:{value:new T.Vector3(-.5,.45,-.7).normalize()}},vertexShader:'varying vec3 vWorld;void main(){vWorld=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 vWorld;uniform vec3 zenith;uniform vec3 horizon;uniform vec3 sunTint;uniform vec3 sunDir;void main(){vec3 d=normalize(vWorld);float h=pow(clamp(d.y,0.,1.),.52);vec3 c=mix(horizon,zenith,h);float s=max(0.,dot(d,sunDir));c+=sunTint*pow(s,28.)*.15+sunTint*pow(s,1300.)*.95;gl_FragColor=vec4(c,1.);}'});
 sky=mesh(scene,new T.SphereGeometry(26000,32,20),sm);
 const ct=tex(128,64,(c,w,h)=>{for(let i=0;i<15;i++){let x=20+rnd()*88,y=18+rnd()*26,r=12+rnd()*23,g=c.createRadialGradient(x,y,1,x,y,r);g.addColorStop(0,'rgba(255,255,255,.84)');g.addColorStop(.55,'rgba(242,246,251,.68)');g.addColorStop(1,'rgba(220,233,245,0)');c.fillStyle=g;c.fillRect(0,0,w,h)}});
 for(let i=0;i<42;i++){let s=new T.Sprite(new T.SpriteMaterial({map:ct,transparent:true,depthWrite:false,opacity:.82}));s.position.set((rnd()-.5)*24000,550+rnd()*1150,(rnd()-.5)*26000);let size=500+rnd()*1300;s.scale.set(size,size*.30,1);scene.add(s);clouds.push(s)}
}
// Flight stages: manual departure, accelerated geographical cruise, manual arrival.
function initGeo(){
 airportObjects=scene.children.filter(o=>o!==sky&&!clouds.includes(o)&&!o.isLight&&o!==jet);
 cruiseTex=new T.TextureLoader().load('earth.webp');cruiseTex.encoding=T.sRGBEncoding;cruiseTex.wrapS=T.RepeatWrapping;cruiseTex.wrapT=T.ClampToEdgeWrapping;cruiseTex.anisotropy=4;indoTex=new T.TextureLoader().load('indonesia.webp');indoTex.encoding=T.sRGBEncoding;indoTex.wrapS=indoTex.wrapT=T.ClampToEdgeWrapping;indoTex.generateMipmaps=false;indoTex.minFilter=T.LinearFilter;indoTex.anisotropy=4;
 cruisePlane=plane(scene,0,-35,0,76000,76000,new T.MeshBasicMaterial({map:cruiseTex,color:0xffffff}));cruisePlane.visible=false;
}
function cruiseScenery(on){
 if(!cruisePlane)return;for(const o of airportObjects)o.visible=!on;cruisePlane.visible=on;
}
function resetRoute(){
 routeSession=null;cruiseScenery(false);if(R)R.setFlight(null);$('route-mission').hidden=true;
}
function beginRoute(r){
 routeSession=r;cruiseScenery(false);reset('takeoff');paused=false;started=true;$('overlay').hidden=true;$('pause').textContent='Jeda';
 routeSession.phase='departure';$('route-mission').hidden=false;R.setFlight(r);routeHud(0,true);
 say('Berangkat '+r.from[0]+' • '+r.from[1]+'. Naikkan daya dan lepas landas.',14);
}
function beginCruise(){
 const r=routeSession;if(!r||r.phase!=='departure')return;r.phase='cruise';r.progress=0;
 const a=R.point(r.from,r.to,0),b=R.point(r.from,r.to,.001);
 Object.assign(state,{x:0,z:0,y:2600,h:R.bearing(a,b),p:0,r:0,v:122,vs:0,thr:.73,gear:false,flaps:0,ground:false,stage:0});
 cruiseScenery(true);sync();R.setFlight(r);say('JELAJAH • mengikuti rute geografis dengan waktu dipercepat. PETA / RUTE memperlihatkan lokasi.',9);
}
function beginApproach(){
 const r=routeSession;if(!r||r.phase!=='cruise')return;r.phase='arrival';r.progress=1;r.lat=r.to[4];r.lon=r.to[5];cruiseScenery(false);reset('landing');R.setFlight(r);paused=false;sync();
 say('TIBA DI '+r.to[0]+' • '+r.to[1]+'. Pendaratan manual; gunakan rem setelah menyentuh landasan.',11);
}
function routeHud(t,force=false){
 if(!routeSession){$('route-mission').hidden=true;return}if(!force&&t-routeHudAt<350)return;routeHudAt=t;
 const r=routeSession,phase={departure:'BERANGKAT',cruise:'JELAJAH ×'+r.speedup,arrival:'PENDARATAN',complete:'MISI SELESAI'}[r.phase]||'PENERBANGAN';
 $('route-mission').hidden=false;$('route-mission').textContent=r.from[0]+' → '+r.to[0]+'  |  '+phase+'  |  '+Math.round(r.progress*100)+'%  |  '+R.formatKm(r.km*(1-r.progress))+' tersisa';
 if(!$('route-panel').hidden)R.refresh();
}
function cruiseSim(dt){
 const s=state,r=routeSession;let pitch=(active('down')?1:0)-(active('up')?1:0),roll=(active('right')?1:0)-(active('left')?1:0);
 s.p=clamp(pitch?s.p+pitch*rad(10)*dt:mix(s.p,0,dt*.8),rad(-12),rad(12));s.r=clamp(roll?s.r-roll*rad(22)*dt:mix(s.r,0,dt*1.4),rad(-32),rad(32));
 s.v=mix(s.v,clamp(46+s.thr*110-s.flaps*4-(s.gear?7:0),40,154),dt*.17);
 s.vs=mix(s.vs,s.v*Math.sin(s.p),dt*1.1);s.y=clamp(s.y+s.vs*dt,1100,5500);
 R.advance(r,s.v,dt);const a={lat:r.lat,lon:r.lon},b=R.point(r.from,r.to,Math.min(1,r.progress+.0015));if(r.progress<.9999)s.h=R.bearing(a,b);s.airTime+=dt;
 if(r.progress>=1)beginApproach();if(showMsg>0)showMsg-=dt;
}
function updateCruiseMap(){
 if(!routeSession||routeSession.phase!=='cruise'||!cruiseTex)return;const r=routeSession,lat=clamp(r.lat,-82,82),latSpan=6,lonSpan=latSpan/Math.max(.2,Math.cos(rad(lat)));
 const useIndo=indoTex&&indoTex.image&&r.lon-lonSpan/2>=90&&r.lon+lonSpan/2<=150&&lat-latSpan/2>=-16&&lat+latSpan/2<=12;
 const tex=useIndo?indoTex:cruiseTex;
 if(cruisePlane.material.map!==tex){cruisePlane.material.map=tex;cruisePlane.material.needsUpdate=true}
 if(useIndo){tex.repeat.set(lonSpan/60,latSpan/28);tex.offset.set((r.lon-90)/60-lonSpan/120,(lat+16)/28-latSpan/56)}
 else{tex.repeat.set(lonSpan/360,latSpan/180);tex.offset.set((r.lon+180)/360-lonSpan/720,(lat+90)/180-latSpan/360)}
 cruisePlane.position.set(state.x,-35,state.z);
}
function init(){renderer=new T.WebGLRenderer({canvas:$('scene'),antialias:true,alpha:false,powerPreference:'high-performance'});renderer.outputEncoding=T.sRGBEncoding;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.45));scene=new T.Scene();scene.fog=new T.FogExp2(0xc4dce8,.000057);camera=new T.PerspectiveCamera(66,1,.5,35000);scene.add(new T.HemisphereLight(0xe2f4ff,0x69754f,1.05));sun=new T.DirectionalLight(0xffedcb,1.32);sun.position.set(-6000,7000,-8000);scene.add(sun);buildSky();makeAirport();batchStatic(scene,new Set([water,sky,...vehicles.map(a=>a.v)]));jet=buildAircraft(scene);initGeo();resize();setWeather(0);reset('takeoff');if(R)R.init({start:beginRoute,open:()=>{mapPaused=paused;paused=true;held.clear();keys.clear()},close:()=>{paused=mapPaused},approach:beginApproach,newRoute:()=>{resetRoute();started=false;paused=true;$('overlay').hidden=false;$('resume').hidden=true}});requestAnimationFrame(loop)}
function resize(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w<h?74:62;camera.updateProjectionMatrix();let c=$('cockpit'),r=Math.min(devicePixelRatio||1,1.7);c.width=Math.round(w*r);c.height=Math.round(h*r)}
function setWeather(v){weather=v;const choices=[{name:'Cerah',sky:0x397dbb,h:0xd5e6ed,f:0xc4dce8,d:.000057,s:1.05,st:0xffedcb},{name:'Berawan',sky:0x66889e,h:0xd0d9db,f:0xb9cbd2,d:.00012,s:.68,st:0xe2edff},{name:'Senja',sky:0x426a9e,h:0xeec5a0,f:0xe3c9ae,d:.000079,s:1.12,st:0xffb77d}];const q=choices[v];sky.material.uniforms.zenith.value.set(q.sky);sky.material.uniforms.horizon.value.set(q.h);scene.fog.color.set(q.f);scene.fog.density=q.d;sun.intensity=q.s;sun.color.set(q.st);sky.material.uniforms.sunDir.value.set(-.6,v===2?.11:.46,-.68).normalize();clouds.forEach((c,i)=>{c.visible=v===1||i%3!==0;c.material.opacity=v===1?.98:.78});$('weather').textContent='Cuaca: '+q.name}
function say(s,seconds=4){msg=s;showMsg=seconds}
function reset(m){mission=m;held.clear();keys.clear();state={x:0,y:3.31,z:1510,h:0,p:0,r:0,v:0,vs:0,thr:0,gear:true,flaps:1,assist:true,brake:false,ground:true,score:0,done:false,stage:0,airTime:0,lastLanding:0};if(m==='landing')Object.assign(state,{z:4350,y:167,v:76,p:rad(-2.8),vs:-3.6,thr:.36,flaps:2,ground:false});if(m==='free')Object.assign(state,{z:-950,y:435,x:350,v:102,p:rad(1),thr:.61,gear:false,flaps:0,ground:false});$('throttle').value=Math.round(state.thr*100);say(m==='takeoff'?'Naikkan THRUST ke 100%. Lepas landas setelah kecepatan cukup.':m==='landing'?'Sejajarkan pesawat dengan runway. Kecepatan dan tinggi memengaruhi penilaian.':'Jelajahi bandara dan pesisir. Ubah kamera, cuaca, atau kendali pesawat.',12);sync()}
function sync(){for(const [id,on,txt] of [['gear',state.gear,'RODA '+(state.gear?'↓':'↑')],['assist',state.assist,'BANTU '+(state.assist?'ON':'OFF')],['brake',state.brake,state.brake?'REM ON':'REM'],['flaps',state.flaps>0,'FLAP '+state.flaps]]){$(id).classList.toggle('on',on);$(id).textContent=txt}$('power').textContent=Math.round(state.thr*100)+'%';$('throttle').value=Math.round(state.thr*100)}
function start(m){resetRoute();reset(m);paused=false;started=true;$('overlay').hidden=true;$('pause').textContent='Jeda'}
function togglePause(){if(!started)return;paused=!paused;held.clear();keys.clear();$('pause').textContent=paused?'Lanjut':'Jeda';say(paused?'Penerbangan dijeda.':'Lanjut terbang.',2)}
function action(k){if(k==='gear')state.gear=!state.gear;else if(k==='flaps')state.flaps=(state.flaps+1)%3;else if(k==='assist')state.assist=!state.assist;else if(k==='brake')state.brake=!state.brake;else if(k==='view'){view=(view+1)%4;$('view').textContent='Kamera: '+['Kokpit','Belakang','Sayap','Satelit'][view];$('cockpit').style.display=view===0?'block':'none';$('crosshair').style.display=view===0?'block':'none'}sync()}
const active=k=>held.has(k)||keys.has(k);
function sim(dt){let s=state;if(!started||paused||s.done)return;
 if(active('more'))s.thr=clamp(s.thr+.30*dt,0,1);if(active('less'))s.thr=clamp(s.thr-.30*dt,0,1);
 if(routeSession&&routeSession.phase==='cruise'){cruiseSim(dt);return}
 let pitch=(active('down')?1:0)-(active('up')?1:0),roll=(active('right')?1:0)-(active('left')?1:0),yaw=(active('yawR')?1:0)-(active('yawL')?1:0);
 const groundY=terrainY(s.x,s.z)+3.31; const onRunway=Math.abs(s.x)<26&&Math.abs(s.z)<1700;
 if(s.ground){
  s.v=clamp(s.v+(s.thr*3.6-.28-s.v*s.v*.00016-(s.brake?5.5:0))*dt,0,95);s.h=wrap(s.h+(roll+yaw)*rad(17)*Math.min(1,s.v/15)*dt);s.r=mix(s.r,0,dt*6);s.p=mix(s.p,clamp((pitch>0||s.assist&&s.v>78)?rad(9):0,0,rad(11)),dt*1.8);s.y=groundY;
  if(s.v>66-s.flaps*3&&s.p>rad(4)&&s.thr>.60&&s.gear&&!s.brake){s.ground=false;s.y+=.3;s.vs=2.2;say('Pesawat mengudara! Naikkan roda bila sudah stabil.',6)}
  if(!onRunway&&s.v>38){s.v*=Math.max(0,1-dt*.8);say('Keluar dari landasan. Kurangi daya dan arahkan kembali.',1)}
 }else{
  s.airTime+=dt;const pitchTrim=s.assist?(mission==='landing'&&s.stage===0?rad(-2.6):rad(1.4)):0;
  s.p=clamp(pitch?s.p+pitch*rad(14)*dt:mix(s.p,pitchTrim,dt*(s.assist?.8:.18)),rad(-20),rad(22));
  s.r=clamp(roll?s.r-roll*rad(36)*dt:mix(s.r,0,dt*(s.assist?1.9:1.0)),rad(-48),rad(48));s.h=wrap(s.h+(-Math.sin(s.r)*rad(13)+yaw*rad(7))*dt);
  const target=clamp(44+s.thr*98-s.flaps*5-(s.gear?7:0),42,143);s.v=mix(s.v,target,dt*.12);const stall=clamp((59-s.flaps*4-s.v)/14,0,1);
  const vGoal=s.v*Math.sin(s.p)-stall*17+(s.thr-.45)*1.5;s.vs=mix(s.vs,vGoal,dt*1.15);s.y+=s.vs*dt;
  if(stall>.25)say('KECEPATAN RENDAH • tambah daya, turunkan hidung.',1);
  const landY=terrainY(s.x,s.z)+3.31;
  if(s.y<=landY){const gentle=Math.abs(s.vs)<5.0&&Math.abs(s.r)<rad(14)&&s.v<94&&s.gear&&onRunway;
   s.lastLanding=s.vs;s.y=landY;s.ground=true;s.vs=0;s.p=0;s.r=0;
   if(gentle){s.score=Math.max(0,Math.round(100-Math.abs(s.lastLanding)*7-Math.abs(s.x)*.7-Math.abs(Math.sin(s.h))*30));say('Mendarat! Skor '+s.score+'/100. Gunakan REM untuk berhenti.',10);s.stage=2}
   else {s.thr=0;s.brake=true;s.v*=.35;say('Pendaratan belum aman. Coba ulangi misi.',12);s.stage=3}
  }
  if(mission==='takeoff'&&s.y>175&&s.stage===0){if(routeSession&&routeSession.phase==='departure'){beginCruise();return}s.stage=1;say('MISI BERHASIL • pesawat naik melewati 175 m. Lanjut terbang bebas!',10)}
 }
 const movement=s.v*dt;s.x+=Math.sin(s.h)*movement;s.z-=Math.cos(s.h)*movement;
 if(s.stage===2&&s.ground&&s.v<2){s.done=true;if(routeSession&&routeSession.phase==='arrival'){routeSession.phase='complete';routeSession.score=s.score;R.setFlight(routeSession);say('RUTE SELESAI • '+routeSession.from[0]+' → '+routeSession.to[0]+' • skor '+s.score+'/100.',999)}else say('MISI BERHASIL • berhenti dengan aman. Skor '+s.score+'/100.',999)}
 if(s.stage===3&&s.ground&&s.v<2){s.done=true;say('Misi selesai. Tekan ULANG untuk mencoba lagi.',999)}
 if(Math.abs(s.x)>11000||Math.abs(s.z)>14500||s.y>4200){s.done=true;say('Batas area simulasi. Tekan ULANG atau pilih misi baru.',999)}
 if(showMsg>0)showMsg-=dt;
}
const c=$('cockpit'),g=c.getContext('2d');
function path(points,fill,stroke,width=1){g.beginPath();points.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.closePath();if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.lineWidth=width;g.strokeStyle=stroke;g.stroke()}}
function rect(x,y,w,h,fill,stroke,r=4){g.beginPath();if(g.roundRect)g.roundRect(x,y,w,h,r);else g.rect(x,y,w,h);if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.strokeStyle=stroke;g.lineWidth=1;g.stroke()}}
function txt(v,x,y,size=10,color='#cbdce3',align='left',bold=false){g.font=(bold?'bold ':'')+size+'px monospace';g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;g.fillText(String(v),x,y)}
function line(x,y,x2,y2,col='#9aa8af',w=1){g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.strokeStyle=col;g.lineWidth=w;g.stroke()}
function screen(x,y,w,h,label){rect(x-5,y-5,w+10,h+10,'#101618','#596267',5);rect(x,y,w,h,'#061016','#333f45',2);txt(label,x+w/2,y-10,8,'#cbd5da','center',true);for(let i=0;i<4;i++){rect(x-4,y+8+i*(h-14)/4,3,7,'#7d8786');rect(x+w+1,y+8+i*(h-14)/4,3,7,'#7d8786')}}
function pfd(x,y,w,h,s){screen(x,y,w,h,'PFD');g.save();g.beginPath();g.rect(x+24,y+12,w-48,h-28);g.clip();const cx=x+w/2,cy=y+h*.48;g.translate(cx,cy);g.rotate(s.r);let horizon=s.p*h*1.8;g.fillStyle='#387fc0';g.fillRect(-w*2,-h*2,w*4,h*2+horizon);g.fillStyle='#8e623d';g.fillRect(-w*2,horizon,w*4,h*2);line(-w,horizon,w,horizon,'#dfecf4',2);for(let n=-30;n<=30;n+=5){if(n===0)continue;let yy=horizon-n*h/71;line(-12,yy,12,yy,'#f0f0e5',1);if(n%10===0){txt(Math.abs(n),-16,yy,7,'#fff','right');txt(Math.abs(n),16,yy,7,'#fff')}}g.restore();
 const sp=Math.round(s.v*1.94384),ft=Math.round((s.y-3.31)*3.28084);for(let i=-3;i<=3;i++){let yy=y+h*.47+i*(h-25)/8;txt(sp-i*10,x+19,yy,9,'#d2e8ed','right');line(x+20,yy,x+24,yy,'#b6c9cf');txt(ft-i*100,x+w-2,yy,8,'#d2e8ed','right');line(x+w-23,yy,x+w-19,yy,'#b6c9cf')}rect(x+1,y+h*.45-9,29,17,'#15222b','#c2dbe1');txt(sp,x+15,y+h*.45,11,'#99ffb2','center',true);rect(x+w-34,y+h*.45-9,33,17,'#15222b','#c2dbe1');txt(ft,x+w-17,y+h*.45,10,'#99ffb2','center',true);line(x+w/2-22,y+h*.48,x+w/2-6,y+h*.48,'#ffdc5d',2);line(x+w/2+6,y+h*.48,x+w/2+22,y+h*.48,'#ffdc5d',2);rect(x+w/2-2,y+h*.48-2,4,4,'#ffdc5d');txt('HDG '+String(Math.round(deg(s.h))%360).padStart(3,'0'),x+w/2,y+h-7,9,'#8dfbb6','center');txt(s.assist?'ASSIST':'MANUAL',x+w/2,y+6,8,'#8dfbb6','center')}
function nd(x,y,w,h,s){screen(x,y,w,h,'NAV');const cx=x+w/2,cy=y+h*.77,R=Math.min(w*.44,h*.62);g.save();g.beginPath();g.rect(x,y,w,h);g.clip();for(let i=1;i<4;i++){g.strokeStyle='#55808c';g.lineWidth=.7;g.beginPath();g.arc(cx,cy,R*i/3,Math.PI,2*Math.PI);g.stroke()}for(let i=-3;i<=3;i++){let a=i*Math.PI/6;line(cx+Math.sin(a)*R*.9,cy-Math.cos(a)*R*.9,cx+Math.sin(a)*R,cy-Math.cos(a)*R,'#c5e0e5');txt(String((Math.round(deg(s.h)/30)+i+12)%12*3).padStart(2,'0'),cx+Math.sin(a)*R*.82,cy-Math.cos(a)*R*.82,7,'#c5e0e5','center')}const bearing=Math.atan2(-s.x,s.z)-s.h,dx=Math.sin(bearing)*R*.65,dy=-Math.cos(bearing)*R*.65;line(cx,cy,cx+dx,cy+dy,'#e88cf2',1.5);rect(cx+dx-11,cy+dy-5,22,10,'#163f35','#7ae3b6');txt('RWY',cx+dx,cy+dy,7,'#b0ffd0','center');path([[cx,cy-12],[cx-5,cy+5],[cx,cy+2],[cx+5,cy+5]],'#f6fafb');txt('NAV   '+Math.round(Math.hypot(s.x,s.z)/1852*10)/10+' NM',x+5,y+9,8,'#89edba');g.restore()}
function engineDisplay(x,y,w,h,s){screen(x,y,w,h,'ENG / SYS');let n=Math.round(25+s.thr*72);for(let i=0;i<2;i++){let cx=x+w*(i?.73:.27),cy=y+h*.36,r=Math.min(w*.18,h*.24);g.strokeStyle='#719384';g.lineWidth=2;g.beginPath();g.arc(cx,cy,r,Math.PI*.8,Math.PI*2.2);g.stroke();g.strokeStyle='#a2ffc5';g.lineWidth=3;g.beginPath();g.arc(cx,cy,r,Math.PI*.8,Math.PI*(.8+1.4*n/100));g.stroke();txt(n,cx,cy,13,'#adffbd','center',true);txt('N1',cx,cy+r+8,8,'#9dbcb2','center')}txt('GEAR '+(s.gear?'DOWN':'UP'),x+6,y+h*.73,8,'#8cffb6');txt('FLAP '+s.flaps,x+6,y+h*.85,8,'#8cffb6');txt('V/S '+Math.round(s.vs*197),x+w-5,y+h*.73,8,'#d9f9e0','right');txt('FUEL 76%',x+w-5,y+h*.85,8,'#d9f9e0','right')}
function paintCockpit(){if(view!==0)return;let w=innerWidth,h=innerHeight;g.setTransform(c.width/w,0,0,c.height/h,0,0);g.clearRect(0,0,w,h);const portrait=w<h;const panelY=h*(portrait?.53:.53),bottom=h,edge=h*.025;
 // Layered windshield liner, angled mullions, sun visors and glare shield.
 let topGrad=g.createLinearGradient(0,0,0,h*.14);topGrad.addColorStop(0,'#202d35');topGrad.addColorStop(.65,'#495c68');topGrad.addColorStop(1,'#1b2931');
 path([[0,0],[w,0],[w,h*.10],[w*.86,h*.045],[w*.61,h*.03],[w*.39,h*.03],[w*.14,h*.045],[0,h*.10]],topGrad,'#0d1a20',2);
 let pillarGrad=g.createLinearGradient(0,0,w,0);pillarGrad.addColorStop(0,'#1a232b');pillarGrad.addColorStop(.11,'#74828a');pillarGrad.addColorStop(.22,'#3d4e57');pillarGrad.addColorStop(.8,'#4a5b62');pillarGrad.addColorStop(.9,'#77848a');pillarGrad.addColorStop(1,'#18262d');
 path([[0,h*.055],[w*.051,h*.05],[w*.167,panelY-edge],[w*.107,panelY],[0,panelY+h*.05]],pillarGrad,'#141e25',2);path([[w,h*.055],[w*.949,h*.05],[w*.833,panelY-edge],[w*.893,panelY],[w,panelY+h*.05]],pillarGrad,'#141e25',2);
 path([[w*.655,h*.026],[w*.682,h*.026],[w*.701,panelY],[w*.644,panelY]],'#374953','#101b22',2);line(w*.658,h*.03,w*.65,panelY,'#90a0a6',2);
 const glare=g.createLinearGradient(0,panelY-15,0,panelY+30);glare.addColorStop(0,'#2d3940');glare.addColorStop(.25,'#54646b');glare.addColorStop(.55,'#101a20');glare.addColorStop(1,'#303e46');
 path([[0,panelY-6],[w*.12,panelY-18],[w*.38,panelY-22],[w*.62,panelY-22],[w*.88,panelY-18],[w,panelY-6],[w,panelY+38],[0,panelY+38]],glare,'#111b21',2);
 // Backlit autopilot panel and segmented knobs.
 const fs=Math.max(7,Math.min(10,w/65)), aw=Math.min(w*.50,410), ax=(w-aw)/2,ay=panelY-12,ah=portrait?35:28;
 rect(ax,ay,aw,ah,'#4b585f','#0e1a1f',3);
 const auto=[['SPD',Math.round(state.v*1.94384)],['HDG',String(Math.round(deg(state.h))%360).padStart(3,'0')],['ALT',Math.round((state.y-3.31)*3.28)],['V/S',Math.round(state.vs*197)]];
 auto.forEach((a,i)=>{let cw=aw/4,xx=ax+cw*i+4;txt(a[0],xx+cw*.4,ay+5,fs*.8,'#d2d9d9','center');rect(xx,ay+10,cw*.67,11,'#111b19','#89958f',1);txt(a[1],xx+cw*.335,ay+15,fs,'#ffd295','center',true);g.beginPath();g.arc(xx+cw*.81,ay+19,4.6,0,Math.PI*2);g.fillStyle='#a4b0b2';g.fill();g.strokeStyle='#27333b';g.stroke();line(xx+cw*.81,ay+16,xx+cw*.81,ay+19,'#333',1)});
 let panelGrad=g.createLinearGradient(0,panelY+22,0,bottom);panelGrad.addColorStop(0,'#64717a');panelGrad.addColorStop(.24,'#414e57');panelGrad.addColorStop(1,'#1f2b33');path([[0,panelY+25],[w,panelY+25],[w,bottom],[0,bottom]],panelGrad,'#111c23',2);
 const iy=panelY+ah+12,avail=Math.max(66,Math.min(h*.24,bottom-iy-(portrait?58:65))),gap=portrait?9:16,sw=Math.min(portrait?w*.275:w*.17,avail*1.4),count=portrait?3:5,total=count*sw+(count-1)*gap,start=(w-total)/2;
 pfd(start,iy,sw,avail,state);nd(start+sw+gap,iy,sw,avail,state);engineDisplay(start+2*(sw+gap),iy,sw,avail,state);if(!portrait){nd(start+3*(sw+gap),iy,sw,avail,state);pfd(start+4*(sw+gap),iy,sw,avail,state)}
 // Physical console surface, fasteners, trim labels, switches and throttle head.
 const py=iy+avail+12;path([[w*.36,py],[w*.64,py],[w*.75,h],[w*.25,h]],'#28373e','#71818a',2);
 for(let i=0;i<9;i++){let cx=w*.3+i*w*.05;rect(cx-4,py+8,8,10,i%3===0?'#6b9a89':'#101a1d','#728086',1);line(cx-2,py+13,cx+2,py+13,'#c9d1cd')}
 for(let i=0;i<2;i++){let xx=w*.475+i*w*.05;rect(xx-5,py+21,10,Math.max(6,h-py-18),'#10171c','#77828a');let yy=Math.min(h-9,py+23+(1-state.thr)*Math.max(0,h-py-36));rect(xx-10,yy,20,8,'#acb5b8','#263138',3)}
 for(const xx of [w*.10,w*.90]){rect(xx-22,py+7,44,13,'#222e36','#78838a');txt('COM 1',xx,py+13,8,'#dbd6a0','center')}
}
function render(t){const s=state,h=s.h,front=new T.Vector3(Math.sin(h),0,-Math.cos(h)),right=new T.Vector3(Math.cos(h),0,Math.sin(h));jet.position.set(s.x,s.y,s.z);jet.rotation.order='YXZ';jet.rotation.set(s.p,-h,s.r,'YXZ');jet.userData.wheels.visible=s.gear;jet.visible=view!==0;
 if(view===0){camera.position.set(s.x,s.y+1.38,s.z);camera.position.addScaledVector(front,14.4);let dir=front.clone().multiplyScalar(Math.cos(s.p-rad(10))).add(new T.Vector3(0,Math.sin(s.p-rad(10)),0));camera.up.set(Math.sin(s.r)*Math.cos(h),Math.cos(s.r),Math.sin(s.r)*Math.sin(h));camera.lookAt(camera.position.clone().add(dir))}
 else if(view===1){camera.up.set(0,1,0);camera.position.set(s.x,s.y+13,s.z);camera.position.addScaledVector(front,-45);camera.lookAt(jet.position.clone().addScaledVector(front,12))}
 else if(view===2){camera.up.set(0,1,0);camera.position.set(s.x,s.y+7,s.z);camera.position.addScaledVector(right,36);camera.position.addScaledVector(front,-8);camera.lookAt(jet.position.clone().addScaledVector(front,6))}
 else{camera.up.set(0,0,-1);camera.position.set(s.x,s.y+(s.ground?108:85),s.z);camera.lookAt(jet.position)}
 sky.position.copy(camera.position);water.material.uniforms.time.value=t*.001;vehicles.forEach(({v,i})=>{let z=((t*.0025+i*145)%1330)-665;v.position.set(260+i%3*12,0,z);v.rotation.y=i%2?0:Math.PI});
 updateCruiseMap();renderer.render(scene,camera);paintCockpit();routeHud(t);const speed=Math.round(s.v*1.94384),alt=Math.max(0,Math.round((s.y-3.31)*3.28)),hdg=String(Math.round(deg(h))%360).padStart(3,'0');
 $('flightinfo').textContent='SPD  '+speed+' kt\nALT  '+alt+' ft\nHDG  '+hdg+'°\nV/S  '+Math.round(s.vs*197)+' ft/m\n'+(s.ground?'DI DARAT':'MENGUDARA');$('hudstrip').textContent=speed+' KT  •  '+alt+' FT  •  '+hdg+'°';$('message').textContent=paused&&started?'Penerbangan dijeda.':showMsg>0?msg:(routeSession?(routeSession.phase==='cruise'?'Jelajah satelit • NASA Blue Marble':((routeSession.phase==='departure'?routeSession.from:routeSession.to)[0]+' • '+(routeSession.phase==='departure'?routeSession.from:routeSession.to)[1])):(s.ground?'Landasan 36 / 18 • Bandara Pesisir':'Penerbangan bebas • Bandara Pesisir'));$('power').textContent=Math.round(s.thr*100)+'%';$('throttle').value=Math.round(s.thr*100)}
function loop(t){requestAnimationFrame(loop);const dt=clamp((t-last)/1000,0,.12);last=t;acc+=dt;while(acc>=1/60){sim(1/60);acc-=1/60}if(t-lastFrame<28)return;lastFrame=t;render(t)}
document.querySelectorAll('[data-mission]').forEach(b=>b.addEventListener('click',()=>start(b.dataset.mission)));
document.querySelectorAll('[data-hold]').forEach(b=>{const k=b.dataset.hold;b.addEventListener('pointerdown',e=>{e.preventDefault();held.add(k);b.setPointerCapture(e.pointerId);b.classList.add('on')});for(const type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,()=>{held.delete(k);b.classList.remove('on')})});
for(const id of ['gear','flaps','assist','brake','view'])$(id).addEventListener('click',()=>action(id));
$('throttle').addEventListener('input',e=>{state.thr=Number(e.target.value)/100;$('power').textContent=e.target.value+'%'});
$('weather').addEventListener('click',()=>setWeather((weather+1)%3));$('pause').addEventListener('click',togglePause);$('reset').addEventListener('click',()=>{if(routeSession){const r=R.route(routeSession.from,routeSession.to);beginRoute(r)}else start(mission)});
$('home').addEventListener('click',()=>{paused=true;held.clear();keys.clear();$('overlay').hidden=false;$('resume').hidden=!started});$('resume').addEventListener('click',()=>{$('overlay').hidden=true;paused=false;$('pause').textContent='Jeda'});
const km={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',a:'yawL',d:'yawR',w:'more',s:'less'};
window.addEventListener('keydown',e=>{let k=e.key.length===1?e.key.toLowerCase():e.key;if(km[k]){e.preventDefault();keys.add(km[k])}else if(!e.repeat){const a={g:'gear',f:'flaps',b:'brake',c:'view'}[k];if(a)action(a);else if(k==='Escape')togglePause()}});
window.addEventListener('keyup',e=>{let k=e.key.length===1?e.key.toLowerCase():e.key;keys.delete(km[k])});window.addEventListener('blur',()=>{held.clear();keys.clear()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&started){paused=true;held.clear();keys.clear();$('pause').textContent='Lanjut'}});
window.addEventListener('resize',()=>{if(renderer)resize()});$('scene').addEventListener('webglcontextlost',e=>{e.preventDefault();paused=true;$('err').textContent='Grafis 3D dihentikan perangkat. Muat ulang simulator untuk melanjutkan.';$('err').hidden=false});
try{init()}catch(e){console.error(e);$('err').hidden=false}
})();
