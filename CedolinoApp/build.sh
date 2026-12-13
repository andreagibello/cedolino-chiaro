#!/bin/sh
# Compila l'APK senza Gradle. Su Ubuntu/Debian:
#   sudo apt install android-sdk-platform-23 aapt apksigner dalvik-exchange zipalign openjdk-17-jdk-headless
# Firma con la chiave indicata in KEYSTORE (creala una volta con keytool -genkeypair).
set -e
J=/usr/lib/android-sdk/platforms/android-23/android.jar
KEYSTORE=${KEYSTORE:-cedolino.keystore}
rm -rf build && mkdir -p build/gen build/obj build/apk
# Le spiegazioni incluse nell'app sono lo stesso file che si pubblica online
python3 -c "import json;json.load(open('conoscenze.json'))"   # deve essere JSON valido
{ printf 'window.CONOSCENZE_INCLUSE = '; cat conoscenze.json; printf ';\n'; } > assets/conoscenze-incluse.js
aapt package -f -m -J build/gen -M AndroidManifest.xml -S res -I $J
javac -source 8 -target 8 -bootclasspath $J -classpath $J -d build/obj -Xlint:-options \
  src/it/cedolino/spiegato/*.java build/gen/it/cedolino/spiegato/R.java
dalvik-exchange --dex --output=build/apk/classes.dex build/obj
aapt package -f -M AndroidManifest.xml -S res -A assets -I $J -F build/unsigned.apk
(cd build/apk && aapt add ../unsigned.apk classes.dex)
zipalign -f -p 4 build/unsigned.apk build/aligned.apk
if [ ! -f "$KEYSTORE" ]; then
  echo "Nessuna chiave ($KEYSTORE): APK compilata ma NON firmata in build/aligned.apk"
  exit 0
fi
# Password da variabile d'ambiente (GitHub Actions) oppure chiesta a voce
if [ -n "$KS_PASS" ]; then PASSARG="--ks-pass env:KS_PASS --key-pass env:KS_PASS"; else PASSARG=""; fi
apksigner sign --ks "$KEYSTORE" --ks-key-alias "${ALIAS:-cedolinochiaro}" $PASSARG --out CedolinoChiaro.apk build/aligned.apk
rm -f CedolinoChiaro.apk.idsig
echo "Pronto: CedolinoChiaro.apk"
