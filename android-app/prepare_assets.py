#!/usr/bin/env python3
"""Create local Android-only assets from the exact game checkout; no downloads."""
from pathlib import Path
import shutil, subprocess, sys, base64, json
import re

root=Path(__file__).resolve().parent.parent
out=Path(sys.argv[1]).resolve()
web=out/"web"
web.mkdir(parents=True,exist_ok=True)
(web/"legenda").mkdir(exist_ok=True)
(web/"alb").mkdir(exist_ok=True)
(web/"flight").mkdir(exist_ok=True)
for name in ("index.html", "flight.js", "realism.js", "realism-boost.js", "pro-ultra.js", "ultra.js", "ultra-manifest.js", "ultra-elevations.js", "performance.js", "ground.js", "airport-detail.js", "airport-detail-data.js", "airport-layout.js", "airport-layout-data.js", "landcover.js", "landcover-data.js", "deck.js", "airlines.js", "brand-assets.js", "indonesia-livery.js", "panels.js", "panel-ui.js", "alerts.js", "incidents.js", "audio.js", "radio-voice.js", "systems.js", "radar.js", "routes.js", "airports.js", "weather.js", "runways.js", "navigation.js", "elevation.js", "elevation-offline.js", "earth.webp", "indonesia.webp", "night-lights.webp", "night-regions.webp"):
    shutil.copy2(root/"flight"/name, web/"flight"/name)

# Pack every manifest-listed satellite tile, preserving licensed credit.
manifest_text=(root/"flight"/"ultra-manifest.js").read_text(encoding="utf-8")
manifest=json.loads(re.search(r"SKY_ULTRA_REGIONS=(\[.*\]);",manifest_text).group(1))
assert 1<=len(manifest)<=31
ultra_dir=web/"flight"/"ultra";ultra_dir.mkdir(exist_ok=True)
for tile in manifest:
    ident=tile["id"];path=tile["path"]
    if not re.fullmatch(r"[a-z0-9-]+",ident) or path!="ultra/"+ident+".webp":raise SystemExit("Invalid Ultra tile manifest")
    if tile["width"] not in (2048,4096) or tile["height"]!=tile["width"]:raise SystemExit("Invalid Ultra tile dimensions")
    src=root/"flight"/path
    data=src.read_bytes()
    if len(data)<12 or data[:4]!=b"RIFF" or data[8:12]!=b"WEBP":raise SystemExit("Invalid Ultra imagery")
    shutil.copy2(src,ultra_dir/src.name)
shutil.copy2(root/"flight"/"ultra"/"ATTRIBUTION.txt",ultra_dir/"ATTRIBUTION.txt")

if (root/"flight"/"flight.js").stat().st_size < 200_000:
    raise SystemExit("flight/flight.js terpotong/placeholder: pulihkan dulu sebelum build APK")

# Strip only standalone // comments from these two plain scripts in the APK.
# No template literals occur in either; preserve line breaks and source assets.
for name in ("navigation.js", "weather.js"):
    path=web/"flight"/name
    source=path.read_text(encoding="utf-8")
    if "`" in source:
        raise SystemExit("Review comment-only APK optimization: "+name)
    path.write_text(re.sub(r"^[ \t]*//[^\n]*", "", source, flags=re.MULTILINE),encoding="utf-8")


# Android WebView serves only exact allowlisted appassets routes. Unpack the
# same local WebP payloads as files, instead of relying on data: interception.
# The website's brand-assets.js remains unchanged.
brand_source=(root/"flight"/"brand-assets.js").read_text(encoding="utf-8")
match=re.search(r"Object\.freeze\((\{.*\})\);",brand_source)
if not match:
    raise SystemExit("Airline asset manifest missing or malformed")
brands=json.loads(match.group(1))
codes=set("ga qg jt id qz iu ip sq mh tg cx nh jl ke qf ql ek ey qr tk lh af ba kl dl iw il tn-atr nz pg fy 6e jc".split())
if set(brands)!=codes:
    raise SystemExit("Airline asset names changed: review Android allowlist")
brand_dir=web/"flight"/"brands"
brand_dir.mkdir(exist_ok=True)
for code,entry in brands.items():
    for kind in ("logo","tail","bodyLogo"):
        if kind not in entry: continue
        data=entry[kind]
        if not data.startswith("data:image/webp;base64,"):
            raise SystemExit("Unexpected airline raster format: "+code)
        raw=base64.b64decode(data.split(",",1)[1],validate=True)
        if len(raw)<12 or raw[:4]!=b"RIFF" or raw[8:12]!=b"WEBP":
            raise SystemExit("Invalid airline WebP: "+code)
        name=f"{code}-{kind}.webp"
        (brand_dir/name).write_bytes(raw)
        entry[kind]="brands/"+name
