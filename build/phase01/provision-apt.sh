#!/usr/bin/env bash
# Executed only while provisioning the host image (network enabled).
set -euo pipefail
export LC_ALL=C.UTF-8
ca=/run/secrets/phase01_ca
[[ -s $ca ]]
[[ -s /usr/share/keyrings/ubuntu-archive-keyring.gpg ]]
# Initial acquisition uses signed official Ubuntu mirrors, not the unreliable
# snapshot service. The resolved closure is recorded, not claimed pre-pinned.
# Once a host lock exists, the driver refuses a different image.
cat > /etc/apt/sources.list.d/ubuntu.sources <<'EOF'
Types: deb
URIs: https://archive.ubuntu.com/ubuntu/
Suites: noble noble-updates
Components: main universe
Architectures: amd64
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg

Types: deb
URIs: https://security.ubuntu.com/ubuntu/
Suites: noble-security
Components: main universe
Architectures: amd64
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg
EOF
apt_options=(
  -o Dir::Etc::sourcelist=/etc/apt/sources.list.d/ubuntu.sources
  -o Dir::Etc::sourceparts=-
  -o Acquire::https::CaInfo="$ca"
  -o Acquire::https::Timeout=30
  -o Acquire::Retries=3
  -o Acquire::Languages=none
  -o APT::Update::Error-Mode=any
  -o Acquire::Check-Valid-Until=true
)
packages=(build-essential git ca-certificates curl python3 meson ninja-build cmake
  autoconf automake libtool pkg-config bison flex libfl-dev patch perl texinfo gettext gperf
  libgc-dev libgmp-dev libunistring-dev libffi-dev libreadline-dev libltdl-dev
  xz-utils unzip file poppler-utils)
retry() {
  local label=$1 limit=$2 attempt
  shift 2
  for attempt in 1 2; do
    echo "APT $label attempt $attempt/2 (limit $limit)"
    if timeout --kill-after=10s "$limit" "$@"; then return 0; fi
    if [[ $attempt -eq 1 ]]; then sleep 15; fi
  done
  echo "APT $label failed; refusing incomplete signed package indexes" >&2
  return 1
}
# Keep downloaded .deb bytes until hashes have been recorded.
rm -f /etc/apt/apt.conf.d/docker-clean
rm -f /var/cache/apt/archives/*.deb
inventory() {
  dpkg-query -W -f='${Package}\t${Version}\t${Architecture}\n' | LC_ALL=C sort
}
inventory > /opt/phase01/host-base-packages.tsv
cp /etc/apt/sources.list.d/ubuntu.sources /opt/phase01/host-sources.txt
retry indexes 600s apt-get "${apt_options[@]}" update
# Record verified signed indexes and dependency resolution before installation.
(cd /var/lib/apt/lists && sha256sum *InRelease | LC_ALL=C sort) > /opt/phase01/host-indexes.txt
apt-get "${apt_options[@]}" -s install --no-install-recommends "${packages[@]}" | tee /opt/phase01/host-apt-plan.txt
# Retry transport before dpkg modifies the image; no package-install retries.
retry packages 900s apt-get "${apt_options[@]}" -y --download-only install --no-install-recommends "${packages[@]}"
# APT authenticated the archive bytes against its signed indexes.
shopt -s nullglob
debs=(/var/cache/apt/archives/*.deb)
(( ${#debs[@]} > 0 ))
for deb in "${debs[@]}"; do
  digest=$(sha256sum "$deb"); digest=${digest%% *}
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' \
    "$(dpkg-deb -f "$deb" Package)" "$(dpkg-deb -f "$deb" Version)" \
    "$(dpkg-deb -f "$deb" Architecture)" "$digest" "$(stat -c %s "$deb")" "${deb##*/}"
done | LC_ALL=C sort > /opt/phase01/host-debs.tsv
apt-get "${apt_options[@]}" -y --no-download install --no-install-recommends "${packages[@]}"
test -s /etc/ssl/certs/ca-certificates.crt
# Upstream LilyPond checks this exact header path; flex alone is insufficient.
test -r /usr/include/FlexLexer.h
dpkg-query -S /usr/include/FlexLexer.h
printf '#include <FlexLexer.h>\n' | g++ -x c++ -fsyntax-only -
inventory > /opt/phase01/host-packages.tsv
# Every final package must be inherited from the immutable base or have an
# authenticated downloaded .deb with exactly the installed version/architecture.
python3 - <<'PY'
from pathlib import Path
p = Path('/opt/phase01')
def rows(name):
    return [tuple(line.split('\t')) for line in (p/name).read_text().splitlines()]
base, final = set(rows('host-base-packages.tsv')), set(rows('host-packages.tsv'))
downloaded = {r[:3] for r in rows('host-debs.tsv')}
missing = final - base - downloaded
if missing:
    raise SystemExit(f'Unaccounted installed packages: {sorted(missing)}')
print(f'Host closure: {len(final)} installed, {len(final-base)} new/upgraded, {len(downloaded)} downloaded')
PY
rm -rf /var/lib/apt/lists/* /var/cache/apt/archives/*.deb
