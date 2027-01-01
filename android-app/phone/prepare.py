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
    <strong style="color:#83f6d4;font-size:12px">TERSIMPAN DI HP · v4.60</strong>
    <small id="phone-assets" role="status" style="display:block;line-height:1.4;color:#d9eafa">Membaca peta lokal…</small>
    <small id="phone-services" style="display:block;line-height:1.4;color:#d9eafa"></small></div>''' + s[b:]
    html.write_text(s)
    anchor = '<script src="../legenda/three.min.js"></script>'
    edit(html, anchor, '''<script>
    window.skyPhoneLive = new URLSearchParams(location.search).get('data') === 'live';
    if (!window.skyPhoneLive) {
      document.querySelector('.weather-live-actions').style.display='none';
      document.getElementById('radar-live').style.display='none';
    }
    </script>''' + anchor)
    edit(html, '<script src="ultra.js?v=458"></script>', '''<script src="ultra.js?v=458"></script>
    <script>
    const phoneRegions=window.SKY_ULTRA_REGIONS;
    const count4k=phoneRegions.filter(r=>r.width===4096).length;
    document.getElementById('phone-assets').textContent=phoneRegions.length+' citra satelit'+(count4k?' · '+count4k+' wilayah 4K':'')+' · Peta elevasi lokal';
    document.getElementById('phone-services').textContent=window.skyPhoneLive?'Cuaca dan radar aktual bila tersedia':'Tanpa internet · Cuaca dan radar simulasi';
    </script>''')
    engine = folder/'flight.js'
    src = engine.read_text()
    i = src.index("window.SkyUltra.bind($('pro-atlas-files')")
    j = src.index("reset('takeoff');initSelectors()",i)
    engine.write_text(src[:i]+src[j:])
    edit(engine,'WX.locationChanged()}requestAnimationFrame(loop)',"if(window.skyPhoneLive)WX.locationChanged();else WX.manual('scattered')}requestAnimationFrame(loop)")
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
    edit(folder/'radar.js',"function init(){","function init(){if(!window.skyPhoneLive)setMode('sim');")
    edit(folder/'weather.js',"let callbacks=null,mode='live',","let callbacks=null,mode=window.skyPhoneLive?'live':'scattered',")
    # Keep the local routines. Do not enqueue network requests in either mode.
    for name,begin,end,replacement in [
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

if __name__=='__main__':
    prepare(Path(sys.argv[1]))
