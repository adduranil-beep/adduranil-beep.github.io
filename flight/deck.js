/* Original civilian game flight decks. General visual conventions, not aircraft manuals. */
'use strict';
const SkyDeck=(()=>{
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 // Main panel roles, dimensions and palettes differ by family. A320/A321 deliberately share architecture.
 // The four forward A220 displays pair with a lower display; 737 MAX/787 have large wide screens.
 const air={control:'sidestick',fc:'FCU',detents:true,engines:2,color:['#71828e','#405c6e','#213b4a','#13252f'],roof:'#455762',frame:'#83959c',pillars:[.68],hud:false,panel:.408};
 const boe={control:'yoke',fc:'MCP',detents:false,engines:2,color:['#9b8c78','#756655','#4d4238','#292623'],roof:'#544a41',frame:'#a29686',pillars:[.65],hud:false,panel:.415};
 const prop={...boe,fc:'AP',detents:false,prop:true,color:['#838e93','#505d63','#2d383d','#192328'],roof:'#505d63',frame:'#8e9ba1',pillars:[.66],panel:.424};
 const profiles={
 'ATR42-300':{...prop,name:'ATR 42-300',pattern:'atr500',description:'Yoke • instrumen klasik • dua turboprop (empat bilah)'},
 'ATR72-200':{...prop,name:'ATR 72-200',pattern:'atr500',description:'Yoke • instrumen klasik • dua turboprop (empat bilah)'},
 'ATR42-500':{...prop,name:'ATR 42-500',pattern:'atr500',description:'Yoke • instrumen campuran klasik • dua turboprop'},
 'ATR42-600':{...prop,name:'ATR 42-600',pattern:'atr600',description:'Yoke • lima layar glass cockpit • dua turboprop'},
 'ATR72-500':{...prop,name:'ATR 72-500',pattern:'atr500',description:'Yoke • instrumen campuran klasik • dua turboprop'},
 'ATR72-600':{...prop,name:'ATR 72-600',pattern:'atr600',description:'Yoke • lima layar glass cockpit • dua turboprop'},
 A220:{...air,name:'A220',fc:'FGCP',detents:false,color:['#81898f','#515b63','#303b43','#20282e'],roof:'#515a61',frame:'#8e9ba1',pillars:[.64],hud:true,panel:.397,pattern:'a220',description:'Sidestick • empat layar depan lebar + display pedestal'},
 A320:{...air,name:'A320',pattern:'airclassic',description:'Sidestick • FCU • layar PFD/ND dan ECAM bertingkat'},
 A321:{...air,name:'A321',pattern:'airclassic',description:'Sidestick • FCU • keluarga kokpit A320'},
 A330:{...air,name:'A330',pattern:'airwide',panel:.398,color:['#7991a0','#496676','#294654','#152a36'],pillars:[.70],description:'Sidestick • FCU • instrumen widebody dan ECAM bertingkat'},
 A350:{...air,name:'A350',pattern:'modern6',panel:.398,color:['#8a9da7','#536c79','#304b58','#142b37'],pillars:[.72],description:'Sidestick • FCU • enam display besar dan layar OIS'},
 A380:{...air,name:'A380',pattern:'air380',engines:4,panel:.371,color:['#8c9da6','#526d81','#304a5d','#172b3a'],pillars:[.72],description:'Sidestick • FCU • delapan layar, empat tuas mesin'},
 'B737-800':{...boe,name:'737-800',pattern:'737ng',panel:.43,color:['#7d8285','#52585e','#30373d','#181e24'],roof:'#535b61',frame:'#8d9599',pillars:[.63],description:'Yoke • MCP • format layar NG dan instrumen tengah'},
 'B737-MAX':{...boe,name:'737 MAX',pattern:'max4',panel:.42,color:['#77828b','#4b565f','#26353e','#17232b'],roof:'#414d58',frame:'#7b8d98',pillars:[.64],description:'Yoke • MCP • empat layar widescreen'},
 B787:{...boe,name:'787',pattern:'787',panel:.398,roof:'#555c63',frame:'#9ba8ae',color:['#9ba5a8','#69777b','#364a53','#1c2c36'],pillars:[.72],hud:true,description:'Yoke • MCP • widescreen dan HUD ganda'},
 B777:{...boe,name:'777',pattern:'777',panel:.398,pillars:[.70],description:'Yoke • MCP • layar utama widebody dan EICAS'},
 B747:{...boe,name:'747',pattern:'747',engines:4,panel:.385,color:['#8a877e','#666259','#464742','#262a29'],roof:'#514f48',frame:'#898b82',pillars:[.65],description:'Yoke • MCP • empat throttle dan instrumen tengah EICAS'}
 };
 const specs={
  atr500:{main:[['PFD',.85],['ND',.9],['STACK',.95],['ND',.9],['PFD',.85]],stack:['ENG/NAV','SYS']},
  atr600:{main:[['PFD',1],['ND',1],['ENG/NAV',1.08],['ND',1],['PFD',1]]},
  a220:{main:[['PFD',1],['NAV/CAS',1.15],['NAV/CAS',1.15],['PFD',1]],center:'FMS',wide:true},
  airclassic:{main:[['PFD',1],['ND',1],['STACK',.95],['ND',1],['PFD',1]],stack:['ECAM','SYS']},
  airwide:{main:[['PFD',1],['ND',1.14],['STACK',1.05],['ND',1.14],['PFD',1]],stack:['ECAM','SYS']},
  modern6:{main:[['OIS',.72],['PFD',1.15],['ND',1.1],['ECAM',1.1],['PFD',1.15],['OIS',.72]],wide:true},
  air380:{main:[['OIS',.72],['PFD',1],['ND',1],['STACK',1.05],['ND',1],['PFD',1],['OIS',.72]],stack:['ECAM','SYS']},
  '737ng':{main:[['PFD',1],['ND',1],['STACK',.88],['ND',1],['PFD',1]],stack:['EICAS','SYS']},
  max4:{main:[['PFD',1.22],['NAV/CAS',1.2],['ENG/NAV',1.2],['PFD',1.22]],wide:true},
  '787':{main:[['PFD',1.2],['NAV/CAS',1.35],['ENG/NAV',1.35],['PFD',1.2]],center:'MFD',wide:true},
  '777':{main:[['PFD',1],['ND',1.12],['STACK',1.0],['ND',1.12],['PFD',1]],stack:['EICAS','SYS']},
  '747':{main:[['PFD',1],['ND',1],['STACK',1.05],['ND',1],['PFD',1]],stack:['EICAS','SYS']}
 };
 function get(v){return profiles[v]||profiles.A320}
 function layout(v,w,h,measure={}){
  const p=get(v),q=specs[p.pattern],portrait=w<h;
  const controlsTop=Number.isFinite(measure.controlsTop)?measure.controlsTop:(portrait?h-155:h-116),wide=measure.wide===true,inline=wide&&!portrait&&w>=780;
  const mcpH=portrait?43:36,labelGap=wide?10:15,minScreen=wide?(portrait?64:40):(portrait?76:46);
  const panelY=Math.max(40,Math.min(h*(wide?(portrait?.70:.66):(portrait?.48:p.panel)),controlsTop-(inline?Math.max(mcpH,minScreen)+16:mcpH+labelGap+minScreen+8)));
  // On small screens the captain's instruments remain readable; other displays are represented
  // by a compact second instrument row rather than shrinking each display below usable size.
  const iy=panelY+(inline?6:mcpH+labelGap),margin=portrait?12:Math.max(20,w*.035),gap=9,
  available=inline?w*.58-margin-12:w-2*margin, mainHeight=wide?(portrait?Math.min(h*.10,86):Math.min(h*.13,65)):(portrait?Math.min(h*.125,110):Math.min(h*.26,112)),
  sh=Math.max(24,Math.min(mainHeight,controlsTop-iy-8));
  const main=(portrait||wide)?[['PFD',1.08],['ND',1.04],[p.prop?'ENG/NAV':p.fc==='MCP'||p.name==='A220'?'EICAS':'ECAM',1]]:q.main;
  const weight=main.reduce((a,[_,weight])=>a+weight,0),total=available-gap*(main.length-1),screens=[];
  let x=margin;
  for(const [role,weight0] of main){const sw=total*weight0/weight;
   if(role==='STACK'){const [a,b]=q.stack,hh=(sh-8)/2;screens.push({role:a,x,y:iy,w:sw,h:hh,compact:true},{role:b,x,y:iy+hh+8,w:sw,h:hh,compact:true})}
   else screens.push({role,x,y:iy,w:sw,h:sh});
   x+=sw+gap;
  }
  let py=iy+sh+12;
  if(!wide&&portrait&&controlsTop-py>67){const second=[p.pattern==='a220'?'FMS':p.pattern==='787'?'MFD':p.pattern==='modern6'||p.pattern==='air380'?'OIS':'SYS','PFD'];const h2=Math.min(82,controlsTop-py-6),w2=(available-gap)/2;second.forEach((role,i)=>screens.push({role,x:margin+i*(w2+gap),y:py,w:w2,h:h2}));py+=h2+12}
  return {p,q,w,h,portrait,wide,inline,panelY,iy,sh,py,controlsTop,screenArea:{x:margin,y:iy,w:available,h:sh},screens,mcp:inline?{x:w*.59,y:panelY+6,w:w*.39,h:mcpH}:{x:portrait?10:w*.20,y:panelY-2,w:portrait?w-20:w*.60,h:mcpH}};
 }
 function cameraFov(w,h,zoom=1,wide=false){return clamp((wide?(w<h?88:78):(w<h?74:62))/clamp(zoom,.45,2.5),30,100)}
 return{profiles,get,layout,cameraFov};
})();
if(typeof module!=='undefined')module.exports=SkyDeck;
else window.SkyDeck=SkyDeck;
