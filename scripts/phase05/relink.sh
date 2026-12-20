#!/usr/bin/env bash
# Offline container; reuse only objects from THIS exact clean source build.
set -euo pipefail
umask 022
export LC_ALL=C.UTF-8 TZ=UTC SOURCE_DATE_EPOCH=1780000000 HOME=/work/home
export WASM_WORK_DIR=/work/target WASM_DIST_DIR=/work/candidate/dist
export PHASE01_FLEX_INCLUDE=/work/host-tools/flex-include
export EM_CONFIG=/work/sdk/emscripten.conf EM_CACHE=/work/sdk/cache
export LILYPOND_DATADIR_NATIVE=$(find /work/native -type d -path '*/share/lilypond/2.26.0' -print -quit)
EMCC=$(find /work/sdk/wasm -name emcc -print -quit)
CLANG=$(find /work/sdk/wasm -name clang-24 -print -quit)
WASMOPT=$(find /work/sdk/wasm -name wasm-opt -print -quit)
NODE=$(find /work/sdk/node -path '*/bin/node' -print -quit)
[[ -n $EMCC && -n $CLANG && -n $WASMOPT && -n $NODE && -n $LILYPOND_DATADIR_NATIVE ]]
export PATH="$(dirname "$EMCC"):$(dirname "$CLANG"):$(dirname "$WASMOPT"):$(dirname "$NODE"):/work/host-tools/bin:/work/host/install/bin:$PATH"
mkdir /work/profiles /work/phase05-evidence
cd /work/candidate
original=/work/evidence/phase05-original-build.sh
cp build/build.sh "$original"
restore() { cp "$original" build/build.sh; }
trap restore EXIT
save_profile() {
  local name=$1
  mkdir "/work/profiles/$name"
  cp -a dist src licenses "/work/profiles/$name/"
  cp dist/{manifest.json,runtime-manifest.json,sbom-initial.json} "/work/phase05-evidence/$name/"
  (cd "/work/profiles/$name" && sha256sum dist/{lilypond.mjs,lilypond.wasm,runtime.data.bin}) > "/work/phase05-evidence/$name/assets.sha256"
}
mkdir /work/phase05-evidence/baseline
save_profile baseline
printf 'NOT RUN\n' > /work/phase05-evidence/baseline/build-status.txt
{ emcc --version; wasm-opt --version; node --version; } > /work/phase05-evidence/toolchain.txt
sha256sum "$original" > /work/phase05-evidence/original-recipe.sha256
for profile in baseline link-oz memory-128 oz-memory-128 oz-memory-128-locals; do
  evidence=/work/phase05-evidence/$profile
  mkdir -p "$evidence"
  printf 'FAIL\n' > "$evidence/build-status.txt"
  python3 /project/scripts/phase05/profiles.py "$profile" "$original" build/build.sh
  diff -u "$original" build/build.sh > "$evidence/recipe.diff" || [[ $? == 1 ]]
  # Delete both outputs first: never mistake the previous link for a successful variant.
  rm -f dist/lilypond.mjs dist/lilypond.wasm
  start=$(date +%s%N)
  if bash -x build/build.sh link > "$evidence/link.log" 2>&1 &&
      test -s dist/lilypond.mjs && test -s dist/lilypond.wasm &&
      node --input-type=module -e 'import {readFileSync} from "node:fs"; const b=readFileSync(process.argv[1]); if(!WebAssembly.validate(b)||b.includes("/work/candidate")||b.includes("/work/target")) process.exit(1)' dist/lilypond.wasm >> "$evidence/link.log" 2>&1; then
    printf '%s\n' "$(( ($(date +%s%N)-start)/1000000 ))" > "$evidence/link-ms.txt"
    python3 /project/scripts/phase01/manifest.py candidate /work/candidate
    cmp dist/runtime.data.bin /work/profiles/baseline/dist/runtime.data.bin
    cmp dist/runtime-manifest.json /work/profiles/baseline/dist/runtime-manifest.json
    if [[ $profile == baseline ]]; then
      cmp dist/lilypond.mjs /work/profiles/baseline/dist/lilypond.mjs
      cmp dist/lilypond.wasm /work/profiles/baseline/dist/lilypond.wasm
    else
      save_profile "$profile"
    fi
    printf 'PASS\n' > "$evidence/build-status.txt"
  else
    printf '%s\n' "$(( ($(date +%s%N)-start)/1000000 ))" > "$evidence/link-ms.txt"
    printf 'FAIL\n' > "$evidence/build-status.txt"
    [[ $profile != baseline ]] || exit 1
  fi
  restore
done
# Restore the immutable baseline in the original build directory.
cp -a /work/profiles/baseline/dist/. dist/
cp /work/profiles/baseline/src/dist-files.mjs src/dist-files.mjs
