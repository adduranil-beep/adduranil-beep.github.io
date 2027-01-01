"""Add the validated v4.58 scenery to an unsigned Skyways HP base, before signing.
Usage: python3 assemble.py BASE.apk Skyways-v4.58-Realism.zip OUTPUT.apk
Only WebP images and JSON data are taken from the external package.
"""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_STORED, ZIP_DEFLATED
from hashlib import sha256
import struct, sys, re, json

prefix='assets/web/flight/'
expected='8597e661b1f528d9dedc912f1bfa5164c9937b711eaeb7e9148e3cd44923b4b7'
def require(ok, message):
    if not ok: raise ValueError(message)

def assemble(base, pack, output):
    require(base.resolve()!=output.resolve() and pack.resolve()!=output.resolve(), 'Separate output required')
    require(pack.stat().st_size==51672909 and sha256(pack.read_bytes()).hexdigest()==expected,'Skyways v4.58 archive missing or damaged')
    with ZipFile(pack) as z, ZipFile(base) as apk:
        require(not any(n.upper().startswith('META-INF/') for n in apk.namelist()),'Unsigned APK required')
        require(all(n.startswith(('assets/web/flight/','assets/web/legenda/three.min.js')) for n in apk.namelist() if n.startswith('assets/')),'Unexpected game assets')
        require(b'phone-assets' in apk.read(prefix+'index.html'),'Expected phone build')
        extra=json.loads(z.read('Sumber-citra-4K.json'))
        require({r['id'] for r in extra}=={s+'-pro' for s in ['bali','jakarta','bandung','bromo','merapi']} and len(extra)==5,'Invalid 4K coverage')
        dem=json.loads(z.read('Sumber-elevasi-Pro.json'))
        require(set(dem)=={'MERAPI_PRO','SEMERU_PRO'} and all(d['n']==641 and d['encoding']=='delta-row-v1' for d in dem.values()),'Invalid DEM')
        manifest=apk.read(prefix+'ultra-manifest.js').decode()
        original=json.loads(re.search(r'SKY_ULTRA_REGIONS=(\[.*\]);',manifest)[1])
        require(len(original)==26,'Unexpected base atlas')
        for r in original:
            require(apk.read(prefix+r['path'])==z.read('overlay/flight/'+r['path']),'Different tile: '+r['id'])
        updates={}
        for r in extra:
            require(r['path']=='ultra/'+r['id']+'.webp' and r['width']==r['height']==4096,'Invalid 4K tile')
            image=z.read('overlay/flight/'+r['path'])
            require(image[:4]==b'RIFF' and image[8:12]==b'WEBP' and sha256(image).hexdigest()==r['sha256'],'Corrupt 4K raster')
            updates[prefix+r['path']]=image
        updates[prefix+'ultra-manifest.js']=(manifest.split('window.SKY_ULTRA_REGIONS=')[0]+'window.SKY_ULTRA_REGIONS='+json.dumps(original+extra,separators=(',',':'))+';\n').encode()
        updates[prefix+'ultra-elevations.js']=apk.read(prefix+'ultra-elevations.js')+b'\nwindow.SKY_ELEVATION.proDetails='+json.dumps(dem,separators=(',',':')).encode()+b';\n'
        updates[prefix+'ultra/ATTRIBUTION.txt']=z.read('overlay/flight/ultra/ATTRIBUTION.txt')
        with ZipFile(output,'x') as out:
            for name in dict.fromkeys(apk.namelist()+list(updates)):
                payload=updates[name] if name in updates else apk.read(name)
                info=ZipInfo(name)
                info.compress_type=ZIP_STORED if name.endswith(('.arsc','.mp3','.webp','.bin')) else ZIP_DEFLATED
                if info.compress_type==ZIP_STORED:
                    # Android requires aligned uncompressed resources and seekable media.
                    pad=(-(out.fp.tell()+30+len(name.encode())+6))%4
                    info.extra=struct.pack('<HHH',0xd935,pad+2,4)+bytes(pad)
                out.writestr(info,payload)
    with ZipFile(output) as final:
        require(final.testzip() is None,'ZIP readback failed')
        for info in final.infolist():
            if info.compress_type==ZIP_STORED:
                require((info.header_offset+30+len(info.filename.encode())+len(info.extra))%4==0,info.filename)
    print('Ready for local signing: 31 regional tiles, two additional elevation grids')
if __name__=='__main__': assemble(*map(Path,sys.argv[1:]))
