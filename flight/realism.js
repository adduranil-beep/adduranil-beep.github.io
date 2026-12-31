/* Skyways visual realism: explicit integration with the flight engine (Three r128).
   Settings are weather-aware; simulation/controls and native services are unchanged. */
'use strict';
const SkyRealism=(()=>{
 const exposure=1.38,zenith=0x0c3d7a,horizon=0xb8cfdc;
 const unit=v=>Math.max(0,Math.min(1,v));
 function lighting(daylight,overcast){
  const day=unit(daylight),cloud=unit(overcast);
  return {exposure:.79+day*(exposure-.79),sun:.035+day*(1.415-cloud*1.08),hemi:.24+day*.91};
 }
 function configure(T,renderer){
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=exposure;
  renderer.outputEncoding=T.sRGBEncoding;
  renderer.physicallyCorrectLights=true;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
 }
 function material(T,c,roughness=.38,metalness=.22,reflection=null){
  // Preserve intentional matte asphalt/rubber and metal overrides. Clearcoat is
  // reserved for smooth painted surfaces, avoiding an extra shader on every mesh.
  const glossy=roughness<=.45&&metalness<.5;
  const values={color:c,roughness,metalness,...(reflection&&roughness<.64?{envMap:reflection,envMapIntensity:1.15}:null)};
  return glossy?new T.MeshPhysicalMaterial({...values,clearcoat:.35,clearcoatRoughness:.12}):new T.MeshStandardMaterial(values);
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
 return Object.freeze({exposure,zenith,horizon,lighting,configure,material,ocean,shadowLight,aircraftShadows,groundShadows,updateShadows});
})();
if(typeof module!=='undefined')module.exports=SkyRealism;else window.SkyRealism=SkyRealism;
