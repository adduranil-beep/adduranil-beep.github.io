/* Visual realism overrides for Skyways - applied after flight.js loads */
(function(){
  'use strict';
  function apply(){
    if(!window.THREE || !window.renderer) return setTimeout(apply, 100);
    const T = window.THREE;
    if(window.renderer){
      window.renderer.toneMappingExposure = 1.28;
      window.renderer.outputEncoding = T.sRGBEncoding;
    }
    if(typeof window.material === 'function'){
      const orig = window.material;
      window.material = function(c, roughness=0.48, metalness=0.15){
        const m = orig(c, roughness, metalness);
        if(m && m.envMapIntensity !== undefined) m.envMapIntensity = 0.9;
        if(m) m.roughness = Math.min(m.roughness || 0.5, 0.55);
        return m;
      };
    }
    if(window.sky && window.sky.material && window.sky.material.uniforms){
      const u = window.sky.material.uniforms;
      if(u.zenith) u.zenith.value.setHex(0x1a5fa0);
    }
    console.log('Skyways realism overrides applied');
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply);
  else apply();
  setTimeout(apply, 500);
  setTimeout(apply, 2000);
})();
