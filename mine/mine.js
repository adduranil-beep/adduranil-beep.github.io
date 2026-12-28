/* Coalworks: offline original procedural 3D scene, game controls, no real mine operations. */
'use strict';
(()=>{
 const T=THREE,W=MineWorld,$=id=>document.getElementById(id),K=W.keys,clamp=W.clamp,lerp=W.lerp,D=Math.PI/180;
 const rnd=(x,z)=>W.hash(x,z);
 let s=W.create();try{s=W.load(localStorage.getItem('coalworks-shift-v1'))}catch{}
 let scene,renderer,camera,sun,hemi,sky,water,rainMesh,clouds=[],models={},art={},trucks=[],marks=[],paused=true,started=false,view=0,zoom=1,orbit=-.72,last=0,drawAt=0,saveAt=0,uiAt=0,camReady=false,held=new Set(),pointer=null;
 let floorMap=null,toolTime=0,weatherBefore=null,raf=0,quality=1;
 const mats={},geos={},vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
 function mat(name,color,rough=.75,metal=.05,extra={}){return mats[name]||(mats[name]=new T.MeshStandardMaterial({color,roughness:rough,metalness:metal,...extra}))}
 const boxGeo=()=>geos.box||(geos.box=new T.BoxGeometry(1,1,1)),cylGeo=()=>geos.cyl||(geos.cyl=new T.CylinderGeometry(1,1,1,20)),sphereGeo=()=>geos.sphere||(geos.sphere=new T.SphereGeometry(1,18,12));
 function mesh(parent,geometry,material,x,y,z,sx=1,sy=1,sz=1){const m=new T.Mesh(geometry,material);m.position.set(x,y,z);m.scale.set(sx,sy,sz);parent.add(m);m.castShadow=false;m.receiveShadow=true;return m}
 function box(p,m,x,y,z,a,b,c){return mesh(p,boxGeo(),m,x,y,z,a,b,c)}
 function cyl(p,m,x,y,z,r,l,axis='y',r2=r){let g=r===r2?cylGeo():new T.CylinderGeometry(r2,r,l,20);const o=mesh(p,g,m,x,y,z,r===r2?r:1,r===r2?l:1,r===r2?r:1);if(axis==='x')o.rotation.z=Math.PI/2;else if(axis==='z')o.rotation.x=Math.PI/2;return o}
 function globe(p,m,x,y,z,a,b,c){return mesh(p,sphereGeo(),m,x,y,z,a,b,c)}
 function group(p,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);p.add(g);return g}
 function beam(p,m,a,b,width=.12,depth=width){const d=vec(...b).sub(vec(...a)),g=box(p,m,...vec(...a).addScaledVector(d,.5).toArray(),width,d.length(),depth);g.quaternion.setFromUnitVectors(vec(0,1,0),d.normalize());return g}
 function rod(p,m,a,b,r=.065){const d=vec(...b).sub(vec(...a)),g=cyl(p,m,...vec(...a).addScaledVector(d,.5).toArray(),r,d.length());g.quaternion.setFromUnitVectors(vec(0,1,0),d.normalize());return g}
 const Y=()=>mat('yellow',0xf0a328,.65,.15),Yd=()=>mat('darkyellow',0xb4711a,.75,.16),steel=()=>mat('steel',0x555e60,.48,.45),dark=()=>mat('dark',0x252c2e,.78,.15),rubber=()=>mat('rubber',0x1b2021,.93),glass=()=>mat('glass',0x315565,.25,.25),chrome=()=>mat('chrome',0x9fadb0,.28,.75),coalMat=()=>mat('coal',0x24252a,.95,.02),white=()=>mat('white',0xd4e3e1,.66,.1);
 function lights(p,x,y,z,front=true){const m=mat(front?'lamp':'tail',front?0xffefc1:0xab2520,.3,.1,{emissive:front?0xffcd65:0x661000,emissiveIntensity:.25});box(p,m,x,y,z,.32,.24,.07)}
 function rail(p,a,b){rod(p,steel(),a,b,.035)}
 function cab(p,x,y,z,w=1.15,h=1.65,l=1.4){
  const g=group(p,x,y,z);box(g,Yd(),0,-h*.39,0,w,h*.22,l);box(g,glass(),0,0,0,w*.92,h*.73,l*.91);box(g,Y(),0,h*.48,0,w*1.08,.16,l*1.06);
  for(const xx of [-1,1])for(const zz of [-1,1])beam(g,dark(),[xx*w*.48,-h*.38,zz*l*.48],[xx*w*.48,h*.44,zz*l*.48],.085);
  for(const xx of [-1,1]){beam(g,Yd(),[xx*w*.49,-h*.28,-l*.48],[xx*w*.49,-h*.28,l*.48],.10);box(g,chrome(),xx*w*.51,-.05,l*.14,.035,.08,.26)}
  beam(g,dark(),[-w*.48,h*.10,-l*.49],[w*.48,h*.10,-l*.49],.055);
  rod(g,dark(),[-w*.58,h*.05,-l*.20],[-w*.83,h*.28,-l*.42],.04);box(g,dark(),-w*.86,h*.28,-l*.43,.14,.34,.22);
  box(g,steel(),0,-h*.55,l*.15,w*.78,.13,l*.82);box(g,Yd(),w*.57,-h*.70,l*.10,.42,.12,.65);
  lights(g,0,h*.48,-l*.42);return g
 }
 function vents(p,x,y,z,w,h){box(p,dark(),x,y,z,w,h,.09);for(let i=0;i<6;i++)box(p,steel(),x-w*.42+w*.17*i,y,z-.055,.047,h*.83,.055)}
 function wheel(p,x,y,z,r,w=.55){const g=group(p,x,y,z);cyl(g,rubber(),0,0,0,r,w,'x');cyl(g,steel(),0,0,0,r*.56,w*1.03,'x');cyl(g,Yd(),0,0,0,r*.29,w*1.12,'x');
  const tread=new T.InstancedMesh(boxGeo(),dark(),16),o=new T.Object3D();for(let i=0;i<16;i++){const a=i*2*Math.PI/16;o.position.set(0,Math.cos(a)*r*.98,Math.sin(a)*r*.98);o.rotation.x=a;o.scale.set(w*.98,r*.09,r*.31);o.updateMatrix();tread.setMatrixAt(i,o.matrix)}g.add(tread);
  return g}
 function tracks(p,length=4.2,width=2.9){for(const sign of [-1,1]){const g=group(p,sign*width/2,.65,0);box(g,dark(),0,0,0,.67,1.10,length);box(g,steel(),0,.60,0,.73,.13,length);box(g,steel(),0,-.60,0,.73,.13,length);for(const z of [-length*.38,length*.38])cyl(g,dark(),0,0,z,.59,.66,'x');for(let i=0;i<5;i++)cyl(g,steel(),0,-.05,-length*.34+i*length*.17,.34,.73,'x');const links=new T.InstancedMesh(boxGeo(),steel(),30),o=new T.Object3D();for(let i=0;i<30;i++){const z=-length*.47+(i%15)*length*.067;o.position.set(0,i<15?.66:-.66,z);o.scale.set(.8,.10,.13);o.updateMatrix();links.setMatrixAt(i,o.matrix)}g.add(links)}}
 function bucket(p,w=2.2){const g=group(p);box(g,steel(),0,-.20,.02,w,.21,.88);box(g,dark(),0,.15,.38,w,.72,.16);for(const sign of [-1,1]){const side=box(g,steel(),sign*w*.48,.07,.02,.15,.64,.91);side.rotation.x=-.15}for(let i=0;i<6;i++)box(g,chrome(),-w*.42+i*w*.168,-.24,-.58,.13,.12,.38);return g}
 function loadPile(p,x,y,z,a,b,c){const m=mesh(p,new T.IcosahedronGeometry(1,1),coalMat(),x,y,z,a,b,c);m.rotation.y=1.7;return m}
 function machine(kind){const root=group(scene),body=group(root),wheels=[],m={root,body,wheels,kind};root.userData=m;
 if(kind==='excavator'){
  tracks(body,4.7,2.9);box(body,dark(),0,1.35,0,3.3,.38,3.8);cyl(body,steel(),0,1.65,0,1.15,.3);
  const turret=group(body,0,1.8,0);m.turret=turret;box(turret,Y(),0,.46,.76,2.85,1.10,2.8);box(turret,Yd(),0,.69,1.86,2.66,.70,.42);box(turret,dark(),0,.40,2.10,2.12,.40,.045);for(const side of [-1,1]){box(turret,Yd(),side*1.435,.52,.96,.06,.72,1.15);for(let i=0;i<5;i++)box(turret,dark(),side*1.48,.57,.57+i*.18,.04,.38,.055);box(turret,steel(),side*1.48,.44,.24,.05,.08,.30);box(turret,dark(),side*1.53,.15,-.72,.40,.09,.6);rail(turret,[side*1.38,1.0,-.55],[side*1.38,1.72,-.55]);rail(turret,[side*1.38,1.72,-.55],[side*1.38,1.72,.42])}vents(turret,0,.61,-.67,1.22,.63);cab(turret,-1.04,1.45,-.60,1.13,1.7,1.45);cyl(turret,dark(),.90,1.45,1.13,.15,.80);
  const boom=group(turret,.46,.95,-.68);m.boom=boom;beam(boom,Y(),[0,0,0],[0,1.40,-2.1],.52,.49);beam(boom,Y(),[0,1.40,-2.1],[0,1.25,-4.2],.42,.42);rod(boom,chrome(),[-.18,.02,.2],[-.18,1.25,-3.1],.10);rod(boom,dark(),[.20,.05,.25],[.20,.69,-1.7],.16);
  const stick=group(boom,0,1.25,-4.2);m.stick=stick;beam(stick,Y(),[0,0,0],[0,-.58,-2.65],.38,.38);rod(stick,chrome(),[.20,.1,.22],[.20,-.37,-2.2],.074);m.bucket=bucket(stick,1.64);m.bucket.position.set(0,-.65,-2.72);m.pile=loadPile(m.bucket,0,.15,.02,.65,.34,.35);
 }else if(kind==='truck'||kind==='water'){
  const waterMode=kind==='water',L=waterMode?7.2:9.0,r=waterMode?.83:1.21,ax=waterMode?1.30:1.72;
  box(body,dark(),0,r+0.25,0,waterMode?2.45:3.24,.56,L*.88);for(const zz of [-L*.29,L*.14,L*.35])for(const sign of [-1,1])wheels.push(wheel(body,sign*ax,r,zz,r,waterMode?.55:.79));
  box(body,Y(),0,r+.88,-L*.30,waterMode?2.30:3.08,1.25,L*.25);vents(body,0,r+.88,-L*.432,waterMode?1.85:2.60,0.82);
  const cx=waterMode?0:-.88;cab(body,cx,r+2.2,-L*.28,waterMode?2.05:1.50,1.58,1.68);box(body,steel(),0,r+.10,-L*.48,waterMode?2.7:3.56,.30,.24);for(const sign of [-1,1]){lights(body,sign*ax*.78,r+.6,-L*.445);lights(body,sign*ax*.78,r+.22,L*.46,false)}
  if(waterMode){const tank=group(body,0,r+1.42,.65);cyl(tank,mat('tank',0xc5d3cd,.53,.35),0,0,0,1.15,L*.60,'z');for(const z of [-1.65,1.65])cyl(tank,steel(),0,0,z,1.19,.14,'z');cyl(tank,dark(),0,1.24,0,.34,.14);rail(body,[-1.55,r+.75,-.9],[-1.55,r+.75,2.6]);box(body,Yd(),0,r+.44,3.2,2.5,.2,.28);m.spray=group(body,0,r+.35,L*.47);for(let i=0;i<7;i++){const q=mesh(m.spray,new T.ConeGeometry(.28,1.7,6),new T.MeshBasicMaterial({color:0x9edcf3,transparent:true,opacity:.26,depthWrite:false}),-1.25+i*.42,-.45,.5);q.rotation.x=-.9}}
  else{const bed=group(body,0,r+1.2,L*.34);m.bed=bed;const len=L*.69;box(bed,Yd(),0,0,-len*.46,3.45,.31,len);for(const sign of [-1,1]){const wall=box(bed,Y(),sign*1.71,.65,-len*.45,.18,1.33,len);wall.rotation.z=sign*.13;for(let z=-len*.88;z<0;z+=.96)box(bed,Yd(),sign*1.82,.66,z,.13,1.18,.13)}
   box(bed,Y(),0,.70,-len*.95,3.46,1.5,.22);box(bed,Yd(),0,.34,.04,3.45,.71,.16);m.pile=loadPile(bed,0,.63,-len*.45,1.48,.72,len*.43);rod(body,chrome(),[0,r+.36,.1],[0,r+1.25,-.9],.16)}
 }else if(kind==='loader'){
  for(const sign of [-1,1])for(const z of [-1.6,1.6])wheels.push(wheel(body,sign*1.45,1.0,z,1.0,.70));
  box(body,Yd(),0,1.29,0,2.55,.60,3.8);box(body,Y(),0,1.81,1.02,2.4,1.1,2.15);vents(body,0,1.93,2.12,1.76,.72);cab(body,0,2.75,.13,1.65,1.72,1.55);cyl(body,dark(),.85,2.65,1.12,.13,.64);
  m.lift=group(body,0,1.4,-.95);for(const sign of [-1,1]){beam(m.lift,Y(),[sign*.91,0,0],[sign*.91,.36,-2.48],.28,.31);rod(m.lift,chrome(),[sign*.58,-.19,.12],[sign*.58,.23,-1.98],.10)}
  m.bucket=bucket(m.lift,2.95);m.bucket.position.set(0,.19,-2.55);m.pile=loadPile(m.bucket,0,.18,.07,1.2,.34,.37);lights(body,-.96,2.12,-1.7);lights(body,.96,2.12,-1.7);
 }else if(kind==='dozer'){
  tracks(body,4.5,2.7);box(body,Y(),0,1.75,.0,2.64,1.03,4.09);box(body,Yd(),0,2.24,-1.05,2.35,.65,2.15);vents(body,0,2.22,-2.15,1.85,.50);cab(body,0,2.99,.70,1.65,1.82,1.53);cyl(body,dark(),.88,2.87,-.58,.12,.8);
  m.blade=group(body,0,.68,-2.59);const face=box(m.blade,steel(),0,.39,-.38,3.86,1.18,.21);face.rotation.x=-.14;box(m.blade,chrome(),0,-.16,-.47,4.0,.22,.36);for(const sign of [-1,1]){beam(m.blade,Yd(),[sign*1.26,.22,1.32],[sign*1.74,.16,-.35],.22);rod(m.blade,chrome(),[sign*.80,.75,.9],[sign*1.42,.43,-.34],.10)}
 }else if(kind==='grader'){
  for(const z of [-3.30,1.83,3.10])for(const sign of [-1,1])wheels.push(wheel(body,sign*1.16,.71,z,.71,.51));
  beam(body,Y(),[0,1.36,-3.65],[0,1.36,2.6],.60,.89);box(body,Y(),0,1.80,2.24,2.01,1.05,2.43);vents(body,0,1.84,3.48,1.53,.72);cab(body,0,2.73,.80,1.42,1.68,1.45);m.blade=group(body,0,.58,-.88);m.blade.rotation.y=.45;box(m.blade,steel(),0,.02,0,3.45,.65,.16);box(m.blade,chrome(),0,-.31,-.09,3.5,.12,.24);
  for(const sign of [-1,1])rod(body,chrome(),[sign*.52,1.47,-1.11],[sign*.99,.60,-.84],.08);lights(body,-.60,1.4,-3.62);lights(body,.60,1.4,-3.62);
 }else{
  for(const sign of [-1,1])wheels.push(wheel(body,sign*1.05,.88,1.45,.88,.64));m.drum=group(body,0,.83,-1.55);cyl(m.drum,chrome(),0,0,0,.83,2.62,'x');for(const sign of [-1,1])box(body,Yd(),sign*1.39,1.0,-1.43,.22,.8,1.0);box(body,Y(),0,1.44,.65,2.28,.79,2.9);cab(body,0,2.57,.5,1.52,1.68,1.47);box(body,Yd(),0,1.15,-1.4,2.85,.30,.17);vents(body,0,1.55,2.1,1.61,.65);
 }
 const beacon=cyl(body,mat('beacon',0xf5ba33,.32,.1,{emissive:0xff9b14,emissiveIntensity:.45}),0,kind==='truck'?4.95:kind==='excavator'?3.72:3.52,.72,.16,.23);m.beacon=beacon;
 const shadow=mesh(root,new T.CircleGeometry(1,28),new T.MeshBasicMaterial({color:0x1a1b17,transparent:true,opacity:.32,depthWrite:false}),0,.09,0,kind==='truck'?4:2.8,kind==='truck'?5.7:4,1);shadow.rotation.x=-Math.PI/2;m.shadow=shadow;
 return m}
 function applyModel(m,v,t){const k=m.kind;const ground=W.height(v.x,v.z);m.root.position.set(v.x,ground+.04,v.z);m.root.rotation.y=-v.h;
  const f=vec(Math.sin(v.h),0,-Math.cos(v.h)),r=vec(Math.cos(v.h),0,Math.sin(v.h));
  m.body.rotation.x=clamp(Math.atan2(W.height(v.x+f.x*1.4,v.z+f.z*1.4)-W.height(v.x-f.x*1.4,v.z-f.z*1.4),2.8),-.52,.52);
  m.body.rotation.z=clamp(Math.atan2(W.height(v.x+r.x*1.2,v.z+r.z*1.2)-W.height(v.x-r.x*1.2,v.z-r.z*1.2),2.4),-.4,.4);
  for(const w of m.wheels)w.rotation.x=-v.spin;if(m.drum)m.drum.rotation.x=-v.spin;
  if(m.turret){m.turret.rotation.y=v.swing;m.boom.rotation.x=lerp(-.52,.51,v.tool);m.stick.rotation.x=lerp(-.62,.50,v.tool);m.bucket.rotation.x=v.tilt}
  if(m.lift){m.lift.rotation.x=lerp(-.28,.75,v.tool);m.bucket.rotation.x=v.tilt}
  if(m.bed)m.bed.rotation.x=-Math.max(0,v.tilt)*.84;if(m.blade)m.blade.position.y=.48+v.tool*.60;
  if(m.pile){m.pile.visible=v.load>.1;m.pile.scale.y=(k==='truck'?.72:.34)*clamp(v.load/W.specs[k].capacity,.12,1)}
  if(m.spray)m.spray.visible=v.work&&Math.abs(v.v)>.45&&v.load>0;
  m.beacon.material.emissiveIntensity=.3+.7*(Math.sin(t*.009)>0?1:0)
 }
 // Procedural mineral texture, terraced terrain and stratified seam geometry.
 function soilTexture(){const a=document.createElement('canvas');a.width=a.height=128;const c=a.getContext('2d'),im=c.createImageData(128,128);for(let y=0;y<128;y++)for(let x=0;x<128;x++){const n=rnd(x,y),v=Math.round(204+48*n-28*W.noise(x/8,y/6)),i=(y*128+x)*4;im.data.set([v,v,v,255],i)}c.putImageData(im,0,0);const tex=new T.CanvasTexture(a);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(96,96);tex.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());return tex}
 function terrain(){const g=new T.PlaneGeometry(1560,1460,210,200);g.rotateX(-Math.PI/2);const p=g.attributes.position,colors=[],color=new T.Color(),sand=new T.Color(0x98673e),grass=new T.Color(0x365a29),rock=new T.Color(0x58493c),coal=new T.Color(0x14151a),road=new T.Color(0x8b6e50);
  for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),h=W.height(x,z),r=W.radius(x,z);p.setY(i,h);const slope=Math.hypot(W.height(x+1,z)-W.height(x-1,z),W.height(x,z+1)-W.height(x,z-1))/2,variation=W.noise(x/10,z/10)*.24+.87;
   color.copy(sand);if(r>375)color.lerp(grass,W.smooth(390,475,r)*.87);if(r<355){color.lerp(rock,clamp(slope*.8,0,.83));if(slope>.14){const strata=(h+57)%14.25;const seam=(strata>3&&strata<7.5)||strata>11.8;color.lerp(seam?coal:rock,clamp(slope*.98+(seam?.42:.15),0,.97));}if(h>-51&&h<-39||h>-29&&h<-23)color.lerp(coal,clamp(slope*.48+.12,0,.70));if(r<108&&z<-13)color.lerp(coal,.88+W.noise(x/7,z/7)*.1)}
   if(W.rampWeight(x,z)>.55||x>400&&Math.abs(z)<24)color.lerp(road,.87);if(x>410&&x<590&&Math.abs(z)<175)color.lerp(sand,.65);if(W.dist({x,z},W.zones.pond)<36)color.lerp(new T.Color(0x4e6555),.62);color.multiplyScalar(variation);colors.push(color.r,color.g,color.b)}
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();const m=new T.MeshStandardMaterial({vertexColors:true,map:soilTexture(),roughness:.98});const o=mesh(scene,g,m,0,0,0);o.receiveShadow=true;
 }
 function strip(path,width,material,offset=.12){const points=[],indices=[];for(let i=0;i<path.length;i++){const p=path[i],a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)],dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz)||1;for(const s of [-1,1]){const x=p.x+s*dz/n*width/2,z=p.z-s*dx/n*width/2;points.push(x,W.height(x,z)+offset,z)}if(i){const k=i*2;indices.push(k-2,k,k-1,k,k+1,k-1)}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setIndex(indices);g.computeVertexNormals();const mesh1=new T.Mesh(g,material);scene.add(mesh1);mesh1.receiveShadow=true}
 function roads(){const material=mat('road',0x86694b,.96,.03,{side:T.DoubleSide});const rut=mat('rut',0x604931,.95,.02,{side:T.DoubleSide});const path=[];for(let x=84;x<=540;x+=4)path.push({x,z:0});strip(path,32,material,.18);for(const z of [-9,-5,5,9])strip(path.map(p=>({x:p.x,z})),1.5,rut,.22);
  for(const z of [-19,19]){strip(path.map(p=>({x:p.x,z})),3.1,mat('berm',0x826346),.43);for(let x=100;x<415;x+=23){const y=W.height(x,z);box(scene,white(),x,y+.54,z,.23,1,.23);box(scene,Yd(),x,y+1.04,z,.30,.3,.30)}}
  for(const z of [-166,-82,55]){const a=[];for(let y=z<0?z:0;y<=(z<0?0:z);y+=4)a.push({x:510,z:y});strip(a,15,material,.16)}
 }
 function geology(){ const a=[];for(let i=0;i<85;i++){const x=30+(rnd(i,999)-.5)*55,z=-64+(rnd(i,993)-.5)*27,y=W.height(x,z),n=.6+rnd(i,9991)*2.35;a.push({x,y:y+n*.26,z,a:n,b:n*.43,c:n*.68,rot:i,rx:i*.8})}instanced(new T.IcosahedronGeometry(1,1),coalMat(),a)
 }
 function instanced(geo,matr,items){if(!items.length)return;const im=new T.InstancedMesh(geo,matr,items.length),o=new T.Object3D();items.forEach((p,i)=>{o.position.set(p.x,p.y,p.z);o.rotation.set(p.rx||0,p.rot||0,p.rz||0);o.scale.set(p.a,p.b,p.c);o.updateMatrix();im.setMatrixAt(i,o.matrix)});im.instanceMatrix.needsUpdate=true;scene.add(im);im.receiveShadow=true}
 function nature(){const trunks=[],leaves=[],leaves2=[],rocks=[],stones=[];for(let i=0;i<520;i++){const x=(rnd(i,11)-.5)*1460,z=(rnd(i,31)-.5)*1370;if(W.radius(x,z)<395||x>380&&Math.abs(z)<215)continue;const h=4+rnd(i,43)*7,y=W.height(x,z);trunks.push({x,y:y+h*.26,z,a:.34,b:h*.58,c:.34});leaves.push({x,y:y+h*.69,z,a:h*.37,b:h*.45,c:h*.32,rot:i});leaves2.push({x:x+h*.15,y:y+h*.83,z:z-h*.13,a:h*.24,b:h*.29,c:h*.22,rot:i})}
  instanced(cylGeo(),mat('bark',0x674d34),trunks);instanced(new T.IcosahedronGeometry(1,1),mat('leaf',0x43663e),leaves);instanced(new T.IcosahedronGeometry(1,1),mat('leaf2',0x638050),leaves2);
  for(let i=0;i<620;i++){const x=(rnd(i,105)-.5)*780,z=(rnd(i,145)-.5)*660;if(W.rampWeight(x,z)>.25||W.dist({x,z},W.zones.pond)<26||K.some(k=>W.dist({x,z},W.specs[k].spawn)<13))continue;const y=W.height(x,z),n=.25+2.4*rnd(i,23);rocks.push({x,y:y+n*.2,z,a:n,b:n*.46,c:n*.72,rot:i,rx:i*.3});if(i%4===0)stones.push({x:x+1.5,y:y+.33,z,a:n*.36,b:n*.24,c:n*.42,rot:i})}
  instanced(new T.IcosahedronGeometry(1,0),mat('rock',0x736354),rocks);instanced(new T.IcosahedronGeometry(1,1),coalMat(),stones)
 }
 function building(x,z,w,l,h,color){const g=group(scene,x,W.height(x,z),z);box(g,mat('wall'+color,color),0,h*.5,0,w,h,l);box(g,mat('roof',0x45595d,.6,.35),0,h+.25,0,w+1,.5,l+1);for(let i=-w*.37;i<w*.45;i+=3){box(g,glass(),i,h*.66,-l/2-.04,1.5,1.04,.08)}box(g,dark(),0,h*.36,l/2+.06,w*.37,h*.70,.12);return g}
 function stockpile(x,z,amount){const g=group(scene,x,W.height(x,z),z);const pile=mesh(g,new T.ConeGeometry(1,1,16,4),coalMat(),0,2,0,20,5,17);pile.rotation.y=.5;for(let i=0;i<15;i++){const a=i*2.4,rr=12*rnd(i,77);loadPile(g,Math.sin(a)*rr,1.1+1.7*rnd(i,31),Math.cos(a)*rr,2.5,1.4,2.3)}return g}
 function facilities(){
  stockpile(467,-95,140);stockpile(450,-130,70);box(scene,steel(),551,W.height(551,-161)+1.5,-161,14,3,9);building(555,-195,28,22,7,0xbfc2b2);building(486,-192,20,14,4.5,0xa4aeaa);building(548,102,24,20,5,0xbfb7a0);
  // Crusher hopper, screens and raised belt to stockpile.
  const g=group(scene,521,W.height(521,66),66);for(const x of [-5,5])for(const z of [-4,4])box(g,steel(),x,3.6,z,.35,7.2,.35);box(g,steel(),0,6.5,0,12,1.3,10);
  const hopper=mesh(g,new T.CylinderGeometry(6,2.4,4.7,4,1),mat('hopper',0x697679,.65,.32),0,9.2,0);hopper.rotation.y=Math.PI/4;box(g,coalMat(),0,11.7,0,7.4,.13,7.4);box(g,Yd(),0,3.6,0,4,4.3,4.5);
  const a=[519,W.height(519,65)+6,65],b=[475,W.height(475,-22)+13,-22];beam(scene,steel(),a,b,2.5,.85);for(let i=0;i<10;i++){const u=i/9,X=lerp(a[0],b[0],u),Z=lerp(a[2],b[2],u),Y=lerp(a[1],b[1],u);box(scene,dark(),X,Y+.48,Z,2.85,.14,.9);if(i%3===0)box(scene,steel(),X,(W.height(X,Z)+Y)*.5,Z,.42,Y-W.height(X,Z),.42)}
  for(let i=0;i<3;i++){const x=546+i*5,z=-140;const y=W.height(x,z);cyl(scene,mat('tank2',0xc0c9b9,.55,.26),x,y+2.6,z,2.2,5.2);cyl(scene,Yd(),x,y+5.25,z,2.3,.25)}
  const pond=mesh(scene,new T.CircleGeometry(25,48),new T.MeshStandardMaterial({color:0x33838a,metalness:.3,roughness:.27,transparent:true,opacity:.88,side:T.DoubleSide}),W.zones.pond.x,W.height(W.zones.pond.x,W.zones.pond.z)+1.05,W.zones.pond.z);pond.rotation.x=-Math.PI/2;water=pond;
  // Visual work benches and signs.
  for(const [name,z] of Object.entries(W.zones)){if(name==='pond')continue;const y=W.height(z.x,z.z),geo=new T.RingGeometry(z.r*.92,z.r*.94,48);geo.rotateX(-Math.PI/2);const points=geo.attributes.position;for(let i=0;i<points.count;i++)points.setY(i,W.height(z.x+points.getX(i),z.z+points.getZ(i))-y+.62);geo.computeVertexNormals();const m=mesh(scene,geo,new T.MeshBasicMaterial({color:0xf2c666,transparent:true,opacity:.12,side:T.DoubleSide,depthWrite:false}),z.x,y,z.z);marks.push({name,m,z});}
  for(const pos of [[410,35],[525,-166],[500,55],[95,20]]){const [x,z]=pos,y=W.height(x,z);cyl(scene,steel(),x,y+4.7,z,.13,9.4);box(scene,white(),x,y+9.4,z,1.20,.34,.60)}
 }
 function skyDome(){const mesh1=new T.Mesh(new T.SphereGeometry(1250,32,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{top:{value:new T.Color(0x4d93c4)},horizon:{value:new T.Color(0xd5e1d4)},sunDir:{value:vec(.45,.8,.2)}},vertexShader:'varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 v; uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; void main(){vec3 d=normalize(v);float h=smoothstep(-.03,.9,d.y);vec3 c=mix(horizon,top,h);float s=max(0.,dot(d,normalize(sunDir)));c+=vec3(1.,.74,.37)*(.45*pow(s,30.)+.8*pow(s,500.));gl_FragColor=vec4(c,1.);}'}));scene.add(mesh1);sky=mesh1;
 const ca=document.createElement('canvas');ca.width=128;ca.height=64;const c=ca.getContext('2d');for(let i=0;i<17;i++){const x=18+rnd(i,4)*94,y=18+rnd(i,91)*27,r=14+rnd(i,15)*14,g=c.createRadialGradient(x,y,1,x,y,r);g.addColorStop(0,'rgba(255,255,255,.72)');g.addColorStop(.35,'rgba(242,246,244,.42)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)}const tex=new T.CanvasTexture(ca);
 for(let i=0;i<24;i++){const spr=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,opacity:.88,depthWrite:false}));spr.position.set((rnd(i,2)-.5)*1680,105+rnd(i,9)*120,(rnd(i,45)-.5)*1600);spr.scale.set(130+rnd(i,66)*210,58+rnd(i,69)*48,1);scene.add(spr);clouds.push(spr)}
 }
 function init(){renderer=new T.WebGLRenderer({canvas:$('scene'),antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.45));renderer.outputEncoding=T.sRGBEncoding;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.84;scene=new T.Scene();scene.fog=new T.FogExp2(0xc4d0c7,.00165);camera=new T.PerspectiveCamera(61,innerWidth/innerHeight,.09,2500);
  hemi=new T.HemisphereLight(0xddefff,0x594030,1.15);scene.add(hemi);sun=new T.DirectionalLight(0xffe1b7,1.55);sun.position.set(140,180,-95);scene.add(sun);scene.add(sun.target);
  skyDome();terrain();roads();geology();nature();facilities();for(const k of K)models[k]=machine(k);
  // Two decorative autonomous haul trucks, separated across the haul lanes.
  for(let i=0;i<2;i++){const m=machine('truck');trucks.push({m,t:i*.52});}
  resize();render(performance.now(),0);raf=requestAnimationFrame(loop)
 }
 function resize(){renderer?.setSize(innerWidth,innerHeight,false);if(camera){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()}const fx=$('fx');fx.width=Math.round(innerWidth*Math.min(devicePixelRatio||1,1.3));fx.height=Math.round(innerHeight*Math.min(devicePixelRatio||1,1.3));floorMap=null}
 function map(t,v){const canv=$('map'),w=canv.clientWidth,h=canv.clientHeight;if(!w||!h)return;const pixel=Math.min(devicePixelRatio||1,1.5);if(canv.width!==Math.round(w*pixel)||canv.height!==Math.round(h*pixel)){canv.width=Math.round(w*pixel);canv.height=Math.round(h*pixel);floorMap=null}const c=canv.getContext('2d');c.setTransform(pixel,0,0,pixel,0,0);
 const scale=Math.min(w/1280,h/1180),cx=w*.50,cy=h*.5,X=x=>cx+x*scale,Z=z=>cy+z*scale;
 if(!floorMap){floorMap=document.createElement('canvas');floorMap.width=w;floorMap.height=h;const a=floorMap.getContext('2d');for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2){const xx=(x-cx)/scale,zz=(y-cy)/scale,e=W.height(xx,zz),r=W.radius(xx,zz);a.fillStyle=r<350?'hsl(28 22% '+clamp(31+e*.19,16,42)+'%)':'hsl(96 19% '+clamp(30+e*.13,28,50)+'%)';a.fillRect(x,y,2,2)}a.strokeStyle='#d3b58a';a.lineWidth=2.5;a.beginPath();a.moveTo(X(83),Z(0));a.lineTo(X(540),Z(0));a.stroke();a.fillStyle='#5593a0';a.beginPath();a.arc(X(-70),Z(48),3.5,0,Math.PI*2);a.fill()}
 c.drawImage(floorMap,0,0,w,h);const target=W.target(s);for(const z of Object.values(W.zones)){if(z===W.zones.pond)continue;c.strokeStyle=z===target?'#fee39e':'#cdd4b0aa';c.beginPath();c.arc(X(z.x),Z(z.z),z===target?3.5:2,0,Math.PI*2);c.stroke()}
 for(const k of K){const a=s.vehicles[k];c.fillStyle=k===s.active?'#fff':'#ffd067';c.fillRect(X(a.x)-1,Z(a.z)-1,3,3)}
 c.save();c.translate(X(v.x),Z(v.z));c.rotate(v.h);c.fillStyle='white';c.beginPath();c.moveTo(0,-6);c.lineTo(4,5);c.lineTo(0,3);c.lineTo(-4,5);c.closePath();c.fill();c.restore();c.fillStyle='#fff';c.font='9px sans-serif';c.fillText('N ↑',4,10)
 }
 function ui(t,v){if(t-uiAt<200)return;uiAt=t;const a=W.specs[s.active],z=W.target(s);$('vehicle-name').textContent=a.label.toUpperCase();$('speed').textContent=Math.round(Math.abs(v.v)*3.6);$('load').textContent=a.capacity?v.load.toFixed(1):'—';$('load-unit').textContent=s.active==='water'?'m³':'t';$('fuel').textContent=Math.round(v.fuel);const hr=Math.floor(s.time),min=Math.floor(s.time%1*60);$('clock').textContent=String(hr).padStart(2,'0')+':'+String(min).padStart(2,'0');$('delivered').textContent='Produksi '+Math.round(s.delivered)+' / 180 t';$('progress-text').textContent=W.progress(s)+'%';$('progress-bar').style.width=W.progress(s)+'%';$('target-label').textContent=z.label+' · '+Math.round(W.dist(v,z))+' m';$('map-dist').textContent=Math.round(W.dist(v,z))+' m';$('notice').textContent=s.noticeTime>0?s.notice:a.desc+' • '+(W.dist(v,z)<=z.r?'Di zona':'Ikuti peta');$('tool-label').textContent=a.tool;for(const id of ['swing-left','swing-right'])$(id).hidden=s.active!=='excavator';$('curl').textContent=s.active==='truck'?'BAK TURUN':s.active==='water'?'SPRAY TURUN':'TUTUP';$('dump').textContent=s.active==='truck'?'BAK NAIK':s.active==='water'?'SPRAY NAIK':'BUKA';$('tool-value').textContent=Math.round(v.tool*100)+'%';$('action').textContent=({excavator:v.load?'MUAT KE TITIK MUAT':'GALI BATUBARA',truck:v.load?'BONGKAR / ANGKUT':'ISI BAK',loader:v.load?'BONGKAR':'AMBIL STOCKPILE',dozer:v.work?'BLADE OFF':'BLADE ON',grader:v.work?'GRADING OFF':'GRADING ON',water:v.work?'SPRAY OFF':'SPRAY / ISI AIR',compactor:v.work?'DRUM OFF':'PADATKAN'})[s.active];$('action').classList.toggle('on',v.work);$('weather').textContent=({clear:'CERAH',rain:'HUJAN',mist:'KABUT'})[s.weather];map(t,v)
 }
 function render(t,dt){const v=s.vehicles[s.active],angle=(s.time-6)/24*Math.PI*2,day=clamp(Math.sin(angle)*1.5+.15,.06,1),rain=s.weather==='rain',mist=s.weather==='mist';
  sun.position.set(Math.cos(angle)*220,Math.max(15,Math.sin(angle)*260),-95);sun.intensity=day*(rain?.55:mist?.75:1)*1.23;hemi.intensity=.18+day*(rain?.55:.72);sun.color.set(day<.4?0xffb884:0xffe9ce);
  sky.material.uniforms.top.value.set(rain?0x667982:mist?0x98acb1:0x367eb4).multiplyScalar(.18+day*.82);sky.material.uniforms.horizon.value.set(rain?0xb5c1c4:mist?0xc2d0c8:0xe0e7cd).multiplyScalar(.25+day*.75);sky.material.uniforms.sunDir.value.copy(sun.position).normalize();scene.fog.color.copy(sky.material.uniforms.horizon.value);scene.fog.density=rain?.0033:mist?.005:.0015;
  for(let i=0;i<clouds.length;i++){const c=clouds[i];c.position.x+=dt*(rain?3:1.1);if(c.position.x>850)c.position.x=-850;c.material.opacity=day*(rain?.95:.72);c.material.color.set(rain?0x7d878e:0xffffff)}
  for(const k of K){const q=s.vehicles[k];models[k].root.visible=k===s.active||W.dist(q,v)<290;applyModel(models[k],q,t)}
  for(let i=0;i<trucks.length;i++){const a=trucks[i],q=((s.elapsed/94+a.t)%1+1)%1,go=q<.5,u=go?q*2:(1-q)*2;const vv={x:lerp(110,495,u),z:go?12:-12,h:go?Math.PI/2:Math.PI*1.5,spin:s.elapsed*5,load:go?70:0,tilt:0,tool:0,swing:0};a.m.root.visible=W.dist(v,vv)<330&&W.dist(v,vv)>13;applyModel(a.m,vv,t)}
  for(const m of marks)m.m.material.opacity=m.z===W.target(s)?.68:.12;
  const y=W.height(v.x,v.z),heading=v.h+orbit,dist=(s.active==='truck'?18:15.5)*zoom,high=(s.active==='truck'?8.8:7.8)*zoom;
  const portrait=innerWidth<innerHeight?1.16:1,dp=dist*portrait;let pos,aim=vec(v.x,y+2.2,v.z);
  if(view===1){const front=vec(Math.sin(v.h),0,-Math.cos(v.h)),right=vec(Math.cos(v.h),0,Math.sin(v.h)),eyeH=s.active==='truck'?3.5:3.05;pos=vec(v.x,y+eyeH,v.z).addScaledVector(front,.80).addScaledVector(right,s.active==='excavator'?-1.02:0);aim=pos.clone().addScaledVector(front,35);aim.y-=3;models[s.active].root.visible=false}
  else if(view===2){pos=vec(v.x+Math.sin(heading)*dp*.35,y+125*zoom,v.z+Math.cos(heading)*dp*.35);aim.y=y}
  else{pos=vec(v.x-Math.sin(heading)*dp,y+high,v.z+Math.cos(heading)*dp);pos.y=Math.max(pos.y,W.height(pos.x,pos.z)+2.2)}
  if(!camReady){camera.position.copy(pos);camReady=true}else camera.position.lerp(pos,Math.max(.10,1-Math.exp(-dt*5)));camera.lookAt(aim);sky.position.copy(camera.position);
  renderer.render(scene,camera);fx(t,v,rain,mist);ui(t,v);
 }
 function fx(t,v,rain,mist){const a=$('fx'),c=a.getContext('2d'),w=a.width,h=a.height;c.clearRect(0,0,w,h);if(rain){c.strokeStyle='rgba(204,231,241,.27)';c.lineWidth=1;for(let i=0;i<105;i++){const x=(rnd(i,51)*w+t*.31*(i%3+1))%w,y=(rnd(i,74)*h+t*.72*(i%4+1))%h;c.beginPath();c.moveTo(x,y);c.lineTo(x-8,y+18+rnd(i,64)*15);c.stroke()}}else if(Math.abs(v.v)>1&&view!==1){for(let i=0;i<11;i++){const x=w*.5+Math.sin(i*2.7+t*.0007)*w*.19,y=h*.64+(i%4)*h*.029,r=13+(i%5)*12,g=c.createRadialGradient(x,y,1,x,y,r);g.addColorStop(0,'rgba(171,143,100,'+(s.dust/1200)+')');g.addColorStop(1,'rgba(171,143,100,0)');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)}}if(mist){c.fillStyle='rgba(184,204,201,.08)';c.fillRect(0,0,w,h)}if(view===1){const l=w*.11,r=w*.89,y=h*.70;c.fillStyle='#1e2b2de8';c.beginPath();c.moveTo(0,h);c.lineTo(l,y);c.lineTo(r,y);c.lineTo(w,h);c.fill();c.fillStyle='#435457';c.fillRect(l,y,w*.78,h*.025);c.fillStyle='#162126';c.fillRect(w*.38,y+h*.027,w*.24,h*.09);c.fillStyle='#eec675';c.font=Math.max(12,w*.016)+'px monospace';c.textAlign='center';c.fillText(Math.round(Math.abs(v.v)*3.6)+' km/h  •  BBM '+Math.round(v.fuel)+'%',w*.5,y+h*.080);c.strokeStyle='#273538';c.lineWidth=w*.025;c.beginPath();c.moveTo(w*.08,0);c.lineTo(w*.19,y);c.moveTo(w*.92,0);c.lineTo(w*.81,y);c.stroke()}}
 function input(){const h=k=>held.has(k)?1:0;return{drive:h('forward')-h('back'),steer:h('right')-h('left'),tool:h('raise')-h('lower'),tilt:h('dump')-h('curl'),swing:h('swingR')-h('swingL'),brake:h('brake')}}
 function loop(t){raf=requestAnimationFrame(loop);const dt=Math.min(.08,(t-(last||t))/1000);last=t;if(!paused&&started)W.update(s,dt,input());if(t-drawAt<32)return;drawAt=t;render(t,dt);audioTick();if(started&&t-saveAt>9000){saveAt=t;persist()}}
 // Original procedural diesel/ambient sound; no recordings or music.
 let audio=null,audioEnabled=true;
 function audioStart(){try{if(!audio){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;const ac=new AC(),master=ac.createGain(),motor=ac.createOscillator(),harm=ac.createOscillator(),mix=ac.createGain(),hf=ac.createBiquadFilter(),noise=ac.createBufferSource(),nf=ac.createBiquadFilter(),ng=ac.createGain();master.gain.value=0;mix.gain.value=.19;motor.type='triangle';harm.type='sawtooth';hf.type='lowpass';hf.frequency.value=125;const buf=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate),x=buf.getChannelData(0);let old=0;for(let i=0;i<x.length;i++){old=.82*old+.18*(Math.random()*2-1);x[i]=old}noise.buffer=buf;noise.loop=true;nf.type='lowpass';nf.frequency.value=240;ng.gain.value=.22;motor.connect(mix);harm.connect(hf);hf.connect(mix);mix.connect(master);noise.connect(nf);nf.connect(ng);ng.connect(master);master.connect(ac.destination);motor.start();harm.start();noise.start();audio={ac,master,motor,harm,hf,nf,ng}}if(audio.ac.state==='suspended')void audio.ac.resume()}catch{}}
 function audioTick(){if(!audio)return;const v=s.vehicles[s.active],a=W.specs[s.active],now=audio.ac.currentTime,live=audioEnabled&&started&&!paused&&!document.hidden,f=Math.abs(v.v)/(a.max||1),rev=27+f*22+(v.work?10:0);
 audio.master.gain.setTargetAtTime(live?.25:0,now,.12);audio.motor.frequency.setTargetAtTime(rev,now,.16);audio.harm.frequency.setTargetAtTime(rev*2,now,.16);audio.hf.frequency.setTargetAtTime(95+f*125,now,.17);audio.nf.frequency.setTargetAtTime(s.weather==='rain'?1600:180+f*280,now,.18);audio.ng.gain.setTargetAtTime(s.weather==='rain'?.48:.17+f*.24,now,.18)}
 function persist(){try{localStorage.setItem('coalworks-shift-v1',W.save(s))}catch{}}
 function choose(k){audioStart();W.choose(s,k);camReady=false;paused=false;started=true;held.clear();$('overlay').hidden=true;$('pause').textContent='JEDA';persist()}
 function openFleet(){held.clear();paused=true;audioTick();$('overlay').hidden=false;$('pause').textContent='LANJUT'}
 function initUI(){$('sound').onclick=()=>{audioEnabled=!audioEnabled;if(audioEnabled)audioStart();$('sound').setAttribute('aria-pressed',String(audioEnabled));$('sound').textContent=audioEnabled?'SUARA ON':'SUARA OFF';audioTick()};for(const [key,a] of Object.entries(W.specs)){const b=document.createElement('button');b.dataset.vehicle=key;const n=document.createElement('b'),d=document.createElement('span');n.textContent=a.label;d.textContent=a.desc;b.append(n,d);b.onclick=()=>choose(key);$('fleet').append(b)}
  $('resume').onclick=()=>choose(s.active);$('fleet-open').onclick=openFleet;$('new-shift').onclick=()=>{if(!confirm('Mulai shift baru? Progres tambang saat ini akan direset.'))return;s=W.create();choose(s.active)};$('back-home').onclick=()=>{persist();location.href='../'};
  $('pause').onclick=()=>{paused=!paused;held.clear();audioTick();$('pause').textContent=paused?'LANJUT':'JEDA';persist()};$('action').onclick=()=>{if(started&&!paused){W.action(s);persist()}};$('service').onclick=()=>{if(started&&!paused){W.refill(s);camReady=false;persist()}};
  $('weather').onclick=()=>{s.weather=({clear:'rain',rain:'mist',mist:'clear'})[s.weather];persist()};$('time').onclick=()=>{s.time=s.time<10?13:s.time<16?18.4:s.time<20?23:7;persist()};$('camera').onclick=()=>{view=(view+1)%3;camReady=false;$('camera').textContent=['KAMERA','KABIN','ATAS'][view]};
  $('zoom-in').onclick=()=>{zoom=clamp(zoom-.20,.65,2.5);camReady=false};$('zoom-out').onclick=()=>{zoom=clamp(zoom+.20,.65,2.5);camReady=false};$('orbit-left').onclick=()=>{orbit-=.28;camReady=false};$('orbit-right').onclick=()=>{orbit+=.28;camReady=false};
  for(const b of document.querySelectorAll('[data-hold]')){const k=b.dataset.hold;b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);held.add(k);b.classList.add('on')});for(const type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,()=>{held.delete(k);b.classList.remove('on')})}
  const keys={w:'forward',ArrowUp:'forward',s:'back',ArrowDown:'back',a:'left',ArrowLeft:'left',d:'right',ArrowRight:'right',q:'raise',e:'lower',z:'curl',x:'dump',j:'swingL',k:'swingR',Shift:'brake'};
  window.addEventListener('keydown',e=>{const k=keys[e.key];if(k){e.preventDefault();held.add(k)}else if(e.code==='Space'&&!e.repeat){e.preventDefault();$('action').click()}});window.addEventListener('keyup',e=>held.delete(keys[e.key]));window.addEventListener('blur',()=>held.clear());
  const a=$('scene');a.addEventListener('pointerdown',e=>{pointer={x:e.clientX,id:e.pointerId};a.setPointerCapture(e.pointerId)});a.addEventListener('pointermove',e=>{if(pointer?.id===e.pointerId){orbit+=(e.clientX-pointer.x)*.009;pointer.x=e.clientX;camReady=false}});for(const type of ['pointerup','pointercancel'])a.addEventListener(type,()=>pointer=null);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){held.clear();paused=true;audioTick();persist();$('pause').textContent='LANJUT'}});window.addEventListener('pagehide',()=>{paused=true;audioTick();persist()});window.addEventListener('resize',resize);a.addEventListener('webglcontextlost',e=>{e.preventDefault();paused=true;cancelAnimationFrame(raf);$('error').hidden=false;$('error-text').textContent='Perangkat menghentikan WebGL. Muat ulang untuk melanjutkan.'});
  $('retry').onclick=()=>location.reload()
 }
 try{initUI();init()}catch(e){console.error(e);$('error').hidden=false;$('error-text').textContent='Coba muat ulang atau gunakan perangkat yang mendukung WebGL.'}
})();
