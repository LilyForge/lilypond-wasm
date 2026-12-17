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
