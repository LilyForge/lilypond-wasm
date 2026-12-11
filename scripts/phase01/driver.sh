#!/usr/bin/env bash
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
cd "$ROOT"
CACHE="$ROOT/work/phase01-inputs"
OUT="$ROOT/work/phase01-runs"
IMAGE=lilyforge-phase01:local
[[ -f build/provenance/phase00-lock.json ]] || { echo 'Run from the LilyForge/lilypond-wasm checkout' >&2; exit 2; }
# The recipe digest labels the image and changes on every provisioning recipe edit.
recipe_digest() {
  sha256sum build/phase01/Dockerfile build/phase01/provision-apt.sh | sha256sum | cut -d ' ' -f1
}
fetch_inputs() {
  python3 scripts/verify_phase00_lock.py
  python3 scripts/phase01/inputs.py fetch "$CACHE"
  read -r version digest url < build/phase01/meson.lock
  mkdir -p "$CACHE/host-tools"
  local target="$CACHE/host-tools/meson.pyz"
  if [[ ! -f $target ]]; then
    curl --disable --fail --location --silent --show-error --proto "=https" --proto-redir "=https" --retry 3 --max-time 180 -o "$target.partial" "$url"
    printf "%s  %s\n" "$digest" "$target.partial" | sha256sum -c -
    mv "$target.partial" "$target"
  fi
  printf "%s  %s\n" "$digest" "$target" | sha256sum -c -
  [[ $(python3 "$target" --version) == "$version" ]]
}
validate_host() {
  local expected=$1 actual
  actual=$(docker image inspect "$IMAGE" --format '{{.Os}}/{{.Architecture}} {{index .Config.Labels "org.lilyforge.phase01.recipe"}}')
  [[ $actual == "linux/amd64 $expected" ]] || { echo "Host image recipe/platform mismatch: $actual" >&2; return 1; }
  docker run --rm --platform linux/amd64 --network none --read-only --cap-drop ALL \
    --security-opt no-new-privileges "$IMAGE" bash -euo pipefail -c '
      test -s /etc/ssl/certs/ca-certificates.crt
      test -s /opt/phase01/host-packages.tsv
      test -r /usr/include/FlexLexer.h
      dpkg-query -S /usr/include/FlexLexer.h
      printf "#include <FlexLexer.h>\\n" | g++ -x c++ -fsyntax-only -
      dpkg-query -W -f="\${Package}\\t\${Version}\\t\${Architecture}\\n" | LC_ALL=C sort | cmp - /opt/phase01/host-packages.tsv
      for tool in gcc g++ make git curl python3 meson ninja cmake autoconf automake libtoolize pkg-config bison flex patch perl makeinfo gettext gperf xz unzip file pdfinfo; do
        command -v "$tool" >/dev/null
      done
    '
}
provision_host() {
  mkdir -p "$CACHE" "$OUT"
  rm -f "$CACHE/host-image.txt"
  local recipe ca_bundle cache_dir expected_id actual_id locked_id lock_file
  lock_file="$ROOT/build/provenance/phase01-host-lock.json"
  locked_id=""
  if [[ -f $lock_file ]]; then
    locked_id=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["imageId"])' "$lock_file")
    [[ $locked_id =~ ^sha256:[0-9a-f]{64}$ ]] || return 1
  fi
  recipe=$(recipe_digest)
  cache_dir="$ROOT/work/phase01-host-cache"
  if [[ ${PHASE01_RESTORE_HOST_CACHE:-false} == true ]]; then
    echo "Checking exact-key trusted-main host image cache"
    (cd "$cache_dir" && sha256sum -c image.tar.gz.sha256)
    expected_id=$(cat "$cache_dir/image.id")
    [[ $expected_id =~ ^sha256:[0-9a-f]{64}$ ]]
    gzip -dc "$cache_dir/image.tar.gz" | docker load
    actual_id=$(docker image inspect "$IMAGE" --format '{{.Id}}')
    [[ $actual_id == "$expected_id" ]] || { echo 'Cached host image ID mismatch' >&2; return 1; }
  elif [[ -n $locked_id ]]; then
    # A committed lock must never silently resolve current mirror packages.
    docker image inspect "$locked_id" >/dev/null || { echo "Locked host image unavailable; restore its exact archive" >&2; return 1; }
    docker tag "$locked_id" "$IMAGE"
  else
    # A trust input, not a package dependency or an image layer. Never disable TLS.
    ca_bundle=${PHASE01_CA_BUNDLE:-/etc/ssl/certs/ca-certificates.crt}
    [[ -r "$ca_bundle" && -s "$ca_bundle" ]] || { echo "Missing readable CA bundle: $ca_bundle (set PHASE01_CA_BUNDLE)" >&2; return 2; }
    DOCKER_BUILDKIT=1 docker build --progress=plain --platform linux/amd64 \
      --label "org.lilyforge.phase01.recipe=$recipe" \
      --secret "id=phase01_ca,src=$ca_bundle" -t "$IMAGE" -f build/phase01/Dockerfile build/phase01
  fi
  actual_id=$(docker image inspect "$IMAGE" --format '{{.Id}}')
  if [[ -n $locked_id && $actual_id != "$locked_id" ]]; then
    echo 'Committed host image lock mismatch' >&2; return 1
  fi
  validate_host "$recipe"
  for evidence in host-base-packages.tsv host-packages.tsv host-debs.tsv host-indexes.txt host-sources.txt host-apt-plan.txt; do
    docker run --rm --platform linux/amd64 --network none --read-only --cap-drop ALL \
      --security-opt no-new-privileges "$IMAGE" cat "/opt/phase01/$evidence" > "$OUT/$evidence"
    test -s "$OUT/$evidence"
  done
  python3 - "$OUT" "$recipe" "$actual_id" <<'PY'
