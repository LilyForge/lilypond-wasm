#!/usr/bin/env bash
set -euo pipefail
stage=$1
evidence=$2
mkdir -p "$evidence"
for i in 0 1 2 3 4; do
  if (( i % 2 == 0 )); then order=(candidate reference); else order=(reference candidate); fi
  for engine in "${order[@]}"; do
    python3 scripts/phase01/browser_test.py "$stage" "$evidence/$engine-$i" --cache --query "mode=startup&engine=$engine&trial=$i"
  done
done
