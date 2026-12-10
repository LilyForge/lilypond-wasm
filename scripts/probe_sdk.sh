#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
WORK="$ROOT/work/sdk-probe"
EVIDENCE="$ROOT/work/provenance-evidence"
mkdir -p "$WORK" "$EVIDENCE"
exec > >(tee "$EVIDENCE/sdk.log") 2>&1
readarray -t pins < <(python3 - <<'PY'
import json
s=json.load(open('build/provenance/candidate.json'))['sdk']
for k in ('repository','commit','version','tagsBlob','manifestBlob','release'): print(s[k])
PY
)
if [[ -e "$WORK/emsdk" ]]; then echo 'Use a fresh scratch directory for the SDK probe' >&2; exit 1; fi
git init -q "$WORK/emsdk"
git -C "$WORK/emsdk" fetch --depth 1 "${pins[0]}" "${pins[1]}"
git -C "$WORK/emsdk" checkout -q --detach FETCH_HEAD
cd "$WORK/emsdk"
test "$(git rev-parse HEAD)" = "${pins[1]}"
test "$(git hash-object emscripten-releases-tags.json)" = "${pins[3]}"
test "$(git hash-object emsdk_manifest.json)" = "${pins[4]}"
python3 - "${pins[2]}" "${pins[5]}" <<'PY'
import json,sys
assert json.load(open('emscripten-releases-tags.json'))['releases'][sys.argv[1]] == sys.argv[2]
PY
# Install only the pinned SDK candidate, not latest; the downloaded SDK is not yet a full lock.
export EMSDK_KEEP_DOWNLOADS=1
./emsdk install "${pins[2]}"
./emsdk activate "${pins[2]}"
# emsdk_env.sh is maintained upstream and not guaranteed nounset-clean.
set +u
source ./emsdk_env.sh
set -u
# emsdk activates emcc but does not put its internal LLVM/Binaryen bin directory on PATH.
export PATH="$PWD/upstream/bin:$PATH"
SDK_NODE="${EMSDK_NODE:?missing SDK Node}"
test -x "$SDK_NODE"
test -x "$PWD/upstream/bin/wasm-opt"
emcc --version
em++ --version
"$PWD/upstream/bin/wasm-opt" --version
"$PWD/upstream/bin/clang" --version
"$SDK_NODE" --version
# Verify exact flags needed by the reference link and real execution of both mechanisms.
em++ "$ROOT/tests/fixtures/sdk-exceptions.cpp" -O2 -g2 -fwasm-exceptions -sSUPPORT_LONGJMP=wasm \
  -sBINARYEN_EXTRA_PASSES=--spill-pointers -sEMULATE_FUNCTION_POINTER_CASTS=1 \
  -sSTACK_SIZE=32MB -sINITIAL_MEMORY=256MB -sALLOW_MEMORY_GROWTH=1 -sMAXIMUM_MEMORY=4GB \
  -sENVIRONMENT=node -sEXIT_RUNTIME=1 -o "$WORK/probe.js"
"$SDK_NODE" "$WORK/probe.js"
# Record selected binaries and generated sysroot/archive bytes, not a claim of full reproducibility.
python3 - "$EVIDENCE" "$SDK_NODE" <<'PY'
import hashlib,json, pathlib,shutil,sys
out=pathlib.Path(sys.argv[1]); root=pathlib.Path.cwd(); rows=[]
paths=[pathlib.Path(shutil.which(n)).resolve() for n in ('emcc','em++','wasm-opt','clang')]
paths.append(pathlib.Path(sys.argv[2]).resolve())
downloads = [p for p in (root/'downloads').rglob('*') if p.is_file()]
expected = {'node-v24.19.0-linux-x64.tar.xz', 'f04ea239d533260dd1db760dd2d668d5f9a88d6b-wasm-binaries.tar.xz'}
if not expected.issubset({p.name for p in downloads}):
    raise SystemExit('Missing retained SDK archives: cannot create lock')
paths += downloads
for p in sorted(set(paths)):
    with p.open('rb') as f: rows.append({'path':str(p.relative_to(root)) if p.is_relative_to(root) else str(p),'sha256':hashlib.file_digest(f,'sha256').hexdigest(),'bytes':p.stat().st_size})
(out/'sdk-observed.json').write_text(json.dumps({'status':'FLAG_PROBE_PASS','files':rows},indent=2)+'\n')
# Inventory SDK license candidates (not a legal-compliance claim).
notices=[]
for p in sorted((root/'upstream').rglob('*')):
    if not p.is_file() or p.is_symlink() or not p.name.lower().startswith(('license','licence','copying','copyright','notice')): continue
    with p.open('rb') as f: notices.append({'path':str(p.relative_to(root)),'sha256':hashlib.file_digest(f,'sha256').hexdigest(),'bytes':p.stat().st_size})
(out/'sdk-license-index.json').write_text(json.dumps(notices,indent=2)+'\n')
PY
