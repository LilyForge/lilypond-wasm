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

## Restart cost follow-up — 2026-12-18

Starting commit `11d9016` on `phase09-security` (integration base, ADR 0005). Changed: `packages/compiler/{engine,worker,index,scheduler}.mjs`, `contract.ts`; tests `tests/phase06/scheduler.test.mjs` (+3), `tests/phase06/consumer.mts`; harness `scripts/phase06/restart.mjs`; workflow `.github/workflows/runtime-restart.yml`, called by `regression.yml`. Design: ADR amendment in `docs/adr/phase06-runtime.md`.

Real headless Chrome 158 (Linux, 4 threads), pinned verified engine, run [50281179150](https://github.com/LilyForge/lilypond-wasm/actions/runs/50281179150), raw results archived in `benchmarks/archives/50281179150/`. Each mode in its own browser session; 5 restarts after explicit worker reset, 5 suspend/resume cycles, 4 bursts per policy (8 edits, 450 ms apart, debounce 150 ms) on the monody fixture. Every compilation output was SHA-256-identical to the session's first result.

| p50 (ms) | no retained Module | retained Module |
|---|---:|---:|
| First worker of the session: load / first job | 405 / 1245 | 380 / 1202 |
| Restart after reset: new-worker load | 282 | 223 |
| Restart after reset: job on new worker | 633 | 638 |
| Restart after reset: total | 912 | 861 |
| Resume after suspension: load / total | 288 / 907 | 223 / 845 (Module kept) |
| Burst, last edit to result: adaptive / terminate | 1054 / 1067 | 990 / 988 |
| Burst worker starts: adaptive / terminate | 27 / 28 | 28 / 28 |

Findings:
- Retaining the Module saves about 60 ms per new worker on this runner (load −21%, restart total −6%); outputs identical. Adopted for in-session restarts (recycle, cancel, timeout, crash, supersede).
- The first job of a browser session costs about 1.2 s in both modes, while later first jobs on new workers cost about 0.63 s even without a retained Module. This one-time cost is not removed by Module retention; its cause (candidates: lazy Wasm function compilation kept by the engine while an identical Module is alive, JS glue code cache, other first-use initialization) was not isolated. The phase 05b "compileMs" values measured this first job, not Wasm compilation.
- On this hardware a restart is cheaper than the remaining time of a typical superseded preview, so the adaptive policy correctly chose termination in 55 of 56 decisions; no latency or worker-count improvement. Default stays `terminate`.
- Keeping the Module across suspension saves about 65 ms on resume but holds compiled code while hidden; background memory was not measured, so default stays release.

Local cross-check (Apple silicon, 16 threads, Chromium in the app's browser pane, not evidence): both modes PASS; restart load 128 vs 114 ms.

| Criterion | Status |
|---|---|
| No state contamination (fresh instance per pass, identical outputs after reuse) | PASS |
| Stale results, hard cancellation, revision consistency (unit + browser) | PASS (28 Node tests; browser bursts end on the latest revision) |
| Measured improvement or baseline kept | PASS: Module retention improves restart load; adaptive supersede and background retention not improved on desktop, baseline defaults kept |
| No unmotivated peak memory increase | PASS by construction (retained code is shared with the live worker; nothing kept on suspension by default); RSS NOT RUN |
| Mobile restart cost, background memory, adaptive policy on devices | NOT RUN (phase 10) |

## Per-pass profile and shared runtime files — 2026-12-18

Starting commit `0c7d2fb`. Changed: `packages/compiler/engine.mjs` (runtime files written with `canOwn`; progress milestones), `contract.ts` (`PassTiming.milestones`); harness `scripts/phase06/profile.mjs`; steps in `.github/workflows/runtime-restart.yml`. Design: ADR amendment in `docs/adr/phase06-runtime.md`.

Real headless Chrome 158 (Linux, 4 threads), pinned verified engine, run [50286458844](https://github.com/LilyForge/lilypond-wasm/actions/runs/50286458844), raw results in `benchmarks/archives/50286458844/`. The baseline is `packages/compiler` at 0c7d2fb (runtime copied into every pass). Interleaved session, 20 job pairs per fixture alternated ABBA, outputs identical across implementations:

| p50 (ms) | monody copy | monody shared | quartet copy | quartet shared |
|---|---:|---:|---:|---:|
| Worker job | 1028.9 | 969.7 (−5.8%) | 1107.4 | 1059.2 (−4.4%) |
| Instantiate and setup | 76.3 | 26.4 | 74.9 | 31.0 |
| of which MEMFS setup | 70.5 | 22.2 | 70.5 | 25.2 |
| LilyPond main() | 950.9 | 941.1 | 1032.8 | 1025.5 |

Shared runtime files were faster in all 40 pairs (paired median −56.5 ms monody, −50.7 ms quartet). Run 50285423277, which measured the two implementations in consecutive sessions, had shown main() +44 ms for the new code; the interleaved run attributes that to session order and machine drift. Hostile writes to sealed runtime files (`/fonts.conf`, a Guile `.go` file: write, `r+` open, chmod, truncate, rename, delete) were denied in both implementations and the following job saw the runtime unchanged. Memory: about 70 MB less allocated per pass by construction (no copy); RSS and JS heap not measured.

Where a pass spends its time (milestones, current implementation, same run, warm monody, ms from main()): `Processing` reached at 563 (Guile boot, LilyPond Scheme and `.ly` initialization, font configuration: 58% of main()); parsing to page breaking about 90; drawing systems and SVG output about 320 (33%). The first job of a session is slower in every phase (processing at 1162, drawing about 400), consistent with one-time engine warm-up spread across the code rather than one step.

Local investigation (Apple silicon, debug log level, not evidence):
- Fontconfig writes no cache file in MEMFS (cache directories stay empty after a pass), so carrying a cache between passes has nothing to carry; the 74–166 ms window after "Building font database" cannot be split between font scanning and `.ly` initialization from line-buffered logs. Isolating it needs an instrumented engine build.
- In the SVG backend, `emmentaler-*.svg` font files are looked up repeatedly during drawing (about 45 ms the first time per file, about 9 ms per later lookup, about 170 ms of a 455 ms job locally). Reducing it would change LilyPond's Scheme output code: a source patch, a new engine pin and output equality evidence.

| Criterion | Status |
|---|---|
| Measured improvement, same outputs | PASS (−4.4% to −5.8% per warm job, 40/40 pairs; identical SVG) |
| Runtime integrity with shared bytes | PASS (hostile writes denied; next job unchanged) |
| No unmotivated peak memory increase | PASS by construction (one 70 MB copy fewer per pass); RSS NOT RUN |
| Startup and SVG font lookup costs | Identified, not changed (engine rebuild needed) |
| Devices | NOT RUN (phase 10; milestones available in every result) |
