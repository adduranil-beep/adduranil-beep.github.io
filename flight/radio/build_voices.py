#!/usr/bin/env python3
"""Build the Skyways radio voice packs with the open Kokoro-82M model (Apache 2.0).

Usage: build_voices.py MODEL_DIR   (needs sherpa-onnx, numpy, scipy, soundfile, ffmpeg)
Voices are synthetic stock voices of the model, not recordings or imitations of a
real pilot or controller. Pack = uint32 LE header size + JSON {id:[offset,size]} + MP3s.
"""
import json, struct, subprocess, sys, tempfile, pathlib
import numpy as np, sherpa_onnx, soundfile as sf
from scipy.signal import resample_poly
root=pathlib.Path(__file__).resolve().parent
D='zero one two three four five six seven eight niner'.split()
say=lambda n,w:' '.join(D[int(c)] for c in str(n).zfill(w))
NAMES={'jakarta':'Jakarta','halim':'Haleem','bali':'Bali','surabaya':'Soora-bah-ya','makassar':'Makassar','medan':'Medan','yogyakarta':'Jogjakarta','semarang':'Semarang','solo':'Solo','bandung':'Bandung','balikpapan':'Balikpapan','palembang':'Pah-lembahng','padang':'Padang','pekanbaru':'Pekan-baru','batam':'Batam','lombok':'Lombok','manado':'Manado','pontianak':'Pontianak','banjarmasin':'Banjarmasin','jayapura':'Jayapura','ambon':'Ambon','kupang':'Koopang','aceh':'Banda Aceh','singapore':'Singapore','kualalumpur':'Kuala Lumpur','bangkok':'Bangkok','hongkong':'Hong Kong','manila':'Manila','sydney':'Sydney','melbourne':'Melbourne','perth':'Perth','tokyo':'Tokyo','seoul':'Seoul','dubai':'Dubai','doha':'Doha','jeddah':'Jeddah','london':'London','amsterdam':'Amsterdam'}
def common():
 c={'call':'Skyways two one,','callend':'Skyways two one.'}
 for n in range(1,37):c[f'rwy{n:02}']=f'runway {say(n,2)},'
 c.update(L='left,',R='right,',C='center,')
 for a in range(500,10000,500):
  t,h=divmod(a,1000);c[f'ft{a}']=((D[t]+' thousand ') if t else '')+('five hundred ' if h else '')+'feet,'
 for f in range(100,470,10):c[f'fl{f}']=f'flight level {say(f,3)},'
 return c
def pilot():
 c=common();c.update({'n_'+k:v+',' for k,v in NAMES.items()})
 c.update(tower='Tower,',ground='Ground,',approach='Approach,',control='Control,')
 for h in range(10,370,10):c[f'hdg{h:03}']=f'heading {say(h,3)},'
 c.update(ready='holding short, ready for departure.',airborne='airborne, passing',climbing='climbing.',maintaining='maintaining',inbound='inbound for landing, passing',onground='is on the ground.',taxiing='taxiing.',onstand='on stand, shutting down engines.',panpan='Pan-pan, pan-pan, pan-pan.',problem='we have a technical problem, stand by.',position='position report,',passing='passing',deviating='deviating from track.',backtrack='back on track.',reqwx='request latest weather information.',reqtfc='request traffic information.',r_takeoff='Cleared for take-off,',r_climb='Continue climb,',r_approach='Continue approach,',r_wilco='Wilco,',r_roger='Roger,',r_nav='Own navigation,',r_day='Thank you, good day.',r_standby='Standing by,',r_copied='Weather copied, thank you.')
 return c
def atc(tower):
 c=common()
 for h in range(10,370,10):c[f'w{h:03}']=f'wind {say(h,3)} degrees,'
 for k in range(1,41):c[f'kt{k}']=(say(k,1) if k<10 else say(k,2))+(' knot.' if k==1 else ' knots.')
 for v in range(1,10):c[f'vis{v}']=f'Visibility {D[v]} kilometer{"s" if v>1 else ""}.'
 for n in range(1,41):c[f'nm{n}']=f'{n} mile'+('.' if n==1 else 's.')
 c.update(calm='wind is calm.',variable='wind variable,',vis10='Visibility one zero kilometers or more.',storm='Thunderstorms reported.',rain='Rain reported.',fog='Fog reported.',snow='Snow reported.',cloudy='Cloudy.',clear='Sky clear.',nowx='latest weather is not available at this time.',tfc='traffic in your vicinity, nearest contact,',notfc='no reported traffic.',untfc='traffic information is not available at this time.',takeoff='cleared for take-off.',climb='radar contact. Continue climb.',maintain='radar contact. Maintain',contapp='radar contact. Continue approach.',roger='roger.',vacate='welcome. Vacate the runway when able.',taxi='roger. Continue taxi to the gate, caution ground vehicles.',goodday='roger. Good day.',nav='radar contact. Resume own navigation.',pan='roger your pan-pan. Say intentions when able.',posok='roger, position received.',report='roger. Report back on track.',thanks='roger, thank you.')
 return c
