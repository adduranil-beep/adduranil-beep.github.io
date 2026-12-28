/* Skyways: game-only cockpit systems. State is local to the flight.
 * This is a fictional entertainment model: no aircraft-specific procedures or certified systems. */
'use strict';
const SkyPanels=(()=>{
 const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,Number.isFinite(+n)?+n:a));
 const row=(id,label,initial=true,kind='status')=>({id,label,initial,kind});
 function groups(profile){
  const n=profile.engines||2,boeing=profile.control==='yoke',air=!boeing&&profile.name!=='A220';
  const each=(prefix,label,initial=true)=>Array.from({length:n},(_,i)=>row(prefix+(i+1),label+' '+(i+1),initial));
  
  return [
   {id:'elec',label:'ELEC • DAYA',items:[row('battery','BATTERY'),row('external','EXT PWR',false),row('apu','APU (SIM)',false),...each('gen',boeing?'GEN':'GEN'),row('bus','BUS TIE')]},
   {id:'fuel',label:'FUEL • BAHAN BAKAR',items:[...each('pump',boeing?'FUEL PUMP':'FUEL PUMP'),row('centerPump','CENTER PUMP',false),row('crossfeed','X FEED',false)]},
   {id:'hyd',label:'HYD • HYDRAULIC',items:[row('hyd1',air?'GREEN':boeing?'SYSTEM A':'HYD 1'),row('hyd2',air?'BLUE':boeing?'SYSTEM B':'HYD 2'),row('hyd3',air?'YELLOW':boeing?'CENTER / STBY':'HYD 3'),row('auxHyd','AUX PUMP',false)]},
   {id:'air',label:'AIR • AC & CABIN',items:[...each('bleed','BLEED'),row('pack1',boeing?'L PACK':'PACK 1'),row('pack2',boeing?'R PACK':'PACK 2'),row('recirc','RECIRC FAN'),row('cabinPress','PRESS AUTO'),row('cabinFan','CABIN FAN')]},
   {id:'ice',label:'ICE / RAIN',items:[...each('ice','ENG ANTI ICE',false),row('wingIce','WING ANTI ICE',false),row('windowHeat','WINDOW HEAT'),row('probeHeat','PROBE HEAT')]},
   {id:'lights',label:'LIGHTS • LAMPU',items:[row('nav','NAV / POS',true,'light'),row('beacon','BEACON',true,'light'),row('strobe','STROBE',false,'light'),row('landing','LANDING',true,'light'),row('taxi','TAXI',true,'light'),row('panel','PANEL',true,'light'),row('logo','LOGO',false),row('wing','WING',false),row('dome','DOME',false),row('cabinLight','CABIN',true)]},
   {id:'cabin',label:'CABIN / SIGNS',items:[row('seatbelt','SEAT BELTS',true),row('noSmoking','NO SMOKING',true),row('chime','CABIN CHIME',false,'pulse'),row('service','SERVICE',false),row('reading','READING LIGHT',false)]},
   {id:'display',label:'DISPLAY / WINDOW',items:[...(profile.hud?[row('hud','HUD',true,'visual')]:[]),row('terrain','TERRAIN',true,'visual'),row('pfd','PFD',true,'visual'),row('nd','ND',true,'visual'),row('sys','SYS DISPLAY',true,'visual'),row('clock','CLOCK',true,'visual')]}
  ];
 }
 function create(profile,thr=0){const list=groups(profile).flatMap(g=>g.items),flags=Object.fromEntries(list.filter(x=>x.kind!=='light').map(x=>[x.id,x.initial]));const n=profile.engines||2,t=clamp(thr);return{model:profile.name,n,flags,engines:Array.from({length:n},()=>({on:true,power:t})),command:t,brightness:85,wiper:'AUTO',ndMode:'ARC',ndRange:40,cabinTemp:23,baro:1013,elapsed:0,fuel:100,ack:0,revision:0}}
 function toggle(s,key){if(!Object.prototype.hasOwnProperty.call(s.flags,key))return false;s.flags[key]=!s.flags[key];s.revision++;return true}
 function setCommon(s,value){const t=clamp(value);s.engines.forEach(e=>e.power=t);s.command=t;return t}
 function setIndividual(s,i,value){if(!Number.isInteger(i)||i<0||i>=s.n)return s.command;s.engines[i].power=clamp(value);s.command=s.engines.reduce((a,e)=>a+e.power,0)/s.n;s.revision++;return s.command}
 function setEngine(s,i,on){if(!Number.isInteger(i)||i<0||i>=s.n)return false;s.engines[i].on=!!on;s.revision++;return true}
 function externalCommand(s,value){const t=clamp(value);if(Math.abs(t-s.command)>.0001)setCommon(s,t);return t}
 function effective(s){return s.engines.reduce((a,e)=>a+(e.on?e.power:0),0)/s.n}
 function motion(s,dt,cmd){externalCommand(s,cmd);s.elapsed+=Math.max(0,Math.min(.12,dt));s.fuel=clamp(s.fuel-Math.max(0,Math.min(.12,dt))*(.00085+.004*effective(s)),0,100);return effective(s)}
 function derived(s,game={}){const f=s.flags,n=s.n,count=k=>Array.from({length:n},(_,i)=>!!f[k+(i+1)]&&(k!=='gen'||s.engines[i].on)).filter(Boolean).length;
  return{elec:!!(f.battery||f.external||f.apu||count('gen')),generators:count('gen'),pumps:count('pump'),hyd:[f.hyd1,f.hyd2,f.hyd3].filter(Boolean).length,packs:[f.pack1,f.pack2].filter(Boolean).length,ice:count('ice'),effective:effective(s),fuel:s.fuel,temp:s.cabinTemp,cabinAltitude:Math.round(Math.min(Math.max(0,(game.y||0)*3.28084),f.cabinPress?7500:Math.max(0,(game.y||0)*3.28084))),engines:s.engines.filter(e=>e.on).length,alerts:(s.engines.some(e=>!e.on)?1:0)+(!f.battery&&!f.apu&&!f.external&&count('gen')===0?1:0)+(!f.hyd1&&!f.hyd2&&!f.hyd3?1:0)}
 }
 function choose(s,key,value){const enumValues={wiper:['OFF','AUTO','LOW','HIGH'],ndMode:['ARC','ROSE','PLAN'],ndRange:[10,20,40,80,160]};if(enumValues[key]?.includes(value)){s[key]=value;s.revision++;return true}const limits={brightness:[15,100],cabinTemp:[16,30],baro:[950,1050]};if(limits[key]&&Number.isFinite(+value)){s[key]=clamp(value,...limits[key]);s.revision++;return true}return false}
 return{groups,create,toggle,setCommon,setIndividual,setEngine,externalCommand,effective,motion,derived,choose};
})();
if(typeof module!=='undefined')module.exports=SkyPanels;
else window.SkyPanels=SkyPanels;
