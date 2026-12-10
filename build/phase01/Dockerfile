# Ubuntu official image, immutable index, linux/amd64 selected by the driver.
FROM ubuntu@sha256:a853f94d226358a79c740cfc7bce0c289748f3fe3488d921d038ccd752c61b60
ENV DEBIAN_FRONTEND=noninteractive TZ=UTC LC_ALL=C.UTF-8
# Mount host CA roots for signed HTTPS snapshot fetch only; the installed
# ca-certificates package and all build tools come from the same snapshot.
COPY provision-apt.sh /opt/phase01/provision-apt.sh
RUN --mount=type=secret,id=phase01_ca,required=true,mode=0444 \
    bash /opt/phase01/provision-apt.sh
WORKDIR /work
