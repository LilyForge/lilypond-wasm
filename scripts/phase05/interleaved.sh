#!/usr/bin/env bash
set -euo pipefail
run=${1:?source build}
stage=$run/browser-interleaved
mkdir "$stage" "$stage/profiles"
cp scripts/phase02/browser.html "$stage/"
cp scripts/phase05/warm.mjs "$stage/browser.mjs"
cp scripts/phase04/measure.mjs "$stage/"
mkdir -p "$stage/packages/compiler"
cp packages/compiler/*.mjs "$stage/packages/compiler/"
cp -a tests/phase04 "$stage/corpus"
profiles=()
for p in baseline link-oz memory-128 oz-memory-128; do
  if [[ $(cat "$run/phase05-evidence/$p/browser-status.txt" 2>/dev/null || true) == PASS ]]; then
    profiles+=("$p")
    mkdir "$stage/profiles/$p"
    cp -a "$run/profiles/$p/dist" "$stage/profiles/$p/"
  fi
done
python3 -c 'import json,sys; print(json.dumps(sys.argv[1:]))' "${profiles[@]}" > "$stage/profiles.json"
python3 scripts/phase01/browser_test.py "$stage" "$run/phase05-evidence/interleaved" --timeout 2400
