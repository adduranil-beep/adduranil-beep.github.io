/* Original, game-only callouts. Not aircraft alarm logic or aviation procedures. */
'use strict';
const SkyAlerts=(()=>{
 const events={
  impact:{text:'INSIDEN • SIMULASI BERHENTI',level:'warning',repeat:5000},
  cb:{text:'TURBULENSI CB (SIM)',level:'warning',repeat:3800},
  fault:{text:'GANGGUAN SISTEM (SIM)',level:'warning',repeat:5000},
  landing:{text:'PENDARATAN • COBA ULANG (SIM)',level:'warning',repeat:4500},
  ground:{text:'DEKAT PERMUKAAN (SIM)',level:'warning',repeat:2600},
  gear:{text:'RODA BELUM TURUN (SIM)',level:'warning',repeat:3200},
  speed:{text:'KECEPATAN RENDAH (SIM)',level:'warning',repeat:2800},
  descent:{text:'TURUN TERLALU CEPAT (SIM)',level:'warning',repeat:3200},
  runway:{text:'KELUAR JALUR LANDASAN (SIM)',level:'caution',repeat:4200},
  config:{text:'KONFIGURASI KECEPATAN (SIM)',level:'caution',repeat:5000},
  system:{text:'PERIKSA PANEL SISTEM (SIM)',level:'caution',repeat:6000},
  offRoute:{text:'KELUAR JALUR RUTE (SIM)',level:'caution',repeat:8000},
  disconnect:{text:'AUTOPILOT DILEPAS (SIM)',level:'info',repeat:Infinity}
 };
 function create(){return{last:null,lastPlayed:-Infinity,auto:null,disconnectUntil:0}}
 function classify(s){
  if(!s.active)return null;if(s.incidentEnd)return 'impact';if(s.cb)return 'cb';if(s.fault)return 'fault';if(s.stage===3)return 'landing';
  if(!s.ground&&s.altitude<55&&s.vs< -3&&!s.nearRunway)return 'ground';
  if(!s.ground&&s.altitude<125&&s.vs< -1.5&&!s.gear)return 'gear';
  if(!s.ground&&s.speed<(s.lowSpeed??52-(s.flaps||0)*3))return 'speed';
  if(!s.ground&&s.altitude<250&&s.vs< -8)return 'descent';
  if(s.ground&&!s.nearRunway&&s.speed>12)return 'runway';
  if(!s.ground&&(s.gear&&s.speed>(s.gearSpeed??105)||s.flaps>0&&s.speed>(s.flapSpeed??115)))return 'config';
  if(s.systemFaults>0)return 'system';
  if(!s.ground&&s.offRoute)return 'offRoute';
  return null
 }
 function tick(memory,s,time){
  if(!s.active){memory.last=null;memory.auto=null;memory.disconnectUntil=0;return{event:null,play:null}}
  if(memory.auto===true&&!s.automatic)memory.disconnectUntil=time+2200;
  memory.auto=!!s.automatic;
  const id=classify(s)||(memory.disconnectUntil>time?'disconnect':null),def=id?events[id]:null;
  if(!id){memory.last=null;return{event:null,play:null}}
  const changed=memory.last!==id,play=(changed||time-memory.lastPlayed>=def.repeat)&&time-memory.lastPlayed>=350?id:null;
  // If a higher-priority alarm changes during debounce, retry after 350 ms.
  if(play){memory.last=id;memory.lastPlayed=time}else if(!changed)memory.last=id;
  return{event:{id,...def},play}
 }
 return{events,create,classify,tick};
})();
if(typeof module!=='undefined')module.exports=SkyAlerts;
else window.SkyAlerts=SkyAlerts;
