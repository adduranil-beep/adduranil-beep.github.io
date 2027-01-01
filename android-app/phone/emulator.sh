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
# WebView often returns an empty accessibility tree during WebGL rendering.
# Read the rendered pixels on this fixed 1280x800, 200 dpi test device.
capture() {
  adb exec-out screencap -p > "screen-$1.png"
  tesseract "screen-$1.png" stdout --psm 11 > "$1.txt" 2>/dev/null
}
for i in {1..20}; do
  sleep 4
  capture menu
  if grep -Eiq '(26|31) citra satelit' menu.txt && grep -iq 'Terbang bebas' menu.txt; then break; fi
done
cat menu.txt
grep -Eiq '(26|31) citra satelit' menu.txt
grep -iq 'Terbang bebas' menu.txt
grep -iq 'Tanpa internet' menu.txt
# Tap the pilot field, close the software keyboard only if it is open.
adb shell input tap 390 293
sleep 3
adb shell input text Test
sleep 3
if adb shell dumpsys input_method | grep 'mInputShown=true' >/dev/null; then
  adb shell input keyevent 4
  sleep 2
fi
capture input
cat input.txt
grep -iq 'Terbang bebas' input.txt
adb shell input tap 810 677
check_flight() {
  python3 - <<'PY'
import re
from pathlib import Path
s=Path('flight.txt').read_text().lower()
assert not re.search(r'selamat datang|terbang bebas|grafis 3d tidak tersedia|masukkan nama pilot', s)
# Fresh free flight starts around 1400 ft / 239 kt. Require flight instruments
# and airborne evidence, not just the absence of the welcome panel.
assert re.search(r'kamera|jeda|fokus|radar|mengudara|skyways|altitude|manual|hdg', s)
assert re.search(r'mengudara|\b1[., ]?[2-9]\d{2}\b|\b2[2345]\d\s*(?:kt|kts)\b', s)
PY
}
for i in {1..12}; do
  sleep 5
  capture flight
  if check_flight 2>/dev/null; then break; fi
done
cat flight.txt
check_flight
adb shell dumpsys webviewupdate | grep 'Current WebView package' || true
adb shell dumpsys activity activities |grep -m1 "id.sofiaali.skyways.hp459/" > activity.txt || true
test -s activity.txt
adb logcat -d -s chromium:E AndroidRuntime:E |tail -25
echo "PASS: Android offline WebView entered free flight; screen-flight.png records the rendered view."
