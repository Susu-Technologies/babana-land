#!/usr/bin/env bash
# Construit l'APK Android de Banana Land – Mvog-Mbi (WebView + fichiers du prototype web).
# Sans Gradle : aapt2 + javac + d8 + zipalign + apksigner du SDK Android.
# Usage : bash build.sh   (depuis prototypes/mvog-mbi/android)
set -euo pipefail
cd "$(dirname "$0")"
SDK="${ANDROID_SDK_ROOT:-${LOCALAPPDATA:-$HOME/AppData/Local}/Android/Sdk}"
BT="$SDK/build-tools/$(ls "$SDK/build-tools" | sort -V | tail -1)"
JAR="$SDK/platforms/$(ls "$SDK/platforms" | sort -V | tail -1)/android.jar"
JDK="${JAVA_HOME:-/c/Program Files/Java/jdk-21}"
KS="${KEYSTORE:-$APPDATA/Godot/debug.keystore}"
OUT=build; W=$OUT/assets/www
rm -rf "$OUT/assets" "$OUT/res" "$OUT/classes" "$OUT/dex" "$OUT"/*.apk
mkdir -p "$W/models" "$OUT/res" "$OUT/classes" "$OUT/dex"

# 1. three.js r149 en local (le jeu marche sans internet)
U=https://cdn.jsdelivr.net/npm/three@0.149.0
mkdir -p "$OUT/lib/jsm/loaders" "$OUT/lib/jsm/utils"
for f in build/three.module.js examples/jsm/loaders/GLTFLoader.js examples/jsm/utils/SkeletonUtils.js examples/jsm/utils/BufferGeometryUtils.js; do
  dst="$OUT/lib/${f#*/}"; [ "${f%%/*}" = build ] && dst="$OUT/lib/three.module.js"
  [ -s "$dst" ] || curl -sfL -o "$dst" "$U/$f"
done
cp -r "$OUT/lib" "$W/lib"

# 2. fichiers du jeu (index.html réécrit pour pointer sur lib/)
sed -e "s#https://cdn.jsdelivr.net/npm/three@0.149.0/build/three.module.js#./lib/three.module.js#" \
    -e "s#https://cdn.jsdelivr.net/npm/three@0.149.0/examples/jsm/#./lib/jsm/#g" ../index.html > "$W/index.html"
cp ../mvog.js ../mvog-data.js "$W/"
cp ../models/*.glb "$W/models/"

# 3. ressources, manifeste, code Java, dex
"$BT/aapt2" compile --dir res -o "$OUT/res/res.zip"
"$BT/aapt2" link -o "$OUT/base.apk" -I "$JAR" --manifest AndroidManifest.xml -A "$OUT/assets" "$OUT/res/res.zip" \
  --min-sdk-version 24 --target-sdk-version 35 -0 glb
"$JDK/bin/javac" -nowarn -source 8 -target 8 -bootclasspath "$JAR" -d "$OUT/classes" $(find src -name '*.java')
"$BT/d8.bat" --lib "$JAR" --min-api 24 --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
python - "$OUT/base.apk" "$OUT/dex/classes.dex" <<'EOF'
import sys, zipfile, os
src, dex = sys.argv[1], sys.argv[2]; tmp = src + '.tmp'
with zipfile.ZipFile(src) as zi, zipfile.ZipFile(tmp, 'w') as zo:
    for e in zi.infolist():
        ne = zipfile.ZipInfo(e.filename, date_time=(2026, 1, 1, 0, 0, 0)); ne.compress_type = e.compress_type
        zo.writestr(ne, zi.read(e.filename))
    ne = zipfile.ZipInfo('classes.dex', date_time=(2026, 1, 1, 0, 0, 0)); ne.compress_type = zipfile.ZIP_DEFLATED
    zo.writestr(ne, open(dex, 'rb').read())
os.replace(tmp, src)
EOF

# 4. alignement + signature (clé de debug Godot)
"$BT/zipalign" -f -p 4 "$OUT/base.apk" "$OUT/aligned.apk"
"$BT/apksigner.bat" sign --ks "$KS" --ks-pass pass:android --ks-key-alias androiddebugkey --key-pass pass:android \
  --out "$OUT/BananaLand-MvogMbi.apk" "$OUT/aligned.apk"
"$BT/apksigner.bat" verify "$OUT/BananaLand-MvogMbi.apk" && ls -la "$OUT/BananaLand-MvogMbi.apk"
