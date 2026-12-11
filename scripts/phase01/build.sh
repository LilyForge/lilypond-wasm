#!/usr/bin/env bash
# Runs inside the pinned Linux build container, with network disabled.
set -euo pipefail
umask 022
export LC_ALL=C.UTF-8 TZ=UTC SOURCE_DATE_EPOCH=1780000000
export HOME=/work/home
# Override the distro Meson only with the separately pinned upstream zipapp.
read -r meson_version meson_digest meson_url < /project/build/phase01/meson.lock
printf "%s  %s\n" "$meson_digest" /inputs/host-tools/meson.pyz | sha256sum -c -
# Meson records its own zipapp path in Ninja's internal install commands.
# Copy into writable work storage, preserve bytes, and make it executable.
mkdir -p /work/host-tools/bin "$HOME" /work/evidence /work/host /work/target/src /work/sdk /work/native
install -m 755 /inputs/host-tools/meson.pyz /work/host-tools/bin/meson.pyz
printf "%s  %s\n" "$meson_digest" /work/host-tools/bin/meson.pyz | sha256sum -c -
ln -s meson.pyz /work/host-tools/bin/meson
export PATH=/work/host-tools/bin:$PATH
[[ $(/work/host-tools/bin/meson.pyz --version) == "$meson_version" ]]
[[ $(meson --version) == "$meson_version" ]]
meson --version
# Fail early on the actual Ninja self-invocation path, before compiling Guile.
(
  set -euo pipefail
  probe=/work/host-tools/meson-probe
  mkdir -p "$probe/src"
  printf "project('phase01-meson-probe')\ninstall_data('probe.txt', install_dir: 'share')\n" > "$probe/src/meson.build"
  printf 'phase01 meson install probe\n' > "$probe/src/probe.txt"
  meson setup "$probe/build" "$probe/src" --prefix "$probe/install" --wrap-mode=nodownload
  ninja -C "$probe/build" install
  cmp "$probe/src/probe.txt" "$probe/install/share/probe.txt"
) 2>&1 | tee /work/evidence/meson-install-probe.log
cd /project
python3 scripts/verify_phase00_lock.py
# Git's safe-directory is needed when the input checkout is mounted read-only across UID boundaries.
git config --global --add safe.directory /inputs/sightread
python3 scripts/phase01/inputs.py verify /inputs
cp /opt/phase01/host-*.tsv /opt/phase01/host-*.txt /work/evidence/
cp /inputs/host-image.txt /work/evidence/
# Copy tracked source only, not the upstream binary dist or mutable build caches.
mkdir -p /work/candidate /work/reference
( cd /inputs/sightread && git archive HEAD ) | tar -xf - -C /work/candidate
( cd /inputs/sightread && git archive HEAD ) | tar -xf - -C /work/reference
mkdir -p /work/reference/dist
cp /inputs/reference/* /work/reference/dist/
# Archive bytes have all been verified. Extract target sources separately from host Guile.
for archive in /inputs/sources/*.tar.gz /inputs/sources/*.tar.xz; do tar -xf "$archive" -C /work/target/src; done
mkdir -p /work/target/src/glib-2.82.5/subprojects/packagecache
cp /inputs/sources/pcre2-10.42.tar.bz2 /inputs/sources/pcre2_10.42-2_patch.zip /work/target/src/glib-2.82.5/subprojects/packagecache/
# The SDK is unpacked from the exact phase00 archives; no emsdk network installer.
for archive in /inputs/sdk/*.tar.xz; do
  case $(basename "$archive") in *wasm-binaries*) dest=/work/sdk/wasm;; node-*) dest=/work/sdk/node;; *) exit 2;; esac
  mkdir "$dest"; tar -xf "$archive" -C "$dest"
done
EMCC=$(find /work/sdk/wasm -name emcc -print -quit)
CLANG=$(find /work/sdk/wasm -name clang-24 -print -quit)
WASMOPT=$(find /work/sdk/wasm -name wasm-opt -print -quit)
NODE=$(find /work/sdk/node -path '*/bin/node' -print -quit)
[[ -n $EMCC && -n $CLANG && -n $WASMOPT && -n $NODE ]]
export PATH="$(dirname "$EMCC"):$(dirname "$CLANG"):$(dirname "$WASMOPT"):$(dirname "$NODE"):$PATH"
export EM_CONFIG=/work/sdk/emscripten.conf EM_CACHE=/work/sdk/cache
python3 /project/scripts/phase01/sdk_config.py "$EMCC" "$CLANG" "$WASMOPT" "$NODE"
emcc --version; wasm-opt --version; node --version
# Apply both guarded recipe adaptations and test the actual upstream scrubber
# before the expensive build. Fixed-size custom section remains valid Wasm.
python3 /project/scripts/phase01/adapt.py /work/candidate/build/build.sh /work/candidate/build/scrub-build-paths.mjs
node --input-type=module <<'JS' 2>&1 | tee /work/evidence/scrub-probe.log
import assert from 'node:assert/strict'
import { scrubBuildPaths } from '/work/candidate/build/scrub-build-paths.mjs'
const prefixes = ['/work/target', '/work/candidate']
const payload = Buffer.from(prefixes.join('\0'))
const custom = Buffer.concat([Buffer.from([1, 120]), payload])
const before = Buffer.concat([Buffer.from([0,97,115,109,1,0,0,0,0,custom.length]), custom])
assert(WebAssembly.validate(before))
const result = scrubBuildPaths(before, prefixes)
assert.equal(result.replacements, 2)
assert.equal(result.bytes.length, before.length)
assert(WebAssembly.validate(result.bytes))
for (const prefix of prefixes) assert(!result.bytes.includes(prefix))
assert(result.bytes.includes('/build/wasm'))
assert.throws(() => scrubBuildPaths(before, ['/x']), /too short/)
console.log('Wasm path scrubber probe passed')
JS
# Reproduce LilyPond's real C++ configure probe with the WASM compiler.
# Only this architecture-independent generated lexer interface is copied.
export PHASE01_FLEX_INCLUDE=/work/host-tools/flex-include
mkdir -p "$PHASE01_FLEX_INCLUDE"
install -m 644 /usr/include/FlexLexer.h "$PHASE01_FLEX_INCLUDE/FlexLexer.h"
cmp /usr/include/FlexLexer.h "$PHASE01_FLEX_INCLUDE/FlexLexer.h"
sha256sum "$PHASE01_FLEX_INCLUDE/FlexLexer.h" > /work/evidence/flex-header-sha256.txt
cat > /work/host-tools/flex-probe.cc <<'EOF'
#include <FlexLexer.h>
class yy_flex_lexer : public yyFlexLexer {
public:
  yy_flex_lexer() { yypop_buffer_state(); }
};
int main() { return 0; }
EOF
em++ -I"$PHASE01_FLEX_INCLUDE" -fwasm-exceptions -sSUPPORT_LONGJMP=wasm \
  -c /work/host-tools/flex-probe.cc -o /work/host-tools/flex-probe.o 2>&1 | tee /work/evidence/flex-wasm-probe.log
