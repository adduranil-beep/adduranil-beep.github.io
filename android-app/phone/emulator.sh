#!/usr/bin/env bash
# Ephemeral emulator. No accounts, no Dropbox data, no production certificate.
set -euo pipefail
cd "${RUNNER_TEMP:?RUNNER_TEMP must be set}"
# avdmanager and emulator must agree on the per-run Android home.
export ANDROID_USER_HOME="$RUNNER_TEMP/android-user"
export ANDROID_EMULATOR_HOME="$ANDROID_USER_HOME"
export ANDROID_AVD_HOME="$ANDROID_USER_HOME/avd"
unset ANDROID_SDK_HOME
mkdir -p "$ANDROID_AVD_HOME"
if ! command -v tesseract >/dev/null; then
  sudo apt-get update -qq
  sudo apt-get install -y -qq tesseract-ocr tesseract-ocr-eng
fi
tools="$ANDROID_HOME/cmdline-tools/latest/bin"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
sys="system-images;android-33;google_apis;x86_64"
"$tools/sdkmanager" "emulator" "platform-tools" "$sys" "build-tools;35.0.0" >/dev/null
signer="$ANDROID_HOME/build-tools/35.0.0/apksigner"
printf 'no\n' | "$tools/avdmanager" create avd --name hp --package "$sys" --path "$ANDROID_AVD_HOME/hp.avd" --force
test -s "$ANDROID_AVD_HOME/hp.ini"
"$ANDROID_HOME/emulator/emulator" -list-avds | grep -Fx hp
if [[ -e /dev/kvm ]]; then sudo chown "$(id -u)" /dev/kvm; else echo "KVM unavailable"; exit 1; fi
"$ANDROID_HOME/emulator/emulator" -avd hp -no-window -no-audio -no-snapshot -no-boot-anim -gpu swiftshader -memory 4096 > emulator.log 2>&1 &
pid=$!
trap 'adb emu kill >/dev/null 2>&1 || true; rm -f test.p12 test.pass' EXIT
umask 077
openssl rand -hex 20 > test.pass
keytool -genkeypair -keystore test.p12 -storetype PKCS12 -storepass:file test.pass -alias trial -keyalg RSA -keysize 2048 -validity 2 -dname "CN=Test"
# Instrument the disposable test copy only. Drive the existing DOM controls
# without using the soft keyboard on a software-rendered emulator. No engine,
# native code or game state is patched. The distributable kit stays untouched.
python3 - <<'PY'
from pathlib import Path
import zipfile
with zipfile.ZipFile('base/base.apk') as z:
    name="assets/web/flight/index.html"
    html=z.read(name).decode()
assert html.count('</body>')==1
driver=r"""<script>
window.addEventListener('load',()=>{
 const hybrid=window.skyHybrid;
 const el=id=>document.getElementById(id);
 const start=setInterval(()=>{
  if(el('airline-select').options.length<2)return;
  clearInterval(start);
  if(!el('phone-assets').textContent.includes('26 citra satelit')||
     !el('phone-services').textContent.includes(hybrid?'HYBRID':'Tanpa internet'))return;
  el('graphics-quality').value='auto';
  el('graphics-quality').dispatchEvent(new Event('change',{bubbles:true}));
  el('pilot-name').value='Test';
  el('pilot-name').dispatchEvent(new Event('input',{bubbles:true}));
  document.querySelector('[data-mission="free"]').click();
  el('view').click();
  if(hybrid)el('nav-full').click();
  else SkyWeather.manual('rain');
  const check=setInterval(()=>{
   const altitude=Number(el('metric-alt').textContent.replace(/\D/g,''));
   const speed=Number(el('metric-speed').textContent.replace(/\D/g,''));
   if(!el('overlay').hidden||!el('err').hidden||altitude<=300||speed<=100||
      !el('scene').width||!el('scene').height||SkyRadar.status().mode!==(hybrid?'live':'sim'))return;
   if(hybrid){
    if(SkyWeather.mode!=='live'||SkyWeather.status==='loading'||SkyRadar.status().loading||!SkyRadar.status().next)return;
    if(!el('nav-panel').classList.contains('expanded')||SkyRadar.status().open||
       !el('nav-traffic-info').dataset.state||!el('nav-traffic').offsetWidth)return;
    console.log('SKYWAYS_NAV',el('nav-traffic').textContent,el('nav-traffic-info').dataset.state);
    console.log('SKYWAYS_SOURCES',SkyWeather.status,SkyWeather.current?.source||'SIM',SkyRadar.status().stamp?'ADS-B':'SIM');
   }
   if(!hybrid){
    const pa=SkySystems.status().heard.find(x=>x.line.includes('Kapten Test')&&x.line.includes('hujan')&&x.line.includes('sabuk pengaman'));
    if(!pa)return;
    console.log('SKYWAYS_PA_OK',pa.speaker,SkyAudio.status().context);
   }
   clearInterval(check);
   requestAnimationFrame(()=>requestAnimationFrame(()=>{
    const mark=document.createElement('div');
    mark.style='position:fixed;top:14%;left:30%;z-index:2147483640;color:white;background:black;font:24px monospace;padding:6px';
    mark.textContent='FLIGHT '+altitude+' FT '+speed+' KT';
    if(!hybrid)document.body.appendChild(mark);
    console.log('SKYWAYS_FLIGHT_OK',altitude,speed);
   }));
  },1000);
 },500);
});
</script>"""
p=Path(name)
p.parent.mkdir(parents=True,exist_ok=True)
p.write_text(html.replace('</body>',driver+'</body>'))
PY
cp base/base.apk instrumented.apk
zip -q instrumented.apk assets/web/flight/index.html
"$ANDROID_HOME/build-tools/35.0.0/zipalign" -f 4 instrumented.apk aligned.apk
"$signer" sign --ks test.p12 --ks-pass file:test.pass --out trial.apk aligned.apk
for i in {1..90}; do
  kill -0 "$pid" || { tail -30 emulator.log; exit 1; }
  if [[ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == "1" ]]; then break; fi
  sleep 2
