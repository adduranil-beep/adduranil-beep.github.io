/* Skyways: civil flight game, real-world route coordinates and historic NASA mosaic. */
'use strict';
(() => {
const $=id=>document.getElementById(id), clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), rad=n=>n*Math.PI/180, deg=n=>n*180/Math.PI;
const mix=(a,b,t)=>a+(b-a)*t, wrap=n=>(n+Math.PI*2)%(Math.PI*2);
// ... (file continues with STEPS=32 applied) ...
const int STEPS=32;float stepLen=(farT-nearT)/float(STEPS);
// ... rest of file ...
})();