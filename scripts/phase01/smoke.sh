#!/usr/bin/env bash
set -euo pipefail
NODE=$(find /work/sdk/node -path '*/bin/node' -print -quit)
[[ -n $NODE ]]
for engine in candidate reference; do
  "$NODE" /project/scripts/phase01/smoke-node.mjs "/work/$engine" /project/tests/phase01 "/work/evidence/smoke-$engine"
  python3 /project/scripts/phase01/validate_outputs.py "/work/evidence/smoke-$engine"
done
# Native reference: official executable, not an alleged independent native source build.
NATIVE=$(find /work/native -path '*/bin/lilypond' -print -quit)
[[ -n $NATIVE ]]
"$NATIVE" --version
cd /project/tests/phase01
for format in svg pdf midi; do
  out="/work/evidence/smoke-native/$format"; mkdir -p "$out"
  case $format in svg) args=(--svg);; pdf) args=(-dbackend=cairo --pdf);; midi) args=(-dbackend=svg --svg -dno-print-pages);; esac
  "$NATIVE" -dno-point-and-click -I nested "${args[@]}" -o "$out/score" score.ly 2>&1 | tee "$out/log.txt"
done
python3 /project/scripts/phase01/validate_outputs.py /work/evidence/smoke-native
python3 /project/scripts/phase01/validate_outputs.py --midi /work/evidence/smoke-native/midi
if "$NATIVE" -o /work/evidence/smoke-native/broken broken.ly > /work/evidence/smoke-native/broken.log 2>&1; then echo 'Expected native syntax failure' >&2; exit 1; fi
# Browser staging contains only static assets and original smoke fixtures.
mkdir -p /work/browser
cp -a /work/candidate/src /work/candidate/dist /work/browser/
cp -a /project/tests/phase01 /work/browser/fixtures
cp /project/scripts/phase01/{browser.html,browser.mjs,smoke-core.mjs} /work/browser/
