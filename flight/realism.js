/* Stronger visual realism overrides for Skyways */
(function(){
  'use strict';
  function apply(){
    if(!window.THREE) return setTimeout(apply, 150);
    const T = window.THREE;

    // Stronger exposure and tone mapping
    if(window.renderer){
      window.renderer.toneMapping = T.ACESFilmicToneMapping;
      window.renderer.toneMappingExposure = 1.35;
      window.renderer.outputEncoding = T.sRGBEncoding;
      window.renderer.shadowMap.enabled = true;
      window.renderer.shadowMap.type = T.PCFSoftShadowMap;
    }

    // Better material defaults
    if(typeof window.material === 'function'){
      const orig = window.material;
      window.material = function(c, roughness, metalness){
        const m = orig(c, roughness || 0.42, metalness || 0.18);
        if(m){
          m.envMapIntensity = 1.05;
          m.roughness = Math.min(m.roughness ?? 0.5, 0.48);
          m.metalness = Math.max(m.metalness ?? 0.1, 0.15);
          if(m.clearcoat !== undefined) m.clearcoat = 0.3;
        }
        return m;
      };
    }

    // Deeper, more realistic sky
    if(window.sky && window.sky.material && window.sky.material.uniforms){
      const u = window.sky.material.uniforms;
      if(u.zenith) u.zenith.value.setHex(0x0f4a8a);
      if(u.horizon) u.horizon.value.setHex(0xc8d8e4);
    }

    // Slightly denser fog for atmosphere
    if(window.scene && window.scene.fog){
      window.scene.fog.density = 0.000048;
    }

    console.log('Stronger Skyways realism applied');
  }
  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', apply);
  } else {
    apply();
  }
  setTimeout(apply, 800);
  setTimeout(apply, 2500);
})();
