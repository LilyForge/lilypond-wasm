# Ubuntu official image, immutable index, linux/amd64 selected by the driver.
FROM ubuntu@sha256:a853f94d226358a79c740cfc7bce0c289748f3fe3488d921d038ccd752c61b60
ENV DEBIAN_FRONTEND=noninteractive TZ=UTC LC_ALL=C.UTF-8
# Freeze apt package resolution; the Ubuntu archive signatures remain mandatory.
RUN sed -i 's|http://archive.ubuntu.com/ubuntu/|http://snapshot.ubuntu.com/ubuntu/20261110T120000Z/|g; s|http://security.ubuntu.com/ubuntu/|http://snapshot.ubuntu.com/ubuntu/20261110T120000Z/|g' /etc/apt/sources.list.d/ubuntu.sources \
 && apt-get -o Acquire::Check-Valid-Until=false update \
 && apt-get install -y --no-install-recommends build-essential git ca-certificates curl python3 meson ninja-build cmake autoconf automake libtool pkg-config bison flex patch perl texinfo gettext gperf libgc-dev libgmp-dev libunistring-dev libffi-dev libreadline-dev libltdl-dev xz-utils unzip file poppler-utils \
 && mkdir -p /opt/phase01 \
 && dpkg-query -W -f='${Package}\t${Version}\t${Architecture}\n' | sort > /opt/phase01/host-packages.tsv \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /work
