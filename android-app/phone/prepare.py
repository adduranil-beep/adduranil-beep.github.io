"""Skyways HP. Build only flight assets, using the shared Android checkout."""
from pathlib import Path
import sys

def edit(path, before, after):
    s = path.read_text()
    if s.count(before) != 1:
        raise ValueError(f'{path.name}: expected one {before[:45]}')
    path.write_text(s.replace(before, after))

def prepare(folder):
    # Keep phone policy scoped to the packaged files. The web and family app
    # retain their ZIP picker and existing live data behaviour.
    html = folder/'index.html'
    s = html.read_text()
    a = s.index('<label class="incident-choice">ASET DROPBOX')
    b = s.index('</label>', a) + len('</label>')
    s = s[:a] + '''<div class="incident-choice" style="text-align:left">
    <strong style="color:#83f6d4;font-size:12px">HP LOKAL · v4.67 · WAKTU 1×</strong>
    <small id="phone-assets" role="status" style="display:block;line-height:1.4;color:#d9eafa">Membaca peta lokal…</small>
    <small id="phone-services" style="display:block;line-height:1.4;color:#d9eafa"></small></div>''' + s[b:]
    html.write_text(s)
    anchor='<script src="weather.js"></script>'
    edit(html,anchor,'''<script>
      window.skyHybrid=location.search==='?hybrid=1';
      if(!window.skyHybrid){
       document.querySelector('.weather-live-actions').style.display='none';
       document.getElementById('radar-live').style.display='none';
      }
    </script>'''+anchor)
    edit(html, '<script src="ultra.js?v=458"></script>', '''<script src="ultra.js?v=458"></script>
    <script>
    const phoneRegions=window.SKY_ULTRA_REGIONS;
    const count4k=phoneRegions.filter(r=>r.width===4096).length;
    document.getElementById('phone-assets').textContent=phoneRegions.length+' citra satelit'+(count4k?' · '+count4k+' wilayah 4K':'')+' · Peta elevasi lokal';
    document.getElementById('phone-services').textContent=window.skyHybrid?'HYBRID · Cuaca area dan radar ADS-B · Grafis lokal':'Tanpa internet · Grafis, cuaca dan radar diproses di HP';
    </script>''')
    edit(html,'<div class="nav-zoom">','''<button id="nav-traffic" type="button" aria-pressed="true" aria-label="Lalu lintas ADS-B">ADS-B</button><div class="nav-zoom">''')
    edit(html,'<span id="nav-scale">','''<span id="nav-traffic-info" hidden></span><span id="nav-scale">''')
    edit(html,'#nav-weather-bar{display:none}', '''#nav-traffic{display:none}
    body.nav-online #nav-panel.expanded #nav-traffic{display:block;min-height:34px;padding:5px 10px;color:#ffda81;font:bold 12px system-ui;border:1px solid #e9b54599;background:#3e3726}
    #nav-traffic[aria-pressed="false"]{opacity:.65}
    #nav-traffic-info{color:#ffda81;text-align:center;font:600 11px system-ui}
    #nav-panel.expanded .nav-read{align-items:center;flex-wrap:wrap}
    @media(max-width:570px){#nav-traffic-info{flex-basis:100%;order:3}}
    #nav-weather-bar{display:none}''')
    edit(html,"if(!window.skyHybrid){", "document.body.classList.toggle('nav-online',window.skyHybrid);if(!window.skyHybrid){")
    engine = folder/'flight.js'
    edit(engine,'SkySystems.configure({refreshWeather:', '''SkySystems.configure({
      setBelts:()=>{if(!panelState.flags.seatbelt)SkyPanels.toggle(panelState,'seatbelt')},
      refreshWeather:''')
    src = engine.read_text()
    i = src.index("window.SkyUltra.bind($('pro-atlas-files')")
    j = src.index("reset('takeoff');initSelectors()",i)
    engine.write_text(src[:i]+src[j:])
    edit(engine,'WX.locationChanged()}requestAnimationFrame(loop)',"if(window.skyHybrid)WX.locationChanged();else WX.manual('scattered')}requestAnimationFrame(loop)")
    edit(engine,'if(cityDetail&&nightContains(cityDetail,p,.16)||cityPending||t-cityRequestAt<45000)return;', 'return; // Night lights are packaged with the phone build.')
    # Remove unreachable remote night image fetch from the packaged engine.
    s=engine.read_text()
    i=s.index('return; // Night lights are packaged')
    j=s.index('const cityShader=',i)
    engine.write_text(s[:i]+'}\n'+s[j:])
    edit(engine, "renderer=new T.WebGLRenderer({canvas:$('scene'),antialias:true,alpha:false,powerPreference:'high-performance'});", """try{
     renderer=new T.WebGLRenderer({canvas:$('scene'),antialias:true,alpha:false,powerPreference:'high-performance'});
    }catch(first){
     graphicsMode='auto';$('graphics-quality').value='auto';
     renderer=new T.WebGLRenderer({canvas:$('scene'),antialias:false,alpha:false,powerPreference:'default'});
    }""")
    edit(html,'<b>SKYWAYS</b>','<b style="color:#91f5d6">HP LOKAL</b>')
    # Data access is opt-in per launch. Only the native game can service
    # these three origin-relative requests, with fixed upstream hosts.
    weather=folder/'weather.js'
    radar=folder/'radar.js'
    edit(weather,"const NATIVE=location.hostname==='appassets.androidplatform.net';","const NATIVE=true;")
    edit(weather,"let callbacks=null,mode='live',","let callbacks=null,mode=window.skyHybrid?'live':'scattered',")
    edit(weather,"if(mode!=='live'||!callbacks)return;", "if(!window.skyHybrid||mode!=='live'||!callbacks)return;")
    edit(weather,"function live(){","function live(){if(!window.skyHybrid)return false;")
    edit(weather,"if(pending||now<backoffUntil", """if(status==='offline'&&now-lastReq>=30000)force=true;
  if(pending||now<backoffUntil""")
    edit(weather,"document.addEventListener('visibilitychange'", """window.addEventListener('online',()=>{
   if(window.skyHybrid&&!document.hidden&&callbacks.started()&&mode==='live')request(callbacks.location(),true);
  });
  document.addEventListener('visibilitychange'""")
    edit(weather,"(old?'Terakhir • ':'')+title","(old?'Terakhir • ':'LIVE • ')+title")
    edit(weather,"'Cuaca: '+(st==='loading'?'memuat…':'offline')","'Cuaca: '+(st==='loading'?'memuat…':'SIM • offline')")
    s=weather.read_text()
    i=s.index('if(NATIVE)return ')
    j=s.index(' const cacheKey=',i)
    weather.write_text(s[:i]+"""return '/flight/weather-live?lat='+lat+'&lon='+lon}
"""+s[j:])
    edit(radar,"open=false,mode='live',","open=false,mode=window.skyHybrid?'live':'sim',")
    edit(radar,"function init(){","function init(){setMode(mode);")
    edit(radar,"if(m!=='live'&&m!=='sim')","if(m!=='sim'&&(!window.skyHybrid||m!=='live'))")
    edit(radar,"if((!fromMap&&","if(!window.skyHybrid||(!fromMap&&")
    s=radar.read_text()
    i=s.index(' const native=')
    j=s.index(' const airliner=',i)
    s=s[:i]+" const native=true,POLL_INTERVAL=INTERVAL;\n"+s[j:]
    i=s.index(' function url(p)')
    j=s.index(' async function refresh',i)
    radar.write_text(s[:i]+""" function url(p){return '/flight/traffic-live?lat='+p.lat.toFixed(2)+'&lon='+p.lon.toFixed(2)}
"""+s[j:])
    # Do not label generated traffic LIVE, even while retrying.
    edit(radar,"const rows=mode==='sim'?simulated(t,range):usable?locate(snap.contacts,p,range,now):[];",
         "const fallback=mode==='live'&&!usable&&!loading,rows=mode==='sim'||fallback?simulated(t,range):usable?locate(snap.contacts,p,range,now):[];")
    edit(radar,"textContent=label;$('radar-state').dataset.sim=String(mode==='sim')",
         "textContent=fallback?'SIM • ADS-B TIDAK TERSEDIA':label;$('radar-state').dataset.sim=String(mode==='sim'||fallback)")
    edit(radar,"if(mode==='sim')return {available:true,sim:true", """if(mode==='sim'||(!loading&&(!snap||now-snap.stamp>MAX_AGE||polar(p,snap.center).nm+range>RADIUS)))return {available:true,sim:true""")
    edit(radar,"controller=null;loading=false}", "controller=null;loading=false;if(status==='Memuat ADS-B…')status=''}")
    edit(engine,"const fps=phoneFrames?.stats().fps;", """if(window.skyHybrid){
  const stamp=new Date(),utc=stamp.toISOString().slice(11,16)+' UTC';
  let clock=utc;
  if(WX.mode==='live'&&WX.current?.timezone&&WX.current.timezone!=='UTC'){
   try{clock+=' • '+stamp.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit',timeZone:WX.current.timezone})+' '+WX.current.timezone}catch{}
  }
  data.unshift(clock);
 }
 const fps=phoneFrames?.stats().fps;""")
    # Keep all scenery and terrain on-device, including hybrid flights.
    for name,begin,end,replacement in [
        ('elevation.js',' async function tile(z,x,y){',' function plan(lat,lon,span,high,low){',''),
        ('airport-layout.js',' async function load(ap){',' function project(',' async function load(ap){return get(ap)}\n'),
        ('navigation.js',' async function imageAt(lat,lon,span=.12,refine=false){',' function fitMapImage(',''' async function imageAt(lat,lon,span=.12){
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>84)return null;
  const b=bounds(lat,lon,span),atlas=window.SkyUltra;
  // Keep the finest centre tile for scenery, even if its edges will
  // cross the view. Regional imagery supplies the wider footprint.
  const r=(span<=.24&&atlas.select(bounds(lat,lon,.035)))||atlas.select(b);
  return r?atlas.imageAt(b,r):null;
 }
'''),
        ('elevation.js',' async function loadField(lat,lon,span,local=false){',' function airport(code)', ' async function loadField(){return null}\n'),
        ('flight.js',"   if(k!=='Near'||im?.source!=='ultra'",'  }).finally(()=>{if(seq===d.seq)d[pending]=false})',''),
    ]:
        p=folder/name
        s=p.read_text()
        i=s.index(begin)
        j=s.index(end,i)
        p.write_text(s[:i]+replacement+s[j:])
    # Keep the manifest and image cache only, no ZIP or IndexedDB in the phone app.
    p=folder/'ultra.js'
    s=p.read_text()
    a=s.index(' // Optional 4K')
    b=s.index(' function pixels(',a)
    s=s[:a]+' const generation=0;\n function available(){return regions}\n'+s[b:]
    s=s.replace('importFiles,bind,readPack,hasLocal:id=>imports.has(id),','')
    p.write_text(s)

    # Phone-only physics and 1x route. Leave the public web game unchanged.
    here=Path(__file__).parent
    perf=folder/'performance.js'
    perf.write_text(perf.read_text()+'\n'+(here/'local-flight.js').read_text()+'\n'+(here/'frames.js').read_text())
    routes=folder/'routes.js'
    edit(routes,'speedup:Math.max(25,Math.round(km/14))','speedup:1')
    edit(routes,'Math.max(0,dt)*r.speedup/1000','Math.max(0,dt)/1000')
    t=routes.read_text().replace('point(r.from,r.to,','point(r.start||r.from,r.to,')
    assert t.count('Math.round(r.km/850*60)')==2
    routes.write_text(t.replace('Math.round(r.km/850*60)',"SkyLocal.eta(SkyPerformance.get($('fleet-select').value),r.km)").replace('perkiraan jelajah nyata','estimasi jelajah 1×'))
    s=engine.read_text()
    local=(here/'route-flight.js').read_text()
    a=s.index('function beginCruise()')
    b=s.index('function beginApproach()',a)
    c=s.index('function cruiseSim(',b)
    d=s.index('function updateCruiseMap()',c)
    engine.write_text(s[:a]+local+s[b:c]+s[d:])
    edit(engine,"'JELAJAH ×'+(photoMode()?Math.round(r.speedup*.25):r.speedup)","((state.vs>1?'NAIK':state.vs<-1?'TURUN':'JELAJAH')+' 1× • '+Math.round(speedGS(state)*3.6)+' km/j')")
    edit(engine,'const availableThr=SkyPanels.motion(panelState,dt,s.thr);','const availableThr=SkyLocal.response(s,SkyPanels.motion(panelState,dt,s.thr),dt,SkyPerformance.get(variant).prop);')
    pitch_line='s.p=clamp((pitch||s.ap)?s.p+pitch*rad(14)*dt:mix(s.p,pitchTrim+rad((s.trim||0)*3),dt*(s.assist?.8:.18)),rad(-20),rad(22));'
    edit(engine,pitch_line,'const requestedPitch='+pitch_line[4:]+'s.p=SkyLocal.assistPitch(prof,s,speedIAS(s),requestedPitch,dt);')
    edit(engine,'-Math.sin(s.r)*rad(13)','SkyLocal.turnRate(s.r,s.v)')
    edit(engine,'SkyPerformance.airStep(prof,s.v,speedAltitude(s),availableThr,s.flaps,s.gear,s.spoiler,dt)','SkyLocal.airStep(prof,s,speedAltitude(s),availableThr,dt)')
    edit(engine,'s.ground?0:s.assist?.065:.30','s.ground?0:1')
    edit(engine,"'IAS EST '+Math.round(speedIAS(s)","'HP LOKAL • 1× • '+Math.round(speedGS(s)*3.6)+' km/j • IAS EST '+Math.round(speedIAS(s)")
    # Keep one second of airborne travel per elapsed second even at low frame
    # rates. Ignore hidden frames and cap long stalls at one second of work.
    edit(engine,'const dt=clamp((t-last)/1000,0,.12);last=t;acc+=dt;', 'const dt=SkyLocal.frameSeconds(t-last,!started||paused||document.hidden);last=t;acc+=dt;')
    # Store one reference per populated uniform, even when two slots
    # sample the same local image. Keep the separate land-cover texture.
    edit(engine,'const texture=satelliteTexture(im);','const texture=phoneFrames.borrow(im,satelliteTexture);')
    edit(engine,'old.dispose();d.textures=d.textures.filter(t=>t!==old)',
         'phoneFrames.release(old);const index=d.textures.indexOf(old);if(index>=0)d.textures.splice(index,1)')
    edit(engine,'root.userData.natural?.textures||[])t.dispose();','root.userData.natural?.textures||[])phoneFrames.release(t);')
    edit(engine,'const tex=satelliteTexture(im);','const tex=phoneFrames.borrow(im,satelliteTexture);')
    edit(engine,'if(old&&old!==naturalBlank)old.dispose();u[','if(old&&old!==naturalBlank)phoneFrames.release(old);u[')
    edit(engine,'if(tex&&tex!==naturalBlank)tex.dispose();','if(tex&&tex!==naturalBlank)phoneFrames.release(tex);')
    # The WebGL layer has its own pixel budget. DOM instruments, atlas, aircraft,
    # simulation and elevation mesh stay independent of the adaptive renderer.
    edit(html,'PRO ULTRA · kualitas sinematik','PRO ULTRA · adaptif 30 FPS')
    edit(engine,'Math.min(SkyProUltra.preset(graphicsMode).shadowSize,','Math.min(2048,SkyProUltra.preset(graphicsMode).shadowSize,')
    src=engine.read_text()
    a=src.index('let frameCost=0,frameCount=0;')
    b=src.index('function loop(t)',a)
    src=src[:a]+src[b:]
    assert src.count('SkyProUltra.pixelRatio(')==2
    engine.write_text(src.replace('SkyProUltra.pixelRatio(', 'phoneFrames.ratio('))
    edit(engine,'tuneResolution(t-lastFrame);','phoneFrames.tune(renderer,graphicsMode,t-lastFrame,photoMode());')
    edit(engine,'u.proDetail.value=graphicsMode==="pro"?1:0;\n }\n st.cbRaw=', 'u.proDetail.value=graphicsMode==="pro"&&u.sampleSteps.value>=32?1:0;\n }\n st.cbRaw=')
    # Keep the nearest interiors and let existing sprites fill distant clouds.
    edit(engine,'near.slice(0,SkyProUltra.preset(graphicsMode).cloudVolumes)','near.slice(0,phoneFrames.volumeCount(SkyProUltra.preset(graphicsMode),st.storm))')
    edit(engine,'u.sampleSteps.value=SkyProUltra.preset(graphicsMode).cloudSteps;', 'u.sampleSteps.value=phoneFrames.samples(SkyProUltra.preset(graphicsMode),st.storm);')

if __name__=='__main__':
    prepare(Path(sys.argv[1]))
