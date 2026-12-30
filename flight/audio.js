/* Original procedural aviation sound effects; no samples, music or network. */
'use strict';
(() => {
 const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,Number.isFinite(v)?v:lo));
 // All values are game-state driven, not recordings or aircraft-specific sound measurements.
 function mix(s={}){
  const thrust=clamp(s.thr),speed=clamp(s.v/145),wind=clamp((s.wind||0)/35),cloud=clamp(s.cloud),rain=!!s.rain,storm=!!s.storm;
  const exterior=s.view===0?.48:s.view===1?1:s.view===2?.9:.65, rumble=s.ground?clamp(s.v/75):0;
  return {jet:(s.turboprop?.055+.12*thrust:.11+.23*thrust)*exterior,fan:(s.turboprop?.085+.13*thrust:.025+.04*thrust)*exterior*(s.engines===4?1.14:1),
   pitch:s.turboprop?66+thrust*45:31+thrust*91+(s.engines===4?-6:8),engineCut:s.turboprop?150+thrust*650:250+thrust*1050,
   wind:(.014+speed*speed*.24+wind*.065+cloud*.035)*(s.view===0?.48:1),
   roll:rumble*(.13+(s.brake?.045:0)),gear:!s.ground&&s.gear?speed*.065:0,
   rain:rain?(.035+clamp(s.precip/5)*.065)*(s.view===0?.64:1):0,
   storm:storm?.045:0,airport:s.ground&&s.v<32?.045*(1-clamp(s.v/40)):0,
   warning:!s.ground&&s.v<52-(s.flaps||0)*3&&!s.done};
 }
 let ctx=null, master, limiter, noise, voiceSource=null, voiceGain=null, voiceResolve=null, voiceEpoch=0, voiceCache=new Map(), speech=null, speechTimer=0, speechActive=false, nodes={}, prev=null, opts=true, volume=.60,lastUpdate=0, nextWarn=0,nextThunder=0, active=false,alarms=true,lastClick=-Infinity;
 try{alarms=localStorage.getItem('skyways-alarms')!=='off';opts=localStorage.getItem('skyways-sfx')!=='off';const v=localStorage.getItem('skyways-sfx-volume');if(v!==null)volume=clamp(Number(v))}catch{}
 function remember(){try{localStorage.setItem('skyways-sfx',opts?'on':'off');localStorage.setItem('skyways-sfx-volume',String(volume));localStorage.setItem('skyways-alarms',alarms?'on':'off')}catch{}}
 function smooth(param,v,seconds=.13){if(!ctx||!param)return;param.setTargetAtTime(v,ctx.currentTime,seconds)}
 function noiseSource(type,hz,q=.55){
  const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
  source.buffer=noise;source.loop=true;filter.type=type;filter.frequency.value=hz;filter.Q.value=q;gain.gain.value=0;
  source.connect(filter).connect(gain).connect(master);source.start(0,Math.random()*2);return {source,filter,gain};
 }
 function oscillator(hz,type='sine'){
  const source=ctx.createOscillator(),gain=ctx.createGain();source.type=type;source.frequency.value=hz;gain.gain.value=0;
  source.connect(gain).connect(master);source.start();return {source,gain};
 }
 function create(){
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return false;
  ctx=new Audio();master=ctx.createGain();master.gain.value=0;
  limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-16;limiter.knee.value=10;limiter.ratio.value=8;limiter.attack.value=.004;limiter.release.value=.16;
  master.connect(limiter).connect(ctx.destination);
  noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
  const samples=noise.getChannelData(0);let seed=49387;
  for(let i=0;i<samples.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;samples[i]=(seed/4294967296*2-1)*.72}
  nodes={jet:noiseSource('lowpass',500),fan:oscillator(70,'triangle'),fan2:oscillator(143,'sine'),wind:noiseSource('bandpass',1900,.37),roll:noiseSource('lowpass',110),gear:noiseSource('bandpass',330,.8),rain:noiseSource('highpass',3400),storm:noiseSource('lowpass',70),airport:noiseSource('bandpass',260,.6)};
  return true;
 }
 function gesture(){if(!opts||volume===0)return;try{if(!ctx&&!create())return;if(ctx.state==='suspended')ctx.resume().catch(()=>{})}catch{opts=false;paint()}}
 function silence(){stopVoice();active=false;prev=null;lastUpdate=0;nextWarn=nextThunder=0;if(ctx){master.gain.cancelScheduledValues(ctx.currentTime);master.gain.setTargetAtTime(0,ctx.currentTime,.018)}}
 // Only the bundled original speech files can be played. SFX are ducked under radio.
 function stopVoice(){voiceEpoch++;if(speech){try{window.speechSynthesis.cancel()}catch{}speech=null}clearTimeout(speechTimer);speechActive=false;if(voiceSource){try{voiceSource.stop()}catch{}voiceSource.disconnect();voiceSource=null}if(voiceGain){voiceGain.disconnect();voiceGain=null}if(voiceResolve){const r=voiceResolve;voiceResolve=null;r(false)}}
 async function voice(path){
  if(!/^radio\/(ready|climb|cruise|approach|landed|manual|weather|free)-p\.mp3$/.test(path)||!ctx||!active||!opts||volume===0||document.hidden)return false;
  stopVoice();const token=voiceEpoch;
  try{
   let buffer=voiceCache.get(path);
   if(!buffer){const res=await fetch(path,{cache:'force-cache'});if(!res.ok)throw Error('radio asset');const bytes=await res.arrayBuffer();if(bytes.byteLength>60000)throw Error('radio size');buffer=await ctx.decodeAudioData(bytes);if(voiceCache.size>=8)voiceCache.delete(voiceCache.keys().next().value);voiceCache.set(path,buffer)}
   if(token!==voiceEpoch||!active||!opts||document.hidden)return false;
   return await new Promise(resolve=>{const src=ctx.createBufferSource(),gain=ctx.createGain();src.buffer=buffer;gain.gain.value=1.60;src.connect(gain).connect(master);voiceSource=src;voiceGain=gain;voiceResolve=resolve;
    src.onended=()=>{if(token!==voiceEpoch)return;src.disconnect();gain.disconnect();voiceSource=voiceGain=voiceResolve=null;resolve(true)};src.start()});
  }catch{return false}
 }
 // Speak the generated controller reply. Android synthesizes with an installed offline
 // voice; browser fallback uses a local voice only. Never substitute a stale canned reply.
 // Prefer a named male voice where its engine exposes that metadata. Android/browser
 // do not universally expose gender; lower pitch provides a masculine-styled fallback.
 function maleScore(v,lang){const label=(v.name||'')+' '+(v.voiceURI||'');return (/\b(male|man|pria|laki|daniel|david|alex|fred|mark|thomas|guy|james|george|andrew|bima|ardi|bagus)\b/i.test(label)?100:0)-(/\b(female|woman|wanita|perempuan)\b/i.test(label)?100:0)+(new RegExp(lang==='id'?'^(id|in)[-_]ID$':'^en[-_]US$','i').test(v.lang)?5:0)}
 function voiceProfile(role){return role==='atc'?{pitch:.83,rate:.98}:role==='cabin'?{pitch:.88,rate:.94}:{pitch:.76,rate:.95}}
 function speechText(text,lang){return text.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/→/g,lang==='id'?' ke ':' to ').replace(/°/g,lang==='id'?' derajat ':' degrees ').replace(/•/g,'. ').replace(/[^A-Za-z0-9 .,:;'/!?%()-]/g,' ').replace(/\s+/g,' ').trim().slice(0,420)}
 async function speak(text,lang='en',role='atc'){
  if(!['id','en'].includes(lang)||!['pilot','atc','cabin'].includes(role)||typeof text!=='string')return false;
  text=speechText(text,lang);const profile=voiceProfile(role);
  if(typeof text!=='string'||!text.trim()||text.length>420||!ctx||!active||!opts||volume===0||document.hidden)return false;
  stopVoice();const token=voiceEpoch;speechActive=true;
  const valid=()=>token===voiceEpoch&&active&&opts&&volume>0&&!document.hidden;
  if(location.hostname==='appassets.androidplatform.net'){
   try{
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),14500);let res;try{res=await fetch('/flight/radio-speech?lang='+lang+'&role='+role+'&text='+encodeURIComponent(text),{cache:'no-store',signal:ctrl.signal})}finally{clearTimeout(timer)}
    if(!res.ok||!String(res.headers.get('content-type')).includes('audio/wav'))throw Error('voice unavailable');
    const bytes=await res.arrayBuffer();if(bytes.byteLength>2200000)throw Error('voice size');
    const buffer=await ctx.decodeAudioData(bytes);if(!valid())return false;
    return await new Promise(resolve=>{const src=ctx.createBufferSource(),gain=ctx.createGain();src.buffer=buffer;gain.gain.value=1.6;if(role==='cabin')src.connect(gain);else{const filter=ctx.createBiquadFilter();filter.type='bandpass';filter.frequency.value=1650;filter.Q.value=.48;src.connect(filter).connect(gain)}gain.connect(master);voiceSource=src;voiceGain=gain;voiceResolve=resolve;
     src.onended=()=>{if(token!==voiceEpoch)return;src.disconnect();gain.disconnect();voiceSource=voiceGain=voiceResolve=null;speechActive=false;resolve(true)};src.start()});
   }catch{if(token===voiceEpoch)speechActive=false;return false}
  }
  try{
   const synth=window.speechSynthesis,C=window.SpeechSynthesisUtterance,voice=synth?.getVoices().filter(v=>v.localService&&new RegExp(lang==='id'?'^(id|in)(?:[-_]|$)':'^en(?:[-_]|$)','i').test(v.lang)).sort((a,b)=>maleScore(b,lang)-maleScore(a,lang))[0];
   if(!voice||!C||!valid()){if(token===voiceEpoch)speechActive=false;return false}
   return await new Promise(resolve=>{
    const q=new C(text);q.voice=voice;q.lang=voice.lang;q.rate=profile.rate;q.pitch=profile.pitch;q.volume=volume;speech=q;voiceResolve=resolve;
    const done=ok=>{if(token!==voiceEpoch)return;clearTimeout(speechTimer);speech=null;speechActive=false;voiceResolve=null;resolve(ok)};
    q.onend=()=>done(true);q.onerror=()=>done(false);speechTimer=setTimeout(()=>{try{synth.cancel()}catch{}done(false)},28000);synth.speak(q)
   });
  }catch{if(token===voiceEpoch)speechActive=false;return false}
 }
 function pulse(kind,strength=1){
  if(!ctx||!active||ctx.state!=='running')return;
  const types={impact:[80,.92,.29],touch:[95, .34,.30],gear:[340, .87,.13],flap:[570,.48,.10],brake:[230,.18,.07],thunder:[64,1.5,.26],click:[1100,.095,.035]};
  const t=ctx.currentTime,g=ctx.createGain(),source=ctx.createBufferSource(),f=ctx.createBiquadFilter();
  const spec=types[kind]||types.click;source.buffer=noise;f.type=kind==='thunder'||kind==='touch'||kind==='impact'?'lowpass':'bandpass';f.frequency.value=spec[0];f.Q.value=.75;
  const duration=spec[1];g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(spec[2]*clamp(strength,.2,1),t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+duration);
  source.connect(f).connect(g).connect(master);source.start(t,Math.random());source.stop(t+duration+.02);source.onended=()=>{source.disconnect();f.disconnect();g.disconnect()};
 }
 function beep(){
  if(!ctx||!active)return;
  const t=ctx.currentTime,o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.value=830;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.07,t+.018);g.gain.setValueAtTime(.07,t+.105);g.gain.linearRampToValueAtTime(0,t+.14);o.connect(g).connect(master);o.start(t);o.stop(t+.15);o.onended=()=>{o.disconnect();g.disconnect()};
 }
 function cabinChime(){if(!ctx||!opts||volume===0||!active||ctx.state!=='running')return;const t=ctx.currentTime,o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.value=620;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.11,t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+.46);o.connect(g).connect(master);o.start(t);o.stop(t+.48);o.onended=()=>{o.disconnect();g.disconnect()}}
 // Original short alert tones, not recordings or a reproduction of real aircraft alarms.
 const signatures={impact:[340,220,340],cb:[640,390,640],fault:[530,370],landing:[510,310,510],ground:[410,610,410],gear:[710,710],speed:[910,770],descent:[570,570,460],runway:[480],config:[670],system:[560,560],offRoute:[460,680,460],disconnect:[830,420]};
 function alertTone(kind){if(!ctx||!active||!opts||!alarms||volume===0||ctx.state!=='running'||document.hidden)return;const pattern=signatures[kind];if(!pattern)return;const t=ctx.currentTime;
  pattern.forEach((freq,i)=>{const start=t+i*.17,osc=ctx.createOscillator(),gain=ctx.createGain();osc.type=kind==='ground'||kind==='landing'?'triangle':'sine';osc.frequency.value=freq;gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(.09,start+.012);gain.gain.setValueAtTime(.09,start+.095);gain.gain.linearRampToValueAtTime(0,start+.13);osc.connect(gain).connect(master);osc.start(start);osc.stop(start+.145);osc.onended=()=>{osc.disconnect();gain.disconnect()}})
 }
 function feedback(){if(!ctx||!active||!opts||volume===0||document.hidden)return;const now=ctx.currentTime;if(now-lastClick<.09)return;lastClick=now;pulse('click',.65)}
 function update(s){
  if(!s.active||!opts||volume===0||document.hidden){if(active)silence();return}
  if(!ctx||ctx.state!=='running')return;
  const now=ctx.currentTime;if(!active){active=true;prev=null;smooth(master.gain,volume*.58,.10)}
  if(s.alertPlay)alertTone(s.alertPlay);if(prev&&now-lastUpdate<.08)return;lastUpdate=now;
  const m=mix(s),duck=(voiceSource||speechActive)?.22:1;
  for(const k of ['jet','wind','roll','gear','rain','storm','airport'])smooth(nodes[k].gain.gain,m[k]*duck);
  smooth(nodes.jet.filter.frequency,m.engineCut*(s.view===0?.56:1));smooth(nodes.fan.source.frequency,m.pitch);smooth(nodes.fan2.source.frequency,m.pitch*2.035);smooth(nodes.fan.gain.gain,m.fan*duck);smooth(nodes.fan2.gain.gain,m.fan*.28*duck);
  smooth(nodes.wind.filter.frequency,850+clamp(s.v/145)*1500);smooth(nodes.roll.filter.frequency,65+clamp(s.v/95)*145);
  if(prev){if(!prev.ground&&s.ground)pulse('touch',.45+Math.min(.55,Math.abs(s.landing||0)/9));if(prev.gear!==s.gear)pulse('gear');if(prev.flaps!==s.flaps)pulse('flap');if(!prev.brake&&s.brake)pulse('brake');if(s.alertPlay===undefined&&prev.automatic&&!s.automatic)beep()}
  prev={ground:s.ground,gear:s.gear,flaps:s.flaps,brake:s.brake,automatic:s.automatic};
  if(s.alertPlay===undefined&&alarms&&m.warning&&now>=nextWarn){beep();nextWarn=now+1.45}
  if(s.storm&&now>=nextThunder){pulse('thunder');nextThunder=now+6+Math.random()*10}
 }
 function paint(){for(const id of ['audio-toggle','audio-menu-toggle']){const b=document.getElementById(id);if(b){b.textContent=opts?'Suara ON':'Suara OFF';b.setAttribute('aria-pressed',String(opts));b.setAttribute('aria-label',opts?'Matikan efek suara':'Aktifkan efek suara')}}const slider=document.getElementById('audio-volume');if(slider)slider.value=Math.round(volume*100);const alarm=document.getElementById('alarm-toggle');if(alarm){alarm.textContent=alarms?'Alarm ON':'Alarm OFF';alarm.setAttribute('aria-pressed',String(alarms))}}
 function init(){
  for(const id of ['audio-toggle','audio-menu-toggle'])document.getElementById(id)?.addEventListener('click',()=>{opts=!opts;remember();paint();if(opts)gesture();else silence()});
  document.getElementById('alarm-toggle')?.addEventListener('click',()=>{alarms=!alarms;remember();paint()});
  document.getElementById('audio-volume')?.addEventListener('input',e=>{volume=clamp(Number(e.target.value)/100);remember();if(volume===0)silence();else{gesture();if(active)smooth(master.gain,volume*.58)}});
  // Audio is unlocked only by the player's own click, never before consent/gesture.
  document.addEventListener('click',e=>{if(e.target.closest('button:not([disabled])')&&!e.target.closest('#audio-toggle,#audio-menu-toggle,#alarm-toggle')){gesture();feedback()}},true);
  document.addEventListener('pointerdown',e=>{if(e.target.closest('[data-hold],#pilot-stick,#throttle,.deck-slider input')){gesture();feedback()}},true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)silence()});
  window.addEventListener('pagehide',silence);paint();
 }
 window.SkyAudio={voiceProfile,maleScore,speechText,init,gesture,cabinChime,incident:()=>pulse('impact',.9),update,silence,voice,speak,stopVoice,reset:()=>{stopVoice();prev=null},mix,status:()=>({enabled:opts,alarms,volume,active,voice:!!voiceSource||speechActive,context:ctx?.state||'none',gains:ctx?Object.fromEntries(Object.entries(nodes).map(([k,n])=>[k,n.gain.gain.value])):{},master:master?.gain.value||0})};
})();
