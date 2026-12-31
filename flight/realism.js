/* HDR-aware PBR rendering for Skyways - detailed exposure and tone mapping */
(function(){
  'use strict';
  function getTimeOfDay(){
    const sun = window.sun;
    if(!sun) return 'day';
    const i = sun.intensity || 1;
    if(i < 0.35) return 'night';
    if(i < 0.7) return 'dusk';
    return 'day';
  }

  function applyHDR(){
    if(!window.THREE || !window.renderer) return;
    const T = window.THREE;
    const tod = getTimeOfDay();

    window.renderer.toneMapping = T.ACESFilmicToneMapping;
    window.renderer.outputEncoding = T.sRGBEncoding;
    window.renderer.physicallyCorrectLights = true;

    let exposure = 1.38;
    if(tod === 'night') exposure = 1.72;
    else if(tod === 'dusk') exposure = 1.52;
    else exposure = 1.32;

    window.renderer.toneMappingExposure = exposure;

    if(window.renderer.gammaFactor !== undefined){
      window.renderer.gammaFactor = tod === 'night' ? 2.1 : 2.0;
    }

    window.renderer.shadowMap.enabled = tod !== 'night';
    window.renderer.shadowMap.type = T.PCFSoftShadowMap;

    if(typeof window.material === 'function' && !window.material.__hdrPatched){
      const orig = window.material;
      window.material = function(c, r, m){
        const mat = orig(c, r || 0.34, m || 0.2);
        if(mat){
          mat.envMapIntensity = tod === 'night' ? 0.75 : (tod === 'dusk' ? 1.0 : 1.28);
          mat.roughness = Math.min(mat.roughness ?? 0.42, tod === 'day' ? 0.36 : 0.5);
          mat.metalness = Math.max(mat.metalness ?? 0.1, tod === 'day' ? 0.24 : 0.14);
          if(mat.clearcoat !== undefined){
            mat.clearcoat = tod === 'day' ? 0.5 : 0.25;
            mat.clearcoatRoughness = 0.07;
          }
        }
        return mat;
      };
      window.material.__hdrPatched = true;
    }

    if(window.sky && window.sky.material && window.sky.material.uniforms){
      const u = window.sky.material.uniforms;
      if(tod === 'day'){
        if(u.zenith) u.zenith.value.setHex(0x1c72b8);
        if(u.horizon) u.horizon.value.setHex(0xd8e8f0);
      } else if(tod === 'dusk'){
        if(u.zenith) u.zenith.value.setHex(0x4a2a50);
        if(u.horizon) u.horizon.value.setHex(0xe8a070);
      } else {
        if(u.zenith) u.zenith.value.setHex(0x081828);
        if(u.horizon) u.horizon.value.setHex(0x1a2838);
      }
    }

    if(window.hemi){
      if(tod === 'day'){
        window.hemi.intensity = 1.45;
        window.hemi.color.setHex(0xf8fcff);
        window.hemi.groundColor.setHex(0x5c6c4c);
      } else if(tod === 'dusk'){
        window.hemi.intensity = 0.95;
        window.hemi.color.setHex(0xffaa88);
        window.hemi.groundColor.setHex(0x3a2a20);
      } else {
        window.hemi.intensity = 0.75;
        window.hemi.color.setHex(0x3a5a7a);
        window.hemi.groundColor.setHex(0x1a2a1a);
      }
    }

    if(window.sun){
      if(tod === 'day'){
        window.sun.intensity = 1.85;
        window.sun.color.setHex(0xfffaf0);
      } else if(tod === 'dusk'){
        window.sun.intensity = 0.9;
        window.sun.color.setHex(0xff8855);
      } else {
        window.sun.intensity = Math.max(window.sun.intensity, 0.4);
        window.sun.color.setHex(0x90a0b0);
      }
    }

    if(window.scene && window.scene.fog){
      window.scene.fog.density = tod === 'night' ? 0.000026 : (tod === 'dusk' ? 0.000038 : 0.00003);
    }

    console.log('HDR PBR applied - ' + tod + ' (exposure ' + exposure.toFixed(2) + ')');
  }

  const run = () => {
    applyHDR();
    setTimeout(applyHDR, 500);
    setTimeout(applyHDR, 1500);
    setTimeout(applyHDR, 3500);
  };
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
  setInterval(applyHDR, 6000);
})();
