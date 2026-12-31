/* Skyways visual realism: explicit integration with the flight engine (Three r128).
   Settings are weather-aware; simulation/controls and native services are unchanged. */
'use strict';
const SkyRealism=(()=>{
 const exposure=1.32,zenith=0x1c72b8,horizon=0xd8e8f0;
 // Engine daylight = clamp((solar elevation + 7) / 27, 0, 1).
 // Solar elevation 3 degrees is the manual evening preset. Smoothly blend
 // both sides of twilight, independent of sunlight intensity and cloud cover.
 const twilight=10/27;
 const smooth=t=>t*t*(3-2*t);
 function timeBlend(daylight,night,dusk,day){
  const d=unit(daylight);
  if(d===0)return night;if(d===twilight)return dusk;if(d===1)return day;
  return d<twilight?night+(dusk-night)*smooth(d/twilight):dusk+(day-dusk)*smooth((d-twilight)/(1-twilight));
 }
 function timeColor(T,daylight,night,dusk,day){
  const d=unit(daylight);
  if(d===0)return new T.Color(night);if(d===twilight)return new T.Color(dusk);if(d===1)return new T.Color(day);
  return d<=twilight?new T.Color(night).lerp(new T.Color(dusk),smooth(d/twilight)):new T.Color(dusk).lerp(new T.Color(day),smooth((d-twilight)/(1-twilight)));
 }
 function skyColors(T,daylight,overcast,storm){
  const d=unit(daylight),cloud=unit(overcast);
  return {
   zenith:timeColor(T,d,0x081828,0x4a2a50,zenith).lerp(new T.Color(d>.4?(storm?0x4a596b:0x75828f):0x202a39),cloud*.80),
   horizon:timeColor(T,d,0x1a2838,0xe8a070,horizon).lerp(new T.Color(d>.45?(storm?0x7b8798:0xaebcc6):0x303845),cloud*.55)
  };
 }
 const unit=v=>Math.max(0,Math.min(1,v));
 function lighting(daylight,overcast){
  const day=unit(daylight),cloud=unit(overcast);
  // Night exposure lifts instruments and runway lights; keep actual night
  // illumination low so the surroundings do not resemble daylight.
  return {
   exposure:timeBlend(day,1.72,1.52,exposure),
   sun:.035+(timeBlend(day,.035,.90,1.85)-.035)*(1-cloud*.76),
   hemi:timeBlend(day,.24,.95,1.45),
   reflection:timeBlend(day,.75,1,1.28),
   clearcoat:timeBlend(day,.25,.35,.50),
   minFog:timeBlend(day,.000026,.000038,.000030)
  };
 }
 function configure(T,renderer){
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=exposure;
  renderer.outputEncoding=T.sRGBEncoding;
  renderer.physicallyCorrectLights=true;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
 }
 function material(T,c,roughness=.34,metalness=.24,reflection=null){
  // Preserve intentional matte asphalt/rubber and metal overrides. Clearcoat is
  // reserved for smooth painted surfaces, avoiding an extra shader on every mesh.
  const glossy=roughness<=.45&&metalness<.5;
  const values={color:c,roughness,metalness,...(reflection&&roughness<.64?{envMap:reflection,envMapIntensity:1.28}:null)};
  return glossy?new T.MeshPhysicalMaterial({...values,clearcoat:.50,clearcoatRoughness:.07}):new T.MeshStandardMaterial(values);
 }
 function ocean(T){
  return new T.ShaderMaterial({
   uniforms:{time:{value:0},tint:{value:new T.Color(0x287a91)},day:{value:1},sunDir:{value:new T.Vector3(-.5,.45,-.7).normalize()}},
   vertexShader:'varying vec3 vWorld;void main(){vWorld=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:`
    varying vec3 vWorld;uniform float time,day;uniform vec3 tint,sunDir;
    void main(){
     vec2 p=vWorld.xz;float a=p.x*.071+p.y*.043+time*.85,b=p.x*.037-p.y*.089-time*.67,c=p.x*.14+p.y*.11+time*.93;
     vec3 n=normalize(vec3(.055*cos(a)+.033*cos(b)+.014*cos(c),1.,.042*cos(a)-.058*cos(b)+.018*cos(c)));
     vec3 viewDir=normalize(cameraPosition-vWorld);float fresnel=pow(1.-clamp(dot(n,viewDir),0.,1.),4.);
     float sun=pow(max(dot(reflect(-normalize(sunDir),n),viewDir),0.),48.);
     vec3 deep=tint*(.72+.075*sin(a)*sin(b));vec3 reflected=mix(vec3(.025,.045,.085),vec3(.52,.72,.83),day);
     vec3 col=mix(deep*(.13+.87*day),reflected,fresnel*.62)+vec3(1.,.89,.67)*sun*day*.54;
     gl_FragColor=vec4(col,1.);
    }`
  });
 }
 function shadowLight(sun,scene){
  sun.castShadow=false;sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-120,right:120,top:120,bottom:-120,near:5,far:12000});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00012;sun.shadow.normalBias=.12;
  scene.add(sun.target);
 }
 function aircraftShadows(jet){
  jet.traverse(o=>{if(o.isMesh&&o.material&&!Array.isArray(o.material)&&!o.material.transparent&&o.material.isMeshStandardMaterial){o.castShadow=true;o.receiveShadow=true}});
 }
 function groundShadows(root,surfaces){
  const receivers=new Set(Object.values(surfaces||{}));
  root.traverse(o=>{if(o.isMesh&&receivers.has(o.material)&&o.material.isMeshStandardMaterial)o.receiveShadow=true});
 }
 function updateShadows(sun,jet,direction,daylight,nearGround){
  const enabled=!!(jet&&jet.visible&&nearGround&&daylight>.18&&direction.y>.10);
  sun.castShadow=enabled;
  // Track only the local aircraft, not the entire airport; retain projected
  // city/terrain shadows and aircraft blob shadow for wide/low-cost coverage.
  if(enabled){sun.target.position.copy(jet.position);sun.position.copy(jet.position).addScaledVector(direction,8000);sun.target.updateMatrixWorld();}
  else{sun.target.position.set(0,0,0);sun.position.copy(direction).multiplyScalar(8000);if(sun.position.y<100)sun.position.y=100;sun.target.updateMatrixWorld();}
 }
 return Object.freeze({exposure,zenith,horizon,twilight,timeColor,skyColors,lighting,configure,material,ocean,shadowLight,aircraftShadows,groundShadows,updateShadows});
})();
if(typeof module!=='undefined')module.exports=SkyRealism;else window.SkyRealism=SkyRealism;
