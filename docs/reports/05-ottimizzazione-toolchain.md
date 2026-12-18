# Phase 05 — controlled toolchain experiments

Base `e1e9538df04c1e0e1a617ebae702b3b26d4741a4`. Owner authorized experimental branch/CI only, no merge. Scope: link/initial memory matrix, exact variant regression, matched desktop browser/HTTP evidence. No desktop repository changes and no production recipe/cache change. See `docs/adr/phase05-link-experiments.md` for decisions and alternatives.

## Immutable phase04 evidence

Run 49984042764 (`phase04-http`) succeeded; original artifact 17085240543 preserved at `benchmarks/archives/49984042764/phase04-http-evidence.zip`, exact published ZIP SHA-256 verified and `unzip -t` PASS. See its README for actual raw, gzip and Brotli response body bytes and complete cache results. The 33 candidate fonts match native bytes; nine of Sightread's 33 differ from corresponding native assets. This does not resolve layout differences. Strict native graphical parity remains FAIL. Experiment-only continuation does not approve any of the known deviations; exact original regression fingerprint is required for the freshly built control. The preserved phase04 data (including prior 49892642492) is not overwritten.

## Matrix (pre-registered; measurements NOT RUN)

| Profile | Compile-time flags | Final link | Initial memory | Other settings |
|---|---|---|---|---|
| baseline | original pinned recipe | -O2 | 256 MiB | unchanged |
| link-o3 | same objects | -O3 | 256 MiB | unchanged |
| link-oz | same objects | -Oz | 256 MiB | unchanged |
| memory-128 | same objects | -O2 | 128 MiB | unchanged |

Original recipe still generates the control. Final linking and validation run in the locked network-disabled container; actual CLI trace records effective link flags, including Emscripten and Binaryen versions, and re-link time. Baseline repeat must byte-match the original; no source dependency recompilation per variant, no trust in arbitrary existing objects. Runtime package remains identical byte-for-byte; manifests and loader constants reflect actual asset sizes/SHA-256. A build/link failure is preserved and cannot be called a measurement. `scripts/phase05/` is separate from build closure; no production cache writes. No change to EH, GC spill and `-g2` flags.

Runs actual existing regression tests, same native/Node corpus, phase02/03 browser tests, point-and-click, full browser corpus, actual offline resource compile, 1,000-job stress, 30 allocated-linear-memory measurements, actual Brotli response accounting and 5 independent cold/cached profile trials, and interleaved 30 warm jobs per monody/quartet and candidate, same Chrome session. Same-browser interleaving reduces ordering confound; per-profile startup and stress remain sequential, and resident preloaded workers in direct warm test may affect memory pressure. Raw phase timings are preserved but cannot isolate Guile init, font scan or individual engraving/PDF phases within callMain. Raw/gzip asset sizes are measured file size/estimates; Brotli is actual loopback transfer, not WAN or mobile. No RSS, retained memory, PGO, compile-level optimization, LTO, binary splitting or independent physical device claims. See ADR for deferrals.

## Files and gates

`.github/workflows/phase05-experiments.yml`; `scripts/phase05/{profiles.py,relink.sh,corpus.sh,equivalence.py,browser.sh,interleaved.sh,warm.mjs,review.py}`; `tests/phase05/{test_profiles.py,test_equivalence.py}`; updated status/README/ADR/report; archived original HTTP ZIP and README. No changes to phase01 build files, phase04 comparator, or test thresholds.

Gate state at implementation (superseded by the empirical review below):

| Criterion | Status |
|---|---|
| Pin/archive phase04 HTTP and fonts | PASS; ZIP SHA-256 matches and integrity verified |
| Guarded single-factor profile recipe and review unit tests | PASS (local Python tests, see command below) |
| Shell/Python/JS syntax and workflow YAML | PASS locally |
| Real clean baseline and variants | NOT RUN until branch CI |
| Native/Node equivalence and exact browser regression | NOT RUN; strict native parity remains known FAIL |
| Two measured candidate configurations, raw trials and Pareto selection | NOT RUN |
| Complete offline assets/manifest, actual compile offline | NOT RUN for variants |
| Mobile memory, physical iPad and Android | NOT RUN |
| Release selection and phase06 handoff | BLOCKED pending empirical review; baseline retained |

Existing regressions: `python3 -m unittest discover -s tests -v` 37/37 PASS; `node --test tests/phase02/*.test.mjs tests/phase03/*.test.mjs` 13/13 PASS; phase00 lock metadata PASS (full archive verification NOT RUN locally). The exact pinned upstream recipe was fetched at its pinned commit and tested: baseline unchanged, one line changed per candidate. Local command: `python3 -m unittest discover -s tests/phase05 -v` (6 PASS), `bash -n` per shell file, `python3 -m py_compile scripts/phase05/*.py`, `node --check scripts/phase05/warm.mjs`, PyYAML parse. Local environment lacks pinned SDK, Docker and matched ChromeDriver, so no Wasm build or actual browser regression was executed locally. CI uploads all evidence including rejected candidates, raw output signatures/logs and `review.json`. A measurement PASS is not strict native parity or mobile readiness. Do not select or release optimized assets until actual measurements are reviewed; if no defensible advantage retain baseline. Handoff to phase06 only after review.

