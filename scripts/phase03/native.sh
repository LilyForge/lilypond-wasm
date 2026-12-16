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

# Native oracle for original binary resources, Scheme helper, pages and bookpart.
project="$out/resources-project"
python3 /project/scripts/phase03/prepare_resources.py "$project"
mkdir -p "$out/resources-svg" "$out/resources-pdf"
cd "$project"
"$NATIVE" -dno-point-and-click -I . --svg -o "$out/resources-svg/score" main.ly 2>&1 | tee "$out/resources-svg/compile.log"
"$NATIVE" -dno-point-and-click -I . -dbackend=cairo --pdf -o "$out/resources-pdf/score" main.ly 2>&1 | tee "$out/resources-pdf/compile.log"
python3 /project/scripts/phase03/resource_oracle.py "$out"
