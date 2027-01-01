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
tools="$ANDROID_HOME/cmdline-tools/latest/bin"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
sys="system-images;android-33;google_apis;x86_64"
"$tools/sdkmanager" "emulator" "platform-tools" "$sys" "build-tools;35.0.0" >/dev/null
signer="$ANDROID_HOME/build-tools/35.0.0/apksigner"
printf 'no\n' | "$tools/avdmanager" create avd --name hp --package "$sys" --path "$ANDROID_AVD_HOME/hp.avd" --force
test -s "$ANDROID_AVD_HOME/hp.ini"
"$ANDROID_HOME/emulator/emulator" -list-avds | grep -Fx hp
if [[ -e /dev/kvm ]]; then sudo chown "$(id -u)" /dev/kvm; else echo "KVM unavailable"; exit 1; fi
"$ANDROID_HOME/emulator/emulator" -avd hp -no-window -no-audio -no-snapshot -no-boot-anim -gpu swiftshader -memory 3072 > emulator.log 2>&1 &
pid=$!
trap 'adb emu kill >/dev/null 2>&1 || true; rm -f test.p12 test.pass' EXIT
umask 077
openssl rand -hex 20 > test.pass
keytool -genkeypair -keystore test.p12 -storetype PKCS12 -storepass:file test.pass -alias trial -keyalg RSA -keysize 2048 -validity 2 -dname "CN=Test"
"$signer" sign --ks test.p12 --ks-pass file:test.pass --out trial.apk base/base.apk
for i in {1..90}; do
  kill -0 "$pid" || { tail -30 emulator.log; exit 1; }
  if [[ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == "1" ]]; then break; fi
  sleep 2
done
[[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" == 1 ]]
adb shell wm size 1280x800
adb shell wm density 200
adb shell input keyevent 82
adb shell cmd connectivity airplane-mode enable
adb shell svc wifi disable
adb shell svc data disable
adb shell settings get global airplane_mode_on | grep -Fx 1
adb install -t trial.apk
adb shell am start -W -n id.sofiaali.skyways.hp459/id.sofiaali.games.MainActivity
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
tap_label '^Terbang offline$'
# Wait for the actual packaged WebView menu and the offline atlas count.
wait_for_ui '26 citra satelit|31 citra satelit' >/dev/null
adb exec-out screencap -p > screen-menu.png
# WebView puts the placeholder in hint, which uiautomator may omit.
# Prefer the actual input. A fixed-screen fallback uses the measured menu.
point="$(python3 - <<'PY'
import re, xml.etree.ElementTree as ET
for n in ET.parse('hp-ui.xml').iter('node'):
    if n.get('resource-id','').endswith('pilot-name') or n.get('class')=='android.widget.EditText':
        x,y,u,v=map(int,re.findall(r'\d+',n.get('bounds')))
        if u>x and v>y:
            print((x+u)//2,(y+v)//2)
            break
else:
    print(400,295)
PY
)"
read -r x y <<< "$point"
adb shell input tap "$x" "$y"
sleep 1
adb shell input text Test
sleep 1
if adb shell dumpsys input_method | grep 'mInputShown=true' >/dev/null; then
  adb shell input keyevent 4
  sleep 1
fi
adb exec-out screencap -p > screen-input.png
tap_label 'Terbang bebas'
wait_for_ui 'TAS SIM|ALTITUDE|FT' >/dev/null
sleep 8
adb exec-out screencap -p > screen-flight.png
dump_ui
# Free flight is airborne. The menu must be gone, and the game HUD present.
python3 - <<'PY'
import re, xml.etree.ElementTree as ET
labels=[' '.join([n.get('text',''), n.get('content-desc','')]).strip() for n in ET.parse('hp-ui.xml').iter('node')]
assert any('TAS SIM' in s or 'ALTITUDE' in s for s in labels), labels
assert not any('Selamat datang, Kapten' in s or 'Grafis 3D tidak tersedia' in s for s in labels), labels
assert any(re.fullmatch(r'[0-9][0-9., ]{3,}',s) and int(re.sub(r'\D','',s))>300 for s in labels), labels
PY
adb shell dumpsys webviewupdate | grep 'Current WebView package' || true
adb shell dumpsys activity activities |grep -m1 "id.sofiaali.skyways.hp459/" > activity.txt || true
test -s activity.txt
adb logcat -d -s chromium:E AndroidRuntime:E |tail -25
echo "PASS: Android offline WebView entered free flight; screen-flight.png records the rendered view."
