/* Targeted Skyways visual enhancement, invoked by the engine after the script
   loads. No window.renderer, timers, global scene traversals or physics changes. */
'use strict';
const SkyRealismBoost=(()=>{
 const counts={aircraft:0,atmosphere:0,cloud:0,terrain:0};
 let micro=null;
 function microSurface(T){
  if(micro)return micro;
  const size=128,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const i=(y*size+x)*4;
   // Subtle deterministic paint grain; no photographic or logo assets.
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
  // Painted aircraft are dielectric; preserve livery/map/color and bare metal.
  for(const m of new Set([shell,trim,skin,wingPaint,finPaint,enginePaint])){
   if(!m||!m.isMeshStandardMaterial)continue;
   m.roughness=Math.min(m.roughness,m===wingPaint?.35:.30);
   m.metalness=Math.min(m.metalness,.16);
   if(reflection){m.envMap=reflection;m.envMapIntensity=.83;}
   m.userData.skyBoostReflection=m===skin?1.32:1.16;
   if(m.isMeshPhysicalMaterial){m.clearcoat=.56;m.clearcoatRoughness=.10}
   if(player&&(m===skin||m===wingPaint)){m.bumpMap=microSurface(T);m.bumpScale=m===skin?.018:.012}
   m.needsUpdate=true;
  }
  for(const m of new Set([metal,bladeMat])){
   if(!m||!m.isMeshStandardMaterial)continue;
   m.roughness=Math.min(m.roughness,.24);m.userData.skyBoostReflection=1.25;m.needsUpdate=true;
  }
  counts.aircraft++;
 }
 function aircraftWeather(parts,light,daylight,overcast){
  for(const m of parts){
   if(!m.envMap)continue;
   const factor=m.userData.skyBoostReflection||1;
   m.envMapIntensity=(.16+daylight*.44)*light.reflection*(1-overcast*.30)*factor;
   if(m.isMeshPhysicalMaterial&&m.clearcoat>0)m.clearcoat=Math.min(.62,light.clearcoat*(factor>1?1.12:1));
  }
 }
 function patch(source,anchor,value,label){
  if(!source.includes(anchor))throw Error('SkyRealismBoost: missing '+label+' shader anchor');
  return source.replace(anchor,value);
 }
 function atmosphere(mat){
  const s=mat.fragmentShader;
  mat.fragmentShader=patch(s,'  col=mix(col,cl,alpha);',`
  // Directional aerosol veil and blue scattering; avoid brightening night.
  float rayleigh=(.055+.045*(1.0-s*s))*day*(1.0-storm*.65);
  col+=vec3(.055,.16,.31)*rayleigh*pow(up,.55);
  float mie=pow(s,22.0)*exp(-up*5.0)*day*(1.0-storm*.55);
  col+=sunTint*mie*.16;
  // Textured cloud highlights and shaded bases, using the existing noise taps.
  float cloudEdge=smoothstep(.35,.80,n1-n2*.26);
  cl=mix(cl*.91,cl*1.06,cloudEdge);
  cl+=cloudLight*pow(s,19.0)*cloudEdge*.08*(1.0-storm*.8)*day;
  col=mix(col,cl,alpha);`,'atmosphere');
  counts.atmosphere++;return mat;
 }
 function cloud(mat){
  // Improve self-shading and edge scatter with existing samples; no extra ray steps.
  mat.fragmentShader=patch(mat.fragmentShader,'    lit+=cloudLight*silver;',`
    lit+=cloudLight*silver;
    float core=smoothstep(.16,.82,den);
    lit*=mix(1.035,.86,core*(1.0-transmission));
    float powder=(1.0-exp(-den*2.8))*transmission;
    lit+=cloudLight*powder*.075;`,'cloud');
  counts.cloud++;return mat;
 }
 function terrain(shader){
  // Preserve satellite colors, coastlines, actual terrain geometry and runways.
  // Reuse existing slope/noise/LOD inputs; no new texture samples.
  const anchor='   float photoCoverage=max(max(wideW,nearW),detailW);diffuseColor.rgb*=natural';
  shader.fragmentShader=patch(shader.fragmentShader,anchor,`
   float photoCoverage=max(max(wideW,nearW),detailW);
   float dryLand=(1.-uPhoto)*(1.-sea)*(1.-photoCoverage*.85);
   float relief=mix(1.035,.86,smoothstep(.035,.31,slope));
   float microContrast=mix(.91,1.10,clamp(detail*.65+macro*.35,0.,1.));
   natural*=mix(1.,relief*mix(1.,microContrast,.80*fine),dryLand*(1.-airfield*.75));
   diffuseColor.rgb*=natural`,'terrain');
  counts.terrain++;
 }
 return Object.freeze({aircraft,aircraftWeather,atmosphere,cloud,terrain,diagnostics:()=>({...counts})});
})();
if(typeof module!=='undefined')module.exports=SkyRealismBoost;else window.SkyRealismBoost=SkyRealismBoost;
