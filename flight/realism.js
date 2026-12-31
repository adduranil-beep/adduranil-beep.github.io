/* Enhanced visual realism for Skyways - buildings, terrain, clouds, aircraft, ocean, sky */
(function(){
  'use strict';
  function apply(){
    if(!window.THREE) return setTimeout(apply, 200);
    const T = window.THREE;

    // Renderer upgrades
    if(window.renderer){
      window.renderer.toneMapping = T.ACESFilmicToneMapping;
      window.renderer.toneMappingExposure = 1.38;
      window.renderer.outputEncoding = T.sRGBEncoding;
      window.renderer.shadowMap.enabled = true;
      window.renderer.shadowMap.type = T.PCFSoftShadowMap;
      window.renderer.physicallyCorrectLights = true;
    }

    // Material improvements (aircraft, buildings, terrain)
    if(typeof window.material === 'function'){
      const orig = window.material;
      window.material = function(c, roughness, metalness){
        const m = orig(c, roughness || 0.38, metalness || 0.22);
        if(m){
          m.envMapIntensity = 1.15;
          m.roughness = Math.min(m.roughness ?? 0.5, 0.45);
          m.metalness = Math.max(m.metalness ?? 0.08, 0.18);
          if(m.clearcoat !== undefined) m.clearcoat = 0.35;
          if(m.clearcoatRoughness !== undefined) m.clearcoatRoughness = 0.12;
        }
        return m;
      };
    }

    // Sky improvements
    if(window.sky && window.sky.material && window.sky.material.uniforms){
      const u = window.sky.material.uniforms;
      if(u.zenith) u.zenith.value.setHex(0x0c3d7a);
      if(u.horizon) u.horizon.value.setHex(0xb8cfdc);
      if(u.sunTint) u.sunTint.value.setHex(0xffe6a0);
    }

    // Ocean / water
    if(window.water && window.water.material){
      const wm = window.water.material;
      if(wm.uniforms && wm.uniforms.opacity) wm.uniforms.opacity.value = 0.92;
      if(wm.roughness !== undefined) wm.roughness = 0.08;
      if(wm.metalness !== undefined) wm.metalness = 0.15;
    }

    // Fog / atmosphere
    if(window.scene && window.scene.fog){
      window.scene.fog.density = 0.000042;
      if(window.scene.fog.color) window.scene.fog.color.setHex(0xc5d5e0);
    }

    // Hemisphere light boost for terrain & buildings
    if(window.hemi){
      window.hemi.intensity = 1.15;
      window.hemi.color.setHex(0xe8f4ff);
      window.hemi.groundColor.setHex(0x5a6b4a);
    }

    // Sun light
    if(window.sun){
      window.sun.intensity = 1.45;
      window.sun.color.setHex(0xfff0d0);
    }

    console.log('Enhanced Skyways realism v3 applied');
  }

  function retry(){ apply(); setTimeout(apply, 1000); setTimeout(apply, 3000); }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', retry);
  else retry();
})();
