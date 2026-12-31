#!/usr/bin/env python3
"""Build the Indonesian Skyways voice packs with Supertonic 3 (needs sherpa-onnx 2.x).

Usage: build_voices_id.py MODEL_DIR [CACHE_DIR [WHISPER_DIR]]. The model may swallow
syllables, so with a Whisper model every clip is transcribed and re-spoken until it matches. Clip ids match build_voices.py, so
the same phrase planner drives both languages. Stock model voices only.
"""
import difflib, pathlib, re, subprocess, sys, tempfile
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
import sherpa_onnx
import build_voices as en
D='nol satu dua tiga empat lima enam tujuh delapan sembilan'.split()
say=lambda n,w:' '.join(D[int(c)] for c in str(n).zfill(w))
def count(n):
 if n<10:return D[n]
 if n==10:return 'sepuluh'
 if n==11:return 'sebelas'
 if n<20:return D[n-10]+' belas'
 return D[n//10]+' puluh'+(' '+D[n%10] if n%10 else '')
NAMES={**en.NAMES,'halim':'Halim','surabaya':'Surabaya','yogyakarta':'Yogyakarta','palembang':'Palembang','pekanbaru':'Pekanbaru','kupang':'Kupang','singapore':'Singapura'}
def common():
 c={'call':'Skyways dua satu,','callend':'Skyways dua satu.','L':'kiri,','R':'kanan,','C':'tengah,'}
 for n in range(1,37):c[f'rwy{n:02}']=f'landasan {say(n,2)},'
 for a in range(500,10000,500):
  t,h=divmod(a,1000);c[f'ft{a}']=' '.join(([] if not t else ['seribu'] if t==1 else [D[t]+' ribu'])+(['lima ratus'] if h else []))+' kaki,'
 for f in range(100,470,10):c[f'fl{f}']=f'flight level {say(f,3)},'
 return c
def pilot():
 c=common();c.update({'n_'+k:v+',' for k,v in NAMES.items()})
 c.update(tower='Tower,',ground='Ground,',approach='Approach,',control='Control,')
 for h in range(10,370,10):c[f'hdg{h:03}']=f'arah {say(h,3)},'
 c.update(ready='di posisi tunggu, siap berangkat.',airborne='sudah mengudara, melewati',climbing='menanjak.',maintaining='mempertahankan',inbound='menuju pendaratan, melewati',onground='sudah mendarat.',taxiing='melakukan taxi.',onstand='sudah parkir, mematikan mesin.',panpan='Pan-pan, pan-pan, pan-pan.',problem='kami mengalami gangguan teknis, mohon tunggu.',position='laporan posisi,',passing='melewati',deviating='keluar dari jalur.',backtrack='sudah kembali ke jalur.',reqwx='meminta informasi cuaca terbaru.',reqtfc='meminta informasi lalu lintas.',r_takeoff='Diizinkan lepas landas,',r_climb='Lanjut menanjak,',r_approach='Lanjutkan pendekatan,',r_wilco='Siap, laksanakan,',r_roger='Diterima,',r_nav='Navigasi sendiri,',r_day='Terima kasih, selamat bertugas.',r_standby='Menunggu,',r_copied='Cuaca diterima, terima kasih.')
 return c
def atc():
 c=common()
 for h in range(10,370,10):c[f'w{h:03}']=f'angin {say(h,3)} derajat,'
 for k in range(1,41):c[f'kt{k}']=count(k)+' knot.'
 for v in range(1,10):c[f'vis{v}']=f'Jarak pandang {D[v]} kilometer.'
 for n in range(1,41):c[f'nm{n}']=count(n)+' mil.'
 c.update(calm='angin tenang.',variable='angin berubah-ubah,',vis10='Jarak pandang sepuluh kilometer atau lebih.',storm='Dilaporkan badai petir.',rain='Dilaporkan hujan.',fog='Dilaporkan kabut.',snow='Dilaporkan salju.',cloudy='Berawan.',clear='Langit cerah.',nowx='cuaca terbaru belum tersedia saat ini.',tfc='ada lalu lintas di sekitar Anda, jarak terdekat',notfc='tidak ada lalu lintas yang dilaporkan.',untfc='informasi lalu lintas belum tersedia saat ini.',takeoff='diizinkan lepas landas.',climb='kontak radar. Lanjutkan menanjak.',maintain='kontak radar. Pertahankan',contapp='kontak radar. Lanjutkan pendekatan.',roger='diterima.',vacate='selamat datang. Kosongkan landasan bila memungkinkan.',taxi='diterima. Lanjutkan taxi ke gate, hati-hati kendaraan darat.',goodday='diterima. Selamat beristirahat.',nav='kontak radar. Lanjutkan navigasi sendiri.',pan='pan-pan diterima. Sampaikan rencana Anda bila memungkinkan.',posok='posisi diterima.',report='diterima. Laporkan bila sudah kembali ke jalur.',thanks='diterima, terima kasih.')
 return c
def cabin():
 c={'c_'+k:v+'.' for k,v in NAMES.items()}
 c.update(welcome='Bapak dan Ibu yang terhormat, selamat datang. Saya kapten penerbangan Anda. Hari ini kita akan terbang menuju',ourdest='kota tujuan.',belt='Sebentar lagi kita akan berangkat. Mohon kenakan sabuk pengaman, dan selamat menikmati penerbangan.',cruise='Bapak dan Ibu, ini kapten Anda. Kita sudah berada di ketinggian jelajah. Silakan bersantai dan menikmati perjalanan menuju',approach='Bapak dan Ibu, sebentar lagi kita akan mendarat di',seats='Mohon kembali ke tempat duduk, tegakkan sandaran kursi, dan pastikan sabuk pengaman terpasang. Awak kabin, bersiap untuk pendaratan.',landed='Bapak dan Ibu, selamat datang di',remain='Mohon tetap duduk dengan sabuk pengaman terpasang, sampai pesawat berhenti sepenuhnya.',parked='Bapak dan Ibu, kita telah tiba di tempat parkir. Atas nama seluruh awak pesawat, terima kasih telah terbang bersama kami.',calm='Bapak dan Ibu, ini kapten Anda. Mohon kembali ke tempat duduk dan kenakan sabuk pengaman.',welcomeany='Bapak dan Ibu yang terhormat, selamat datang. Saya kapten penerbangan Anda.')
 return c
PACKS={'pilot-id':(pilot(),8,1.13,12000,'16k'),'atc-id':(atc(),3,1.10,12000,'16k'),'cabin-id':(cabin(),8,1.0,22050,'32k')}
def main():
 m=sys.argv[1].rstrip('/')+'/'
 tts=sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(supertonic=sherpa_onnx.OfflineTtsSupertonicModelConfig(m+'duration_predictor.int8.onnx',m+'text_encoder.int8.onnx',m+'vector_estimator.int8.onnx',m+'vocoder.int8.onnx',m+'tts.json',m+'unicode_indexer.bin',m+'voice.bin'),num_threads=2)))
 asr=None
 if len(sys.argv)>3:
  w=sys.argv[3].rstrip('/')+'/';w+=next(pathlib.Path(w).glob('*-encoder.int8.onnx')).name[:-len('encoder.int8.onnx')]
  asr=sherpa_onnx.OfflineRecognizer.from_whisper(encoder=w+'encoder.int8.onnx',decoder=w+'decoder.int8.onnx',tokens=w+'tokens.txt',num_threads=2,language='id')
 def plain(t):
  t=t.lower()
  for n in range(40,9,-1):t=re.sub(r'\b'+count(n)+r'\b',str(n),t)
  for i,d in enumerate(D):t=re.sub(r'\b'+d+r'\b',str(i),t)
  return re.sub(r'[^a-z0-9]','',t.replace('seribu','1000').replace(' ribu 5 ratus','500').replace(' ribu','000').replace('derajat','').replace('°','').replace('km','kilometer'))
 def score(x,sr,text):
  y=np.concatenate([np.zeros(8000),resample_poly(x,160,sr//100),np.zeros(8000)]).astype('float32')
  st=asr.create_stream();st.accept_waveform(16000,y);asr.decode_stream(st);return difflib.SequenceMatcher(None,plain(text),plain(st.result.text)).ratio(),st.result.text.strip()
 weak=[]
 def speak(text,sid,tempo):
  best=None
  for _ in range(5 if asr else 1):
   g=sherpa_onnx.GenerationConfig();g.sid=sid;g.speed=.98;g.num_steps=14;g.extra={'lang':'id'};a=tts.generate(text,g);sr=a.sample_rate;x=en.trim(np.asarray(a.samples,dtype=np.float64),sr)
   r,heard=score(x,sr,text) if asr else (1,'')
   if len(x)/sr<.035*len(text.strip(' ,.')):r*=.6  # too short for its letters
   if best is None or r>best[0]:best=(r,x,heard)
   if r>=.88:break
  if best[0]<.7:weak.append((round(best[0],2),text,best[2]));print('weak',weak[-1],flush=True)
  x=best[1]
  if tempo!=1:
   with tempfile.TemporaryDirectory() as t:
    sf.write(t+'/a.wav',x,sr);subprocess.run(['ffmpeg','-v','error','-y','-i',t+'/a.wav','-af',f'atempo={tempo}',t+'/b.wav'],check=True);x,sr=sf.read(t+'/b.wav')
  return x,sr
 en.build(PACKS,speak,pathlib.Path(sys.argv[2]) if len(sys.argv)>2 else None)
if __name__=='__main__':main()
