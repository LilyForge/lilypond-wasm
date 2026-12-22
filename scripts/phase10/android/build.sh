#!/usr/bin/env bash
# Build the WebView test host from a staged site. Local SDK tools only; debug-signed, never published.
#   build.sh SITE OUTDIR        (SITE = output of scripts/phase10/build.py)
set -euo pipefail
site=$1
out=$2
here=$(cd "$(dirname "$0")" && pwd)
sdk=${ANDROID_HOME:-$HOME/Library/Android/sdk}
tools=$sdk/build-tools/${BUILD_TOOLS:-36.1.0}
platform=$(ls -d "$sdk"/platforms/android-* | tail -1)/android.jar
java_home=${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}
export JAVA_HOME=$java_home PATH="$java_home/bin:$PATH"
rm -rf "$out"
mkdir -p "$out/classes" "$out/assets"
cp -R "$site" "$out/assets/site"
"$tools/aapt2" link -I "$platform" --manifest "$here/AndroidManifest.xml" -A "$out/assets" -o "$out/unsigned.apk"
javac --release 8 -cp "$platform" -d "$out/classes" "$here/MainActivity.java"
"$tools/d8" --min-api 24 --lib "$platform" --output "$out" "$out"/classes/org/lilyforge/phase10harness/*.class
(cd "$out" && zip -q unsigned.apk classes.dex)
"$tools/zipalign" -f 4 "$out/unsigned.apk" "$out/aligned.apk"
keytool -genkeypair -keystore "$out/debug.keystore" -storepass android -keypass android -alias debug \
  -keyalg RSA -keysize 2048 -validity 30 -dname "CN=phase10 debug" >/dev/null 2>&1
"$tools/apksigner" sign --ks "$out/debug.keystore" --ks-pass pass:android --out "$out/phase10harness.apk" "$out/aligned.apk"
"$tools/apksigner" verify "$out/phase10harness.apk"
rm -rf "$out/unsigned.apk" "$out/aligned.apk" "$out/assets" "$out/classes"
ls -l "$out/phase10harness.apk"
shasum -a 256 "$out/phase10harness.apk"
