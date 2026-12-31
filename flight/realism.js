/* Night-time PBR optimization for Skyways */
(function(){
  'use strict';
  function isNight(){
    if(window.sun && window.sun.intensity < 0.4) return true;
    if(window.scene && window.scene.fog && window.scene.fog.color){
      const c = window.scene.fog.color;
      if(c.r < 0.3 && c.g < 0.35 && c.b < 0.45) return true;
    }
    return false;
  }

  function applyNight(){
    if(!window.THREE) return;
    const T = window.THREE;
    const night = isNight();

    if(window.renderer){
      window.renderer.toneMapping = T.ACESFilmicToneMapping;
      window.renderer.toneMappingExposure = night ? 1.65 : 1.42;
      window.renderer.outputEncoding = T.sRGBEncoding;
      window.renderer.physicallyCorrectLights = true;
      window.renderer.shadowMap.enabled = !night;
    }

    if(typeof window.material === 'function' && !window.material.__nightPatched){
      const orig = window.material;
      window.material = function(c, r, m){
        const mat = orig(c, r || 0.35, m || 0.18);
        if(mat){
          mat.envMapIntensity = night ? 0.85 : 1.2;
          mat.roughness = Math.min(mat.roughness ?? 0.45, night ? 0.55 : 0.42);
          mat.metalness = Math.max(mat.metalness ?? 0.1, night ? 0.12 : 0.2);
          if(night && mat.emissive) mat.emissiveIntensity = Math.max(mat.emissiveIntensity || 0, 0.15);
        }
        return mat;
      };
      window.material.__nightPatched = true;
    }

    if(window.sky && window.sky.material && window.sky.material.uniforms && night){
      const u = window.sky.material.uniforms;
      if(u.zenith) u.zenith.value.setHex(0x0a1a30);
      if(u.horizon) u.horizon.value.setHex(0x1a2a40);
    }

    if(window.hemi){
      window.hemi.intensity = night ? 0.85 : 1.25;
      if(night){
        window.hemi.color.setHex(0x4a6a8a);
        window.hemi.groundColor.setHex(0x2a3a2a);
      }
    }

    if(window.sun && night){
      window.sun.intensity = Math.max(window.sun.intensity, 0.35);
      window.sun.color.setHex(0xa0b0c0);
    }

    if(window.scene && window.scene.fog && night){
      window.scene.fog.density = 0.000028;
    }

    console.log('Night PBR optimization applied (night=' + night + ')');
  }

  const run = () => {
    applyNight();
    setTimeout(applyNight, 800);
    setTimeout(applyNight, 2500);
  };
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
  setInterval(applyNight, 8000);
})();