## Empirical review — 2026-12-18

Evidence: phase 05b run [50031061025](https://github.com/LilyForge/lilypond-wasm/actions/runs/50031061025) (commit 57de7f1, full factorial of the four pre-registered profiles, same clean build objects) and phase 06 run [50055016624](https://github.com/LilyForge/lilypond-wasm/actions/runs/50055016624) (matched alternating baseline vs -Oz/128 MiB). Original artifacts verified against GitHub digests; machine-readable review and raw browser trials archived unmodified under `benchmarks/archives/50031061025/` and `benchmarks/archives/50055016624/`. Headless Chrome 158, Linux x86_64, one run each: desktop evidence only.

All four profiles: build PASS, exact variant-to-baseline corpus signatures PASS (exit code, exact error/warning diagnostics and outputs for every fixture and format), existing browser regressions PASS, 1,000-job stress with zero failures. Strict native graphical parity remains FAIL identically for every profile (inherited phase 04 deviations, not introduced by any variant).

| Metric (p50 unless noted) | baseline -O2/256 | link-oz | memory-128 | oz-memory-128 |
|---|---:|---:|---:|---:|
| Raw assets (bytes) | 31,410,396 | 29,765,535 (−5.2%) | 31,410,396 | 29,765,535 (−5.2%) |
| Actual Brotli cold core transfer (bytes) | 19,284,149 | 18,813,487 (−2.4%) | 19,278,828 | 18,816,835 (−2.4%) |
| Allocated linear memory, max of 30 | 256 MiB | 256 MiB | 128 MiB | 128 MiB (−50%) |
| First score compilation on a new worker, fresh profile (ms) | 1270.1 | 1222.8 | 1274.9 | 1187.2 (−6.5%) |
| First score compilation on a new worker, cached assets (ms) | 1253.3 | 1192.8 | 1221.8 | 1151.3 (−8.1%) |
| Preload, cold (ms) | 571.5 | 603.6 | 573.4 | 597.4 (+4.5%) |
| Warm monody compile p50 / p95 (ms) | 589.0 / 639.2 | 587.3 / 621.6 | 606.0 / 648.8 | 593.7 / 639.1 |
| Warm quartet compile p50 / p95 (ms) | 642.4 / 673.0 | 643.1 / 676.8 | 643.4 / 665.4 | 640.5 / 670.5 |
| 1,000-job stress p50 / p95 (ms) | 483.1 / 527.4 | 468.9 / 527.7 | 478.6 / 517.1 | 472.7 / 548.0 |
| Final link time (ms) | 16,563 | 23,957 | 17,127 | 24,337 |

Phase 06 matched alternating run (30 samples per fixture and profile): monody p50 629.8 vs 632.7 ms, quartet 679.2 vs 677.9 ms, peak allocated linear memory 256 vs 128 MiB; 1,000 real scheduler jobs on -Oz/128 MiB with zero failures, slope 0 bytes/job.

Correction 2026-12-18: the two rows above were first published as "Wasm compile"; the harness (`benchmarks/transport/browser.mjs`, `compileMs`) times the first LilyPond job after preload, which includes one-time first-job costs, not `WebAssembly.compile` alone (see phase 06 restart cost follow-up).

Interpretation: byte size, transfer, first-job time and allocated linear memory improve consistently for oz-memory-128; warm latency differences are within single-run variability in both runs (no latency claim either way). The review placed all four profiles on the Pareto frontier because latency noise prevents strict dominance.

Open conditions (not covered by this evidence):
- Memory growth is untested: in all 270 linear-memory observations (phases 05b and 06) memory never grew beyond its initial size, so the growth path from 128 MiB (and its behavior on iPadOS/Android) has not been exercised by any real score.
- No RSS, retained JS heap or physical-device measurement; mobile memory benefit is plausible, not demonstrated.
- No PGO, compile-level LTO or binary splitting evaluated (deferred, see ADR).

| Criterion | Status |
|---|---|
| At least two measured configurations beyond baseline with raw data, same version | PASS (three variants, archived) |
| No critical functional regression vs baseline | PASS (exact signatures); strict native parity FAIL inherited, unchanged |
| Offline assets complete, provenance retained | PASS for oz-memory-128 (phase 08 offline gate; pinned and reproduced byte-identically by two source rebuilds) |
| Mobile memory, physical devices | NOT RUN (phase 10) |
| Memory growth beyond initial size | NOT RUN |
| Profile selection | PASS — oz-memory-128 selected by maintainer 2026-12-18 (`docs/adr/phase05-profile-selection.md`); baseline kept as fallback |
| Handoff | PASS to phase 10 with the memory-growth condition open |
