/* Procedural aircraft sound plus bundled neural radio voices (see radio/VOICES.md).
   No recordings, music or live radio. */
'use strict';
(() => {
 const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,Number.isFinite(v)?v:lo));
 // All values are game-state driven, not recordings or aircraft-specific sound measurements.
 function mix(s={}){
  const thrust=clamp(s.thr),speed=clamp(s.v/145),wind=clamp((s.wind||0)/35),cloud=clamp(s.cloud),rain=!!s.rain,storm=!!s.storm;
  const exterior=s.view===0?.48:s.view===1?1:s.view===2?.9:.65, rumble=s.ground?clamp(s.v/75):0;
  // Physical cues: fan shaft speed sets blade-pass whine; the buzz-saw tone only
  // appears near take-off power; jet roar grows much faster than thrust.
  const prop=!!s.turboprop,shaft=prop?18+thrust*4.5:17+thrust*66,power=Math.pow(thrust,1.7),inside=s.view===0;
  return {shaft,blade:prop?shaft*6:shaft*24,
   rumble:(prop?.05+.10*power:.055+.33*power)*(inside?.78:exterior),
   buzz:prop?0:clamp((thrust-.58)/.34)*.16*(inside?.75:1),
   whine:prop?.010*exterior:(.019-.006*thrust)*(inside?.35:1),
   hiss:(prop?.008:.012+.075*power)*(inside?.16:exterior),
   cabinAir:inside?.055+speed*.045:0,
   jet:(s.turboprop?.055+.12*thrust:.11+.23*thrust)*exterior,fan:(s.turboprop?.085+.13*thrust:.025+.04*thrust)*exterior*(s.engines===4?1.14:1),
   pitch:s.turboprop?66+thrust*45:31+thrust*91+(s.engines===4?-6:8),engineCut:s.turboprop?150+thrust*650:250+thrust*1050,
   wind:(.014+speed*speed*.24+wind*.065+cloud*.035)*(s.view===0?.48:1),
   roll:rumble*(.13+(s.brake?.045:0)),gear:!s.ground&&s.gear?speed*.065:0,
   rain:rain?(.035+clamp(s.precip/5)*.065)*(s.view===0?.64:1):0,
   storm:storm?.045:0,airport:s.ground&&s.v<32?.045*(1-clamp(s.v/40)):0,
   warning:!s.ground&&s.v<52-(s.flaps||0)*3&&!s.done};
 }
 let ctx=null, master, limiter, noise, brown, engineBus, engineTone, n1=0, packs=new Map(), clipCache=new Map(), voiceStops=[], meter=null, testing=false, lastError='', clockAt=0, clockTime=-1, rebuilt=0, chains={}, voiceSource=null, voiceGain=null, voiceResolve=null, voiceEpoch=0, voiceCache=new Map(), speech=null, speechTimer=0, speechActive=false, nodes={}, prev=null, opts=true, volume=.85,lastUpdate=0, nextWarn=0,nextThunder=0, active=false,alarms=true,lastClick=-Infinity;
 try{alarms=localStorage.getItem('skyways-alarms')!=='off';opts=localStorage.getItem('skyways-sfx')!=='off';const v=localStorage.getItem('skyways-sfx-volume');if(v!==null)volume=clamp(Number(v))}catch{}
 function remember(){try{localStorage.setItem('skyways-sfx',opts?'on':'off');localStorage.setItem('skyways-sfx-volume',String(volume));localStorage.setItem('skyways-alarms',alarms?'on':'off')}catch{}}
 function smooth(param,v,seconds=.13){if(!ctx||!param)return;param.setTargetAtTime(v,ctx.currentTime,seconds)}
 function noiseSource(type,hz,q=.55,buffer=noise,out=master){
  const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
  source.buffer=buffer;source.loop=true;filter.type=type;filter.frequency.value=hz;filter.Q.value=q;gain.gain.value=0;
  source.connect(filter).connect(gain).connect(out);source.start(0,Math.random()*2);return {source,filter,gain};
 }
 // Two slightly detuned sources: left/right engines never run at the same speed,
 // which produces the slow beating heard from real twins.
 function enginePair(wave,hz,spread){
  const gain=ctx.createGain(),sources=[1-spread,1+spread].map((k,i)=>{const o=ctx.createOscillator(),side=ctx.createGain(),drift=ctx.createOscillator(),depth=ctx.createGain();
   // The far engine is quieter, and both hunt by a few cents.
   side.gain.value=i?.42:1;drift.frequency.value=.17+i*.14;depth.gain.value=5;drift.connect(depth).connect(o.detune);drift.start();if(typeof wave==='string')o.type=wave;else o.setPeriodicWave(wave);o.frequency.value=hz*k;o.connect(side).connect(gain);o.start();return {o,k}});
  gain.gain.value=0;gain.connect(engineBus);return {gain,tune:(f,t)=>sources.forEach(q=>smooth(q.o.frequency,f*q.k,t))};
 }
 function harmonics(n,amp){const re=new Float32Array(n+1),im=new Float32Array(n+1);let seed=911;for(let i=1;i<=n;i++){seed=(Math.imul(seed,48271)+11)>>>0;const p=seed/4294967296*Math.PI*2,a=amp(i,(seed>>>8)%1000/1000);re[i]=Math.cos(p)*a;im[i]=Math.sin(p)*a}return ctx.createPeriodicWave(re,im)}
 // Slow random-like turbulence on a gain, so the roar is never a static hiss.
 function flutter(target,depth){for(const hz of [.23,.61,1.37]){const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=hz*(1+Math.random()*.1);g.gain.value=depth;o.connect(g).connect(target);o.start()}}
 function create(){
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return false;
  // 'playback' uses a larger, steadier output buffer than the low-latency path.
  try{ctx=new Audio({latencyHint:'playback'})}catch{ctx=new Audio()}
  master=ctx.createGain();master.gain.value=0;
  limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-16;limiter.knee.value=10;limiter.ratio.value=8;limiter.attack.value=.004;limiter.release.value=.16;
  // Make-up gain and soft ceiling after the limiter: phones need the level.
  const lift=ctx.createGain(),ceiling=ctx.createWaveShaper(),curve=new Float32Array(1025);for(let i=0;i<1025;i++){const x=i/512-1;curve[i]=Math.abs(x)<.6?x:Math.sign(x)*(.6+.36*Math.tanh((Math.abs(x)-.6)/.36))}ceiling.curve=curve;lift.gain.value=1.35;
  meter=ctx.createAnalyser();meter.fftSize=2048;master.connect(limiter).connect(lift).connect(ceiling);ceiling.connect(meter);ceiling.connect(ctx.destination);
  noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
  const samples=noise.getChannelData(0);let seed=49387;
  for(let i=0;i<samples.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;samples[i]=(seed/4294967296*2-1)*.72}
  // Brown noise (1/f^2) with a cross-faded loop point: the body of a jet roar.
  const len=ctx.sampleRate*6,fade=ctx.sampleRate>>1;brown=ctx.createBuffer(1,len,ctx.sampleRate);
  {const b=brown.getChannelData(0),raw=new Float32Array(len+fade);let y=0,peak=0;for(let i=0;i<raw.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;y=y*.985+(seed/4294967296*2-1)*.17;raw[i]=y}
   for(let i=0;i<len;i++){const k=i<fade?i/fade:1;b[i]=raw[i]*Math.sqrt(k)+(i<fade?raw[len+i]*Math.sqrt(1-k):0);peak=Math.max(peak,Math.abs(b[i]))}for(let i=0;i<len;i++)b[i]*=.9/peak}
  engineBus=ctx.createGain();engineTone=ctx.createBiquadFilter();engineTone.type='lowpass';engineTone.frequency.value=9000;engineTone.Q.value=.3;engineBus.connect(engineTone).connect(master);
  // Small speakers cannot move air below ~400 Hz. Saturating the low end creates the
  // upper harmonics that let the ear still perceive a deep engine on a phone.
  const low=ctx.createBiquadFilter(),drive=ctx.createWaveShaper(),upper=ctx.createBiquadFilter(),body=ctx.createGain(),bend=new Float32Array(1025);for(let i=0;i<1025;i++){const x=i/512-1;bend[i]=Math.tanh(x*7+.5)-Math.tanh(.5)}
  low.type='lowpass';low.frequency.value=260;drive.curve=bend;upper.type='bandpass';upper.frequency.value=820;upper.Q.value=.45;body.gain.value=.62;engineBus.connect(low).connect(drive).connect(upper).connect(body).connect(master);
  const buzzWave=harmonics(36,(i,r)=>(.35+r*.65)/Math.pow(i,.35)),bladeWave=harmonics(5,i=>[0,1,.32,.16,.07,.04][i]),propWave=harmonics(14,(i,r)=>(.7+r*.3)/Math.pow(i,1.05));
  const buzzBus=enginePair(buzzWave,40,.0035);
  nodes={jet:noiseSource('lowpass',500,.55,brown,engineBus),rumble:noiseSource('lowpass',120,.8,brown,engineBus),hiss:noiseSource('bandpass',2600,.45,noise,engineBus),core:noiseSource('bandpass',3100,9,noise,engineBus),
   fan:enginePair(propWave,100,.0032),whine:enginePair(bladeWave,450,.0021),buzz:buzzBus,cabinAir:noiseSource('lowpass',620,.4,brown),wind:noiseSource('bandpass',1900,.37),roll:noiseSource('lowpass',110),gear:noiseSource('bandpass',330,.8),rain:noiseSource('highpass',3400),storm:noiseSource('lowpass',70),airport:noiseSource('bandpass',260,.6)};
  engineBus.gain.value=1.7;flutter(engineBus.gain,.09);
  return true;
 }
 function gesture(){if(!opts||volume===0)return;try{if(!ctx&&!create())return;if(ctx.state!=='running')ctx.resume().catch(e=>{lastError=String(e?.message||e)})}
  catch(e){// Never leave a half-built graph or silently flip the player's sound setting.
   lastError=String(e?.message||e);try{ctx?.close()}catch{}ctx=null;resetGraph()}}
 function resetGraph(){active=false;prev=null;nodes={};chains={};clipCache.clear();voiceSource=voiceGain=null;voiceStops.length=0;speechActive=false;clockTime=-1}
 // Some phones report 'running' while the output clock is stuck (route change, call).
 function watchdog(){const t=performance.now();if(!ctx||ctx.state!=='running'||t-clockAt<2500)return;if(clockTime===ctx.currentTime&&rebuilt<3){rebuilt++;lastError='output clock stopped';stopVoice();try{ctx.close()}catch{}ctx=null;resetGraph();gesture()}else clockTime=ctx?ctx.currentTime:-1;clockAt=t}
 function level(){if(!meter)return 0;const b=new Float32Array(meter.fftSize);meter.getFloatTimeDomainData(b);let m=0;for(const x of b)m=Math.max(m,Math.abs(x));return m}
 // Player-triggered check from the menu: proves whether sound leaves the game.
 async function test(){
  if(testing)return null;opts=true;if(volume<.5)volume=.85;remember();paint();gesture();
  const wait=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<20&&ctx?.state!=='running';i++)await wait(100);
  if(!ctx||ctx.state!=='running')return {ok:false,text:'Audio belum aktif ('+(ctx?.state||'tidak didukung')+(lastError?' · '+lastError:'')+'). Ketuk tombol ini sekali lagi.'};
  testing=true;active=true;master.gain.cancelScheduledValues(ctx.currentTime);master.gain.setValueAtTime(volume*.80,ctx.currentTime);
  let peak=0;const timer=setInterval(()=>{peak=Math.max(peak,level())},40);let id=false;try{id=localStorage.getItem('skyways-radio-lang')==='id'}catch{}
  cabinChime();await wait(650);const voice=await say(['call','ready'],id?'pilot-id':'pilot');clearInterval(timer);testing=false;silence();
  if(voice===null)return {ok:false,text:'Berkas suara pilot gagal dibuka'+(lastError?' · '+lastError:'')+'.'};
  if(peak<.02)return {ok:false,text:'Game tidak menghasilkan sinyal suara'+(lastError?' · '+lastError:'')+'.'};
  return {ok:true,text:'Game mengirim suara ('+Math.round(peak*100)+'%). Tidak terdengar? Naikkan volume MEDIA HP dan cek Bluetooth.'}
 }
 function silence(){stopVoice();active=false;n1=0;prev=null;lastUpdate=0;nextWarn=nextThunder=0;if(ctx){master.gain.cancelScheduledValues(ctx.currentTime);master.gain.setTargetAtTime(0,ctx.currentTime,.018)}}
 // Only the bundled original speech files can be played. SFX are ducked under radio.
 function stopVoice(){voiceEpoch++;if(speech){try{window.speechSynthesis.cancel()}catch{}speech=null}clearTimeout(speechTimer);speechActive=false;for(const v of voiceStops.splice(0))try{v.stop()}catch{}if(voiceSource){try{voiceSource.stop()}catch{}voiceSource.disconnect();voiceSource=null}if(voiceGain){voiceGain.disconnect();voiceGain=null}if(voiceResolve){const r=voiceResolve;voiceResolve=null;r(false)}}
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
 // Speaker chains are built once. Radio: VHF AM band 320-2900 Hz, firm compression
 // and mild transmitter clipping. Cabin: small PA horn with a short room reflection.
 function speaker(kind){
  if(chains[kind])return chains[kind];
  const input=ctx.createGain(),out=ctx.createGain(),filter=(type,hz,q=.7)=>{const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=hz;f.Q.value=q;return f};
  if(kind==='cabin'){
   const hp=filter('highpass',230),lp=filter('lowpass',5200),pa=filter('peaking',1700,.8),delay=ctx.createDelay(.2),echo=ctx.createGain();pa.gain.value=4;delay.delayTime.value=.043;echo.gain.value=.20;
   input.connect(hp).connect(pa).connect(lp).connect(out);lp.connect(delay).connect(echo).connect(out);out.gain.value=1.75;
  }else{
   const comp=ctx.createDynamicsCompressor(),shape=ctx.createWaveShaper(),curve=new Float32Array(1025),drive=kind==='pilot'?1.7:2.6;
   for(let i=0;i<1025;i++){const x=i/512-1;curve[i]=Math.tanh(x*drive)/Math.tanh(drive)}shape.curve=curve;shape.oversample='2x';
   comp.threshold.value=-28;comp.knee.value=8;comp.ratio.value=7;comp.attack.value=.003;comp.release.value=.12;
   input.connect(filter('highpass',320)).connect(filter('highpass',300)).connect(comp).connect(shape).connect(filter('peaking',1500,.9)).connect(filter('lowpass',2900)).connect(filter('lowpass',3100)).connect(out);
   out.gain.value=kind==='pilot'?.95:1.05;
  }
  out.connect(master);return chains[kind]=input;
 }
 async function pack(name){
  if(!/^(pilot|tower|control|cabin|pilot-id|atc-id|cabin-id)$/.test(name))return null;
  if(!packs.has(name)){
   const load=(async()=>{const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
    try{const res=await fetch('radio/'+name+'.bin?v=453',{signal:ctrl.signal});if(!res.ok)throw Error('voice pack');const bytes=await res.arrayBuffer();if(bytes.byteLength>1500000)throw Error('voice pack size');
     const size=new DataView(bytes).getUint32(0,true);return {bytes,base:4+size,index:JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,size)))}}finally{clearTimeout(timer)}})();
   packs.set(name,load);load.catch(()=>packs.delete(name));
  }
  return packs.get(name);
 }
 async function clip(name,id){
  // The seat reminder is followed by a landing-only crew call. End the
  // weather variant in the silence before that call, after codec padding.
  if(id==='weatherSeats'&&(name==='cabin-id'||name==='cabin')){
   const seats=await clip(name,'seats');
   return {...seats,length:Math.min(seats.length,name==='cabin-id'?5.80:4.16)};
  }
  const key=name+'/'+id;let c=clipCache.get(key);if(c)return c;
  const p=await pack(name),at=p?.index[id];if(!at)throw Error('voice clip '+key);
  const buffer=await ctx.decodeAudioData(p.bytes.slice(p.base+at[0],p.base+at[0]+at[1])),d=buffer.getChannelData(0);
  // Codec padding differs by browser, so locate the actual speech.
  let a=0,b=d.length-1;while(a<b&&Math.abs(d[a])<.008)a++;while(b>a&&Math.abs(d[b])<.008)b--;
  c={buffer,from:Math.max(0,a/buffer.sampleRate-.006),length:(b-a)/buffer.sampleRate+.02};
  if(clipCache.size>=70)clipCache.delete(clipCache.keys().next().value);clipCache.set(key,c);return c;
 }
 // Pause after a clip follows its phrase: joined numbers, comma, or a full stop.
 function gap(id,cabin){return cabin?/^(welcome|cruise|approach|landed)$/.test(id)?.07:.42:/^(airborne|passing|inbound|maintaining|maintain|variable|rwy\d+)$/.test(id)?.035:/^(kt|vis|panpan|L$|R$|C$)/.test(id)?.17:.085}
 // Resolves true when finished, false when interrupted, null when the pack is unavailable.
 async function say(ids,name,onstart){
  if(!Array.isArray(ids)||!ids.length||ids.length>16||!ctx||!active||!opts||volume===0||document.hidden)return false;
  stopVoice();const token=voiceEpoch;speechActive=true;let clips;
  try{clips=await Promise.all(ids.map(id=>clip(name,id)))}catch(e){lastError=String(e?.message||e);if(token===voiceEpoch){speechActive=false;return null}return false}
  if(token!==voiceEpoch||!active||!opts||document.hidden)return false;
  const cabin=name.startsWith('cabin'),crew=name.startsWith('pilot'),input=speaker(cabin?'cabin':crew?'pilot':'tower'),start=ctx.currentTime+(cabin?.05:.16);let t=start;
  clips.forEach((c,i)=>{const src=ctx.createBufferSource(),g=ctx.createGain();src.buffer=c.buffer;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(1,t+.006);g.gain.setValueAtTime(1,t+c.length-.012);g.gain.linearRampToValueAtTime(0,t+c.length);
   src.connect(g).connect(input);src.start(t,c.from,c.length+.01);src.onended=()=>{src.disconnect();g.disconnect()};voiceStops.push(src);t+=c.length+(i<clips.length-1?gap(ids[i],cabin):0)});
  if(!cabin){
   // Open carrier: hiss under the voice, key-up click and squelch tail.
   const src=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain(),level=crew?.010:.026,on=start-.11,off=t+.05;src.buffer=noise;src.loop=true;f.type='bandpass';f.frequency.value=1750;f.Q.value=.5;
   g.gain.setValueAtTime(0,on);g.gain.linearRampToValueAtTime(level*3.2,on+.008);g.gain.setTargetAtTime(level,on+.02,.02);g.gain.setValueAtTime(level,off);g.gain.linearRampToValueAtTime(crew?.03:.11,off+.012);g.gain.setValueAtTime(crew?.03:.11,off+.075);g.gain.linearRampToValueAtTime(0,off+.09);
   src.connect(f).connect(g).connect(master);src.start(on,Math.random()*2);src.stop(off+.12);src.onended=()=>{src.disconnect();f.disconnect();g.disconnect()};voiceStops.push(src);t=off+.10;
  }
  onstart?.();
  return new Promise(resolve=>{voiceResolve=resolve;speechTimer=setTimeout(()=>{if(token!==voiceEpoch)return;voiceStops.length=0;voiceResolve=null;speechActive=false;resolve(true)},Math.max(0,(t-ctx.currentTime)*1000+40))});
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
    return await new Promise(resolve=>{const src=ctx.createBufferSource(),gain=ctx.createGain();src.buffer=buffer;gain.gain.value=1.6;src.connect(gain).connect(speaker(role==='cabin'?'cabin':role==='pilot'?'pilot':'tower'));voiceSource=src;voiceGain=gain;voiceResolve=resolve;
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
  const types={impact:[80,.92,.29],touch:[95, .40,.75],gear:[340, .87,.13],flap:[570,.48,.10],brake:[230,.18,.07],thunder:[64,1.5,.26],click:[1100,.095,.035]};
  const t=ctx.currentTime,g=ctx.createGain(),source=ctx.createBufferSource(),f=ctx.createBiquadFilter();
  const spec=types[kind]||types.click;source.buffer=noise;f.type=kind==='thunder'||kind==='touch'||kind==='impact'?'lowpass':'bandpass';f.frequency.value=spec[0];f.Q.value=.75;
  const duration=spec[1];g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(spec[2]*clamp(strength,.2,1),t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+duration);
  source.connect(f).connect(g).connect(master);source.start(t,Math.random());source.stop(t+duration+.02);source.onended=()=>{source.disconnect();f.disconnect();g.disconnect()};
 }
 // Tyre chirp: short pitched squeal as the wheels spin up, over the body thump.
 function chirp(strength){const t=ctx.currentTime;[0,.055].forEach((d,i)=>{const src=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();src.buffer=noise;f.type='bandpass';f.Q.value=7;f.frequency.setValueAtTime(1500-i*170,t+d);f.frequency.exponentialRampToValueAtTime(720,t+d+.20);g.gain.setValueAtTime(0,t+d);g.gain.linearRampToValueAtTime(1.5*strength,t+d+.008);g.gain.exponentialRampToValueAtTime(.0001,t+d+.24);src.connect(f).connect(g).connect(master);src.start(t+d,Math.random());src.stop(t+d+.26);src.onended=()=>{src.disconnect();f.disconnect();g.disconnect()}})}
 // Hydraulic / electric drive whirr with run-up, steady state and run-down.
 function motor(hz,seconds,level){const t=ctx.currentTime,o=ctx.createOscillator(),f=ctx.createBiquadFilter(),g=ctx.createGain();o.type='sawtooth';o.frequency.setValueAtTime(hz*.55,t);o.frequency.linearRampToValueAtTime(hz,t+.28);o.frequency.setValueAtTime(hz,t+seconds-.25);o.frequency.linearRampToValueAtTime(hz*.6,t+seconds);f.type='bandpass';f.frequency.value=hz*2.6;f.Q.value=1.1;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+.18);g.gain.setValueAtTime(level,t+seconds-.25);g.gain.linearRampToValueAtTime(0,t+seconds);o.connect(f).connect(g).connect(master);o.start(t);o.stop(t+seconds+.02);o.onended=()=>{o.disconnect();f.disconnect();g.disconnect()}}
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
  if(testing)return;watchdog();
  if(!s.active||!opts||volume===0||document.hidden){if(active)silence();return}
  if(!ctx||ctx.state!=='running')return;
  const now=ctx.currentTime;if(!active){active=true;prev=null;n1=clamp(s.thr);smooth(master.gain,volume*.80,.10);let id=false;try{id=localStorage.getItem('skyways-radio-lang')==='id'}catch{}for(const k of id?['pilot-id','atc-id']:['pilot','tower'])pack(k).catch(()=>{})}
  if(s.alertPlay)alertTone(s.alertPlay);if(prev&&now-lastUpdate<.08)return;
  // Large fans take seconds to spool; follow the lever with realistic inertia.
  {const dt=clamp(now-lastUpdate,0,.5),want=clamp(s.thr),rate=(want>n1?.13+n1*.34:.30)*(s.turboprop?1.8:1);n1+=Math.max(-rate*dt,Math.min(rate*dt,want-n1))}lastUpdate=now;
  const m=mix({...s,thr:n1}),duck=(voiceSource||speechActive)?.22:1;
  for(const k of ['jet','wind','roll','gear','rain','storm','airport'])smooth(nodes[k].gain.gain,m[k]*duck);
  smooth(nodes.jet.filter.frequency,m.engineCut*(s.view===0?.56:1));
  for(const k of ['rumble','hiss','whine','buzz','cabinAir'])smooth(nodes[k].gain.gain,m[k]*duck);
  smooth(nodes.core.gain.gain,m.whine*1.5*duck);smooth(nodes.core.filter.frequency,Math.min(7200,m.blade*2.3+900));
  smooth(nodes.fan.gain.gain,(s.turboprop?m.fan*1.15:0)*duck);nodes.fan.tune(m.blade);nodes.whine.tune(m.blade);nodes.buzz.tune(m.shaft);
  smooth(nodes.rumble.filter.frequency,85+n1*95);smooth(nodes.hiss.filter.frequency,1700+n1*1500);
  // Fuselage insulation removes most engine treble on the flight deck.
  smooth(engineTone.frequency,s.view===0?1500:9000);
  smooth(nodes.wind.filter.frequency,850+clamp(s.v/145)*1500);smooth(nodes.roll.filter.frequency,65+clamp(s.v/95)*145);
  if(prev){if(!prev.ground&&s.ground){const hard=.45+Math.min(.55,Math.abs(s.landing||0)/9);pulse('touch',hard);chirp(s.view===0?hard*.45:hard)}if(prev.gear!==s.gear){pulse('gear');motor(196,4.2,.030);setTimeout(()=>pulse('gear',.8),4100)}if(prev.flaps!==s.flaps){pulse('flap',.5);motor(268,2.1,.022)}if(!prev.brake&&s.brake)pulse('brake');if(s.alertPlay===undefined&&prev.automatic&&!s.automatic)beep()}
  prev={ground:s.ground,gear:s.gear,flaps:s.flaps,brake:s.brake,automatic:s.automatic};
  if(s.alertPlay===undefined&&alarms&&m.warning&&now>=nextWarn){beep();nextWarn=now+1.45}
  if(s.storm&&now>=nextThunder){pulse('thunder');nextThunder=now+6+Math.random()*10}
 }
 function paint(){for(const id of ['audio-toggle','audio-menu-toggle']){const b=document.getElementById(id);if(b){b.textContent=opts?'Suara ON':'Suara OFF';b.setAttribute('aria-pressed',String(opts));b.setAttribute('aria-label',opts?'Matikan efek suara':'Aktifkan efek suara')}}const slider=document.getElementById('audio-volume');if(slider)slider.value=Math.round(volume*100);const alarm=document.getElementById('alarm-toggle');if(alarm){alarm.textContent=alarms?'Alarm ON':'Alarm OFF';alarm.setAttribute('aria-pressed',String(alarms))}}
 function init(){
  for(const id of ['audio-toggle','audio-menu-toggle'])document.getElementById(id)?.addEventListener('click',()=>{opts=!opts;remember();paint();if(opts)gesture();else silence()});
  document.getElementById('alarm-toggle')?.addEventListener('click',()=>{alarms=!alarms;remember();paint()});
  document.getElementById('audio-volume')?.addEventListener('input',e=>{volume=clamp(Number(e.target.value)/100);remember();if(volume===0)silence();else{gesture();if(active)smooth(master.gain,volume*.80)}});
  // Audio is unlocked only by the player's own click, never before consent/gesture.
  document.addEventListener('click',e=>{if(e.target.closest('button:not([disabled])')&&!e.target.closest('#audio-toggle,#audio-menu-toggle,#alarm-toggle')){gesture();feedback()}},true);
  document.addEventListener('pointerdown',e=>{if(e.target.closest('[data-hold],#pilot-stick,#throttle,.deck-slider input')){gesture();feedback()}},true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)silence()});
  // Touch end also counts as a user gesture and arrives when a click is swallowed.
  document.addEventListener('touchend',()=>{if(ctx&&ctx.state!=='running')gesture()},{capture:true,passive:true});
  document.getElementById('audio-test')?.addEventListener('click',async()=>{const out=document.getElementById('audio-test-status');out.textContent='Memutar suara tes…';const r=await test();if(r){out.textContent=r.text;out.dataset.ok=String(r.ok);out.scrollIntoView({block:'center'})}});
  window.addEventListener('pagehide',silence);paint();
 }
 window.SkyAudio={test,level,voiceProfile,maleScore,speechText,init,gesture,cabinChime,incident:()=>pulse('impact',.9),update,silence,voice,say,speak,stopVoice,reset:()=>{stopVoice();prev=null},mix,status:()=>({enabled:opts,alarms,volume,active,voice:!!voiceSource||speechActive,error:lastError,context:ctx?.state||'none',gains:ctx?Object.fromEntries(Object.entries(nodes).map(([k,n])=>[k,n.gain.gain.value])):{},master:master?.gain.value||0})};
})();
