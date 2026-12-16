#!/usr/bin/env bash
# Run in the same pinned offline container as phase 01 smoke.
set -euo pipefail
NATIVE=$(find /work/native -path '*/bin/lilypond' -print -quit)
[[ -n $NATIVE ]]
out=/work/evidence/phase03-native
mkdir -p "$out"
cd /project/tests/phase03/fixtures/dynamic
"$NATIVE" --version | tee "$out/version.txt"
"$NATIVE" -dno-point-and-click -I . --svg -o "$out/score" scores/main.ly 2>&1 | tee "$out/compile.log"
python3 /project/scripts/phase01/validate_outputs.py --midi "$out"
test -s "$out/score.svg"
