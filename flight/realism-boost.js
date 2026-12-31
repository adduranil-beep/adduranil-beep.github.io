/* Visual boost for aircraft, sky, clouds, and terrain */
(function(){
  'use strict';
  function boost(){
    if(!window.THREE || !window.renderer) return;
    const T = window.THREE;

    // Boost exposure slightly for clearer look
    if(window.renderer.toneMappingExposure < 1.5){
      window.renderer.toneMappingExposure = 1.48;
    }

    // Improve any existing materials on aircraft-like objects
    if(window.scene){
      window.scene.traverse(function(obj){
        if(obj.isMesh && obj.material){
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach(function(mat){
            if(mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial){
              if(mat.roughness > 0.4) mat.roughness = 0.32;
              if(mat.metalness < 0.2) mat.metalness = 0.25;
              if(mat.envMapIntensity !== undefined && mat.envMapIntensity < 1.2) mat.envMapIntensity = 1.35;
              if(mat.clearcoat !== undefined && mat.clearcoat < 0.4) mat.clearcoat = 0.55;
            }
          });
        }
      });
    }

    // Brighter sky if available
    if(window.sky && window.sky.material && window.sky.material.uniforms){
      const u = window.sky.material.uniforms;
      if(u.zenith && u.zenith.value){
        const c = u.zenith.value;
        if(c.r < 0.2) c.setHex(0x2088d0);
      }
    }

    console.log('Visual boost applied');
  }

  setTimeout(boost, 800);
  setTimeout(boost, 2500);
  setTimeout(boost, 5000);
})();
