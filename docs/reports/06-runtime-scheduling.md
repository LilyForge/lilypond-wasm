# Phase 06 — interactive runtime and memory (candidate)

Scope: scheduler, worker lifetime, allocated linear-memory telemetry, adversarial isolation and actual browser stress. Base `57de7f1252ed3aa61f58ad63fd86722b2f1ec12d` from phase05b-combined; prior run 50031061025 experiments job SUCCESS, owner explicitly chooses -Oz/128 MiB as experimental candidate. Main and desktop unchanged. Local Git network unavailable; all 192 text files below 100 kB recovered and verified against Git blob hashes via connector; existing binary archives and large CSV not materialized locally, retained unchanged in remote tree. No local Git history checkout possible.

Files: packages/compiler/{index.mjs,index.d.mts,contract.ts,engine.mjs,worker.mjs,scheduler.mjs}; tests/phase06/{scheduler.test.mjs,consumer.mts}; scripts/phase06/{browser.mjs,run.sh}; .github/workflows/phase06-runtime.yml; README/status/reset ADR/new runtime ADR. No build recipe change. See ADR for A/B/C alternatives, state audit, limits and recovery. Prior phase05 report is historical; prior workflow run success does not establish mobile readiness.

Local environment macOS arm64, Node v25.8.1, Python 3.13.0. Unit tests use test-only fake Worker for controller, not actual LilyPond.
- `node --test tests/phase02/*.test.mjs tests/phase03/*.test.mjs tests/phase06/*.test.mjs`: 19 PASS, including 1000 coalesced submissions (not actual compilations).
- `python3 -m unittest discover -s tests -v`: 36 PASS, 1 ERROR due sandbox socket bind permission; CI must rerun.
- `python3 -m unittest discover -s tests/phase05 -v`: 7 PASS.
- `python3 scripts/verify_phase00_lock.py`: metadata PASS, archive verification PARTIAL/NOT RUN.
- `node --check scripts/phase06/browser.mjs`, `bash -n scripts/phase06/run.sh`: PASS.
- TypeScript consumer check NOT RUN locally (tsc unavailable); pinned 5.8.3 in CI.
- Docker, pinned SDK, actual browser/ChromeDriver unavailable locally. Real build, browser measurements and 1000 actual jobs NOT RUN locally.

CI: one clean source build and guarded phase05 relinks; verifies native/Node corpus against pinned baseline and runs earlier worker/VFS/offline/matched corpus/stress; phase06 browser stage compares baseline and combined profile (two alternating runs, 30 warm jobs per fixture/profile), A/B/A same and cross project Scheme module mutation, disappearing file, point-and-click setting, compile error, log limit, timeout, export preemption, suspension/full replay, and 1000 actual alternating simple/complex scheduler jobs. Evidence in phase06-runtime-evidence artifact, phase06-evidence/browser.json, phase05-evidence/profile directories. Raw timings, allocated linear bytes, slope, peaks, output fingerprints and recovery latency captured. No results invented; no current before/after measurement. Browser gate includes exact SVG/MIDI signatures and zero failed stress jobs; reject missing memory sample. Existing phase04 strict native graphical parity FAIL remains. No mobile/RSS/JS-heap retention claim.

| Gate | State |
|---|---|
| A/B/A no state contamination | NOT RUN real; retain fresh instance fallback |
| Queue/byte cap, revision consistency, cancellation, timeout, worker recovery | PASS unit; actual browser NOT RUN |
| No increased unexplained peak; measured improvement or baseline retained | NOT RUN; production baseline unchanged |
| 1000 actual job stress, slope, resource release | NOT RUN; 1000 unit coalesces PASS, actual browser scheduled |
| Real browser security, physical iPad/Android | NOT RUN; phase10 devices; security gate remains open |
| Handoff | BLOCKED pending empirical review; no release |

Handoff requires inspecting CI output, including failed attempts, comparing median/p95 and peak allocated bytes, recording remaining process/JS memory uncertainties and choosing baseline if candidate disadvantage not explained.

## Empirical review — 2026-12-17

The preceding table records pre-CI state and is superseded by this review. Initial run 50054408104 failed at GNU source transport (curl 28); checksum-preserving HTTPS mirrors and workflow path trigger fixed in 86920e6 and 6979eab. [Run 50055016624](https://github.com/LilyForge/lilypond-wasm/actions/runs/50055016624) passed all steps, including TypeScript and Python regressions. Artifact 17123872806, SHA-256 2f1e3934246b6ca9204ab1e71fc716512055047e4871724ee11fe7a2610e4529; reviewed phase06-evidence/browser.json. Headless Chrome 158.0.8127.88, Linux x86_64. 30 samples per fixture/profile; reported percentiles as emitted by harness (includes first job per round).

| Fixture/profile | p50 ms | p95 ms | Ready p50 ms | Peak linear MiB |
|---|---:|---:|---:|---:|
| Monody baseline | 629.8 | 1264.2 | 637.6 | 256 |
| Monody -Oz/128 | 632.7 | 1207.5 | 637.2 | 128 |
| Quartet baseline | 679.2 | 711.5 | 687.6 | 256 |
| Quartet -Oz/128 | 677.9 | 701.0 | 687.6 | 128 |

Stress: 1000 real jobs, zero failures, p50 614 ms, p95 696.4 ms, max 1559 ms, peak allocated linear memory 128 MiB, slope 0 bytes/job. A/B/A isolation, option/file changes, syntax/log limit and timeout PASS (recovery 905.2 ms); hard preemption, suspension and full replay PASS (900.8 ms). Candidate halves allocated linear memory with near-identical median latency in this matched run; this is not proof of total process memory savings or statistically significant speedup. Retain fresh Guile instances and candidate as experimental; production baseline unchanged. No RSS/JS retained heap or physical-device validation, no claim of resource release beyond observed linear-memory bounds. Phase04 strict native graphical parity remains unresolved. Browser functional gate PASS; full memory/resource-release and mobile/security gates remain open. No release or merge to main.
