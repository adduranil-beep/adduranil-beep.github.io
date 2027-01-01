'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),T=require('../../legenda/three.min.js'),SkyRealism=require('../realism.js');
const s=fs.readFileSync(__dirname+'/../flight.js','utf8');

test('shared materials use updated defaults and retain explicit reflective overrides',()=>{
 const sky=new T.Texture(),c={T,reflectionSky:sky,SkyRealism};
 vm.runInNewContext(s.slice(s.indexOf('function material('),s.indexOf('const palette='))+';this.material=material;',c);
 const base=c.material(0xffffff),shiny=c.material(0xffffff,.3,.2);
 assert.equal(base.roughness,.34);assert.equal(base.metalness,.24);assert.equal(base.clearcoat,.50);
 assert.equal(shiny.roughness,.3);assert.equal(shiny.metalness,.2);assert.equal(shiny.envMap,sky);assert.equal(shiny.envMapIntensity,1.28);assert.equal(shiny.clearcoatRoughness,.07);const rubber=c.material(0x111111,.94,.03);assert.equal(rubber.roughness,.94);assert.equal(rubber.metalness,.03);assert.equal(rubber.isMeshPhysicalMaterial,undefined);
});

test('cloud volume uses finer marching, light absorption and a sun-facing silver lining',()=>{
 const c={T,color:v=>new T.Color(v),SkyRealismBoost:require('../realism-boost.js'),SkyProUltra:require('../pro-ultra.js')};
 vm.runInNewContext(s.slice(s.indexOf('function cloudVolumeMaterial('),s.indexOf('// A continuous weather-density estimate'))+';this.material=cloudVolumeMaterial;',c);
 const shader=c.material(new T.Texture(),0).fragmentShader;
 assert.match(shader,/const int STEPS=64/);assert.match(shader,/transmission=exp\(-\(lightDen\*1\.75\+lightDepth\*\.85\)\*thickness\)/);
 assert.match(shader,/dot\(rd,sunLocal\)/);assert.match(shader,/lit\+=cloudLight\*silver/);assert.match(shader,/exp\(-den\*stepLen\*6\.2\*thickness\)/);
});

