# Phase 00 follow-up — license and bounded Linux evidence CI

Starting remote commit: `5c5238b5aae0db8ccd925dc90cdd8430909a9316`; starting tree: `438e09fe757c48214939b2767b584d47b30fd99b`. Owner authorized GPL-3.0-or-later and GitHub Actions on 2026-12-10. No change to desktop repository. No release or phase 01.

## Changes and rationale
- Canonical GPLv3 text from the host `/usr/share/common-licenses/GPL-3`; `licenses/README.md` specifies or-later for project-owned work. Third-party notices and separate integration terms remain open.
- `scripts/audit_baseline.py`: checks pinned checkout, two metadata and six patch Git blobs, downloads 18 pinned source inputs and 3 pinned dist assets with SHA-256 verification; separately observes the official Linux x86_64 native archive hash (not a trusted pin). Downloads are HTTPS-only with bounded size, timeout and concurrency. Reads candidate license texts without extracting tar paths. License classification and SDK selection are not inferred from this collection. No installation or archive execution.
- `scripts/smoke_sightread.mjs`: real SVG smoke on verified upstream binary, 90-second abort. No new LilyForge runtime or parity claim.
- `.github/workflows/phase00-audit.yml`: single Ubuntu 24.04 job, read-only permissions, no persisted checkout credentials, pinned Actions, relevant main pushes/manual dispatch only, cancellation of superseded runs, 18-minute cap, seven-day retention for textual evidence only. Hosted image is not a reproducible build lock. No secrets, scheduled runs, cache or paid services added.
- `tests/test_audit_baseline.py`: archive notice extraction without filesystem extraction or following tar symlinks, rejection of bad hash and unpinned native input classification. These test the audit code, not actual compiler output.

## Local verification
See `evidence/00-ci-local-tests.txt`: 13 tests, JS/Python syntax, shell syntax and TS contract checks. Container network access remains blocked; CI execution status is not known at authoring. No real downloads or compilation claimed locally.

## Gate
Project license: PASS (owner approval). Audit workflow prepared; remote execution NOT RUN at authoring. Upstream SDK pin still BLOCKED, native archive authenticity and extracted file manifest still BLOCKED, source archive verification/notice classification pending CI evidence. Native/WASM rebuild and device parity NOT RUN. Gate 00 remains OPEN; do not silently waive these items. Next: review CI logs and upstream build provenance, choose and prove an SDK candidate, record exact host/native inputs, complete license classification.
