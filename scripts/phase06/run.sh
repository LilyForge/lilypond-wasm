#!/usr/bin/env bash
set -euo pipefail
run=${1:?phase05 run directory}
stage="$run/phase06-browser"
out="$run/phase06-evidence"
mkdir -p "$out"
bash scripts/phase02/stage.sh "$run/profiles/oz-memory-128" "$stage"
cp scripts/phase06/browser.mjs "$stage/browser.mjs"
cp scripts/phase04/measure.mjs "$stage/"
cp -a tests/phase04 "$stage/corpus"
for p in baseline oz-memory-128; do
  test "$(cat "$run/phase05-evidence/$p/build-status.txt")" = PASS
  test "$(cat "$run/phase05-evidence/$p/corpus-status.txt")" = PASS
  mkdir -p "$stage/profiles/$p"
  cp -a "$run/profiles/$p/dist" "$stage/profiles/$p/"
done
rm -rf "$stage/dist"
python3 scripts/phase01/browser_test.py "$stage" "$out" --timeout 3600 --cache
