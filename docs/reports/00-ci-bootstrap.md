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

## Actual remote run, 2026-12-10

- Workflow run [48556779390](https://github.com/LilyForge/lilypond-wasm/actions/runs/48556779390), head `34bb2b090fb3e018e00df9b84d8928a77065c7f5`, job `149188055253`: **completed / success**. Runner Ubuntu 24.04 x86_64; Node v22.23.5, Python 3.12.3, Git 2.56.1 (observed, not locked). 13 Python tests passed on runner.
- Pinned checkout and all eight Git blob identities verified; 18 source/wrap archives and all three released dist assets passed SHA-256 (dist size also checked). GitHub release v0.1.1 asset digest fields independently match the pinned dist manifest.
- Sightread real smoke on the original `scale.ly` fixture: LilyPond 2.26.0, Guile 3.0, successful compilation, `score.svg` 6352 bytes and `score.midi` 182 bytes. This is not a custom rebuild, native parity, or a benchmark; the evidence is logs and sizes, not the output files.
- Official native x86_64 archive downloaded, observed 42,590,078 bytes, SHA-256 `cd8a097a9f52cb2b9f4e7914774786f203f4fc61fcd299afcbb63c23fa5c6b24`; not independently authenticated and not executed. The public GitLab package checksum endpoint could not be retrieved from the consultation environment. Extracted data/font manifest remains open.
- Candidate license files collected (see indexed hashes in `evidence/00-ci-audit.json`). Meson PCRE2 wrap patch has an MIT license, preserved in `licenses/PCRE2-Meson-LICENSE.build`; its original notice hash is in the evidence. GC returned zero candidates with the filename matcher, and GLib and FreeType require more complete notice collection; no blanket claim of completeness.
- Downloaded evidence ZIP SHA-256 `3df30beabde4cbdef60d57b3e5ded61c484541a565b16ebf06b43b1a56389540` matches the GitHub artifact digest. Full candidate texts in [artifact 16410872716](https://github.com/LilyForge/lilypond-wasm/actions/runs/48556779390/artifacts/16410872716), expires 2026-12-17. Core evidence JSON, host inventory, tests and smoke log preserved in this repository.
- CI reported a Node 20 action-runtime deprecation warning (actions automatically run on Node 24); no failure. Future CI work should move to reviewed compatible action revisions.

### Gate after run
Verified pinned source/artifact bytes and actual upstream SVG/MIDI smoke: PASS. Project license: PASS. Exact Emscripten/LLVM/Binaryen build pin, native asset authentication and manifest, complete third-party license classification: BLOCKED. Full custom rebuild and parity/device tests: NOT RUN. Gate 00 remains OPEN. No further build triggered by this documentation-only record.
