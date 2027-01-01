#!/usr/bin/env python3
"""Build a bounded, non-commercial Skyways geography pack.
Sentinel-2 cloudless 2024 by EOX IT Services GmbH, CC BY-NC-SA 4.0;
Mapzen Terrain Tiles attribution: https://github.com/tilezen/joerd/blob/master/docs/attribution.md
Only fixed regional extents, no bulk global prefetch, no user location or credentials.
"""
import base64, concurrent.futures, io, json, math, pathlib, struct, time, urllib.parse, urllib.request
from PIL import Image
root=pathlib.Path(__file__).resolve().parents[1]
out=root/'ultra';out.mkdir(exist_ok=True)
N=2048
regions={}
for i,lon in enumerate([105.9,107.7,109.5,111.3,113.1,114.9,116.7]):
    regions[f'java-{i+1:02}']=[lon-1.65,-10.1,lon+1.65,-4.9]
centres={'jakarta':(-6.13,106.65),'bandung':(-6.90,107.58),'cirebon':(-6.73,108.55),'semarang':(-6.98,110.40),'yogyakarta':(-7.80,110.36),'surabaya':(-7.38,112.79),'bromo':(-7.94,112.95),'bali':(-8.72,115.17),'lombok':(-8.65,116.31),'medan':(3.60,98.67),'palembang':(-2.90,104.70),'makassar':(-5.07,119.55),'balikpapan':(-1.27,116.89),'jayapura':(-2.58,140.52),'ambon':(-3.70,128.10)}
for name,(lat,lon) in centres.items():
    regions[name]=[lon-.43,lat-.43,lon+.43,lat+.43]
for name in ('jakarta','bandung','surabaya','bali'):
    lat,lon=centres[name];regions[name+'-close']=[lon-.135,lat-.135,lon+.135,lat+.135]
assert len(regions)<=26
def fetch(url,limit):
    req=urllib.request.Request(url,headers={'User-Agent':'SkywaysGame/4.56 (personal non-commercial flight simulator)','Accept':'image/*'})
    with urllib.request.urlopen(req,timeout=45) as r:
        data=r.read(limit+1)
        if len(data)>limit:raise ValueError('Response exceeds bounded size')
        return data
def picture(item):
    key,b=item
    q={'SERVICE':'WMS','VERSION':'1.1.1','REQUEST':'GetMap','LAYERS':'s2cloudless-2024','STYLES':'','SRS':'EPSG:4326','BBOX':','.join(f'{v:.6f}' for v in b),'WIDTH':str(N),'HEIGHT':str(N),'FORMAT':'image/jpeg'}
    url='https://tiles.maps.eox.at/wms?'+urllib.parse.urlencode(q)
    raw=fetch(url,6500000)
    image=Image.open(io.BytesIO(raw)).convert('RGB')
    if image.size!=(N,N):raise ValueError(f'Unexpected image {key}: {image.size}')
    # Never synthesize or upscale geographic imagery. Store the actual WMS pixels.
    if max(v[1]-v[0] for v in image.getextrema())<10:raise ValueError(f'Blank imagery {key}')
    p=out/(key+'.webp');image.save(p,'WEBP',quality=90,method=4)
    print(key,p.stat().st_size,flush=True)
    return {'id':key,'path':'ultra/'+p.name,'bounds':b,'width':N,'height':N,'source':'EOX Sentinel-2 cloudless 2024'}
# Only 26 bounded WMS requests. Stop on a failed service instead of bypassing it.
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    manifest=list(pool.map(picture,regions.items()))
(root/'ultra-manifest.js').write_text('/* EOX Sentinel-2 cloudless 2024 – CC BY-NC-SA 4.0. See ultra/ATTRIBUTION.txt. */\nwindow.SKY_ULTRA_REGIONS='+json.dumps(manifest,separators=(',',':'))+';\n')
# Finer actual relief at volcanic/airport regions. Width .62 degrees, z10, 401x401.
z=10;n=401
detail={'BDO_ULTRA':centres['bandung'],'BROMO_ULTRA':centres['bromo'],'BALI_ULTRA':(-8.38,115.43),'RINJANI_ULTRA':(-8.42,116.46)}
def coord(lat,lon):
    return (lon+180)/360*2**z*256-.5,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)*.5*2**z*256-.5
dem={k:[lat-.31,lon-.31,lat+.31,lon+.31] for k,(lat,lon) in detail.items()}
keys=set()
for s,w,no,e in dem.values():
    x0,y0=coord(no,w);x1,y1=coord(s,e)
    keys.update((x,y) for x in range(int(x0)//256,(int(x1)+1)//256+1) for y in range(int(y0)//256,(int(y1)+1)//256+1))
assert len(keys)<=48, len(keys)
def tile(k):
    raw=fetch(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{k[0]}/{k[1]}.png',600000)
    image=Image.open(io.BytesIO(raw)).convert('RGB');assert image.size==(256,256)
    return k,image
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    tiles=dict(pool.map(tile,sorted(keys)))
def raw(x,y):
    r,g,b=tiles[(x//256,y//256)].getpixel((x%256,y%256))
    return r*256+g+b/256-32768
def height(lat,lon):
    px,py=coord(lat,lon);x=math.floor(px);y=math.floor(py);a=px-x;b=py-y
    return (raw(x,y)*(1-a)+raw(x+1,y)*a)*(1-b)+(raw(x,y+1)*(1-a)+raw(x+1,y+1)*a)*b
elev={}
for name,(s,w,no,e) in dem.items():
    buf=bytearray();maxh=-32768;minh=32767
    for j in range(n):
        last=0
        for i in range(n):
            h=max(-8192,min(8191,round(height(no-(no-s)*j/(n-1),w+(e-w)*i/(n-1))/4)))
            maxh=max(maxh,h);minh=min(minh,h)
            d=h-last;last=h;v=d*2 if d>=0 else -d*2-1
            while v>=128:buf.append((v&127)|128);v>>=7
            buf.append(v)
    assert maxh*4>1700, (name,maxh)
    print(name,minh*4,maxh*4,flush=True)
    elev[name]={'n':n,'bounds':[s,w,no,e],'encoding':'delta-row-v1','data':base64.b64encode(buf).decode()}
(root/'ultra-elevations.js').write_text('/* Mapzen Terrain Tiles, zoom 10, 4 m height units; geographic detail. */\nwindow.SKY_ELEVATION.details='+json.dumps(elev,separators=(',',':'))+';\n')
(out/'ATTRIBUTION.txt').write_text('EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)\nNon-commercial CC BY-NC-SA 4.0 https://creativecommons.org/licenses/by-nc-sa/4.0/\nhttps://cloudless.eox.at/documentation/license\nGeographic elevation: Mapzen Terrain Tiles https://registry.opendata.aws/terrain-tiles/\nTerrain attribution https://github.com/tilezen/joerd/blob/master/docs/attribution.md\nHistorical imagery and elevation sampled for simulation; not live photography or operational navigation.\n')
print('Total image bytes',sum(p.stat().st_size for p in out.glob('*.webp')),flush=True)
