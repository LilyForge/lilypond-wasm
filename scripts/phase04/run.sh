#!/usr/bin/env bash
set -euo pipefail
out=/work/evidence/phase04
mkdir -p "$out"
native=$(find /work/native -path '*/bin/lilypond' -print -quit)
node=$(find /work/sdk/node -path '*/bin/node' -print -quit)
[[ -n "$native" && -n "$node" ]]
"$native" --version > "$out/native-version.txt"
"$node" --version > "$out/node-version.txt"
uname -a > "$out/os.txt"
cat /etc/os-release >> "$out/os.txt"
lscpu > "$out/cpu.txt"
cat /proc/meminfo > "$out/memory.txt"
cp /work/evidence/cache-provenance.json "$out/engine-provenance.json"
(cd /project/tests/phase04 && find . -type f -print0 | sort -z | xargs -0 sha256sum) > "$out/corpus.sha256"
(cd /work && sha256sum candidate/dist/{lilypond.mjs,lilypond.wasm,runtime.data.bin} reference/dist/{lilypond.mjs,lilypond.wasm,runtime.data.bin}) > "$out/engines.sha256"
python3 /project/scripts/phase04/native.py "$native" /project/tests/phase04 "$out"
"$node" /project/scripts/phase04/run-node.mjs /work /project/tests/phase04 "$out"
