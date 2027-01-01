#!/usr/bin/env python3
"""Verify the *actual Java assetPath* against every file in the signed APK.
Usage: ECJ_JAR=/path/ecj.jar python android-app/test_asset_routes.py path.apk
No Android SDK/emulator needed; a java.net.URI stub covers the used Uri getters.
"""
import base64
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import zipfile

root=Path(__file__).resolve().parent.parent
java=(root/"android-app/src/id/sofiaali/games/MainActivity.java").read_text()
methods=java[java.index("    static boolean local(Uri uri)"):java.index("    static String mime(String path)")]
host="https://appassets.androidplatform.net"
online_method=java[java.index("    private static boolean onlineFlightPage(Uri u)"):java.index("    private void launchOnlineFlight()")]
online_url="https://adduranil-beep.github.io/flight/"
online_cases=[(online_url,"true"),(online_url+"index.html","true"),(online_url+"?v=444","true")]
online_cases.extend((u,"false") for u in ["http://adduranil-beep.github.io/flight/","https://adduranil-beep.github.io/","https://other.example/flight/","https://adduranil-beep.github.io:444/flight/","https://user@adduranil-beep.github.io/flight/",host+"/flight/","https://adduranil-beep.github.io/flight/../index.html"])

apk=Path(sys.argv[1])
cases=[]
with zipfile.ZipFile(apk) as z:
    names={n for n in z.namelist() if n.startswith("assets/web/") and not n.endswith("/")}
    for n in sorted(names):
        path=n.removeprefix("assets/web")
        cases.append((host+path,n.removeprefix("assets/")))
    def manifest(s):
        return json.loads(re.search(r"Object\.freeze\((\{.*\})\);",s).group(1))
    orig=manifest((root/"flight/brand-assets.js").read_text())
    packed=manifest(z.read("assets/web/flight/brand-assets.js").decode())
    assert orig.keys()==packed.keys()
    count=0
    for code,entry in orig.items():
        for field in ("logo","tail","bodyLogo"):
            if field not in entry: continue
            ref=packed[code][field]
            assert ref==f"brands/{code}-{field}.webp",ref
            actual=z.read("assets/web/flight/"+ref)
            assert actual==base64.b64decode(entry[field].split(",",1)[1]),ref
            count+=1
    ultra=json.loads(re.search(r"SKY_ULTRA_REGIONS=(\[.*\]);",z.read("assets/web/flight/ultra-manifest.js").decode()).group(1))
    assert len(ultra)>=20 and all(t["width"]==2048 and t["height"]==2048 for t in ultra)
    for tile in ultra:
        asset="assets/web/flight/"+tile["path"]
        assert asset in names and z.read(asset)==(root/"flight"/tile["path"]).read_bytes(),asset
    for area in ("jakarta","bandung","bromo","merapi","bali"):
        path="/flight/ultra/"+area+"-pro.webp"
        cases.append((host+path,"web"+path))
    # Check each flight script referenced by the exact packaged entry point.
    html=z.read("assets/web/flight/index.html").decode()
    import posixpath
    from urllib.parse import urlsplit, urljoin
    for src in re.findall(r'<script src="([^"]+)"',html):
        path=posixpath.normpath("flight/"+urlsplit(src).path)
        assert "assets/web/"+path in names,src
        cases.append((urljoin(host+"/flight/",src),"web/"+path))
    assert count>=len(orig) and all("logo" in entry for entry in orig.values()), count
cases.extend([(host+"/","web/index.html"),(host+"/flight/","web/flight/index.html"),(host+"/legenda/","web/legenda/index.html"),(host+"/mine/","web/mine/index.html")])
cases.extend((u,"null") for u in [
    "https://other.example/flight/brand-assets.js","http://appassets.androidplatform.net/flight/brand-assets.js",
    host+"/flight/brands/unknown-logo.webp",host+"/flight/brands/ga-logo.js",host+"/flight/brands/../brand-assets.js",
    host+"/flight/ultra/unknown.webp",host+"/flight/ultra/../private.webp",host+"/private.txt",host+"/flight/brands/%2e%2e/private.webp","https://user@appassets.androidplatform.net/flight/brand-assets.js",
    "data:image/webp;base64,AAAA"])
