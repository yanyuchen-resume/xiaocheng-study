#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
BT=${BT:-/usr/lib/android-sdk/build-tools/29.0.3}
apk=android/build/xiaocheng-study-preview-6.apk
"$BT/zipalign" -c 4 "$apk"
echo "PASS zipalign"
"$BT/apksigner" verify --verbose "$apk"
"$BT/aapt" dump badging "$apk" | grep -E '^(package:|uses-permission:|sdkVersion:|targetSdkVersion:)'
sha256sum "$apk"
python3 - "$apk" <<'PY'
from pathlib import Path
from sys import argv
from zipfile import ZipFile
with ZipFile(argv[1]) as apk:
    expected = {f'assets/{p.relative_to("dist")}': p for p in Path('dist').rglob('*') if p.is_file()}
    assert set(expected) == {k for k in apk.namelist() if k.startswith("assets/")}
    for name, p in expected.items():
        assert apk.read(name) == p.read_bytes(), name
    print('PASS embedded asset count and exact bytes',len(expected))
PY
