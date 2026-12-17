#!/usr/bin/env bash
# Offline container. Baseline native parity uses unchanged phase04 comparator and review.
set -euo pipefail
p=${1:?profile}; case "$p" in baseline|link-o3|link-oz|memory-128|oz-memory-128) ;; *) exit 2;; esac
out=/work/phase05-evidence/$p/corpus
mkdir "$out"
view=/work/phase05-view-$p
mkdir "$view"
ln -s "/work/profiles/$p" "$view/candidate"
ln -s /work/reference "$view/reference"
native=$(find /work/native -path '*/bin/lilypond' -print -quit)
node=$(find /work/sdk/node -path '*/bin/node' -print -quit)
[[ -n $native && -n $node ]]
"$native" --version > "$out/native-version.txt"
"$node" --version > "$out/node-version.txt"
(cd /project/tests/phase04 && find . -type f -print0 | sort -z | xargs -0 sha256sum) > "$out/corpus.sha256"
(cd "$view" && sha256sum candidate/dist/{lilypond.mjs,lilypond.wasm,runtime.data.bin} reference/dist/{lilypond.mjs,lilypond.wasm,runtime.data.bin}) > "$out/engines.sha256"
if [[ $p == baseline ]]; then
  python3 /project/scripts/phase04/native.py "$native" /project/tests/phase04 "$out"
  python3 -c 'import json,sys; print(json.dumps({"hostImageId":open(sys.argv[1]).read().strip(),"mode":"clean-source-phase05"}))' /inputs/host-image.txt > "$out/engine-provenance.json"
else
  cp -a /work/phase05-evidence/baseline/corpus/native "$out/native"
fi
"$node" /project/scripts/phase01/smoke-node.mjs "$view/candidate" /project/tests/phase01 "$out/smoke"
python3 /project/scripts/phase01/validate_outputs.py "$out/smoke"
"$node" /project/scripts/phase04/run-node.mjs "$view" /project/tests/phase04 "$out"
if [[ $p == baseline ]]; then
  python3 /project/scripts/phase04/compare.py /project/tests/phase04 "$out" --reviewed-baseline /project/benchmarks/results/49837115042/reviewed-deviations.json
else
  python3 /project/scripts/phase05/equivalence.py /project/tests/phase04 /work/phase05-evidence/baseline/corpus "$out"
fi