radio=java[java.index("    static String radioText(Uri uri)"):java.index("    private WebResourceResponse radioSpeechRequest")]
from urllib.parse import quote, quote_plus
haptic_method=java[java.index("    static String cbHapticKind(Uri uri)"):java.index("    private Vibrator gameVibrator")]
haptic_url=host+"/flight/cb-haptic?"
haptic_cases=[(haptic_url+"kind="+k,k) for k in ("light","medium","strong","touch-soft","touch-firm","touch-hard","test","stop")]+[(u,"null") for u in [haptic_url+"kind=bad",haptic_url+"kind=strong&repeat=1",haptic_url+"kind=light&kind=strong",haptic_url+"kind=stop#x","https://other.example/flight/cb-haptic?kind=strong"]]
layout_method=java[java.index("    static String airportLayoutUrl(Uri uri)"):java.index("    private long lastAirportLayoutRequest")]
layout_url=host+"/flight/airport-layout?"
query='[out:json][timeout:22];(way["aeroway"~"^(apron|terminal|taxiway|taxilane|parking_position|jet_bridge)$"](around:7000,-8.74800,115.16700);node["aeroway"~"^(parking_position|gate)$"](around:7000,-8.74800,115.16700););out tags geom;'
# Java URLEncoder encodes tilde unlike Python's quote_plus.
layout_cases=[(layout_url+"lat=-8.74800&lon=115.16700","https://overpass.kumi.systems/api/interpreter?data="+quote_plus(query).replace("~","%7E").replace("%2A","*"))]
layout_cases.extend((u,"null") for u in [layout_url+"lat=91.00000&lon=0.00000",layout_url+"lat=1.00000&lon=181.00000",layout_url+"lat=1.00000&lon=2.00000&url=bad",layout_url+"lat=1.00000&lat=2.00000&lon=1.00000",layout_url+"lat=1.00000&lon=2.00000#fragment","https://other.example/flight/airport-layout?lat=1.00000&lon=2.00000"])
radio_url=host+"/flight/radio-speech?"
speech_cases=[
    (radio_url+"text=Skyways%20two%20one", "Skyways two one"),
    (radio_url+"lang=id&text="+quote("Selamat datang di Denpasar."), "Selamat datang di Denpasar."),
    (radio_url+"lang=en&text="+quote("Welcome aboard."), "Welcome aboard."),
]
speech_cases.extend((radio_url+"lang="+lang+"&role="+role+"&text=Skyways", "Skyways") for lang in ("id","en") for role in ("pilot","atc","cabin"))
speech_cases.extend((u,"null") for u in [
    radio_url+"lang=fr&text=Hello",radio_url+"lang=en&role=unknown&text=Hello",radio_url+"lang=id&role=pilot&role=atc&text=Hello",radio_url+"role=pilot&extra=one&text=Hello",radio_url+"lang=id&lang=en&text=Hello",
    radio_url+"lang=id&text=hello&text=bye",radio_url+"other=one&text=Hello",
    radio_url+"lang=en&text=",radio_url+"lang=en&text=Hi%0Aworld",
    radio_url+"lang=en&text="+"a"*421,radio_url+"lang=en&text=Hello#fragment",
    "https://other.example/flight/radio-speech?lang=id&text=Hello",
    host+"/flight/other?lang=id&text=Hello",
])
harness="""import java.io.*;
import java.net.*;
import java.util.*;
public class RouteHarness {
 static final String HOST="appassets.androidplatform.net";
 static class Uri {
  final URI u; Uri(String s){u=URI.create(s);}
  String getScheme(){return u.getScheme();} String getHost(){return u.getHost();}
  int getPort(){return u.getPort();} String getUserInfo(){return u.getUserInfo();}
  String getPath(){return u.getPath();}
  String getFragment(){return u.getFragment();}
  Map<String,List<String>> query(){
   Map<String,List<String>> m=new HashMap<>();
   if(u.getRawQuery()!=null) for(String part:u.getRawQuery().split("&")){
    String[] q=part.split("=",2);
    try{String k=URLDecoder.decode(q[0],"UTF-8"),v=q.length==2?URLDecoder.decode(q[1],"UTF-8"):"";m.computeIfAbsent(k,x->new ArrayList<>()).add(v);}catch(Exception e){throw new IllegalArgumentException(e);}
   }
   return m;
  }
  Set<String> getQueryParameterNames(){return query().keySet();}
  List<String> getQueryParameters(String key){return query().getOrDefault(key,Collections.emptyList());}
  String getQueryParameter(String key){List<String> a=getQueryParameters(key);return a.isEmpty()?null:a.get(0);}
 }
"""+methods+radio+layout_method+haptic_method+online_method+"""
 public static void main(String[] args) throws Exception {
  BufferedReader input=new BufferedReader(new InputStreamReader(System.in)); String line; int n=0;
  while((line=input.readLine())!=null){
   String[] row=line.split("\\t",3);String actual=String.valueOf(row[0].equals("online")?onlineFlightPage(new Uri(row[1])):row[0].equals("haptic")?cbHapticKind(new Uri(row[1])):row[0].equals("layout")?airportLayoutUrl(new Uri(row[1])):row[0].equals("radio")?radioText(new Uri(row[1])):assetPath(new Uri(row[1])));
   if(!actual.equals(row[2]))throw new AssertionError(row[1]+" expected "+row[2]+" got "+actual);n++;
  }
  System.out.println(n+" actual Java asset and speech route checks passed");
 }
}
"""
with tempfile.TemporaryDirectory() as tmp:
    src=Path(tmp)/"RouteHarness.java";src.write_text(harness)
    import shutil
    if shutil.which("javac"):
        subprocess.run(["javac","-d",tmp,str(src)],check=True)
    else:
        subprocess.run(["java","-jar",os.environ["ECJ_JAR"],"-source","1.8","-target","1.8","-proc:none","-d",tmp,str(src)],check=True)
    subprocess.run(["java","-cp",tmp,"RouteHarness"],input="".join(kind+"\t"+a+"\t"+b+"\n" for kind,rows in [("asset",cases),("radio",speech_cases),("layout",layout_cases),("haptic",haptic_cases),("online",online_cases)] for a,b in rows),text=True,check=True)
print(f"{count} reference images byte-identical to source, all packaged files and scripts reachable")
