/* Targeted Skyways visual enhancement, invoked by the engine after the script
   loads. No window.renderer, timers, global scene traversals or physics changes. */
'use strict';
const SkyRealismBoost=(()=>{
 const counts={aircraft:0,atmosphere:0,cloud:0,terrain:0,environment:0};
 let micro=null;
 const saturate=x=>Math.max(0,Math.min(1,x));
 const blend=(a,b,t)=>a+(b-a)*t;
 const soft=t=>{t=saturate(t);return t*t*(3-2*t)};
 function reflectionSample(x,y,z){
  const len=Math.hypot(x,y,z)||1;x/=len;y/=len;z/=len;
  const above=soft(Math.max(0,y)*1.25),below=soft(Math.max(0,-y)*1.55);
  const sky=[209,228,239].map((c,i)=>blend(c,[59,123,183][i],above));
  const ground=[146,158,147].map((c,i)=>blend(c,[64,76,60][i],below));
  const base=sky.map((c,i)=>blend(ground[i],c,soft((y+.065)/.13)));
  const veil=soft((Math.sin(x*9+z*5+y*8)*.5+Math.sin(z*17-x*11+y*4)*.25+.25)*1.15)*soft((y+.03)*5)*(1.-above*.72);
  const sun=Math.max(0,(-.5*x+.45*y-.7*z)/Math.hypot(.5,.45,.7));
  const glow=(Math.pow(sun,45)*.15+Math.pow(sun,260)*.55)*soft((y+.03)*5);
  return base.map((c,i)=>Math.round(Math.min(255,blend(c,[235,241,244][i],veil*.55)+[255,232,193][i]*glow)));
 }
 function faceDirection(side,u,v){
  switch(side){case 0:return [1,-v,-u];case 1:return [-1,-v,u];case 2:return [u,1,v];case 3:return [u,-1,-v];case 4:return [u,-v,1];default:return [-u,-v,-1]}
 }
 function environment(T,canvasFactory){
  const size=256,faces=[];
  for(let side=0;side<6;side++){
   const c=canvasFactory();c.width=c.height=size;const ctx=c.getContext('2d'),pixels=ctx.createImageData(size,size);
   for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5)/size*2-1,v=(y+.5)/size*2-1;
    const rgb=reflectionSample(...faceDirection(side,u,v)),i=(y*size+x)*4;
    pixels.data[i]=rgb[0];pixels.data[i+1]=rgb[1];pixels.data[i+2]=rgb[2];pixels.data[i+3]=255;
   }
   ctx.putImageData(pixels,0,0);faces.push(c);
  }
  const cube=new T.CubeTexture(faces);cube.encoding=T.sRGBEncoding;cube.needsUpdate=true;counts.environment++;return cube;
 }
 function microSurface(T){
  if(micro)return micro;
  const size=256,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const i=(y*size+x)*4;
   const n=((x*1973+y*9277+(x*y)*37)^(x*31337+y*7919))>>>0;
   const height=118+(n%25)+(x%32===0? -6:0);
   data[i]=data[i+1]=data[i+2]=height;data[i+3]=255;
  }
  micro=new T.DataTexture(data,size,size);
  micro.wrapS=micro.wrapT=T.RepeatWrapping;micro.repeat.set(12,18);
  micro.magFilter=T.LinearFilter;micro.minFilter=T.LinearMipmapLinearFilter;
  micro.generateMipmaps=true;micro.needsUpdate=true;return micro;
 }
 function aircraft(T,parts,reflection,player){
  const {shell,trim,skin,wingPaint,finPaint,metal,bladeMat,enginePaint}=parts;
  for(const m of new Set([shell,trim,skin,wingPaint,finPaint,enginePaint])){
   if(!m||!m.isMeshStandardMaterial)continue;
   // Distinguish gloss paint from satin wings and metal; strong but bounded
   // reflections preserve fuselage curvature and livery under HDR daylight.
   const wing=m===wingPaint,body=m===skin,engine=m===enginePaint&&m!==shell;
   m.roughness=Math.min(m.roughness,wing?.27:body?.19:engine?.21:.24);
   m.userData.skyDryRoughness=m.roughness;
   m.metalness=Math.min(m.metalness,.08);
   if(reflection){m.envMap=reflection;m.envMapIntensity=1.24;}
   m.userData.skyBoostReflection=body?1.18:wing?.87:engine?.97:1.0;
   if(!m.userData.skyPaintAlbedo){m.userData.skyPaintAlbedo=body?.63:wing?.70:.68;m.color.multiplyScalar(m.userData.skyPaintAlbedo)}
   if(m.isMeshPhysicalMaterial){
    m.userData.skyDryCoat=m.clearcoat=wing?.60:body?.80:engine?.83:.71;
    m.userData.skyDryCoatRoughness=m.clearcoatRoughness=wing?.11:.07;
   }
   if(player&&(body||wing)){m.bumpMap=microSurface(T);m.bumpScale=body?.008:.005}
   m.needsUpdate=true;
  }
  for(const m of new Set([metal,bladeMat])){
   if(!m||!m.isMeshStandardMaterial)continue;
   m.roughness=Math.min(m.roughness,.22);m.metalness=Math.max(m.metalness||0,m===metal?.92:.60);
   m.userData.skyBoostReflection=m===metal?1.10:.80;m.needsUpdate=true;
  }
  counts.aircraft++;
 }
 function aircraftWeather(parts,light,daylight,overcast,wet=0){
  wet=saturate(wet);
  for(const m of parts){
   if(!m.envMap)continue;
   const factor=m.userData.skyBoostReflection||1;
   const paint=typeof m.userData.skyDryRoughness==='number';
   if(paint)m.roughness=m.userData.skyDryRoughness*(1-.14*wet);
   m.envMapIntensity=(.15+daylight*.60)*light.reflection*(1-overcast*.35)*factor*(1+(paint?.09:0)*wet);
   if(m.isMeshPhysicalMaterial&&m.clearcoat>0){
    const dry=m.userData.skyDryCoat;
    if(typeof dry==='number'){
     m.clearcoat=Math.min(.90,dry*Math.max(.40,light.clearcoat/.50)*(1+.10*wet));
     m.clearcoatRoughness=m.userData.skyDryCoatRoughness*(1-.22*wet);
    }else m.clearcoat=Math.min(.65,light.clearcoat);
   }
  }
 }
 function patch(source,anchor,value,label){
  if(!source.includes(anchor))throw Error('SkyRealismBoost: missing '+label+' shader anchor');
  return source.replace(anchor,value);
 }
 function atmosphere(mat){
  const s=mat.fragmentShader;
  mat.fragmentShader=patch(s,'  col=mix(col,cl,alpha);',`
  float rayleigh=(.085+.065*(1.0-s*s))*day*(1.0-storm*.55);
  // Angular air mass, with continuous elevation around the horizon.
  float rayElevation=smoothstep(-.10,.78,d.y);
  float aerialDepth=exp(-pow(rayElevation,1.3)*8.0)*(1.0-altitude*.68);
  col+=vec3(.065,.20,.38)*rayleigh*pow(smoothstep(-.045,.98,d.y),.58);
  col=mix(col,hz,aerialDepth*.12*(1.0-storm*.40)*day);
  col=mix(col,col*vec3(.65,.83,1.04),altitude*rayElevation*day*.39);
  float clearAir=day*(1.0-storm)*(.40+.60*(1.0-cloudCover));
  col=mix(col,mix(hz,vec3(.045,.20,.48),rayElevation),altitude*clearAir*rayElevation*.24);
  float mie=(pow(s,18.0)*.18+pow(s,70.0)*.12)*exp(-up*4.2)*day*(1.0-storm*.55);
  col+=sunTint*mie;
  float horizonScatter=exp(-up*13.0)*(1.0-altitude*.75)*day*(1.0-storm*.48);
  col=mix(col,hz+sunTint*pow(s,10.0)*dusk*.10,horizonScatter*.095);
  float cloudEdge=smoothstep(.28,.85,n1-n2*.32);
  float sheetShade=smoothstep(.25,.75,n2*.65+n3*.35);
  cl=mix(cl*.86,cl*1.10,cloudEdge);
  cl*=mix(.93,1.07,sheetShade);
  cl+=cloudLight*pow(s,16.0)*cloudEdge*.12*(1.0-storm*.7)*day;
  col=mix(col,cl,alpha);`,'atmosphere');
  counts.atmosphere++;return mat;
 }
 function cloud(mat){
  mat.fragmentShader=patch(mat.fragmentShader,'  return smoothstep(-.09,.40,f)*smoothstep',`
  // Unequal lobes and scalloped turrets produce rounder cloud boundaries.
  float tuft=1.0-length((q-vec3(-.15,.41,-.19))*vec3(2.65,2.35,2.35));
  float curl=1.0-length((q-vec3(.43,.32,.06))*vec3(2.85,2.50,2.75));
  f=mix(max(f,max(tuft,curl)+(n2-.50)*.38),f,convective);
  f+=.095*(n2-.50)+.12*(n3-.50)*(1.0-convective*.55);
  return smoothstep(-.12,.43,f)*smoothstep`,'cloud density');
  mat.fragmentShader=patch(mat.fragmentShader,'    lit+=cloudLight*silver;', `
    lit+=cloudLight*silver;
    float core=smoothstep(.13,.82,den);
    lit*=mix(1.035,.80,core*(1.0-transmission));
    float powder=(1.0-exp(-den*3.5))*transmission;
    float mu=clamp(dot(rd,sunLocal),-1.,1.);
    float forwardPhase=pow(max(0.,mu),5.);
    float backFill=(1.0-transmission)*(.035+.035*(1.0-core));
    lit+=cloudLight*(powder*.13+forwardPhase*transmission*(1.0-core)*.11+backFill);
    lit*=mix(.89,1.055,smoothstep(.16,.86,transmission));
    lit+=cloudLight*(.06*pow(max(0.,p.y),1.2)*transmission)*(1.0-convective*.6);
    lit=min(lit,vec3(1.02));`,'cloud');
  counts.cloud++;return mat;
 }
 function terrain(shader){
  const anchor='   float photoCoverage=max(max(wideW,nearW),detailW);diffuseColor.rgb*=natural';
  shader.fragmentShader=patch(shader.fragmentShader,anchor,`
   float photoCoverage=max(max(wideW,nearW),detailW);
   float boostWater=mapW*step(7.5,cc)*step(cc,9.5);
   float dryLand=(1.-uPhoto)*(1.-max(sea,boostWater))*(1.-photoCoverage*.85);
   float boostForest=mix(forest,(cc==1.||cc==10.)?1.:0.,mapW);
   float boostRock=mix(rock,cc==6.?1.:0.,mapW);
   float relief=mix(1.075,.82,smoothstep(.025,.32,slope));
   float microContrast=mix(.86,1.19,clamp(detail*.75+macro*.35,0.,1.));
   float textureDepth=mix(1.,microContrast,mix(.62,.93,fine)*(1.-uWet*.28));
   float canopyContrast=mix(.98,1.11,boostForest*(1.-boostRock));
   float rockAccent=mix(1.,1.09,boostRock*(1.-boostForest));
   natural*=mix(1.,relief*textureDepth*canopyContrast*rockAccent,dryLand*(1.-airfield*.75));
   natural=mix(natural,natural*vec3(.95,1.025,1.05),dryLand*aerial*.28);
   // DEM-based exposed ridges and alpine snow only on appropriate terrain;
   // existing land-cover classes and satellite photo remain authoritative.
   float ridge=smoothstep(.055,.33,slope)*smoothstep(240.,1900.,height);
   float snowLine=mix(4850.,1500.,smoothstep(22.,67.,abs(geo.y)));
   float alpine=smoothstep(snowLine,snowLine+800.,height)*(1.-smoothstep(.23,.60,slope));
   float mappedSnow=mapW*(cc==7.?1.:0.);
   float snowMask=mix(alpine,mappedSnow,mapW);
   float mountainWeight=dryLand*(1.-airfield)*(1.-photoCoverage*.65);
   natural=mix(natural,mix(natural,stone*(.75+.35*detail),ridge*.58),mountainWeight);
   natural=mix(natural,vec3(.64,.70,.76)*(.82+.18*macro),snowMask*mountainWeight*.88);
   vec3 boostLuma=vec3(.2126,.7152,.0722);
   float boostBump=mix(dot(grain,boostLuma)*.8,dot(canopy,boostLuma)*1.25,boostForest);
   boostBump=mix(boostBump,dot(stone,boostLuma)*1.5,boostRock);
   float boostTerrainHeight=boostBump*.16*fine*(1.-uPhoto)*(1.-max(sea,boostWater))*(1.-photoCoverage)*(1.-airfield*.85)*(1.-uWet*.35);
   diffuseColor.rgb*=natural`,'terrain');
  shader.fragmentShader=patch(shader.fragmentShader,'#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   vec3 boostDx=dFdx(-vViewPosition),boostDy=dFdy(-vViewPosition);
   vec3 boostR1=cross(boostDy,normal),boostR2=cross(normal,boostDx);
   float boostDet=dot(boostDx,boostR1);
   vec3 boostGrad=sign(boostDet)*(dFdx(boostTerrainHeight)*boostR1+dFdy(boostTerrainHeight)*boostR2);
   vec3 boostNormal=abs(boostDet)*normal-boostGrad;
   if(abs(boostDet)>1e-8&&dot(boostNormal,boostNormal)>1e-12)normal=normalize(boostNormal);
  `,'terrain normals');
  counts.terrain++;
 }
 return Object.freeze({aircraft,aircraftWeather,atmosphere,cloud,terrain,environment,reflectionSample,faceDirection,diagnostics:()=>({...counts})});
})();
if(typeof module!=='undefined')module.exports=SkyRealismBoost;else window.SkyRealismBoost=SkyRealismBoost;
