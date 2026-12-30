/* Original touch-first panels for game cockpit, all switches have clear simulator state. */
'use strict';
const SkyPanelUI=(()=>{
 const $=id=>document.getElementById(id), root=()=>$('advanced-deck');
 let bridge=null,tab='overhead',model='',built='',lastAt=0,filter='',recent='';
 const labels={overhead:'OVERHEAD',pedestal:'PEDESTAL',autopilot:'FCU / MCP',instruments:'INSTRUMEN',radio:'RADIO'};
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
 function btn(label,id,action,cls='switch'){const b=el('button',cls);b.type='button';b.dataset.panelId=id;b.dataset.action=action;b.append(el('span','switch-label',label),el('i','lamp'),el('b','switch-state','—'));return b}
 function section(name,desc){const n=el('section','deck-bank'),h=el('header','bank-title');h.append(el('strong','',name));if(desc)h.append(el('small','',desc));const g=el('div','switch-grid');n.append(h,g);return[n,g]}
 function groupFlag(g,state){const [n,grid]=section(g.label,g.id==='lights'?'Lampu pesawat asli di game':g.id==='display'?'Mengubah tampilan':'Indikasi sistem permainan');n.dataset.group=g.id;
  for(const it of g.items){const b=btn(it.label,it.id,it.kind==='light'?'light':it.kind==='pulse'?'pulse':'flag',it.kind==='light'||it.kind==='visual'?'switch functional':'switch');b.title=it.kind==='status'?'Indikasi simulasi lokal, bukan sistem fisik pesawat.':it.label;grid.append(b)}
 return n}
 function choice(id,title,values,state,fmt=v=>String(v)){const n=el('div','select-bank'),h=el('label','',title);const gg=el('div','choice-grid');for(const v of values){const b=el('button','choice',fmt(v));b.dataset.select=id;b.dataset.value=String(v);b.setAttribute('aria-pressed',String(v===state[id]));gg.append(b)}n.append(h,gg);return n}
 function slider(id,label,value,min,max,step=1){const n=el('label','deck-slider');n.append(el('span','',label));const o=el('output','',String(value));o.dataset.output=id;const r=el('input');r.type='range';r.min=min;r.max=max;r.step=step;r.value=value;r.dataset.range=id;r.setAttribute('aria-label',label);n.append(o,r);return n}
 function actions(name,desc,buttons){const [n,g]=section(name,desc);for(const [id,label,action] of buttons)g.append(btn(label,id,action||'legacy','switch functional'));return n}
 function build(){
  const data=bridge.snapshot(),p=data.profile,s=data.panel;model=p.name;
  const title=$('deck-title');title.textContent='FLIGHT DECK • '+p.name;
  $('deck-subtitle').textContent=p.control==='yoke'?'YOKE • '+p.fc+' • '+p.engines+' ENGINE':'SIDE-STICK • '+p.fc+' • '+p.engines+' ENGINE';
  $('deck-tabs').querySelector('[data-tab="autopilot"]').textContent=p.fc;
  for(const b of $('deck-tabs').querySelectorAll('button')){b.classList.toggle('on',b.dataset.tab===tab);b.setAttribute('aria-selected',String(b.dataset.tab===tab))}
  const body=$('deck-content');body.replaceChildren();$('deck-search').hidden=tab!=='overhead';$('deck-search').value=filter;
  if(tab==='overhead'){
   for(const g of SkyPanels.groups(p).filter(g=>g.id!=='display'))body.append(groupFlag(g,s));
   const [n,g]=section('WIPER / CABIN','Sakelar visual dan pengaturan kabin simulasi');g.className='bank-controls';g.append(choice('wiper','WIPER',['OFF','AUTO','LOW','HIGH'],s),slider('cabinTemp','SUHU KABIN °C',s.cabinTemp,16,30));body.append(n);
   applyFilter();
  } else if(tab==='pedestal'){
   const [n,g]=section('THRUST QUADRANT','Tuas daya masing-masing mesin memengaruhi daya gabungan game');g.className='bank-controls';
   const e=el('div','engine-bank');for(let i=0;i<p.engines;i++){const q=el('div','engine-cell');q.append(btn('ENG '+(i+1)+' MASTER','engine:'+i,'engine','switch functional'),slider('eng:'+i,'THRUST '+(i+1),Math.round(s.engines[i].power*100),0,100));e.append(q)}g.append(e,slider('common','SEMUA THROTTLE (%)',Math.round(s.command*100),0,100));body.append(n);
   body.append(actions('FLIGHT CONTROLS','Kendali aktif dari state terbang',['gear','flaps','spoiler','brake','assist'].map((id,i)=>[id,['LANDING GEAR','FLAPS','SPEED BRAKE','PARK / BRAKE','BANTUAN'][i]])));
   const [fl,fg]=section('FLAP / SPOILER DETENTS • SIM','Pilih posisi langsung (tiga posisi game, bukan jadwal asli)');fg.className='bank-controls';fg.append(choice('flap','FLAPS',[0,1,2],{flap:data.game.flaps}),choice('spoiler','SPEED BRAKE',[0,1,2],{spoiler:data.game.spoiler},v=>['RET','HALF','FULL'][v]));body.append(fl);
   body.append(actions('PITCH TRIM','Kontrol trim permainan',[['trim-minus','TRIM −'],['trim-plus','TRIM +'],['manual','MANUAL / LEPAS AP','legacy']]));
  } else if(tab==='autopilot'){
   const [n,g]=section(p.fc+' • FLIGHT CONTROL','Atur target, pilih manual atau lanjut AUTO SIM tanpa reset');g.className='bank-controls';
   const d=el('div','ap-readouts');for(const [id,label] of [['hdg','TARGET HDG'],['alt','TARGET ALT FT'],['speed','TARGET IAS KT'],['vs','TARGET V/S FT/M'],['actual','AKTUAL IAS KT'],['trim','TRIM']]){const c=el('div','ap-readout');c.append(el('label','',label));const val=el('output','digital','—');val.dataset.readout=id;c.append(val);d.append(c)}g.append(d);
   const modes=el('div','ap-mode-grid');for(const [id,label] of [['auto-manual','MANUAL'],['auto-current','AUTO HOLD SEKARANG'],['auto-resume','LANJUT AUTO']])modes.append(btn(label,id,'auto','switch functional mode-button'));g.append(modes);const t=el('div','switch-grid');for(const [id,label] of [['ap-toggle','AP TOGGLE'],['manual','LEPAS AP / RUTE'],['hdg-minus','HDG −'],['hdg-plus','HDG +'],['alt-minus','ALT −'],['alt-plus','ALT +'],['trim-minus','TRIM −'],['trim-plus','TRIM +']])t.append(btn(label,id,'legacy','switch functional'));g.append(t);const [an,ag]=section('TARGET MODE • SIM','ALT HOLD, V/S dan kecepatan permainan');for(const [id,label] of [['auto-set','TARGET SEKARANG'],['auto-alt','ALT HOLD'],['auto-vs','V/S HOLD'],['auto-speed-hold','SPD HOLD'],['spd-minus','SPD −5 KT'],['spd-plus','SPD +5 KT'],['vs-minus','V/S −200'],['vs-plus','V/S +200']])ag.append(btn(label,id,'auto','switch functional'));body.append(n,an);
   body.append(actions('FLIGHT AIDS','Pengaturan bantuan permainan',[['assist','BANTUAN'],['brake','BRAKE'],['gear','GEAR'],['flaps','FLAPS']]));
  } else if(tab==='instruments'){
   body.append(groupFlag(SkyPanels.groups(p).find(g=>g.id==='display'),s));
   const [n,g]=section('EFIS / DISPLAY','Layar pesawat dari data permainan');g.className='bank-controls';g.append(choice('ndMode','ND MODE',['ARC','ROSE','PLAN'],s),choice('ndRange','ND RANGE (NM)',[10,20,40,80,160],s),slider('brightness','PANEL BRIGHTNESS (%)',s.brightness,15,100),slider('baro','BARO (hPa) • label simulasi',s.baro,950,1050));body.append(n);
   const [n2,g2]=section('SYSTEM DISPLAY','Indikasi, bukan sistem fisik pesawat');g2.className='system-live';for(const [id,label] of [['elec','ELEC'],['generators','GEN'],['pumps','FUEL PUMP'],['hyd','HYD'],['packs','PACK'],['ice','ICE'],['fuel','FUEL %'],['temp','CABIN °C'],['cabinAltitude','CABIN FT'],['engines','ENGINE ON']]){const c=el('div','sys-reading');c.append(el('label','',label));const out=el('output','digital','—');out.dataset.derived=id;c.append(out);g2.append(c)}body.append(n2);
   body.append(actions('NAV / CAMERA','Akses data navigasi, radar serta kamera',[['radar-open','RADAR'],['nav-full','MAP ZOOM'],['focus-toggle','FOKUS'],['camera-reset','RESET VIEW'],['alarm-toggle','ALARM SUARA']]));
  } else {
   body.append(actions('RADIO • ATC SIM'+(data.radio.pilotName?' · KAPTEN '+data.radio.pilotName:''),'Radio SIM seperlunya; ATC EN/ID; kabin dua bahasa',[['radio-enable','RADIO'],['radio-auto','AUTO RADIO'],['radio-lang','BAHASA ATC'],['cabin-enable','KABIN ID / EN'],['radio-ptt','PANGGIL ATC'],['radio-weather','CUACA'],['radio-traffic','TRAFIK'],['radio-repeat','ULANG PESAN']]));
   const [n,g]=section('COM TRANSCRIPT','Waktu UTC • sumber cuaca pada setiap laporan');g.className='deck-transcript';g.id='deck-transcript';body.append(n);
  }
  built=model+':'+tab;body.scrollTop=0;update(performance.now(),true);
 }
 function applyFilter(){const q=filter.toLowerCase().trim();for(const g of $('deck-content').querySelectorAll('[data-group]')){let total=0;for(const b of g.querySelectorAll('button')){b.hidden=!!q&&!b.textContent.toLowerCase().includes(q)&&!g.querySelector('header').textContent.toLowerCase().includes(q);if(!b.hidden)total++}g.hidden=total===0}}
 function open(which='overhead'){if(!bridge||!bridge.snapshot().started)return;bridge.release();tab=Object.prototype.hasOwnProperty.call(labels,which)?which:'overhead';filter='';root().hidden=false;build();$('deck-close').focus({preventScroll:true})}
 function close(){root().hidden=true;bridge?.release()}
 function init(b){bridge=b;root().querySelector('#deck-close').addEventListener('click',close);$('deck-tabs').addEventListener('click',e=>{const q=e.target.closest('[data-tab]');if(!q)return;tab=q.dataset.tab;filter='';build()});$('deck-search').addEventListener('input',e=>{filter=e.target.value;applyFilter()});
  $('deck-content').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;const id=b.dataset.panelId;if(b.dataset.select){const v=['flap','spoiler','ndRange'].includes(b.dataset.select)?+b.dataset.value:b.dataset.value;bridge.choose(b.dataset.select,v)}else if(id){const action=b.dataset.action;bridge.command(action,id);if(['radar-open','nav-full','focus-toggle','camera-reset'].includes(id))close()}recent=b.textContent.replace(/—|ON|OFF/g,'').trim();update(performance.now(),true)});
  $('deck-content').addEventListener('input',e=>{const r=e.target;if(!r.dataset.range)return;bridge.range(r.dataset.range,+r.value);update(performance.now(),true)});
  $('deck-open').addEventListener('click',()=>open('pedestal'));$('deck-ack').addEventListener('click',()=>{bridge.ack();update(performance.now(),true)});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!root().hidden){e.stopImmediatePropagation();close()}},true)
 }
 function legacyState(id,d){const s=d.game,stat=d.radio;switch(id){case'gear':return s.gear?'DOWN':'UP';case'flaps':return String(s.flaps);case'spoiler':return ['RET','HALF','FULL'][s.spoiler];case'brake':return s.brake?'ON':'OFF';case'assist':return s.assist?'ON':'OFF';case'ap-toggle':return d.auto?'ON':'OFF';case'manual':return d.auto||s.assist?'LEPAS':'MANUAL';case'alarm-toggle':return d.alarm?'ON':'OFF';case'radio-enable':return stat.enabled?'ON':'OFF';case'radio-auto':return stat.auto?'ON':'OFF';case'radio-lang':return stat.radioLang.toUpperCase();case'cabin-enable':return stat.cabin?'ON':'OFF';case'radio-ptt':case'radio-weather':case'radio-traffic':case'radio-repeat':return stat.running?'TX/RX':stat.voiceStatus?.startsWith('TEKS')?'TEKS':'READY';default:return 'READY'}}
 function update(t,force=false){if(!bridge||root().hidden)return;if(!force&&t-lastAt<220)return;lastAt=t;const d=bridge.snapshot(),s=d.panel,g=d.game,p=d.profile,dv=SkyPanels.derived(s,g);if(built!==p.name+':'+tab){build();return}
  $('deck-status').textContent=(d.paused?'JEDA':'SIM BERJALAN')+' · '+dv.engines+'/'+s.n+' ENG · '+(dv.elec?'ELEC ON':'ELEC OFF');
  $('deck-alert').textContent=dv.alerts?'CAUTION '+dv.alerts:'SYSTEM NORMAL';$('deck-alert').classList.toggle('warning',dv.alerts>0&&s.ack!==dv.alerts);$('deck-ack').disabled=!dv.alerts||s.ack===dv.alerts; 
  for(const b of $('deck-content').querySelectorAll('[data-panel-id]')){const id=b.dataset.panelId,a=b.dataset.action;let val;if(a==='engine')val=s.engines[+id.split(':')[1]].on?'ON':'OFF';else if(a==='light')val=d.lights[id]?'ON':'OFF';else if(a==='flag'||a==='pulse')val=s.flags[id]?'ON':'OFF';else if(a==='auto'){val=id==='auto-manual'?d.auto?'READY':'ON':id==='auto-current'||id==='auto-resume'?d.game.ap&&d.game.apResumeMode===(id==='auto-current'?'CURRENT':'RESUME')?'ON':d.apAvailable?'READY':'WAIT':id==='auto-alt'?d.game.apMode!=='VS'?'ON':'OFF':id==='auto-vs'?d.game.apMode==='VS'?'ON':'OFF':id==='auto-speed-hold'?d.game.apSpeedHold?'ON':'OFF':'SET'}else val=legacyState(id,d);
   b.querySelector('.switch-state').textContent=val;b.classList.toggle('on',val==='ON'||val==='DOWN'||val==='TX/RX');b.setAttribute('aria-pressed',String(val==='ON'||val==='DOWN'));const old=$(id);b.disabled=a==='legacy'&&old?.disabled===true&&id!=='manual'||a==='auto'&&((id==='auto-current'||id==='auto-resume')&&!d.apAvailable||d.autoRoute&&id!=='auto-manual'||d.game.done);
  }
  for(const b of $('deck-content').querySelectorAll('[data-select]')){let v=b.dataset.select==='flap'?g.flaps:b.dataset.select==='spoiler'?g.spoiler:s[b.dataset.select];b.setAttribute('aria-pressed',String(String(v)===b.dataset.value))}
  for(const r of $('deck-content').querySelectorAll('[data-range]')){const k=r.dataset.range,v=k==='common'?Math.round(s.command*100):k.startsWith('eng:')?Math.round(s.engines[+k.split(':')[1]].power*100):s[k];if(document.activeElement!==r)r.value=v;r.nextElementSibling;const o=$('deck-content').querySelector('[data-output="'+k+'"]');if(o)o.textContent=String(v)}
  const read={hdg:$('ap-hdg').textContent,alt:$('ap-alt').textContent,trim:$('trim-value').textContent,speed:Math.round((g.apConfigured?g.apSpeed:d.ias)*1.94384),vs:Math.round((g.apVS||0)*197),actual:Math.round(d.ias*1.94384)};
  for(const e of $('deck-content').querySelectorAll('[data-readout]'))e.textContent=read[e.dataset.readout];
  for(const e of $('deck-content').querySelectorAll('[data-derived]')){const v=dv[e.dataset.derived];e.textContent=typeof v==='boolean'?(v?'ON':'OFF'):Number.isFinite(v)?Math.round(v):String(v)}
  const log=$('deck-transcript');if(log){const key=JSON.stringify(d.radio.heard);if(log.dataset.key!==key){log.dataset.key=key;log.replaceChildren();for(const line of d.radio.heard){const r=el('p','');r.append(el('b','',line.speaker+' · '+(line.at||'')+' · '),document.createTextNode(line.line));log.append(r)}if(!d.radio.heard.length)log.append(el('p','','Belum ada percakapan.'))}}
 }
 return{init,open,close,update,isOpen:()=>!root().hidden};
})();