(web/"flight"/"brand-assets.js").write_text(
    "/* Android local airline reference assets. */\nconst SkyBrandAssets=Object.freeze("
    +json.dumps(brands,separators=(",",":"))+
    ");\nif(typeof module!=='undefined')module.exports=SkyBrandAssets;else window.SkyBrandAssets=SkyBrandAssets;\n",
    encoding="utf-8")

# The large flight script also contains standalone JS/GLSL // comments.
# Keep every newline; both comment forms are non-executable, and only the APK
# copy is compacted. No map, audio or family photo is changed.
flight_source=web/"flight"/"flight.js"
flight_source.write_text(re.sub(r"^[ \t]*//[^\n]*", "", flight_source.read_text(encoding="utf-8"), flags=re.MULTILINE),encoding="utf-8")

(web/"flight"/"radio").mkdir(exist_ok=True)
for key in ("ready","climb","cruise","approach","landed","manual","weather","free"):
    for role in ("p",):
        name=f"{key}-{role}.mp3"
        shutil.copy2(root/"flight"/"radio"/name,web/"flight"/"radio"/name)

for name in ("pilot","tower","control","cabin","pilot-id","atc-id","cabin-id"):
    shutil.copy2(root/"flight"/"radio"/(name+".bin"),web/"flight"/"radio"/(name+".bin"))

if sys.argv[2:]==["--phone"]:
    from phone.prepare import prepare
    prepare(web/"flight")
    shutil.copy2(root/"legenda/three.min.js",web/"legenda/three.min.js")
    sys.exit(0)

(web/"mine").mkdir(exist_ok=True)
for name in ("index.html","world.js","mine.js"):
    shutil.copy2(root/"mine"/name,web/"mine"/name)

def only(s, before, after):
    if s.count(before)!=1:
        raise SystemExit("Game changed, review Android adapter anchor: "+before[:60])
    return s.replace(before,after,1)

p=(root/"index.html").read_text(encoding="utf-8")
# App has no network permission: use the already vendored Three.js library.
p=only(p,'s.src = "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js";',
         's.src = "legenda/three.min.js";')
# Stay inside the local origin on portal navigation, with the existing save call.
p=only(p,'if (IN_CLAUDE || IS_APP || !/^https?:$/.test(location.protocol)) {',
         'if (IN_CLAUDE || !/^https?:$/.test(location.protocol)) {')
# Offline-player safety: public MQTT is never contacted by the bundled app.
p=only(p,'function autoJoin(n) {\n  if (CO.autoOff) return;',
         'function autoJoin(n) {\n  if (IS_APP || CO.autoOff) return;')
p=only(p,'async function coopStart(code, role) {',
         'async function coopStart(code, role) {\n  if (IS_APP) { CO.status = "Main bersama tersedia dari versi web online di menu APK."; return; }')
# Always use local navigation independent of the user agent so a portal never opens
# an external page. This is only the packaged asset; production HTML stays intact.
p=only(p,'if (IN_CLAUDE || !/^https?:$/.test(location.protocol)) {',
         'if (false) { // APK: portal always opens here, not a new window.')
(web/"index.html").write_text(p,encoding="utf-8")
r=(root/"legenda/index.html").read_text(encoding="utf-8")
# Remove the old Claude-dependent wording in the offline edition, while preserving
# all RPG logic and storage.
r=only(r,'❌ Mode berdua tidak tersedia di sini. Buka game lewat link Claude (bukan APK), dan login Claude di kedua HP.',
        'Mode berdua tidak tersedia dalam edisi offline ini.')
(web/"legenda/index.html").write_text(r,encoding="utf-8")
shutil.copy2(root/"legenda/three.min.js",web/"legenda/three.min.js")
for n in range(1,18):
    name=f"n{n:02}.webp"
    shutil.copy2(root/"alb"/name,web/"alb"/name)
# Compress the existing user-provided audio only in the APK edition; unchanged web source.
# Keep the complete track, with 42 kbps ABR target joint stereo to fit mobile downloads.
subprocess.run(["ffmpeg","-nostdin","-v","error","-y","-i",str(root/"tumbuhlah.mp3"),"-map","0:a:0","-map_metadata","-1","-c:a","libmp3lame","-abr","1","-b:a","42k","-ar","44100",str(web/"tumbuhlah.mp3")],check=True)
print("Prepared local HTML and",len(list(web.rglob("*.*"))),"files")
