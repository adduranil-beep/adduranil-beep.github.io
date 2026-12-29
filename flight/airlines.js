/* Selected civil passenger fleet families, based on public fleet pages/registries.
   Original game paint palettes and separate reference marks; no affiliation or live assignments. */
'use strict';
const SkyAirlines=(()=>{
 const names=Object.freeze({A220:'Airbus A220',A320:'Airbus A320',A321:'Airbus A321','B737-800':'Boeing 737-800','B737-MAX':'Boeing 737 MAX',A330:'Airbus A330',B787:'Boeing 787',A350:'Airbus A350',B777:'Boeing 777',B747:'Boeing 747',A380:'Airbus A380','ATR42-300':'ATR 42-300','ATR72-200':'ATR 72-200','ATR42-500':'ATR 42-500','ATR42-600':'ATR 42-600','ATR72-500':'ATR 72-500','ATR72-600':'ATR 72-600'});
 const entries=[
  ['sky','Skyways (semua tipe)','Simulasi','SIM','', '',Object.keys(names)],
  ['ga','Garuda Indonesia','Indonesia','GA','#174d81','#25b7b5',['B737-800','A330','B777']],
  ['qg','Citilink','Indonesia','QG','#21823c','#aae145',['A320','ATR72-600']],
  ['jt','Lion Air','Indonesia','JT','#d32832','#ffb36c',['B737-800','B737-MAX','A330']],
  ['id','Batik Air Indonesia','Indonesia','ID','#603c82','#d8ad57',['A320','B737-800']],
  ['qz','Indonesia AirAsia','Indonesia','QZ','#de1936','#ff797b',['A320']],
  ['iu','Super Air Jet','Indonesia','IU','#9c794d','#f0c58d',['A320']],
  ['ip','Pelita Air','Indonesia','IP','#205589','#ec9c34',['A320']],
  ['iw','Wings Air','Indonesia','IW','#ca192b','#f7aa64',['ATR72-500','ATR72-600']],
  ['il','Trigana Air','Indonesia','IL','#21478d','#e8b745',['ATR42-300','ATR72-200','ATR72-500']],
  ['tn-atr','TransNusa (historis)','Indonesia','8B','#d83b32','#ffce62',['ATR42-500','ATR42-600','ATR72-600']],
  ['ga-atr','Garuda Explore (historis)','Indonesia','GA','#174d81','#25b7b5',['ATR72-600']],
  ['nz','Air New Zealand','Selandia Baru','NZ','#24282a','#bbc7cd',['ATR72-600','A320','A321','B787','B777']],
  ['fy','Firefly','Malaysia','FY','#e76e16','#ffd140',['ATR72-500','B737-800']],
  ['pg','Bangkok Airways','Thailand','PG','#1e6a98','#60c6da',['ATR72-600','A320']],
  ['6e','IndiGo','India','6E','#182e94','#52bfe9',['ATR72-600','A320','A321']],
  ['jc','Japan Air Commuter','Jepang','JC','#bd1c31','#db6d73',['ATR42-600','ATR72-600']],
  ['sq','Singapore Airlines','Singapura','SQ','#15375e','#d8af4d',['B737-MAX','B787','B777','A350','A380']],
  ['mh','Malaysia Airlines','Malaysia','MH','#154a89','#de3450',['B737-800','B737-MAX','A330','A350']],
  ['tg','Thai Airways','Thailand','TG','#62318a','#e4ad32',['A320','A321','A330','A350','B777','B787']],
  ['cx','Cathay Pacific','Hong Kong','CX','#00675d','#85c7b5',['A321','A330','A350','B777']],
  ['nh','ANA','Jepang','NH','#154aa0','#4aace1',['A320','A321','B737-800','B777','B787','A380']],
  ['jl','Japan Airlines','Jepang','JL','#bd1c31','#db6d73',['B737-800','B787','B777','A350']],
  ['ke','Korean Air','Korea Selatan','KE','#398caf','#cf3140',['A220','A321','A330','A350','A380','B737-800','B737-MAX','B747','B777','B787']],
  ['qf','Qantas / QantasLink','Australia','QF','#c92738','#ee9b77',['A220','A321','B737-800','A330','B787','A380']],
  ['ek','Emirates','Uni Emirat Arab','EK','#ad292f','#d7b25e',['A350','B777','A380']],
  ['ey','Etihad Airways','Uni Emirat Arab','EY','#8a7050','#dbc18d',['A320','A321','A350','B777','B787','A380']],
  ['qr','Qatar Airways','Qatar','QR','#7b2041','#c9a2ac',['A320','B737-MAX','A350','B777','B787','A380']],
  ['tk','Turkish Airlines','Turki','TK','#b71933','#ed9ea6',['A320','A321','A330','A350','B737-800','B737-MAX','B777','B787']],
  ['lh','Lufthansa','Jerman','LH','#182f5a','#edb83e',['A320','A321','A330','A350','A380','B747','B787']],
  ['af','Air France','Prancis','AF','#1e366a','#da334c',['A220','A320','A321','A330','A350','B777','B787']],
  ['ba','British Airways','Inggris','BA','#224275','#c73e50',['A320','A321','A350','A380','B777','B787']],
  ['kl','KLM','Belanda','KL','#168ac1','#a8e3f3',['A321','B737-800','A330','B777','B787']],
  ['dl','Delta Air Lines','Amerika Serikat','DL','#234268','#dc3447',['A220','A320','A321','A330','A350','B737-800']]
 ];
 const rows=Object.freeze(entries.map(([id,name,country,code,trim,accent,types])=>Object.freeze({id,name,country,code,trim,accent,types:Object.freeze(types)})));
 const byId=Object.fromEntries(rows.map(r=>[r.id,r]));
 const get=id=>Object.prototype.hasOwnProperty.call(byId,id)?byId[id]:rows[0];
 function choose(id,type){const r=get(id);return r.types.includes(type)?type:r.types[0]}
 function nameFor(id,type){const r=get(id);return r.id==='qf'?(type==='A220'?'QantasLink':'Qantas'):r.name}
 function brandKey(id,type){const r=get(id);return r.id==='qf'&&type==='A220'?'ql':r.id==='ga-atr'?'ga':r.id}
 function fitLogo(w,h,maxW,maxH){const scale=Math.min(maxW/w,maxH/h);return {w:w*scale,h:h*scale}}
 return Object.freeze({rows,names,get,choose,nameFor,brandKey,fitLogo});
})();
if(typeof module!=='undefined')module.exports=SkyAirlines;else window.SkyAirlines=SkyAirlines;
