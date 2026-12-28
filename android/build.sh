#!/bin/sh
# 手工构建 WebView 壳 APK（无 Gradle）。
# 依赖：aapt2 / apksigner / zipalign / d8(r8.jar) / android.jar / JDK。
set -e
BT=${BT:-/usr/lib/android-sdk/build-tools/29.0.3}
AJ=${AJ:-/root/.mv-tools/android.jar}
R8=${R8:-/root/.mv-tools/r8.jar}
JAVAC=${JAVAC:-javac}
KS=${KS:-$HOME/.keys/xiaocheng-study.jks}
PASSFILE=${PASSFILE:-$HOME/.keys/xiaocheng-study.pass}

rm -rf build && mkdir -p build/classes build/gen
$BT/aapt2 compile --dir res -o build/res.zip
$BT/aapt2 link -I "$AJ" --manifest AndroidManifest.xml -o build/app.apk build/res.zip --java build/gen
$JAVAC --release 8 -nowarn -classpath "$AJ" -d build/classes src/com/yanyuchen/xiaochengstudy/MainActivity.java
java -cp "$R8" com.android.tools.r8.D8 --lib "$AJ" --min-api 24 --output build build/classes/com/yanyuchen/xiaochengstudy/*.class
python3 - <<'PY'
import zipfile, shutil
shutil.copy('build/app.apk','build/unsigned.apk')
with zipfile.ZipFile('build/unsigned.apk','a',zipfile.ZIP_DEFLATED) as z:
    z.write('build/classes.dex','classes.dex')
PY
$BT/zipalign -f 4 build/unsigned.apk build/aligned.apk
$BT/apksigner sign --ks "$KS" --ks-key-alias xiaocheng \
  --ks-pass "pass:$(cat "$PASSFILE")" --key-pass "pass:$(cat "$PASSFILE")" \
  --out build/xiaocheng-study-v0.1.0-alpha.apk build/aligned.apk
echo "done: build/xiaocheng-study-v0.1.0-alpha.apk"
