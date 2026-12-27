#!/bin/bash
# Compila o APK da Jarves sem Gradle: aapt2 + javac + d8 + zipalign + apksigner.
# Precisa de JDK 17 e Android SDK (platforms;android-34 + build-tools;34.0.0).
# Uso: JAVA_HOME=... ANDROID_HOME=... ./compilar-apk.sh [saida.apk]
set -euo pipefail
cd "$(dirname "$0")"
JAVA_HOME="${JAVA_HOME:-$HOME/workspace/android-kit/jdk-17.0.21.1+2}"
ANDROID_HOME="${ANDROID_HOME:-$HOME/workspace/android-kit/sdk}"
export PATH="$JAVA_HOME/bin:$PATH"
BT="$ANDROID_HOME/build-tools/34.0.0"
AJAR="$ANDROID_HOME/platforms/android-34/android.jar"
SAIDA="${1:-jarves.apk}"
KS="${JARVES_KEYSTORE:-$HOME/workspace/goals/minha-ia-no-render-gemini-com-comandos-do-muse/hidden_files/jarves-debug.keystore}"
BUILD="$(mktemp -d)"
trap 'rm -rf "$BUILD"' EXIT

if [ ! -f app/src/main/res/drawable/ic_launcher.png ]; then
  mkdir -p app/src/main/res/drawable
  curl -s -o app/src/main/res/drawable/ic_launcher.png https://jarves-ia.onrender.com/icon-512.png
fi
"$BT/aapt2" compile --dir app/src/main/res -o "$BUILD/res.zip"
"$BT/aapt2" link -o "$BUILD/sem-dex.apk" -I "$AJAR" \
  --manifest app/src/main/AndroidManifest.xml "$BUILD/res.zip"
mkdir -p "$BUILD/classes" "$BUILD/dex"
"$JAVA_HOME/bin/javac" -source 8 -target 8 -encoding UTF-8 -classpath "$AJAR" \
  -d "$BUILD/classes" app/src/main/java/com/jarves/ia/*.java
"$BT/d8" --lib "$AJAR" --output "$BUILD/dex" $(find "$BUILD/classes" -name '*.class')
cp "$BUILD/sem-dex.apk" "$BUILD/com-dex.apk"
python3 - "$BUILD/com-dex.apk" "$BUILD/dex/classes.dex" <<'PY'
import sys, zipfile
with zipfile.ZipFile(sys.argv[1], 'a', zipfile.ZIP_DEFLATED) as z:
    z.write(sys.argv[2], 'classes.dex')
PY
"$BT/zipalign" -f 4 "$BUILD/com-dex.apk" "$BUILD/alinhado.apk"
if [ ! -f "$KS" ]; then
  mkdir -p "$(dirname "$KS")"
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$KS" -storepass android \
    -alias jarves -keypass android -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Jarves, O=Senhor Chefe, C=BR" >/dev/null 2>&1
fi
"$BT/apksigner" sign --ks "$KS" --ks-pass pass:android --key-pass pass:android \
  --out "$SAIDA" "$BUILD/alinhado.apk"
"$BT/apksigner" verify "$SAIDA"
"$BT/aapt2" dump badging "$SAIDA" > "$BUILD/badging.txt"
sed -n '1,4p' "$BUILD/badging.txt"
echo "APK pronto: $SAIDA"
