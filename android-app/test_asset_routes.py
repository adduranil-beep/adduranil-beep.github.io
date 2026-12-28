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
    # Check each flight script referenced by the exact packaged entry point.
    html=z.read("assets/web/flight/index.html").decode()
    import posixpath
    for src in re.findall(r'<script src="([^"]+)"',html):
        assert "assets/web/"+posixpath.normpath("flight/"+src) in names,src
    assert count>=len(orig) and all("logo" in entry for entry in orig.values()), count
cases.extend([(host+"/","web/index.html"),(host+"/flight/","web/flight/index.html"),(host+"/legenda/","web/legenda/index.html"),(host+"/mine/","web/mine/index.html")])
cases.extend((u,"null") for u in [
    "https://other.example/flight/brand-assets.js","http://appassets.androidplatform.net/flight/brand-assets.js",
    host+"/flight/brands/unknown-logo.webp",host+"/flight/brands/ga-logo.js",host+"/flight/brands/../brand-assets.js",
    host+"/private.txt",host+"/flight/brands/%2e%2e/private.webp","https://user@appassets.androidplatform.net/flight/brand-assets.js",
    "data:image/webp;base64,AAAA"])
harness="""import java.io.*;
import java.net.*;
public class RouteHarness {
 static final String HOST="appassets.androidplatform.net";
 static class Uri {
  final URI u; Uri(String s){u=URI.create(s);}
  String getScheme(){return u.getScheme();} String getHost(){return u.getHost();}
  int getPort(){return u.getPort();} String getUserInfo(){return u.getUserInfo();}
  String getPath(){return u.getPath();}
 }
"""+methods+"""
 public static void main(String[] args) throws Exception {
  BufferedReader input=new BufferedReader(new InputStreamReader(System.in)); String line; int n=0;
  while((line=input.readLine())!=null){
   String[] row=line.split("\\t",2);String actual=String.valueOf(assetPath(new Uri(row[0])));
   if(!actual.equals(row[1]))throw new AssertionError(row[0]+" expected "+row[1]+" got "+actual);n++;
  }
  System.out.println(n+" actual Java route checks passed");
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
    subprocess.run(["java","-cp",tmp,"RouteHarness"],input="".join(a+"\t"+b+"\n" for a,b in cases),text=True,check=True)
print(f"{count} reference images byte-identical to source, all packaged files and scripts reachable")
