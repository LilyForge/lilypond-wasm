#!/usr/bin/env bash
# Fetch the exact upstream revision to scratch; no push, no build, no checkout of a moving branch.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
readarray_compat() { python3 -c 'import json,sys; d=json.load(open(sys.argv[1]))["upstream"]; print(d["repository"]); print(d["commit"])' "$ROOT/build/dependencies.json"; }
metadata="$(readarray_compat)"
url="${metadata%%$'\n'*}"
commit="${metadata##*$'\n'}"
[[ "$commit" =~ ^[0-9a-f]{40}$ ]]
dest="$ROOT/work/sightread"
mkdir -p "$ROOT/work"
if [[ -e "$dest" || -L "$dest" ]]; then
  echo "Refusing to overwrite existing $dest; verify it manually." >&2
  exit 2
fi
mkdir "$dest"
git -C "$dest" init -q
git -C "$dest" fetch --depth=1 "$url" "$commit"
git -C "$dest" checkout --detach FETCH_HEAD
[[ "$(git -C "$dest" rev-parse HEAD)" == "$commit" ]]
echo "Pinned baseline checked out at $dest"
