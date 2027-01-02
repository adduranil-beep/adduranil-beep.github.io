/* Skyways Pro Ultra v4.61 — original procedural, weather-aware rendering.
 * Only visual quality; no simulation, route, radar, or save-state changes. */
'use strict';
const SkyProUltra=(()=>{
 const presets=Object.freeze({
  pro:Object.freeze({pixelRatio:3,cloudSteps:64,cloudVolumes:8,cloudRadius:11500,cruiseSegments:288,airframeSides:128,liverySize:2048,shadowSize:4096}),
  ultra:Object.freeze({pixelRatio:2,cloudSteps:32,cloudVolumes:6,cloudRadius:7200,cruiseSegments:176,airframeSides:80,liverySize:1024,shadowSize:2048}),
  auto:Object.freeze({pixelRatio:1.45,cloudSteps:20,cloudVolumes:4,cloudRadius:7200,cruiseSegments:128,airframeSides:64,liverySize:1024,shadowSize:1024})
 });
 const preset=mode=>presets[mode]||presets.ultra;
 // Guard only the actual GPU allocation limit, not device model or RAM rating.
 function pixelRatio(mode,dpr,w,h,maxTexture=4096){
  return Math.max(.5,Math.min(preset(mode).pixelRatio,Math.max(1,dpr||1),maxTexture/Math.max(1,w,h)));
 }
 function adjustRatio(current,cap,millis){
  const next=millis>49?current-.25:millis<36?current+.125:current;
  return Math.min(cap,Math.max(1,next));
 }
 let activeMode="pro",maxTexture=4096;
 function setMode(mode,max){activeMode=mode;maxTexture=max||4096}
 function highResolution(){return activeMode==="pro"&&maxTexture>=4096}
 const state={pro:{value:1},weather:{value:null},shift:{value:null}};
 function uniforms(T){if(!state.weather.value){state.weather.value=new T.Vector4(0,1,0,0);state.shift.value=new T.Vector2()}return {uPro:state.pro,uProWeather:state.weather,uProShift:state.shift}}
 function update(T,mode,sky){uniforms(T);state.pro.value=mode==='pro'?1:0;state.weather.value.set(sky.coverage,sky.day,sky.storm,sky.dusk);state.shift.value.set((sky.driftX+(sky.travelX||0))/111195.08,(sky.driftZ+(sky.travelZ||0))/111195.08)}
 function patch(s,a,b){if(!s.includes(a))throw Error('Pro Ultra missing shader anchor: '+a);return s.replace(a,b)}
 function cloud(mat){
  mat.uniforms.proDetail={value:1};
  let s=mat.fragmentShader;
  s=patch(s,'uniform sampler2D noiseMap;uniform float inside,','uniform float proDetail; uniform sampler2D noiseMap;uniform float inside,');
  s=patch(s,'const int STEPS=32;', 'const int STEPS=64;');
  // Scalloped edges, domain-warped fractal erosion and very small wisps.
  s=patch(s,'  return smoothstep(-.12,.43,f)*smoothstep',`
  if(proDetail>.5){
   float ed=texture2D(noiseMap,p.xz*3.35+p.y*.77+vec2(shapeSeed+.39,.26)).r;
   float wisps=texture2D(noiseMap,p.xy*6.9+p.z*1.56+vec2(.12,shapeSeed+.58)).r;
   f+=(ed-.53)*.24+(wisps-.53)*.11;
   f-=max(0.,.48-ed)*.12*(1.0-convective*.45);
  }
  return smoothstep(-.12,.43,f)*smoothstep`);
  // Beer-Lambert direct light with extra shadow samples at physical distances
  // in the normalized cloud; dual-lobe phase for soft silver lining and core.
  s=patch(s,'    float exposure=clamp(.24+.30*p.y+.64*transmission,.03,.98);',`
    if(proDetail>.5){
     float lightFar=field(p+sunLocal*.70),lightOuter=field(p+sunLocal*1.03);
     transmission=exp(-(lightDen*1.40+lightDepth*1.18+lightFar*.68+lightOuter*.30)*thickness);
    }
    float exposure=clamp(.20+.32*p.y+.68*transmission,.03,.98);`);
  s=patch(s,'    float alpha=1.0-exp(-den*stepLen*6.2*thickness);',`
    if(proDetail>.5){
     float cosTheta=clamp(dot(rd,sunLocal),-1.,1.);
     float g=.62;float hg=(1.-g*g)/pow(max(.05,1.+g*g-2.*g*cosTheta),1.5);
     float softBounce=(1.-transmission)*exp(-den*.85)*(.095+.085*max(0.,p.y));
     lit+=cloudLight*(min(2.5,hg)*.037*transmission+softBounce);
     lit=mix(lit,lit*vec3(.82,.89,1.0),smoothstep(.25,.90,den)*(1.-transmission)*.22);
    }
    float alpha=1.0-exp(-den*stepLen*6.2*thickness);`);
  mat.fragmentShader=s;return mat;
 }
 function sky(mat){
  mat.uniforms.proDetail={value:1};
  let s=mat.fragmentShader;
  s=patch(s,'uniform sampler2D cloudMap;uniform vec2 cloudShift;', 'uniform float proDetail;uniform sampler2D cloudMap;uniform vec2 cloudShift;');
  s=patch(s,'  float moon=dot(',`
  if(proDetail>.5){
   // Altitude-dependent optical depth, Rayleigh phase and warm aerosol path.
   float viewAir=1./(max(0.,d.y)+.13);
   float optical=exp(-viewAir*.135);
   float rayPhase=.75*(1.+s*s);
   float g=.76;
   float miePhase=(1.-g*g)/pow(max(.055,1.+g*g-2.*g*s),1.5);
   vec3 blue=mix(vec3(.085,.32,.66),vec3(.025,.115,.31),altitude);
   vec3 clean=mix(hz,blue,pow(optical,1.7));
   clean+=sunTint*min(miePhase,5.)*.028*exp(-up*2.4);
   clean+=vec3(.026,.053,.090)*rayPhase*optical;
   clean=mix(clean,hz+sunTint*.045,exp(-up*18.)*(1.-altitude*.55));
   float clearFactor=day*(1.-storm)*pow(1.-cloudCover,.88)*(1.-alpha);
   col=mix(col,clean,clearFactor*.55*(1.-dusk*.70));
   // A thin, wind-sheared cirrus layer above the tropospheric deck.
   vec2 fibre=vec2(p.x*1.65+p.y*.48,p.y*.43-p.x*.16)+cloudShift*.27;
   float strand=texture2D(cloudMap,fibre+vec2(.11,.45)).r;
   float feather=texture2D(cloudMap,fibre*vec2(3.7,1.4)+strand*.18).r;
   float veilHigh=smoothstep(.54,.78,strand*.71+feather*.29)*smoothstep(.04,.24,up);
   col=mix(col,mix(cloudLight,sunTint,.22*s),veilHigh*(.08+.28*cloudCover)*day*(1.-storm)*(1.-alpha));
   col=mix(col,hz*vec3(1.04,1.01,.97),exp(-abs(d.y)*24.)*day*.16);
   // Long slant paths warm the sun-facing horizon. Cool the opposite
   // horizon and retain the thinner deep blue zenith above the cloud deck.
   float slant=exp(-max(0.,d.y)*7.5)*smoothstep(-.16,.005,d.y);
   float pathSun=pow(s,5.)*slant;
   float scatter=day*(1.-storm)*(.25+.75*(1.-alpha));
   col=mix(col,col*vec3(.78,.89,1.04),scatter*smoothstep(.04,.62,up)*.65);
   col+=vec3(.12,.066,.028)*pathSun*scatter*(.26+1.6*dusk);
   col+=vec3(.14,.039,.018)*slant*dusk*(.35+.65*s)*(1.-storm);
   // Retain a small bright solar disk instead of a broad flat white patch.
   col+=sunTint*smoothstep(.99995,.999985,s)*.38*clearFactor;
   // Twilight gradient opposite the sun, fading into the blue earth shadow.
   float antiSun=clamp(-dot(d,normalize(sunDir)),0.,1.);
   float twilight=dusk*antiSun*(1.-alpha)*(1.-storm)*smoothstep(-.05,.03,d.y);
   float roseBand=exp(-abs(d.y-.115)*17.);
   col=mix(col,vec3(.29,.32,.49),twilight*(1.-smoothstep(.01,.13,d.y))*.56);
   col+=vec3(.18,.065,.046)*roseBand*twilight;
   // Backlit upper cloud rims use the existing noise sheet, without extra textures.
   float edgeLight=4.*alpha*(1.-alpha)*smoothstep(.53,1.,s)*day*(1.-storm);
   col+=edgeLight*mix(vec3(.09,.10,.12),vec3(.24,.125,.043),dusk);
   float cirrus=texture2D(cloudMap,p*1.5+cloudShift*.4+vec2(.75,.17)).r;
   cirrus=smoothstep(.62,.85,cirrus)*smoothstep(.12,.38,up)*(1.-above);
   col=mix(col,cloudLight,cirrus*cloudCover*(1.-storm)*.16);
  }
  float moon=dot(`);
  mat.fragmentShader=s;return mat;
 }
 function deck(mat){
  mat.uniforms.proDetail={value:1};
  let s=mat.fragmentShader;
  s=patch(s,'uniform float cover,strength,day,wet;', 'uniform float proDetail,cover,strength,day,wet;');
  s=patch(s,'  float edge=1.-smoothstep',`
  if(proDetail>.5){
   float curl=texture2D(noiseMap,p*12.5+vec2(.83,.64)).r;
   float billowFine=texture2D(noiseMap,p*5.4+sunDir.xz*.019+vec2(.25,.61)).r;
   float relief=clamp(.6+(middle-billowFine)*1.8+(fine-curl)*.7,0.,1.);
   float erosion=(curl-.5)*.12+(billowFine-.5)*.08;
   // Raise scattered formations into distinct, sunlit banks.
   float crest=smoothstep(.53,.78,billow*.58+middle*.42);
   n+=crest*.065+cover*(1.-cover)*.115;
   float sunSlope=clamp((large-sunward)*3.6+(middle-sunDetail)*2.2,-1.,1.);
   cloud*=1.+sunSlope*.16*day;
   float highlight=texture2D(noiseMap,p*5.4-sunDir.xz*.052+vec2(.25,.61)).r;
   float selfShade=clamp((billowFine-highlight)*1.95,-.35,.35);
   cloud*=1.+selfShade*day*(.50+.32*crest);
   cloud+=cloudLight*max(0.,sunSlope)*crest*.14*day;
   density=smoothstep(threshold-.055,threshold+.092,n+erosion);
   cloud=mix(cloud*vec3(.82,.88,.96),cloud*1.08,relief);
   cloud+=cloudLight*smoothstep(.68,.94,relief)*(1.-body)*day*.09;
  }
  float edge=1.-smoothstep`);
  mat.fragmentShader=s;return mat;
 }
 const terrainCommon=`
 uniform float uPro; uniform vec4 uProWeather; uniform vec2 uProShift;
 // Weather-driven soft shadow field, anchored to simulated geographic metres.
 float proHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float proNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(proHash(i),proHash(i+vec2(1,0)),f.x),mix(proHash(i+vec2(0,1)),proHash(i+vec2(1,1)),f.x),f.y);}
 float proCloudShadow(vec2 geo){vec2 p=(geo+uProShift)*18.;float n=proNoise(p)*.62+proNoise(p*2.8)*.28+proNoise(p*6.3)*.1;
  return 1.-smoothstep(.80-uProWeather.x*.48,.94-uProWeather.x*.45,n)*uProWeather.y*(.20+.13*uProWeather.z);}
 `;
 function terrain(shader,T,cruise=false){
  Object.assign(shader.uniforms,uniforms(T));
  let s=shader.fragmentShader;
  s=patch(s,'#include <common>','#include <common>\n'+terrainCommon);
  if(cruise){
   s=patch(s,'  diffuseColor.rgb*=1.-uCityNight*.63;',`
   if(uPro>.5){
    float landFine=proNoise(aGeo*3400.);
    float lod=1.-smoothstep(.4,1.7,length(fwidth(aGeo*3400.)));
    float strata=proNoise(vec2(aGeo.x*1450.+vCruiseElev*.021,aGeo.y*3900.));
    float crease=smoothstep(.04,.33,steep)*(.92+.13*strata);
    float micro=mix(1.,.84+.32*landFine,lod*(1.-actualPhoto*.70));
    diffuseColor.rgb*=mix(1.,micro*(1.-crease*.15),land3D);
    diffuseColor.rgb*=mix(1.,proCloudShadow(aGeo),uHorizonFade);
    // Depth cues between ridges, preserving the unfiltered CITRA view.
    float rangeKm=length(vViewPosition)*.001;
    float airDepth=(1.-exp(-rangeKm*.021))*uHorizonFade*uProWeather.y;
    vec3 airTint=mix(vec3(.33,.49,.67),vec3(.62,.60,.56),uProWeather.w);
    airDepth*=1.-.52*smoothstep(0.,3000.,vCruiseElev);
    diffuseColor.rgb=mix(diffuseColor.rgb,airTint,airDepth*.46);
    // Depth and coastal colour are restricted to the 3D water mask.
    float coast=1.-smoothstep(0.,180.,abs(vCruiseElev));
    vec3 seabed=mix(vec3(.012,.065,.115),vec3(.027,.22,.235),coast*.77);
    float seaWeight=blueSea*uHorizonFade*uProWeather.y;
    diffuseColor.rgb=mix(diffuseColor.rgb,seabed,seaWeight*(.52-.36*actualPhoto));
    // Contour the shallows; keep the satellite-only camera ungraded.
    float banks=1.-smoothstep(.10,.51,abs(blueSea-.48));
    float surfLine=smoothstep(.35,.68,strata)*banks*coast*seaWeight;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.42,.45),surfLine*.37);
    float ridgeLight=smoothstep(300.,2600.,vCruiseElev)-.42;
    diffuseColor.rgb*=1.+land3D*crease*ridgeLight*.18*uProWeather.y;
   }
   diffuseColor.rgb*=1.-uCityNight*.63;`);
  }else{
   s=patch(s,'   diffuseColor.rgb*=natural',`
   if(uPro>.5){
    float surfaceDetail=proNoise(p*.19)*.56+proNoise(p*.73)*.44;
    float detailFade=1.-smoothstep(.45,1.65,length(fwidth(p*.73)));
    float strata=proNoise(vec2(p.x*.037+height*.015,p.y*.115));
    float lithology=mix(.82,1.16,strata);
    natural*=mix(1.,mix(.86,1.14,surfaceDetail)*mix(1.,lithology,boostRock*.48),dryLand*detailFade*fine*(1.-airfield*.8));
    natural*=mix(1.,proCloudShadow(geo),1.-uPhoto);
    // Shaded canopy and exposed field edges anchored to ground metres.
    vec2 grove=mat2(.83,.56,-.56,.83)*p;
    float groveDepth=proNoise(grove*.077);
    float windrow=proNoise(grove*vec2(.012,.17));
    float farFade=1.-smoothstep(1400.,6200.,distanceToEye);
    float greenLand=smoothstep(.003,.051,natural.g-natural.r*.88);
    float texturedLand=dryLand*(1.-airfield)*(1.-uPhoto)*farFade;
    float roughCanopy=.73+.52*groveDepth+.12*(windrow-.5);
    natural*=mix(1.,mix(.91+.18*windrow,roughCanopy,greenLand),texturedLand);
    // Field margins and wet canopy contrast, anchored to the ground.
    float fieldBoundary=1.-smoothstep(.01,.09,abs(windrow-.53));
    float margin=fieldBoundary*texturedLand*greenLand*detailFade;
    natural*=1.-margin*.13;
    natural=mix(natural,natural*vec3(.82,.92,.96),uProWeather.z*texturedLand);
    float foamBand=smoothstep(.015,.38,sea)*(1.-smoothstep(.48,.98,sea));
    float foamBreak=smoothstep(.43,.72,surfaceDetail+.09*sin(p.x*.26+p.y*.17+uTerrainTime*.72));
    natural=mix(natural,vec3(.68,.82,.81),foamBand*foamBreak*fine*(1.-uPhoto)*.41);
    float seaMask=max(sea,boostWater)*(1.-uPhoto);
    float sunGlitter=smoothstep(.68,.92,groveDepth*.56+windrow*.44)*farFade;
    natural+=vec3(.16,.20,.22)*sunGlitter*seaMask*uProWeather.y*(1.-uProWeather.z);
    float swell=.5+.5*sin(p.x*.041+p.y*.024+uTerrainTime*.56);
    float ripple=.5+.5*sin(p.x*.21-p.y*.18+uTerrainTime*.95);
    natural*=mix(1.,.91+.12*swell+.06*ripple,seaMask*(1.-photoCoverage*.68)*fine);

    boostTerrainHeight+=surfaceDetail*.075*dryLand*detailFade*fine*(1.-airfield)*(1.-uPhoto);
   }
   diffuseColor.rgb*=natural`);
  }
  shader.fragmentShader=s;return shader;
 }
 let refl=null,reflKey='';
 // Dynamic environment captures the same weather palette and solar direction
 // as the sky. Refresh on quantized changes, not every simulation frame.
 function environment(T,parts,sky,day,cover,mode,canvasFactory){
  if(mode!=='pro'){for(const m of parts)if(m.userData.proOriginalEnv){m.envMap=m.userData.proOriginalEnv;delete m.userData.proOriginalEnv;m.needsUpdate=true}return}
  const {zenith,horizon,sunDir,sunTint}=sky.uniforms,dir=sunDir.value;
  const key=[Math.round(day*8),Math.round(cover*6),Math.round(dir.x*6),Math.round(dir.y*6),Math.round(dir.z*6)].join(':');
  if(!refl||key!==reflKey){
   const side=128,faces=[],old=refl,face=(i,u,v)=>[[1,-v,-u],[-1,-v,u],[u,1,v],[u,-1,-v],[u,-v,1],[-u,-v,-1]][i];
   for(let j=0;j<6;j++){
    const c=canvasFactory();c.width=c.height=side;const ctx=c.getContext('2d'),d=ctx.createImageData(side,side);
    for(let y=0;y<side;y++)for(let x=0;x<side;x++){
     let [a,b,z]=face(j,(x+.5)/side*2-1,(y+.5)/side*2-1),L=Math.hypot(a,b,z);a/=L;b/=L;z/=L;
     const blend=Math.pow(Math.max(0,b),.65),land=Math.max(0,-b),dot=Math.max(0,a*dir.x+b*dir.y+z*dir.z);
     const detail=(Math.sin(a*13+z*8)+Math.sin(a*19-z*11+b*6))*.25+.5;
     const cloud=Math.max(0,b)*cover*detail*.42,glare=(Math.pow(dot,70)*.16+Math.pow(dot,640)*.48)*(1-cover*.8)*day;
     const k=(y*side+x)*4;
     for(let n=0;n<3;n++){const name=['r','g','b'][n],base=horizon.value[name]*(1-blend)+zenith.value[name]*blend,ground=[.21,.24,.20][n]*(.22+day*.78);
      const value=(base*(1-land)+ground*land)*(1-cloud)+(.72+day*.16)*cloud+sunTint.value[name]*glare;
      d.data[k+n]=Math.max(0,Math.min(255,Math.round(value*255)));
     }d.data[k+3]=255;
    }ctx.putImageData(d,0,0);faces.push(c)
   }
   refl=new T.CubeTexture(faces);refl.encoding=T.sRGBEncoding;refl.needsUpdate=true;reflKey=key;
   if(old)old.dispose();
  }
  for(const m of parts)if(m.envMap&&m.isMeshStandardMaterial){if(!m.userData.proOriginalEnv)m.userData.proOriginalEnv=m.envMap;if(m.envMap!==refl){m.envMap=refl;m.needsUpdate=true}}
 }
 function ocean(mat){
  mat.uniforms.proDetail={value:1};let s=mat.fragmentShader;
  s=patch(s,'uniform float time,day;','uniform float time,day,proDetail;');
  s=patch(s,'     vec3 viewDir=normalize(cameraPosition-vWorld);',`
     if(proDetail>.5){
      float swell=p.x*.018-p.y*.026+time*.41,ripple=p.x*.39+p.y*.53+time*1.24;
      float capillary=p.x*.93-p.y*.79+time*1.59;
      n=normalize(n+vec3(.055*cos(swell)+.019*cos(ripple)+.006*cos(capillary),0.,-.042*cos(swell)+.016*cos(ripple)-.008*cos(capillary)));
     }
     vec3 viewDir=normalize(cameraPosition-vWorld);`);
  s=patch(s,'     gl_FragColor=vec4(col,1.);',`
     if(proDetail>.5){
      float glint=pow(max(dot(reflect(-normalize(sunDir),n),viewDir),0.),145.);
      col+=vec3(1.,.93,.81)*glint*day*.23;
      float grazing=1.-smoothstep(.0,.48,abs(viewDir.y));
      float twilightSea=1.-smoothstep(.05,.4,abs(sunDir.y));
      vec3 reflectionTint=mix(reflected,vec3(.97,.51,.28),twilightSea*day*.72);
      col=mix(col,reflectionTint,grazing*(.08+.18*fresnel));
      float trail=pow(max(0.,dot(reflect(-normalize(sunDir),n),viewDir)),14.);
      col+=vec3(.23,.135,.064)*trail*twilightSea*day;
     }
     gl_FragColor=vec4(col,1.);`);
  mat.fragmentShader=s;return mat;
 }
 // A nadir image is a north-up geographic photograph. Use its native
 // pixels instead of lighting, fogging and resampling the DEM mesh a second time.
 function photoPlan(images,lat,lon,w,h,angle,footprint,zoom){
  if(![lat,lon,w,h,angle,footprint,zoom].every(Number.isFinite)||w<=0||h<=0||zoom<=0||footprint<=0)return null;
  const cos=Math.max(.12,Math.cos(lat*Math.PI/180)),c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
  const boxW=w*c+h*s,boxH=h*c+w*s;
  let best=null;
  for(const item of images){
   if(!item?.image||!item.bounds)continue;
   const {west,south,east,north}=item.bounds;
   const iw=item.image.naturalWidth||item.image.width,ih=item.image.naturalHeight||item.image.height;
   if(!(west<lon&&lon<east&&south<lat&&lat<north&&iw>0&&ih>0))continue;
   const mx=111195*cos,my=111195;
   const res=Math.max((east-west)*mx/iw,(north-south)*my/ih);
   // Limit default magnification to ~1.55 CSS pixels per source pixel.
   // Explicit pinch zoom can still magnify a photograph.
   const ideal=Math.max(footprint/h,res*.65/Math.max(1,zoom));
   const limit=Math.min(2*mx*Math.min(lon-west,east-lon)/boxW,2*my*Math.min(lat-south,north-lat)/boxH);
   if(limit<ideal*.88)continue;
   const mpp=Math.min(ideal,limit);
   if(!best||res<best.res)best={image:item.image,region:item.region,res,mpp,
    x:(west-lon)*mx/mpp,y:(lat-north)*my/mpp,width:(east-west)*mx/mpp,height:(north-south)*my/mpp};
  }
  return best;
 }
 return Object.freeze({photoPlan,preset,pixelRatio,adjustRatio,setMode,highResolution,update,cloud,sky,deck,terrain,environment,ocean});
})();
if(typeof module!=='undefined')module.exports=SkyProUltra;else window.SkyProUltra=SkyProUltra;
