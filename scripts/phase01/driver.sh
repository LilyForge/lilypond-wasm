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
}
validate_host() {
  local expected=$1 actual
  actual=$(docker image inspect "$IMAGE" --format '{{.Os}}/{{.Architecture}} {{index .Config.Labels "org.lilyforge.phase01.recipe"}}')
  [[ $actual == "linux/amd64 $expected" ]] || { echo "Host image recipe/platform mismatch: $actual" >&2; return 1; }
  docker run --rm --platform linux/amd64 --network none --read-only --cap-drop ALL \
    --security-opt no-new-privileges "$IMAGE" bash -euo pipefail -c '
      test -s /etc/ssl/certs/ca-certificates.crt
      test -s /opt/phase01/host-packages.tsv
      dpkg-query -W -f="\${Package}\\t\${Version}\\t\${Architecture}\\n" | LC_ALL=C sort | cmp - /opt/phase01/host-packages.tsv
      for tool in gcc g++ make git curl python3 meson ninja cmake autoconf automake libtoolize pkg-config bison flex patch perl makeinfo gettext gperf xz unzip file pdfinfo; do
        command -v "$tool" >/dev/null
      done
    '
}
provision_host() {
  mkdir -p "$CACHE" "$OUT"
  rm -f "$CACHE/host-image.txt"
  local recipe ca_bundle cache_dir expected_id actual_id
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
  else
    # A trust input, not a package dependency or an image layer. Never disable TLS.
    ca_bundle=${PHASE01_CA_BUNDLE:-/etc/ssl/certs/ca-certificates.crt}
    [[ -r "$ca_bundle" && -s "$ca_bundle" ]] || { echo "Missing readable CA bundle: $ca_bundle (set PHASE01_CA_BUNDLE)" >&2; return 2; }
    DOCKER_BUILDKIT=1 docker build --progress=plain --platform linux/amd64 \
      --label "org.lilyforge.phase01.recipe=$recipe" \
      --secret "id=phase01_ca,src=$ca_bundle" -t "$IMAGE" -f build/phase01/Dockerfile build/phase01
  fi
  validate_host "$recipe"
  docker image inspect "$IMAGE" --format '{{.Id}}' > "$CACHE/host-image.txt"
  docker run --rm --platform linux/amd64 --network none --read-only --cap-drop ALL \
    --security-opt no-new-privileges "$IMAGE" cat /opt/phase01/host-packages.tsv > "$OUT/host-packages.tsv"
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