def cabin():
 c={'c_'+k:v+'.' for k,v in NAMES.items()}
 c.update(welcome='Ladies and gentlemen, good day, this is your captain speaking. Welcome aboard this flight to',ourdest='our destination.',belt='We will be departing shortly. Please fasten your seat belts, and enjoy the flight.',cruise='Ladies and gentlemen, this is your captain speaking. We have now reached our cruising altitude. Please sit back, relax, and enjoy the rest of the flight to',approach='Ladies and gentlemen, we have started our approach to',seats='Please return to your seats, and make sure your seat belt is fastened. Cabin crew, prepare for landing.',landed='Ladies and gentlemen, welcome to',remain='Please remain seated with your seat belt fastened, until the aircraft has come to a complete stop.',parked='Ladies and gentlemen, we have arrived at the gate. On behalf of the entire crew, thank you for flying with us.',calm='Ladies and gentlemen, this is your captain speaking. Please return to your seats, and fasten your seat belts.',welcomeany='Ladies and gentlemen, good day, this is your captain speaking. Welcome aboard.')
 return c
# name: (clips, model speaker, tempo, sample rate, bitrate)
PACKS={'pilot':(pilot(),6,1.16,12000,'16k'),'tower':(atc(True),9,1.14,12000,'16k'),'control':(atc(False),3,1.16,12000,'16k'),'cabin':(cabin(),6,1.0,22050,'32k')}
def trim(x,sr):
 e=np.convolve(np.abs(x),np.ones(sr//100)/(sr//100),'same');k=np.where(e>.006)[0]
 if not len(k):raise SystemExit('silent clip')
 a,b=max(0,k[0]-sr//100),min(len(x),k[-1]+sr//40);x=x[a:b].copy();f=sr//200;x[:f]*=np.linspace(0,1,f);x[-f:]*=np.linspace(1,0,f);return x
def build(packs,speak,wav):
 """packs: name -> (clips, speaker, tempo, rate, bitrate); speak(text,speaker,tempo) -> samples, rate."""
 for name,(clips,sid,speed,rate,bits) in packs.items():
  index,blob,secs={},b'',0
  for key,text in clips.items():
   old=wav/name/(key+'.txt') if wav else None  # optional cache: only changed lines are re-spoken
   if old and old.exists() and old.read_text()==text:x,sr=sf.read(wav/name/(key+'.wav'))
   else:
    x,sr=speak(text,sid,speed);x=trim(np.asarray(x,dtype=np.float64),sr)
    x=x/max(1e-6,np.sqrt(np.mean(x**2)))*.11;x=np.tanh(x*1.05)
    if wav:(wav/name).mkdir(parents=True,exist_ok=True);sf.write(wav/name/(key+'.wav'),x,sr);old.write_text(text)
   secs+=len(x)/sr
   with tempfile.TemporaryDirectory() as t:
    sf.write(t+'/a.wav',x,sr)
    subprocess.run(['ffmpeg','-v','error','-y','-i',t+'/a.wav','-ac','1','-ar',str(rate),'-c:a','libmp3lame','-b:a',bits,'-map_metadata','-1','-id3v2_version','0',t+'/a.mp3'],check=True)
    data=pathlib.Path(t+'/a.mp3').read_bytes()
   index[key]=[len(blob),len(data)];blob+=data
  h=json.dumps(index,separators=(',',':')).encode();(root/(name+'.bin')).write_bytes(struct.pack('<I',len(h))+h+blob)
  print(name,len(clips),'clips',round(secs),'s',(len(h)+len(blob))//1024,'KB',flush=True)
def main():
 m=pathlib.Path(sys.argv[1]);wav=pathlib.Path(sys.argv[2]) if len(sys.argv)>2 else None
 # sherpa-onnx 1.12: the 2.x series needs a separate lexicon for this model.
 tts=sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(model=str(m/'model.onnx'),voices=str(m/'voices.bin'),tokens=str(m/'tokens.txt'),data_dir=str(m/'espeak-ng-data')),num_threads=2)))
 def speak(text,sid,speed):a=tts.generate(text,sid=sid,speed=speed);return a.samples,a.sample_rate
 build(PACKS,speak,wav)
if __name__=='__main__':main()
