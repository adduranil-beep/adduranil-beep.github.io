/* Coalworks: fictional terrain and simplified game-only machinery/economy. */
'use strict';
const MineWorld=(()=>{
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t,smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};
 const D=Math.PI/180,dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
 const hash=(x,z)=>{const v=Math.sin(x*127.1+z*311.7)*43758.5453;return v-Math.floor(v)};
 const noise=(x,z)=>{let i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j;u=u*u*(3-2*u);v=v*v*(3-2*v);return lerp(lerp(hash(i,j),hash(i+1,j),u),lerp(hash(i,j+1),hash(i+1,j+1),u),v)};
 const zones={coal:{x:53,z:-42,r:32,label:'FRONT BATUBARA'},load:{x:75,z:9,r:28,label:'LOADING POINT'},stock:{x:465,z:-82,r:42,label:'STOCKPILE'},crusher:{x:505,z:55,r:37,label:'CRUSHER'},work:{x:536,z:-165,r:42,label:'WORKSHOP'},grade:{x:255,z:0,r:45,label:'HAUL ROAD'},doze:{x:340,z:46,r:34,label:'DOZER AREA'},water:{x:423,z:-3,r:40,label:'WATER ROUTE'},pond:{x:-70,z:48,r:32,label:'SUMP'}};
 function radius(x,z){const angle=Math.atan2(z,x);return Math.hypot(x,z*1.23)+7*Math.sin(angle*5)+4.5*Math.sin(angle*9)+2*Math.sin(angle*17)}
 function outer(x,z){const hill=(cx,cz,w,h)=>h*Math.exp(-((x-cx)**2+(z-cz)**2)/(w*w));return 2+hill(-550,-470,230,81)+hill(-560,410,260,69)+hill(260,-585,240,103)+hill(240,570,260,64)+hill(690,480,130,29)+9*(noise(x/85,z/85)-.5)}
 function rampHeight(x){return -57+57*smooth(90,401,x)}
 function rampWeight(x,z){return smooth(70,106,x)*(1-smooth(22,53,Math.abs(z)))*(1-smooth(415,465,x))}
 function height(x,z){let r=radius(x,z),h=-57;for(const [lo,hi] of [[96,130],[163,197],[230,264],[297,331]])h+=14.25*clamp((r-lo)/(hi-lo),0,1);
  h+= (noise(x/13,z/13)-.5)*1.12 + (noise(x/43,z/43)-.5)*1.8;
  // Irregular erosion in the highwall, muted at work floors and on ramps.
  const wall=[[96,130],[163,197],[230,264],[297,331]].reduce((a,[lo,hi])=>Math.max(a,smooth(lo,lo+7,r)*(1-smooth(hi-7,hi,r))),0);
  h+=(noise(x/9,z/11)-.5)*2.10*wall;
  h=lerp(h,outer(x,z),smooth(352,433,r));
  h=lerp(h,rampHeight(x),rampWeight(x,z));
  const flat=smooth(372,420,x)*(1-smooth(195,235,Math.abs(z)));h=lerp(h,0.7+noise(x/50,z/50)*.22,flat);
  // Low-lying settling basin, safely separated from the haul road.
  h-=4*(1-smooth(16,34,dist({x,z},zones.pond)));
  return h;
 }
 const specs={
  excavator:{label:'Excavator',desc:'Gali batubara dan isi titik muat',capacity:18,max:4.0,turn:1.1,fuel:0.0008,spawn:{x:56,z:-36,h:Math.PI/2},tool:'BUCKET'},
  truck:{label:'Mining dump truck',desc:'Angkut batubara ke crusher',capacity:90,max:11,turn:.62,fuel:.0012,spawn:{x:84,z:10,h:Math.PI/2},tool:'BAK'},
  loader:{label:'Wheel loader',desc:'Pindah material dari stockpile',capacity:12,max:8,turn:.94,fuel:.0009,spawn:{x:425,z:-82,h:Math.PI/2},tool:'BUCKET'},
  dozer:{label:'Bulldozer',desc:'Ratakan area kerja',capacity:0,max:5,turn:1.12,fuel:.001,spawn:{x:339,z:48,h:0},tool:'BLADE'},
  grader:{label:'Motor grader',desc:'Rawat permukaan jalan hauling',capacity:0,max:9,turn:.72,fuel:.0007,spawn:{x:244,z:13,h:Math.PI/2},tool:'BLADE'},
  water:{label:'Water truck',desc:'Kendalikan debu jalan tambang',capacity:18,max:10,turn:.7,fuel:.0007,spawn:{x:421,z:8,h:Math.PI/2},tool:'SPRAY'},
  compactor:{label:'Compactor',desc:'Padatkan jalan area kerja',capacity:0,max:6,turn:.94,fuel:.0006,spawn:{x:355,z:-17,h:Math.PI/2},tool:'DRUM'}
 };
 const keys=Object.keys(specs);
 function create(){return {active:'excavator',vehicles:Object.fromEntries(keys.map(k=>[k,{...specs[k].spawn,v:0,fuel:100,load:k==='water'?18:0,tool:0.35,tilt:0,swing:0,work:false,spin:0}])),coal:720,buffer:24,stock:140,delivered:0,grade:0,doze:0,water:0,compaction:0,dust:65,time:7.1,elapsed:0,weather:'clear',notice:'Pilih alat, lalu ikuti target misi.',noticeTime:5}}
 function target(s){const v=s.vehicles[s.active];switch(s.active){
  case'excavator':return v.load>0?zones.load:zones.coal;case'truck':return v.load>0?zones.crusher:zones.load;case'loader':return v.load>0?zones.crusher:zones.stock;case'dozer':return zones.doze;case'grader':return zones.grade;case'water':return v.load>1?zones.water:zones.work;default:return zones.doze}}
 function notify(s,t){s.notice=t;s.noticeTime=4;return t}
 function choose(s,k){if(!specs[k])return false;s.vehicles[s.active].v=0;s.active=k;s.vehicles[k].work=false;notify(s,specs[k].desc);return true}
 function near(v,z){return dist(v,z)<=z.r}
 function action(s){const k=s.active,v=s.vehicles[k],cap=specs[k].capacity,t=target(s);if(Math.abs(v.v)>1.4&&['excavator','truck','loader'].includes(k))return notify(s,'Berhenti dulu untuk memuat atau membongkar.');
  if(v.fuel<=0)return notify(s,'Bahan bakar habis. Kembali ke workshop melalui tombol servis.');
  if(k==='excavator'){
   if(v.load>0&&near(v,zones.load)){const n=v.load;s.buffer+=n;v.load=0;v.tool=.8;v.tilt=1;return notify(s,n.toFixed(1)+' t batubara masuk titik muat.')}
   if(v.load<cap&&near(v,zones.coal)&&s.coal>0){const n=Math.min(cap-v.load,s.coal,9);v.load+=n;s.coal-=n;v.tool=.2;v.tilt=-.6;return notify(s,'Bucket terisi '+v.load.toFixed(1)+' t. Arahkan ke loading point.')}
  }else if(k==='truck'){
   if(v.load>0&&near(v,zones.crusher)){const n=v.load;s.delivered+=n;s.stock+=n*.2;v.load=0;v.tilt=1;return notify(s,n.toFixed(1)+' t diterima crusher.')}
   if(near(v,zones.load)&&v.load<cap){if(s.buffer<=0)return notify(s,'Titik muat kosong. Gunakan excavator terlebih dahulu.');const n=Math.min(cap-v.load,s.buffer);v.load+=n;s.buffer-=n;v.tilt=0;return notify(s,'Bak terisi '+v.load.toFixed(1)+' t. Tujuan crusher.')}
  }else if(k==='loader'){
   if(v.load>0&&near(v,zones.crusher)){s.delivered+=v.load;v.load=0;v.tilt=1;return notify(s,'Material diteruskan ke crusher.')}
   if(near(v,zones.stock)&&v.load<cap&&s.stock>0){const n=Math.min(cap-v.load,s.stock);v.load+=n;s.stock-=n;v.tool=.25;v.tilt=-.5;return notify(s,'Bucket loader terisi '+v.load.toFixed(1)+' t.')}
  }else if(k==='water'&&near(v,zones.work)&&v.load<cap){v.load=cap;return notify(s,'Tangki air terisi.')}
  else if(['grader','dozer','water','compactor'].includes(k)){v.work=!v.work;return notify(s,v.work?'Alat kerja aktif. Bergerak perlahan di zona target.':'Alat kerja nonaktif.')}
  return notify(s,'Dekati '+t.label+' (lihat penanda dan peta).')
 }
 function refill(s){const v=s.vehicles[s.active];if(near(v,zones.work)){v.fuel=100;if(s.active==='water')v.load=18;return notify(s,'Servis selesai, bahan bakar penuh.')}if(v.fuel<=0){Object.assign(v,{x:zones.work.x,z:zones.work.z,v:0,fuel:100,work:false});return notify(s,'Pemulihan game ke workshop. Muatan tetap.')}return notify(s,'Datang ke workshop untuk servis.')}
 function update(s,dt,input){if(!Number.isFinite(dt)||dt<=0)return;dt=Math.min(dt,.1);const k=s.active,v=s.vehicles[k],a=specs[k],rain=s.weather==='rain',drive=clamp(Number(input.drive)||0,-1,1),steer=clamp(Number(input.steer)||0,-1,1);
  if(v.fuel<=0)v.v=0;else{const factor=rain?.72:1,target=drive*a.max*factor*(drive<0?.55:1);v.v=lerp(v.v,target,1-Math.exp(-dt*(input.brake?10:2.2)));if(input.brake)v.v*=Math.exp(-8*dt);if(Math.abs(v.v)<.02)v.v=0;
   const turn=steer*a.turn*dt*(k==='excavator'||k==='dozer'||k==='compactor'?Math.max(.35,Math.min(1,Math.abs(v.v)/2)):Math.min(1,Math.abs(v.v)/2.5))*(v.v<0?-1:1);
   v.h=(v.h+turn+Math.PI*4)%(Math.PI*2);const x=clamp(v.x+Math.sin(v.h)*v.v*dt,-610,610),z=clamp(v.z-Math.cos(v.h)*v.v*dt,-570,570);
   const dx=Math.hypot(x-v.x,z-v.z),slope=dx>.001?Math.abs(height(x,z)-height(v.x,v.z))/dx:0;
   const other=keys.some(j=>j!==k&&dist({x,z},s.vehicles[j])<4.3&&dist({x,z},s.vehicles[j])<dist(v,s.vehicles[j]));
   if(slope<.78&&!other&&dist({x,z},zones.pond)>20){v.x=x;v.z=z;v.spin+=v.v*dt*.8}else v.v*=.4;
   v.fuel=Math.max(0,v.fuel-dt*(.003+Math.abs(v.v)*a.fuel+(v.work?.008:0)));
  }
  v.tool=clamp(v.tool+(Number(input.tool)||0)*dt*.55,0,1);v.tilt=clamp(v.tilt+(Number(input.tilt)||0)*dt*.7,-1,1);v.swing=clamp(v.swing+(Number(input.swing)||0)*dt*.85,-Math.PI,Math.PI);
  if(v.work&&Math.abs(v.v)>.45&&v.fuel>0){if(k==='dozer'&&near(v,zones.doze))s.doze=Math.min(100,s.doze+dt*3.5);if(k==='grader'&&near(v,zones.grade))s.grade=Math.min(100,s.grade+dt*3.2);if(k==='compactor'&&near(v,zones.doze))s.compaction=Math.min(100,s.compaction+dt*3.8);if(k==='water'&&near(v,zones.water)&&v.load>0){v.load=Math.max(0,v.load-dt*.30);s.water=Math.min(100,s.water+dt*3.0);s.dust=Math.max(5,s.dust-dt*2.2)}}
  s.dust=clamp(s.dust+dt*(rain?-.8:.01*Math.abs(v.v)),5,100);s.elapsed+=dt;s.time=(s.time+dt*.018)%24;s.noticeTime=Math.max(0,s.noticeTime-dt);
 }
 function progress(s){return Math.min(100,Math.round(35*Math.min(1,s.delivered/180)+15*s.doze/100+15*s.grade/100+15*s.water/100+10*s.compaction/100+10*Math.min(1,(720-s.coal)/90)))}
 function save(s){return JSON.stringify({version:1,...s,noticeTime:0})}
 function load(raw){const fresh=create();try{const p=JSON.parse(raw);if(p.version!==1||!specs[p.active])return fresh;for(const k of keys){const v=p.vehicles[k];if(!v||!['x','z','h','fuel','load','tool','tilt','swing','spin'].every(a=>Number.isFinite(v[a])))return fresh;fresh.vehicles[k]={...fresh.vehicles[k],x:clamp(v.x,-610,610),z:clamp(v.z,-570,570),h:v.h%(Math.PI*2),fuel:clamp(v.fuel,0,100),load:clamp(v.load,0,specs[k].capacity),tool:clamp(v.tool,0,1),tilt:clamp(v.tilt,-1,1),swing:clamp(v.swing,-Math.PI,Math.PI),spin:0,v:0,work:false}}
  for(const k of ['coal','buffer','stock','delivered','grade','doze','water','compaction','dust','time','elapsed'])if(Number.isFinite(p[k]))fresh[k]=clamp(p[k],0,1e7);fresh.coal=Math.min(720,fresh.coal);for(const k of ['grade','doze','water','compaction','dust'])fresh[k]=clamp(fresh[k],0,100);fresh.time%=24;fresh.active=p.active;fresh.weather=['clear','rain','mist'].includes(p.weather)?p.weather:'clear';return fresh}catch{return fresh}}
 return {clamp,lerp,smooth,hash,noise,dist,zones,height,radius,rampWeight,specs,keys,create,target,choose,action,refill,update,progress,save,load}
})();
if(typeof module!=='undefined')module.exports=MineWorld;
