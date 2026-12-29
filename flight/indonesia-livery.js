/* Civil game liveries inspired by public airline reference material.
   Exact logo assets are in brand-assets.js; painted geometry is illustrative. */
'use strict';
const SkyIndoLivery=(()=>{
 const profiles=Object.freeze({
  ga:{shell:'#f4f7f9',engine:'#eef2f4',tip:'#0876a6',u:.133,z:-8.4,w:740,h:130,tail:'nature'},
  qg:{shell:'#f4f7f8',engine:'#45a438',tip:'#56af35',u:.165,z:-7.0,w:720,h:158,tail:'asset'},
  jt:{shell:'#f9fafb',engine:'#f5f6f8',tip:'#e52028',u:.190,z:-7.0,w:760,h:172,tail:'asset'},
  id:{shell:'#f8fafb',engine:'#c90031',tip:'#d00034',u:.190,z:-6.8,w:780,h:180,tail:'batik'},
  qz:{shell:'#d30e27',engine:'#d30e27',tip:'#d30e27',u:.197,z:-4.7,w:1080,h:205,tail:'asset',whiteTitle:true,mirrorText:true},
  iu:{shell:'#f3ede3',engine:'#bc9369',tip:'#c29873',u:.165,z:-6.4,w:940,h:145,tail:'asset'},
  iw:{shell:'#f8fafb',engine:'#d91d2a',tip:'#e52028',u:.199,z:-7.5,w:900,h:240,tail:'parent',mirrorText:true},
  il:{shell:'#f9fafb',engine:'#1b4e91',tip:'#2e68a7',u:.123,z:-9.0,w:650,h:125,tail:'trigana'},
  'tn-atr':{shell:'#f9fafb',engine:'#c8202b',tip:'#d21e26',u:.212,z:-7.1,w:835,h:170,tail:'tenun'},
  nz:{shell:'#f3f4f4',engine:'#24282a',tip:'#202124',u:.135,z:-7.8,w:910,h:135,tail:'mark',mirrorText:true},
  pg:{shell:'#f7fafc',engine:'#e7f2f8',tip:'#306fac',u:.143,z:-7.4,w:625,h:180,tail:'mark',mirrorText:true},
  fy:{shell:'#faf9f7',engine:'#e9751c',tip:'#f48c18',u:.168,z:-7.2,w:800,h:180,tail:'mark',mirrorText:true},
  '6e':{shell:'#f8fafb',engine:'#203495',tip:'#17328e',u:.156,z:-7.2,w:840,h:170,tail:'mark',mirrorText:true},
  jc:{shell:'#f8fafb',engine:'#f7f7f5',tip:'#bf1e2c',u:.132,z:-7.8,w:860,h:125,tail:'parent'},
  ip:{shell:'#f6f8f9',engine:'#f8fafb',tip:'#ca2439',u:.185,z:-6.8,w:850,h:150,tail:'ribbon'}
 });
 const get=id=>Object.prototype.hasOwnProperty.call(profiles,id)?profiles[id]:null;
 function polygon(ctx,coords,fill){ctx.fillStyle=fill;ctx.beginPath();coords.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill()}
 function batik(ctx,w,h){
  ctx.fillStyle='#233158';ctx.fillRect(0,0,w,h);
  // Rhombus lattice and concentric yellow/red/navy squares characteristic of the reference.
  const step=w/4.8;ctx.save();ctx.translate(w*.50,h*.55);ctx.rotate(-Math.PI/5);
  for(let y=-h*2;y<h*2;y+=step)for(let x=-w*2;x<w*2;x+=step){
   ctx.fillStyle='#bf1832';ctx.fillRect(x+step*.035,y+step*.035,step*.93,step*.93);
   ctx.strokeStyle='#e6b63d';ctx.lineWidth=step*.075;ctx.strokeRect(x+step*.09,y+step*.09,step*.82,step*.82);
   ctx.fillStyle='#21315b';ctx.fillRect(x+step*.25,y+step*.25,step*.50,step*.50);
   ctx.fillStyle='#d6ad49';ctx.fillRect(x+step*.38,y+step*.38,step*.24,step*.24);
  }
  ctx.restore();
  ctx.strokeStyle='#dc1731';ctx.lineWidth=w*.12;ctx.beginPath();ctx.moveTo(w*.04,h);ctx.lineTo(w*.88,0);ctx.stroke();
  ctx.strokeStyle='#eac85b';ctx.lineWidth=w*.025;ctx.stroke();
 }
 function fin(ctx,w,h,id){
  const p=get(id);if(!p||['asset','parent','mark'].includes(p.tail))return false;
  if(p.tail==='trigana'){
   ctx.fillStyle='#f8fbff';ctx.fillRect(0,0,w,h);
   polygon(ctx,[[0,h*.35],[w,h*.68],[w,h],[0,h]],'#173c78');
   for(let i=0;i<3;i++)polygon(ctx,[[w*(.04+i*.17),0],[w*(.16+i*.17),0],[w*(.54+i*.17),h],[w*(.38+i*.17),h]],['#538fc5','#173c78','#336da9'][i]);
   return true
  }
  if(p.tail==='tenun'){
   ctx.fillStyle='#ba1e2d';ctx.fillRect(0,0,w,h);
   // Original geometric woven motifs inspired by the historical red textile paint.
   for(let y=h*.10;y<h;y+=h*.16)for(let x=w*.05;x<w;x+=w*.18){
    polygon(ctx,[[x,y-h*.036],[x+w*.04,y],[x,y+h*.036],[x-w*.04,y]],'#f8eae1');
    ctx.fillStyle='#fff4e9';ctx.fillRect(x+w*.055,y+h*.015,w*.014,h*.018)
   }
   ctx.fillStyle='#f6e9da';ctx.fillRect(0,h*.62,w,h*.025);ctx.fillRect(0,h*.69,w,h*.018);return true
  }
  if(p.tail==='batik'){batik(ctx,w,h);return true}
  if(p.tail==='nature'){
   const grad=ctx.createLinearGradient(0,h,w,0);grad.addColorStop(0,'#15b5c6');grad.addColorStop(.4,'#037ea8');grad.addColorStop(1,'#172f65');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
   // Five rising wing-like strokes, pale aqua through royal blue.
   const cols=['#64d2d1','#32b4c6','#1699bd','#087bae','#0a508e'];
   cols.forEach((color,i)=>{const y=h*(.84-i*.15);ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(0,y);ctx.bezierCurveTo(w*.22,y-h*.09,w*.58,y-h*.20,w,y-h*.58);ctx.lineTo(w,y-h*.38);ctx.bezierCurveTo(w*.67,y-h*.12,w*.28,y+h*.045,0,y+h*.13);ctx.closePath();ctx.fill()});
   return true;
  }
  // Pelita "Ribbon": white tip, red mid-band, lime lower band and blue rear fuselage.
  ctx.fillStyle='#f1f0eb';ctx.fillRect(0,0,w,h);
  polygon(ctx,[[0,h*.18],[w,h*.36],[w,h*.64],[0,h*.46]],'#d22741');
  polygon(ctx,[[0,h*.44],[w,h*.61],[w,h],[0,h]],'#95ad38');return true;
 }
 function body(ctx,w,h,id){const p=get(id);if(!p)return;
  if(id==='qz'){ctx.fillStyle=p.shell;ctx.fillRect(0,0,w,h);return}
  if(id==='il'){
   for(const u of [.30,.70]){ctx.fillStyle='#1b3d77';ctx.fillRect(w*u-6,h*.12,12,h*.75)}
   return
  }
  if(id==='tn-atr'){
   for(const side of [-1,1]){ctx.save();ctx.translate(side===1?0:w,0);ctx.scale(side,1);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(w*.5,0);ctx.lineTo(w*.43,h*.09);ctx.lineTo(0,h*.27);ctx.closePath();ctx.clip();fin(ctx,w*.5,h*.28,id);ctx.restore()}return
  }
  if(id==='6e'){
   for(const u of [.30,.70]){ctx.fillStyle='#202d89';ctx.fillRect(w*u-9,0,18,h)}return
  }
  if(id==='nz'){
   for(const side of [-1,1]){ctx.save();ctx.translate(side===1?0:w,0);ctx.scale(side,1);polygon(ctx,[[0,0],[w*.5,0],[w*.30,h*.17],[0,h*.30]],'#202124');ctx.restore()}return
  }
  if(id==='jt'){
   for(const u of [.29,.71]){ctx.fillStyle='#d6202d';ctx.fillRect(w*u-2,h*.12,4,h*.80)}
   return;
  }
  if(!['ga','qg','id','ip'].includes(id))return;
  // The swept rear-fuselage ribbon wraps over the top seam and narrows toward the belly.
  for(const side of [-1,1]){
   ctx.save();ctx.translate(side===1?0:w,0);ctx.scale(side,1);
   ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(w*.5,0);ctx.lineTo(w*.5,h*.12);ctx.bezierCurveTo(w*.36,h*.12,w*.26,h*.22,0,h*.31);ctx.closePath();ctx.clip();
   if(id==='id')batik(ctx,w*.50,h*.32);
   else if(id==='ga'){
    const gr=ctx.createLinearGradient(0,0,w*.5,h*.30);gr.addColorStop(0,'#1b3f79');gr.addColorStop(.45,'#047da9');gr.addColorStop(1,'#52c8c5');ctx.fillStyle=gr;ctx.fillRect(0,0,w*.5,h*.32);
    for(let i=0;i<4;i++)polygon(ctx,[[0,h*(.12+i*.038)],[w*.5,h*(.02+i*.019)],[w*.5,h*(.039+i*.019)],[0,h*(.165+i*.038)]],['#168daf','#42b7cb','#7ed4d3','#0e649d'][i]);
   }else if(id==='qg'){
    ctx.fillStyle='#339d38';ctx.fillRect(0,0,w*.5,h*.32);polygon(ctx,[[0,h*.26],[w*.50,h*.08],[w*.50,h*.135],[0,h*.31]],'#b5d942');polygon(ctx,[[0,h*.16],[w*.5,h*.03],[w*.5,h*.055],[0,h*.205]],'#80c33c');
   }else {ctx.fillStyle='#176cb4';ctx.fillRect(0,0,w*.5,h*.32);polygon(ctx,[[0,h*.05],[w*.5,0],[w*.5,h*.06],[0,h*.17]],'#a6b83f');polygon(ctx,[[0,h*.16],[w*.5,h*.02],[w*.5,h*.055],[0,h*.20]],'#ef4352')}
   ctx.restore();
  }
 }
 return Object.freeze({profiles,get,body,fin});
})();
if(typeof module!=='undefined')module.exports=SkyIndoLivery;else window.SkyIndoLivery=SkyIndoLivery;
