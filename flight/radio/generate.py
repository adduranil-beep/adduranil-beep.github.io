import subprocess, pathlib
root=pathlib.Path(__file__).resolve().parent
# Original fictional game radio traffic, international English; not live radio or actual ATC clearances.
lines={
'ready':('Skyways two one, ready for departure.','Skyways two one, runway available in this simulation. Enjoy your flight.'),
'climb':('Skyways two one, airborne and climbing.','Roger, Skyways two one. Enjoy the departure scenery.'),
'cruise':('Skyways two one, cruise established.','Roger, Skyways two one. Have a pleasant flight.'),
'approach':('Skyways two one, approaching the destination.','Skyways two one, runway in sight on the simulator. Welcome.'),
'landed':('Skyways two one, on the ground.','Roger, Skyways two one. Welcome to your destination.'),
'manual':('Skyways two one, taking manual control.','Roger, manual control acknowledged.'),
'weather':('Skyways two one, requesting a weather update.','Check the simulated weather display for the latest available conditions.'),
'free':('Skyways two one, flying in free flight mode.','Roger, Skyways two one. Enjoy exploring the scenery.'),
}
for key,(pilot,tower) in lines.items():
 for role,voice,text in [('p','rms',pilot),('a','slt',tower)]:
  # Deliberately radio-band-limited synthetic speech, no copyrighted samples.
  source=f"flite=voice={voice}:text='{text}'"
  subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i',source,'-af','highpass=f=310,lowpass=f=3150,acompressor=threshold=-17dB:ratio=3:attack=8:release=70,volume=1.35,apad=pad_dur=0.12','-ac','1','-ar','22050','-c:a','libmp3lame','-b:a','24k',str(root/f'{key}-{role}.mp3')],check=True)
