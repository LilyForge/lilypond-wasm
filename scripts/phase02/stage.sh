#!/usr/bin/env bash
set -euo pipefail
[[ $# == 2 ]] || { echo 'Usage: stage.sh CANDIDATE_DIR NEW_BROWSER_DIR' >&2; exit 2; }
root=$(cd "$(dirname "$0")/../.." && pwd)
[[ ! -e $2 ]] || { echo 'Destination already exists' >&2; exit 2; }
for file in manifest.json lilypond.mjs lilypond.wasm runtime.data.bin; do [[ -s $1/dist/$file ]] || { echo "Missing $file" >&2; exit 2; }; done
mkdir -p "$2/packages/compiler" "$2/dist"
cp "$1/dist/"{manifest.json,lilypond.mjs,lilypond.wasm,runtime.data.bin} "$2/dist/"
cp "$root/packages/compiler/"*.mjs "$2/packages/compiler/"
cp "$root/scripts/phase02/"{browser.html,browser.mjs} "$2/"