done
[[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" == 1 ]]
adb shell wm size 920x560
adb shell wm density 160
adb shell input keyevent 82
if [ "${SKYWAYS_MODE:-offline}" = offline ]; then
adb shell cmd connectivity airplane-mode enable
adb shell svc wifi disable
adb shell svc data disable
adb shell settings get global airplane_mode_on | grep -Fx 1
fi
adb install -t trial.apk
adb shell am start -W -n id.sofiaali.skyways.hp463/id.sofiaali.games.MainActivity
# Use accessibility labels and prove a flight opens, not just an Activity.
dump_ui() {
  adb shell uiautomator dump /sdcard/hp-ui.xml >/dev/null
  adb pull /sdcard/hp-ui.xml hp-ui.xml >/dev/null
}
locate() {
  python3 - "$1" <<'PY'
import re, sys, xml.etree.ElementTree as ET
pattern = re.compile(sys.argv[1], re.I)
for node in ET.parse("hp-ui.xml").iter("node"):
    label = " ".join([node.get("text", ""), node.get("content-desc", "")]).strip()
    if pattern.search(label):
        rect = re.findall(r'\d+', node.get("bounds",""))
        if len(rect) == 4:
            x,y,u,v = map(int,rect)
            if u>x and v>y:
                print((x+u)//2,(y+v)//2)
                sys.exit(0)
sys.exit(1)
PY
}
wait_for_ui() {
  local pattern="$1" point
  for i in {1..18}; do
    if dump_ui && point="$(locate "$pattern")"; then printf '%s\n' "$point"; return 0; fi
    sleep 3
  done
  echo "UI label not found: $pattern" >&2
  adb exec-out screencap -p > screen-failed.png
  return 1
}
tap_label() {
  local xy
  xy="$(wait_for_ui "$1")"
  read -r x y <<< "$xy"
  adb shell input tap "$x" "$y"
}
sleep 3
adb exec-out screencap -p > screen-launcher.png
if [ "${SKYWAYS_MODE:-offline}" = hybrid ]; then
  tap_label '^Terbang LIVE$'
else
  tap_label '^Terbang offline$'
fi
# Check the in-flight HUD and capture the display, even if the WebView
# accessibility tree is empty. The test marker reports live HUD values.
for i in {1..42}; do
  sleep 5
  adb exec-out screencap -p > screen-flight.png
  if tesseract screen-flight.png stdout --psm 11 2>/dev/null | grep -Ei 'FLIGHT +[0-9]+ +FT' ||
     adb logcat -d -s chromium | grep -E 'SKYWAYS_FLIGHT_OK [0-9]+ [0-9]+'; then
    sleep 6
    adb exec-out screencap -p > screen-flight.png
    ready=1
    break
  fi
  if ! adb shell pidof id.sofiaali.skyways.hp463 >/dev/null; then break; fi
done
adb logcat -d -s chromium AndroidRuntime ActivityManager lmkd | tail -70
test "${ready:-0}" = 1
adb shell dumpsys webviewupdate | grep 'Current WebView package' || true
adb shell dumpsys activity activities |grep -m1 "id.sofiaali.skyways.hp463/" > activity.txt || true
test -s activity.txt
adb logcat -d -s chromium:E AndroidRuntime:E |tail -25
if [ "${SKYWAYS_MODE:-offline}" = hybrid ]; then
  adb logcat -d -s chromium |grep SKYWAYS_SOURCES
else
  adb logcat -d -s chromium |grep SKYWAYS_PA_OK
fi
echo "PASS: Android ${SKYWAYS_MODE:-offline} WebView entered free flight; screen-flight.png records the rendered view."
