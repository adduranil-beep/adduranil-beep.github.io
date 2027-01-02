#!/usr/bin/env bash
# Build a flight-only APK. The private atlas is added separately before signing.
set -euo pipefail
cd "$(dirname "$0")/.."
out="${1:?output directory}"
mkdir -p "$out"
out="$(cd "$out" && pwd)"
w="$(mktemp -d)"
trap 'rm -rf "$w"' EXIT
bt="$ANDROID_HOME/build-tools/35.0.0"
api="$ANDROID_HOME/platforms/android-35/android.jar"
mkdir -p "$w/classes" "$w/dex"
sed -e 's/package="id.sofiaali.games"/package="id.sofiaali.skyways.hp463"/' \
    -e 's/android:name=".MainActivity"/android:name="id.sofiaali.games.MainActivity"/' \
    -e 's/android:label="[^"]*"/android:label="Skyways HP 4.67"/' \
    -e 's/android:versionCode="[0-9]*"/android:versionCode="100"/' \
    -e 's/android:versionName="[^"]*"/android:versionName="4.67"/' AndroidManifest.xml > "$w/AndroidManifest.xml"
python3 prepare_assets.py "$w/assets" --phone
"$bt/aapt2" compile --dir res -o "$w/res.zip"
"$bt/aapt2" link -I "$api" --manifest "$w/AndroidManifest.xml" --min-sdk-version 24 --target-sdk-version 35 -A "$w/assets" -0 mp3 -0 arsc -o "$w/base.apk" "$w/res.zip"
javac -source 8 -target 8 -bootclasspath "$api" -d "$w/classes" src/id/sofiaali/games/MainActivity.java
"$bt/d8" --min-api 24 --lib "$api" --output "$w/dex" $(find "$w/classes" -name '*.class')
(cd "$w/dex" && zip -q "$w/base.apk" *.dex)
"$bt/zipalign" -f -p 4 "$w/base.apk" "$out/base.apk"
"$bt/aapt2" dump badging "$out/base.apk" > "$w/manifest.txt"
grep -F "package: name='id.sofiaali.skyways.hp463' versionCode='100' versionName='4.67'" "$w/manifest.txt"
grep -F "launchable-activity: name='id.sofiaali.games.MainActivity'" "$w/manifest.txt"
python3 test_asset_routes.py "$out/base.apk"