# Preserve the actual Autoconf diagnostics even if the build stops.
save_config_log() {
  local status=$?
  if [[ -f /work/target/build/lilypond/config.log ]]; then
    cp /work/target/build/lilypond/config.log /work/evidence/lilypond-config.log || true
  fi
  return "$status"
}
trap save_config_log EXIT
tar -xf /inputs/sources/guile-3.0.11.tar.gz -C /work/host
mkdir /work/host/guile-build
cd /work/host/guile-build
/work/host/guile-3.0.11/configure --prefix=/work/host/install
make -j "${JOBS:-2}"
make install
export PATH=/work/host/install/bin:$PATH
guile --version
# Verify actual executable identities before building.
# Unpack the pinned native package; data manifest is verified again after extraction.
tar -xf /inputs/native/*.tar.gz -C /work/native
DATADIR=$(find /work/native -type d -path '*/share/lilypond/2.26.0' -print -quit)
[[ -n $DATADIR ]]
python3 /project/scripts/phase01/manifest.py native "$DATADIR"
export LILYPOND_DATADIR_NATIVE="$DATADIR"
export WASM_WORK_DIR=/work/target WASM_DIST_DIR=/work/candidate/dist
# Capture every upstream step. Any required artifact missing at final link/package is a hard failure.
cd /work/candidate
for step in zlib libpng expat freetype harfbuzz libunistring libffi gc guile glib fribidi pixman fontconfig cairo pango lilypond link; do
  bash build/build.sh "$step" 2>&1 | tee "/work/evidence/$step.log"
done
# Verify the linked module after path scrubbing, before executing it.
node --input-type=module -e 'import { readFileSync } from "node:fs"; import assert from "node:assert/strict"; const wasm=readFileSync(process.argv[1]); assert(WebAssembly.validate(wasm), "invalid linked Wasm"); for (const prefix of ["/work/candidate","/work/target"]) assert(!wasm.includes(prefix), "unscrubbed path: "+prefix); console.log("Validated linked and scrubbed Wasm:", wasm.length, "bytes")' "$WASM_DIST_DIR/lilypond.wasm" 2>&1 | tee /work/evidence/wasm-validation.log
node build/package-runtime.mjs "$DATADIR" 2>&1 | tee /work/evidence/data.log
node build/package-licenses.mjs 2>&1 | tee /work/evidence/notices.log
python3 /project/scripts/phase01/manifest.py candidate /work/candidate
# Installed native generators and target sysroot evidence (not a link-complete SBOM).
python3 /project/scripts/phase01/manifest.py inventory /work/target/prefix /work/evidence/target-inventory.json
python3 /project/scripts/phase01/manifest.py inventory /work/host/install /work/evidence/host-inventory.json
python3 /project/scripts/phase01/manifest.py inventory /work/sdk/cache /work/evidence/sdk-cache-inventory.json