test('clear daytime sky and exposure survive weather updates while night stays dark',()=>{
 assert.equal(SkyRealism.zenith,0x1c72b8);
 assert.match(s,/zenith:\{value:color\(SkyRealism.zenith\)\}/);
 assert.match(s,/SkyRealism.skyColors\(T,daylight,overcast,storm\)/);
 assert.match(s,/renderer.toneMappingExposure=light.exposure/);
 assert.equal(SkyRealism.lighting(1,0).exposure,1.32);
 assert.equal(SkyRealism.lighting(SkyRealism.twilight,0).exposure,1.52);
 assert.equal(SkyRealism.lighting(0,0).exposure,1.72);
 assert.ok(SkyRealism.lighting(1,1).sun<SkyRealism.lighting(1,0).sun);
 assert.equal(SkyRealism.lighting(0,1).sun,.035);
});
test('renderer and bounded aircraft shadow map are explicitly active',()=>{
 const r={shadowMap:{}};SkyRealism.configure(T,r);
 assert.equal(r.toneMappingExposure,1.32);assert.equal(r.physicallyCorrectLights,true);
 assert.equal(r.shadowMap.enabled,true);assert.equal(r.shadowMap.type,T.PCFSoftShadowMap);
 const sun=new T.DirectionalLight(),scene=new T.Scene(),jet=new T.Group(),hull=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());
 jet.add(hull);scene.add(sun,jet);SkyRealism.shadowLight(sun,scene);SkyRealism.aircraftShadows(jet);
 assert.equal(hull.castShadow,true);assert.equal(hull.receiveShadow,true);assert.equal(sun.shadow.mapSize.x,2048);
 const direction=new T.Vector3(0,1,0);SkyRealism.updateShadows(sun,jet,direction,1,true);assert.equal(sun.castShadow,true);
 SkyRealism.updateShadows(sun,jet,direction,0,true);assert.equal(sun.castShadow,false);
 SkyRealism.updateShadows(sun,jet,direction,1,false);assert.equal(sun.castShadow,false);
});
test('ocean is a weather-aware wave shader and realism loads before flight engine',()=>{
 const m=SkyRealism.ocean(T);assert.ok(m.uniforms.time&&m.uniforms.day&&m.uniforms.sunDir);
 assert.match(m.fragmentShader,/fresnel/);assert.match(m.fragmentShader,/reflect\(/);assert.match(s,/SkyRealism.ocean\(T\)/);
 const html=fs.readFileSync(__dirname+'/../index.html','utf8');
 assert.ok(html.indexOf('src="realism.js?v=458"')>=0&&html.indexOf('src="realism.js?v=458"')<html.indexOf('src="flight.js?v=460"'));
});

test('HDR solar phases are independent of cloud cover and interpolate without jumps',()=>{
 const d=SkyRealism.twilight;
 for(const cloud of [0,.5,1]){
  assert.equal(SkyRealism.lighting(0,cloud).exposure,1.72);
  assert.equal(SkyRealism.lighting(d,cloud).exposure,1.52);
  assert.equal(SkyRealism.lighting(1,cloud).exposure,1.32);
 }
 let previous=SkyRealism.lighting(0,0).exposure;
 for(let i=1;i<=1000;i++){
  const x=SkyRealism.lighting(i/1000,0);
  assert.ok(x.exposure<=previous&&previous-x.exposure<.002);previous=x.exposure;
  assert.ok(x.sun>=.035&&x.sun<=1.85&&x.hemi>=.24&&x.hemi<=1.45);
 }
 assert.equal(SkyRealism.lighting(1,0).reflection,1.28);
 assert.equal(SkyRealism.lighting(0,0).reflection,.75);
 assert.equal(SkyRealism.lighting(d,0).minFog,.000038);
 assert.ok(SkyRealism.lighting(0,0).hemi<SkyRealism.lighting(1,0).hemi/4);
});
test('sky palette uses all three HDR phases while storm weather still affects it',()=>{
 for(const [day,zen,hor] of [[0,0x081828,0x1a2838],[SkyRealism.twilight,0x4a2a50,0xe8a070],[1,0x1c72b8,0xd8e8f0]]){
  const p=SkyRealism.skyColors(T,day,0,false);
  assert.equal(p.zenith.getHex(),zen);assert.equal(p.horizon.getHex(),hor);
 }
 assert.notEqual(SkyRealism.skyColors(T,1,1,true).zenith.getHex(),SkyRealism.zenith);
 assert.match(s,/light.minFog/);assert.match(s,/light.reflection/);assert.match(s,/light.clearcoat/);
});
test('browser realism API is available without window renderer globals',()=>{
 const c={window:{}};vm.runInNewContext(fs.readFileSync(__dirname+'/../realism.js','utf8'),c);
 for(const name of ['configure','material','lighting','skyColors','ocean','shadowLight','aircraftShadows','groundShadows','updateShadows']){
  assert.equal(typeof c.window.SkyRealism[name],'function',name);
 }
});

test('six cockpit panes are symmetric, outward-facing and sit above the actual loft',()=>{
 const c={T,graphicsMode:"ultra"};vm.runInNewContext(s.slice(s.indexOf('function windshieldPanes('),s.indexOf('function buildAircraft('))+';this.geometry=windshieldGeometry;this.panes=windshieldPanes;',c);
 const hull=[[-19,.01,.01,-.46],[-18,.98,.95,-.15],[-17,1.5,1.4,0],[-16,1.83,1.82,.03],[-15,1.98,1.98,.02],[-13,2.05,2.09,0]];
 for(const [F,B,hump] of [[{body:1,w:1},false,0],[{body:.92,w:.95},true,0],[{body:1.43,w:1.67,mask:true},true,0],[{body:1.61,w:1.83,deck:'hump'},true,1.08],[{body:.68,w:.7,prop:true},false,0]]){
  const glass=c.geometry(T,hull,F,B,hump,true),frame=c.geometry(T,hull,F,B,hump,false),v=glass.attributes.position,n=glass.attributes.normal;
  assert.equal(c.panes(F,B).length,3);
  assert.equal(v.count,600);assert.equal(frame.attributes.position.count,800);
  assert.equal(glass.index.count,6*9*9*6);
  for(let i=0;i<300;i++){
   assert.ok(Math.abs(v.getX(i)+v.getX(i+300))<1e-5);
   assert.ok(Math.abs(v.getY(i)-v.getY(i+300))<1e-5);
   assert.ok(Math.abs(v.getZ(i)-v.getZ(i+300))<1e-5);
  }
  for(let i=0;i<v.count;i++){
   assert.ok(Number.isFinite(n.getX(i)+n.getY(i)+n.getZ(i)));
   assert.ok(n.getX(i)*v.getX(i)+n.getY(i)*v.getY(i)>.05,'normal faces outward');
   assert.ok(v.getZ(i)>-18&&v.getZ(i)<-13,'cockpit only');
  }
 }
 assert.match(s,/windshieldGeometry\(T,hullSections,F,boeing,hump,true\)/);
 assert.match(s,/if\(paint!==0xe8ecee\)\{if\(F.mask\)poly/);
 assert.match(s,/fan spinner spiral/);
});

test('radome cap is rounded, cowl lip is metal and inlet duct faces inward',()=>{
 assert.match(s,/\[\.02,\.07,\.16,\.30,\.50,\.75\]\.map\(t=>\{const r=Math\.sqrt\(t\)/);
 assert.match(s,/nacelle\(intake\.lip,intakeLip\|\|metal\)/);
 const outward=(a,b)=>{const g=new T.LatheGeometry([a,b].map(p=>new T.Vector2(...p)),16),p=g.attributes.position,i=g.index;const v=k=>new T.Vector3().fromBufferAttribute(p,i.getX(k)),A=v(0),n=v(1).sub(A).cross(v(2).sub(A));if(n.lengthSq()<1e-9)return null;return Math.sign(n.x*A.x+n.z*A.z)};
 assert.equal(outward([1.62,-2.1],[1.62,-1.4]),-outward([1.22,-1.7],[1.17,-2.44]));
});

test('family nose stations are distinct, continuous, monotone, and meet the same length/cabin datum',()=>{
 const c={T,graphicsMode:"ultra"};vm.runInNewContext(s.slice(s.indexOf('function aircraftNoseProfile('),s.indexOf('function buildAircraft('))+';this.nose=aircraftNoseProfile;this.belly=aircraftBellyProfile;this.intake=turbineIntakeProfile;',c);
 const profiles=['A320','A330','A220','B737-800','B777','B787','A350','B747','A380','ATR72-600'].map(v=>c.nose(v,{prop:v.startsWith('ATR'),deck:v==='B747'?'hump':v==='A380'?'full':null}));
 assert.equal(new Set(profiles.map(x=>JSON.stringify(x))).size,10);
 for(const p of profiles){assert.equal(p[0][0],-19);assert.ok(Math.abs(p.at(-1)[0]+13.8)<1e-8);assert.ok(Math.abs(p.at(-1)[1]-2.05)<1e-8);for(let i=1;i<p.length;i++){assert.ok(p[i][0]>p[i-1][0]&&p[i][1]>=p[i-1][1]&&p[i][2]>=p[i-1][2]);}}
 const belly=c.belly();assert.ok(belly.every(r=>r[3]<-.9&&r[3]-r[2]>=-2.15&&r[3]+r[2]<0));assert.ok(Math.max(...belly.map(r=>r[1]))>2.2);
 const {lip,cowl,duct}=c.intake();assert.deepEqual(Array.from(lip.at(-1)),Array.from(cowl[0]));assert.deepEqual(Array.from(lip[0]),Array.from(duct.at(-1)));assert.ok(Math.min(...lip.map(x=>x[1]))<cowl[0][1]);
 assert.match(s,/swept wing-body belly fillet/);assert.match(s,/recessed dark intake duct/);
});
test('cruise horizon fades circularly, retains photo mode and removes the sharp sky gradient join',()=>{
 assert.match(s,/h=pow\(smoothstep\(-\.075,\.98,d.y\),\.65\)/);
 assert.match(s,/rim=smoothstep\(\.61,\.995,length\(2.\*\(vAerialUv-\.5\)\)\)\*uHorizonFade/);
 assert.match(s,/gl_FragColor\.a\*=1.-rim/);
 assert.match(s,/uHorizonFade.value=photoMode\(\)\?0:1/);
 assert.match(s,/cruisePlane.renderOrder=-20/);
});


test('regional offline elevations retain measured hills and seamless coarse fallback',()=>{
 const ctx={window:{},location:{hostname:'test'},atob};
 vm.runInNewContext(fs.readFileSync(__dirname+'/../elevation-offline.js','utf8'),ctx);
 vm.runInNewContext(fs.readFileSync(__dirname+'/../elevation.js','utf8'),ctx);
 const E=ctx.window.SkyElevation,info=ctx.window.SKY_ELEVATION.airports.BDO,[south,west,north,east]=info.bounds;
 const values=[];for(let j=1;j<19;j++)for(let i=1;i<19;i++)values.push(E.scenery(south+(north-south)*j/20,west+(east-west)*i/20));
 assert.ok(values.every(Number.isFinite));
 assert.ok(Math.max(...values)-Math.min(...values)>600);
 assert.equal(E.scenerySource((south+north)/2,(west+east)/2),'DEM offline regional');
 assert.ok(Math.abs(E.scenery(south-.00001,(west+east)/2)-E.scenery(south+.00001,(west+east)/2))<10);
 assert.equal(E.scenery(0,0),E.global(0,0));
 const broad=ctx.window.SKY_ELEVATION.regions;assert.equal(Object.keys(broad).length,3);
 for(const q of Object.values(broad)){assert.equal(q.n,401);assert.equal(q.encoding,'delta-row-v1')}
 assert.equal(E.scenerySource(-7.5,110.4),'DEM offline regional');
 const java=[];for(let i=0;i<41;i++)for(let j=0;j<31;j++)java.push(E.scenery(-8.2+j*.055,109.5+i*.055));
 assert.ok(java.every(Number.isFinite)&&Math.max(...java)-Math.min(...java)>1800);
 assert.match(s,/E\?\.scenery\|\|E\?\.global/);
});
test('cruise has measured elevation, slope and climate-dependent colors without modifying photo mode',()=>{
 assert.match(s,/PlaneGeometry\(76000,76000,seg,seg\)/);
 assert.match(s,/cruiseElev/);assert.match(s,/elev\.setX\(i,absolute\)/);
 assert.match(s,/land3D=\(1.-blueSea\)\*uHorizonFade/);
 assert.match(s,/land3D\*mix\(\.75,\.14,actualPhoto\)/);
 assert.match(s,/snowLine=mix\(4850.,1500./);
 assert.match(s,/uHorizonFade\.value=photoMode\(\)\?0:1/);
});
test('distant cloud tops reuse existing noise with height, weather and photo gates',()=>{
 assert.match(s,/skyArt\.deck=buildCloudDeck\(cloudMap\)/);
 assert.match(s,/camera\.position\.y>b\.top-st\.datum\+900/);
 assert.match(s,/o\.visible=!!layer&&!photoMode\(\)&&st\.coverage>\.10/);
 assert.match(s,/o\.position\.set\(camera\.position\.x,height,camera\.position\.z\)/);
 assert.match(s,/near\.slice\(0,SkyProUltra\.preset\(graphicsMode\)\.cloudVolumes\)/);
 const part=s.slice(s.indexOf('function buildCloudDeck('),s.indexOf('function cloudVolumeMaterial('));
 assert.equal((part.match(/texture2D\(noiseMap/g)||[]).length,6);
 assert.match(part,/depthWrite:false,depthTest:true/);
 assert.match(part,/o\.renderOrder=-10/);
});
