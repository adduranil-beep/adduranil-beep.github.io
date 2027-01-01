#!/usr/bin/env bash
# Ephemeral emulator. No accounts, no Dropbox data, no production certificate.
set -euo pipefail
cd "$RUNNER_TEMP"
tools="$ANDROID_HOME/cmdline-tools/latest/bin"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
sys="system-images;android-33;google_apis;x86_64"
"$tools/sdkmanager" "emulator" "platform-tools" "$sys" "build-tools;35.0.0" >/dev/null
signer="$ANDROID_HOME/build-tools/35.0.0/apksigner"
echo no | "$tools/avdmanager" create avd --name hp --package "$sys" --force
sudo chown "$(id -u)" /dev/kvm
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
adb shell wm size 800x1280
adb shell wm density 260
adb shell input keyevent 82
adb shell cmd connectivity airplane-mode enable
adb shell settings get global airplane_mode_on | grep 1
adb install -t trial.apk
adb shell am start -W -n id.sofiaali.skyways.hp459/id.sofiaali.games.MainActivity
sleep 3
adb exec-out screencap -p > screen-launcher.png
adb shell uiautomator dump /sdcard/start.xml
adb pull /sdcard/start.xml .
read -r x y < <(python3 - <<'PY'
import xml.etree.ElementTree as ET,re
for node in ET.parse("start.xml").iter("node"):
    if node.get("text","").lower()=="terbang offline":
        x,y,u,v=map(int,re.findall(r'\d+',node.get("bounds")))
        print((x+u)//2,(y+v)//2)
        break
PY
)
adb shell input tap "$x" "$y"
sleep 30
adb exec-out screencap -p > screen-menu.png
adb shell dumpsys webviewupdate | grep 'Current WebView package' || true
adb shell dumpsys activity activities |grep -m1 "id.sofiaali.skyways.hp459/" > activity.txt || true
test -s activity.txt
adb logcat -d -s chromium:E AndroidRuntime:E |tail -25
