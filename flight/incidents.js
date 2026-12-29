/* Fictional game incidents. No real aircraft procedures, damage model, or accident reconstruction. */
'use strict';
const SkyIncidents=(()=>{
 const labels={normal:'Normal',random:'Insiden acak',engine:'Gangguan mesin',control:'Gangguan kendali',brake:'Gangguan rem',cb:'Awan cumulonimbus'};
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 function create(mode='normal',random=Math.random){
  if(!(mode in labels))mode='normal';
  const selected=mode==='random'?['engine','control','brake','cb'][Math.min(3,Math.floor(clamp(random(),0,1)*4))]:mode;
  return {mode,selected,time:0,air:0,ground:0,fault:null,cb:false,cbSeconds:0,clearSeconds:0,lowSeconds:0,lowLogged:false,shake:0,runway:null,result:null,log:[]};
 }
 function add(s,id,text){const event={id,text,time:s.time};s.log.push(event);if(s.log.length>12)s.log.shift();return event}
 function advance(s,dt,p){
  if(s.result)return [];
  dt=clamp(Number.isFinite(dt)?dt:0,0,.12);s.time+=dt;
  if(!p.ground)s.air+=dt;else if(p.speed>8)s.ground+=dt;
  const events=[];
  if(!s.fault&&(s.selected==='engine'&&s.air>=9||s.selected==='control'&&s.air>=12||s.selected==='brake'&&p.ground&&p.brake&&s.ground>=3)){
   s.fault=s.selected;events.push(add(s,s.fault,labels[s.fault]+' • SIM'));
  }
  if(!p.ground&&p.speed<(p.lowSpeed??42)){s.lowSeconds+=dt;if(s.lowSeconds>1&&!s.lowLogged){s.lowLogged=true;events.push(add(s,'low-speed','Kehilangan kecepatan dan daya angkat • SIM'))}}else{s.lowSeconds=0;s.lowLogged=false}
  const density=clamp(p.cbDensity||0,0,1);
  if(!p.ground&&density>.22){s.cbSeconds+=dt;s.clearSeconds=0;if(!s.cb&&s.cbSeconds>.45){s.cb=true;events.push(add(s,'cb','Turbulensi dalam awan CB • SIM'))}}
  else{if(density<.10||p.ground){s.clearSeconds+=dt;if(s.clearSeconds>.8&&s.cb){s.cb=false;events.push(add(s,'cb-clear','Keluar dari area CB • SIM'))}}s.cbSeconds=Math.max(0,s.cbSeconds-dt)}
  const desired=s.cb?Math.max(.20,density):0;s.shake+=(desired-s.shake)*Math.min(1,dt*4);
  return events;
 }
 function contact({onRunway,speed,vertical,bank,gear,safeSpeed=94}){
  // These are scoring thresholds for the existing arcade model, not real landing limits.
  if(onRunway&&gear&&Math.abs(vertical)<5&&Math.abs(bank)<14&&speed<safeSpeed)return 'safe';
  if(Math.abs(vertical)>9||Math.abs(bank)>32)return 'impact';
  if(!onRunway)return 'off-field';
  if(!gear)return 'gear-up';
  return 'hard';
 }
 function excursion(r,x,z,speed){
  if(!r||speed<12)return null;const a=r.angle||0,dx=x-(r.x||0),dz=z-(r.z||0),xx=dx*Math.cos(a)-dz*Math.sin(a),zz=dx*Math.sin(a)+dz*Math.cos(a);
  if(Math.abs(zz)>r.length/2+10)return 'overrun';
  if(Math.abs(xx)>r.width/2+12)return 'excursion';
  return null
 }
 const outcomes={impact:'Benturan permukaan',overrun:'Melewati ujung landasan',excursion:'Keluar sisi landasan','off-field':'Mendarat di luar landasan','gear-up':'Pendaratan tanpa roda',hard:'Pendaratan keras',recovered:'Penerbangan selesai dengan insiden'};
 function finish(s,kind,p={}){
  if(s.result)return s.result;const title=outcomes[kind]||'Insiden penerbangan';
  s.result={kind,title,time:s.time,speed:Math.round(Math.max(0,p.speed||0)*1.94384),score:kind==='recovered'?Math.max(0,Math.min(100,p.score||0)):0};
  add(s,kind,title+' • SIM');return s.result
 }
 // Pure visual cues; never change aircraft controls, scoring or trajectory.
 function visualPlan(i,p={}){
  const ended=!!i.result&&i.result.kind!=='recovered',kind=ended?i.result.kind:'',age=Math.max(0,p.age||0);
  const moving=!!p.ground&&p.brake&&p.speed>7&&!ended;
  const engine=!ended&&i.fault==='engine',brake=!ended&&i.fault==='brake',control=!ended&&i.fault==='control',cb=!ended&&i.cb&&!p.ground,low=!ended&&i.lowLogged&&!p.ground;
  const dirt=['overrun','excursion','off-field'].includes(kind),scrape=['gear-up','hard','impact'].includes(kind);
  return {kind,ended,engine,brake,control,cb,low,movingBrake:brake&&moving,dirt,scrape,burst:ended&&age<.8,smoke:ended&&age<12,spark:ended&&scrape&&age<1.35&&!p.reduce,shake:p.reduce?0:ended?Math.max(0,1-age/1.2):cb?Math.max(.15,i.shake||0):control?.22:low?.10:0,mode:ended?'impact':engine?'engine':cb?'cb':control?'control':brake?'brake':low?'low':'normal'}
 }
 return{create,advance,contact,excursion,finish,labels,outcomes,visualPlan};
})();
if(typeof module!=='undefined')module.exports=SkyIncidents;else window.SkyIncidents=SkyIncidents;
