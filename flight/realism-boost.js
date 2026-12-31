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
   m.roughness=Math.min(m.roughness,m===wingPaint?.28:.22);
   m.metalness=Math.min(m.metalness,.12);
   if(reflection){m.envMap=reflection;m.envMapIntensity=1.15;}
   m.userData.skyBoostReflection=m===skin?1.55:1.35;
   if(m.isMeshPhysicalMaterial){m.clearcoat=.72;m.clearcoatRoughness=.06}
   if(player&&(m===skin||m===wingPaint)){m.bumpMap=microSurface(T);m.bumpScale=m===skin?.022:.015}
   m.needsUpdate=true;
  }
  for(const m of new Set([metal,bladeMat])){
   if(!m||!m.isMeshStandardMaterial)continue;
   m.roughness=Math.min(m.roughness,.18);m.userData.skyBoostReflection=1.45;m.needsUpdate=true;
  }
  counts.aircraft++;
 }
 function aircraftWeather(parts,light,daylight,overcast){
  for(const m of parts){
   if(!m.envMap)continue;
   const factor=m.userData.skyBoostReflection||1;
   m.envMapIntensity=(.22+daylight*.58)*light.reflection*(1-overcast*.22)*factor;
   if(m.isMeshPhysicalMaterial&&m.clearcoat>0)m.clearcoat=Math.min(.78,light.clearcoat*(factor>1?1.18:1));
  }
 }
 function patch(source,anchor,value,label){
  if(!source.includes(anchor))throw Error('SkyRealismBoost: missing '+label+' shader anchor');
  return source.replace(anchor,value);
 }
 function atmosphere(mat){
  const s=mat.fragmentShader;
  mat.fragmentShader=patch(s,'  col=mix(col,cl,alpha);',`
  // Stronger directional aerosol and blue scattering for atmospheric depth.
  float rayleigh=(.085+.065*(1.0-s*s))*day*(1.0-storm*.55);
  col+=vec3(.065,.20,.38)*rayleigh*pow(up,.48);
  float mie=pow(s,18.0)*exp(-up*4.2)*day*(1.0-storm*.45);
  col+=sunTint*mie*.22;
  // Enhanced volumetric cloud highlights and shaded bases.
  float cloudEdge=smoothstep(.28,.85,n1-n2*.32);
  cl=mix(cl*.88,cl*1.12,cloudEdge);
  cl+=cloudLight*pow(s,16.0)*cloudEdge*.14*(1.0-storm*.7)*day;
  col=mix(col,cl,alpha);`,'atmosphere');
  counts.atmosphere++;return mat;
 }
 function cloud(mat){
  mat.fragmentShader=patch(mat.fragmentShader,'    lit+=cloudLight*silver;',`
    lit+=cloudLight*silver;
    float core=smoothstep(.12,.78,den);
    lit*=mix(1.055,.78,core*(1.0-transmission));
    float powder=(1.0-exp(-den*3.4))*transmission;
    lit+=cloudLight*powder*.12;`,'cloud');
  counts.cloud++;return mat;
 }
 function terrain(shader){
  const anchor='   float photoCoverage=max(max(wideW,nearW),detailW);diffuseColor.rgb*=natural';
  shader.fragmentShader=patch(shader.fragmentShader,anchor,`
   float photoCoverage=max(max(wideW,nearW),detailW);
   float dryLand=(1.-uPhoto)*(1.-sea)*(1.-photoCoverage*.85);
   float relief=mix(1.05,.82,smoothstep(.03,.28,slope));
   float microContrast=mix(.88,1.15,clamp(detail*.7+macro*.4,0.,1.));
   natural*=mix(1.,relief*mix(1.,microContrast,.85*fine),dryLand*(1.-airfield*.7));
   diffuseColor.rgb*=natural`,'terrain');
  counts.terrain++;
 }
 return Object.freeze({aircraft,aircraftWeather,atmosphere,cloud,terrain,diagnostics:()=>({...counts})});
})();
if(typeof module!=='undefined')module.exports=SkyRealismBoost;else window.SkyRealismBoost=SkyRealismBoost;
