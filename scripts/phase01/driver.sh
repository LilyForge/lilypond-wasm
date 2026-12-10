#!/usr/bin/env bash
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
cd "$ROOT"
CACHE="$ROOT/work/phase01-inputs"
OUT="$ROOT/work/phase01-runs"
IMAGE=lilyforge-phase01:local
[[ -f build/provenance/phase00-lock.json ]] || { echo 'Run from the LilyForge/lilypond-wasm checkout' >&2; exit 2; }
cmd=${1:-}; shift || true
case "$cmd" in
 bootstrap)
    python3 scripts/verify_phase00_lock.py
    python3 scripts/phase01/inputs.py fetch "$CACHE"
    # A trust input, not a package dependency or an image layer. Never disable TLS.
    ca_bundle=${PHASE01_CA_BUNDLE:-/etc/ssl/certs/ca-certificates.crt}
    [[ -r "$ca_bundle" && -s "$ca_bundle" ]] || { echo "Missing readable CA bundle: $ca_bundle (set PHASE01_CA_BUNDLE)" >&2; exit 2; }
    DOCKER_BUILDKIT=1 docker build --progress=plain --platform linux/amd64 \
      --secret "id=phase01_ca,src=$ca_bundle" -t "$IMAGE" -f build/phase01/Dockerfile build/phase01
    docker image inspect "$IMAGE" --format '{{.Id}}' > "$CACHE/host-image.txt"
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
 *) echo 'Usage: driver.sh bootstrap | build RUN | smoke RUN | clean RUN' >&2; exit 2;;
esac
