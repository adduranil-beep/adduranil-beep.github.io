#!/usr/bin/env bash
set -euo pipefail
# Requires aapt2, d8, zipalign, apksigner, Android API 35 android.jar, Java,
# FFmpeg, and Eclipse ECJ compiler. Paths explicitly passed to avoid shared toolchain changes.
: "${ANDROID_BUILD_TOOLS:?Set path to Android build-tools}"
: "${ANDROID_JAR:?Set path to Android API 35 android.jar}"
: "${ECJ_JAR:?Set path to ECJ compiler jar}"
: "${SOFIA_SIGNING_KEY:?Set private APK keystore path}"
: "${SOFIA_KEYSTORE_PASSWORD_FILE:?Set path to private file containing keystore password}"
DIR="$(cd "$(dirname "$0")" && pwd)"
OUT="${1:-$DIR/out}"
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/assets" "$WORK/classes" "$WORK/dex"
MANIFEST="$DIR/AndroidManifest.xml"
APK_NAME="Sofia-Ali-v4.58.apk"
# A temporary signing key must never impersonate the installed production app.
# The test package has separate app storage and can coexist with the original.
if [[ "${SOFIA_TEST_BUILD:-0}" == "1" ]]; then
    MANIFEST="$WORK/AndroidManifest.xml"
    python3 - "$DIR/AndroidManifest.xml" "$MANIFEST" <<'PYMANIFEST'
from pathlib import Path
import sys
s=Path(sys.argv[1]).read_text(encoding="utf-8")
for old,new in (
    ('package="id.sofiaali.games"', 'package="id.sofiaali.games.test"'),
    ('android:name=".MainActivity"', 'android:name="id.sofiaali.games.MainActivity"'),
    ('android:label="Sofia &amp; Ali"', 'android:label="Sofia &amp; Ali (UJI)"'),
):
    if s.count(old)!=1: raise SystemExit("Test manifest anchor missing: "+old)
    s=s.replace(old,new,1)
Path(sys.argv[2]).write_text(s,encoding="utf-8")
PYMANIFEST
    APK_NAME="Sofia-Ali-v4.58-UJI.apk"
fi
python3 "$DIR/prepare_assets.py" "$WORK/assets"
"$ANDROID_BUILD_TOOLS/aapt2" compile --dir "$DIR/res" -o "$WORK/res.zip"
"$ANDROID_BUILD_TOOLS/aapt2" link -I "$ANDROID_JAR" --manifest "$MANIFEST" --min-sdk-version 24 --target-sdk-version 35 -A "$WORK/assets" -0 mp3 -0 arsc -o "$WORK/unsigned.apk" "$WORK/res.zip"
java -jar "$ECJ_JAR" -source 1.8 -target 1.8 -proc:none -bootclasspath "$ANDROID_JAR" -d "$WORK/classes" "$DIR/src/id/sofiaali/games/MainActivity.java"
"$ANDROID_BUILD_TOOLS/d8" --min-api 24 --lib "$ANDROID_JAR" --output "$WORK/dex" $(find "$WORK/classes" -type f -name '*.class')
python3 - "$WORK" <<'PY'
from pathlib import Path
import sys,zipfile
w=Path(sys.argv[1])
with zipfile.ZipFile(w/"unsigned.apk","a",compression=zipfile.ZIP_DEFLATED) as archive:
    for p in sorted((w/"dex").glob("*.dex")):
        archive.write(p,p.name)
PY
"$ANDROID_BUILD_TOOLS/zipalign" -f -p 4 "$WORK/unsigned.apk" "$WORK/aligned.apk"
"$ANDROID_BUILD_TOOLS/apksigner" sign --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --ks "$SOFIA_SIGNING_KEY" --ks-key-alias sofia-ali --ks-pass "file:$SOFIA_KEYSTORE_PASSWORD_FILE" --out "$OUT/$APK_NAME" "$WORK/aligned.apk"
"$ANDROID_BUILD_TOOLS/apksigner" verify --verbose --print-certs "$OUT/$APK_NAME"
"$ANDROID_BUILD_TOOLS/zipalign" -c -v 4 "$OUT/$APK_NAME" | tail -n 1

# Do not publish an APK with packaged assets that Android WebView would reject.
python3 "$DIR/test_asset_routes.py" "$OUT/$APK_NAME"
