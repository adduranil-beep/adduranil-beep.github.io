/* Stronger realism v4 - better lighting, materials, night/day, ocean, sky, aircraft */
(function(){
  'use strict';
  let applied = 0;
  function apply(){
    if(!window.THREE) return;
    const T = window.THREE;
    applied++;

    if(window.renderer){
      window.renderer.toneMapping = T.ACESFilmicToneMapping;
      window.renderer.toneMappingExposure = 1.45;
      window.renderer.outputEncoding = T.sRGBEncoding;
      window.renderer.shadowMap.enabled = true;
      window.renderer.shadowMap.type = T.PCFSoftShadowMap;
      window.renderer.physicallyCorrectLights = true;
    }

    if(typeof window.material === 'function' && !window.material.__patched){
      const orig = window.material;
      window.material = function(c, r, m){
        const mat = orig(c, r || 0.32, m || 0.25);
        if(mat){
          mat.envMapIntensity = 1.25;
          mat.roughness = Math.min(mat.roughness ?? 0.4, 0.4);
          mat.metalness = Math.max(mat.metalness ?? 0.1, 0.2);
          mat.clearcoat = mat.clearcoat || 0.4;
          mat.clearcoatRoughness = 0.1;
        }
        return mat;
      };
      window.material.__patched = true;
    }

    if(window.sky && window.sky.material && window.sky.material.uniforms){
      const u = window.sky.material.uniforms;
      if(u.zenith) u.zenith.value.setHex(0x0a3268);
      if(u.horizon) u.horizon.value.setHex(0xa8c0d0);
    }

    if(window.water && window.water.material){
      const wm = window.water.material;
      if(wm.roughness !== undefined) wm.roughness = 0.05;
      if(wm.metalness !== undefined) wm.metalness = 0.2;
    }

    if(window.hemi){
      window.hemi.intensity = 1.3;
      window.hemi.color.setHex(0xf0f8ff);
      window.hemi.groundColor.setHex(0x4a5a3a);
    }
    if(window.sun){
      window.sun.intensity = 1.6;
      window.sun.color.setHex(0xfff5e0);
    }

    if(window.scene && window.scene.fog){
      window.scene.fog.density = 0.000035;
    }

    if(applied <= 3) console.log('Realism v4 applied #' + applied);
  }

  const run = () => { apply(); setTimeout(apply, 600); setTimeout(apply, 1800); setTimeout(apply, 4000); };
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
