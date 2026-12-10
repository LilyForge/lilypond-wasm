#!/usr/bin/env bash
# Executed only while provisioning the host image (network enabled).
set -euo pipefail
export LC_ALL=C.UTF-8
ca=/run/secrets/phase01_ca
[[ -s $ca ]]
[[ -s /usr/share/keyrings/ubuntu-archive-keyring.gpg ]]
# Exclude backports, restricted and multiverse: no requested host tool needs
# these components by design. APT must prove the dependency closure below.
cat > /etc/apt/sources.list.d/ubuntu.sources <<'EOF'
Types: deb
URIs: https://snapshot.ubuntu.com/ubuntu/20261110T120000Z/
Suites: noble noble-updates noble-security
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
  -o Acquire::Check-Valid-Until=false
)
packages=(build-essential git ca-certificates curl python3 meson ninja-build cmake
  autoconf automake libtool pkg-config bison flex patch perl texinfo gettext gperf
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
  echo "APT $label failed; refusing incomplete snapshot" >&2
  return 1
}
retry indexes 600s apt-get "${apt_options[@]}" update
# A failed solver is a hard failure, never an invitation to add floating sources.
apt-get "${apt_options[@]}" -s install --no-install-recommends "${packages[@]}"
# Retry transport before dpkg modifies the image; no package-install retries.
retry packages 900s apt-get "${apt_options[@]}" -y --download-only install --no-install-recommends "${packages[@]}"
apt-get "${apt_options[@]}" -y --no-download install --no-install-recommends "${packages[@]}"
test -s /etc/ssl/certs/ca-certificates.crt
dpkg-query -W -f='${Package}\t${Version}\t${Architecture}\n' | sort > /opt/phase01/host-packages.tsv
rm -rf /var/lib/apt/lists/*
