/* Daytime PBR optimization for Skyways */
(function(){
  'use strict';
  function isDay(){
    if(window.sun && window.sun.intensity > 0.7) return true;
    if(window.scene && window.scene.fog && window.scene.fog.color){
      const c = window.scene.fog.color;
      if(c.r > 0.6 && c.g > 0.65 && c.b > 0.7) return true;
    }
    return true;
  }

  function applyDay(){
    if(!window.THREE) return;
    const T = window.THREE;
    const day = isDay();

    if(window.renderer){
      window.renderer.toneMapping = T.ACESFilmicToneMapping;
      window.renderer.toneMappingExposure = day ? 1.35 : 1.55;
      window.renderer.outputEncoding = T.sRGBEncoding;
      window.renderer.physicallyCorrectLights = true;
      window.renderer.shadowMap.enabled = true;
      window.renderer.shadowMap.type = T.PCFSoftShadowMap;
    }

    if(typeof window.material === 'function' && !window.material.__dayPatched){
      const orig = window.material;
      window.material = function(c, r, m){
        const mat = orig(c, r || 0.3, m || 0.22);
        if(mat){
          mat.envMapIntensity = day ? 1.35 : 0.9;
          mat.roughness = Math.min(mat.roughness ?? 0.4, day ? 0.38 : 0.5);
          mat.metalness = Math.max(mat.metalness ?? 0.1, day ? 0.22 : 0.14);
          mat.clearcoat = mat.clearcoat || (day ? 0.45 : 0.2);
          mat.clearcoatRoughness = 0.08;
        }
        return mat;
      };
      window.material.__dayPatched = true;
    }

    if(window.sky && window.sky.material && window.sky.material.uniforms && day){
      const u = window.sky.material.uniforms;
      if(u.zenith) u.zenith.value.setHex(0x1a6ab0);
      if(u.horizon) u.horizon.value.setHex(0xd0e0ea);
    }

    if(window.hemi && day){
      window.hemi.intensity = 1.4;
      window.hemi.color.setHex(0xf5fbff);
      window.hemi.groundColor.setHex(0x5a6a4a);
    }
    if(window.sun && day){
      window.sun.intensity = 1.75;
      window.sun.color.setHex(0xfff8e8);
    }

    if(window.scene && window.scene.fog && day){
      window.scene.fog.density = 0.000032;
    }

    console.log('Daytime PBR optimization applied (day=' + day + ')');
  }

  const run = () => {
    applyDay();
    setTimeout(applyDay, 700);
    setTimeout(applyDay, 2000);
  };
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
  setInterval(applyDay, 10000);
})();