import hashlib, json, sys
from pathlib import Path
out, recipe, image = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
names = ('host-base-packages.tsv', 'host-packages.tsv', 'host-debs.tsv',
         'host-indexes.txt', 'host-sources.txt', 'host-apt-plan.txt')
lock = {'schemaVersion': 1, 'platform': 'linux/amd64', 'imageId': image,
        'baseImageIndex': 'sha256:a853f94d226358a79c740cfc7bce0c289748f3fe3488d921d038ccd752c61b60',
        'recipeSha256': recipe,
        'evidenceSha256': {name: hashlib.sha256((out/name).read_bytes()).hexdigest() for name in names}}
(out/'host-lock-candidate.json').write_text(json.dumps(lock, indent=2, sort_keys=True)+'\n')
PY
  if [[ -f $lock_file ]]; then
    cmp "$lock_file" "$OUT/host-lock-candidate.json" || { echo 'Committed host closure lock mismatch' >&2; return 1; }
    echo "Verified committed host lock: $actual_id"
  else
    echo "Candidate host lock only (not independently pinned): $actual_id"
  fi
  printf '%s\n' "$actual_id" > "$CACHE/host-image.txt"
  if [[ ${PHASE01_SAVE_HOST_CACHE:-false} == true && ${PHASE01_RESTORE_HOST_CACHE:-false} != true ]]; then
    mkdir -p "$cache_dir"
    docker save "$IMAGE" | gzip -1 > "$cache_dir/image.tar.gz.partial"
    mv "$cache_dir/image.tar.gz.partial" "$cache_dir/image.tar.gz"
    (cd "$cache_dir" && sha256sum image.tar.gz > image.tar.gz.sha256)
    cp "$CACHE/host-image.txt" "$cache_dir/image.id"
  fi
}
cmd=${1:-}; shift || true
case "$cmd" in
 bootstrap)
    fetch_inputs
    provision_host
    ;;
 fetch)
    fetch_inputs
    ;;
 provision)
    provision_host
    ;;
 build)
    name=${1:-release-1}; [[ $name =~ ^[a-zA-Z0-9][a-zA-Z0-9_-]*$ ]] || exit 2
    mkdir -p "$OUT"
    mkdir "$OUT/$name" || { echo 'Run exists; choose a fresh name' >&2; exit 2; }
    image=$(cat "$CACHE/host-image.txt")
    [[ $image =~ ^sha256:[0-9a-f]{64}$ ]] || exit 2
    docker run --rm --platform linux/amd64 --network none --user "$(id -u):$(id -g)" \
      --cap-drop ALL --security-opt no-new-privileges \
      -e HOME=/work/home -e JOBS="${JOBS:-2}" \
      -v "$ROOT:/project:ro" -v "$CACHE:/inputs:ro" -v "$OUT/$name:/work:rw" \
      "$image" bash /project/scripts/phase01/build.sh 2>&1 | tee "$OUT/$name/build.log"
    ;;
 smoke)
    name=${1:-release-1}; [[ $name =~ ^[a-zA-Z0-9][a-zA-Z0-9_-]*$ ]] || exit 2
    run="$OUT/$name"; image=$(cat "$CACHE/host-image.txt")
    [[ -d $run/candidate/dist ]] || { echo 'No built candidate' >&2; exit 2; }
    docker run --rm --platform linux/amd64 --network none --user "$(id -u):$(id -g)" \
      --cap-drop ALL --security-opt no-new-privileges -e HOME=/work/home \
      -v "$ROOT:/project:ro" -v "$CACHE:/inputs:ro" -v "$run:/work:rw" "$image" \
      bash /project/scripts/phase01/smoke.sh 2>&1 | tee "$run/smoke.log"
    ;;
 clean)
    name=${1:?Specify a run name}; [[ $name =~ ^[a-zA-Z0-9][a-zA-Z0-9_-]*$ ]] || exit 2
    rm -rf -- "$OUT/$name" ;; # Input cache deliberately retained.
 *) echo 'Usage: driver.sh bootstrap | fetch | provision | build RUN | smoke RUN | clean RUN' >&2; exit 2;;
esac
