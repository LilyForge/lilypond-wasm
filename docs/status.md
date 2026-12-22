# Status — phase 10 device validation; release blocked

Current state of every acceptance gate: [docs/gates.md](gates.md); features: [docs/features.md](features.md). The sections below are the chronological log.

Maintainer approved GPL-3.0-or-later and bounded Linux CI on 2026-12-10. Phase 01 source build and runtime smoke passed on run 48755054581; same-host repeatability passed on run 48767604094; independent host reconstruction and remaining gates pending. Desktop repository unchanged.

## Phase 10 device validation (2026-12-22)

Physical iPad Air 13 M3 (Safari 27.2), Huawei Android 7 2 GB (Chrome and WebView 114), Xiaomi 13 Pro (Chrome, partial), and Chrome, Firefox, Safari, WKWebView on macOS, all on the pinned engine. SVG and MIDI byte-identical across hosts; offline scenario PASS on iPad Safari, Android Chrome and desktop. Sightread fails every corpus compile on the iPad. Gates: iPadOS release BLOCKED (no physical WKWebView), Android release FAIL (only complete Android evidence misses the interactive budget). Large-score SVG time and preview starvation on slow devices recorded as open defects. See [report](reports/10-validazione-mobile.md), [support policy](support-policy.md), [test plan](device-test-plan.md). On branch `phase10-validation`, pushed, no PR. Regression [51049006678](https://github.com/LilyForge/lilypond-wasm/actions/runs/51049006678) PASS on f7f102a (phase 10 unit tests, phase 07-09 suites including the Vite step); CI does not run the phase 10 device harness.

## Worker stack overflow on iPadOS (2026-12-20)

With the iPad connected to the Mac, Safari on iPadOS 27.2 showed the real error: `RangeError: Maximum call stack size exceeded` in the compiler worker (3 of 3 sessions), not the asset 503 below. Cause and remedy: [ADR](adr/phase05-wasm-locals.md). New pinned engine `oz-memory-128-locals` (`lilypond.wasm` a92d1c19…), built by [50671159850](https://github.com/LilyForge/lilypond-wasm/actions/runs/50671159850): locals bounded, corpus outputs equal to the previous engine, every corpus project compiled on the iPad in a Safari worker. Pinned at bb279fb: regression [50748094221](https://github.com/LilyForge/lilypond-wasm/actions/runs/50748094221) PASS on the new engine (Chrome, Playwright Chromium, Firefox, WebKit desktop), verified rebuild [50748094138](https://github.com/LilyForge/lilypond-wasm/actions/runs/50748094138) byte-identical (archive `pinned-engine-50748094138-1`). Demo republished from `phase07-preview` (a669db1, which now resolves and verifies the pinned engine like phase 07-09 CI): Pages [50756990038](https://github.com/LilyForge/lilypond-wasm/actions/runs/50756990038) and acceptance [50756990019](https://github.com/LilyForge/lilypond-wasm/actions/runs/50756990019) PASS, serving `lilypond.wasm` a92d1c19…. On the iPad, through the demo's own controls, 3 of 3 fresh Safari sessions compiled the default score and two edits: first compilation 3.4–5.3 s, edited score 390–412 ms. Not covered: PWA, WKWebView, other iPadOS versions, Android.

## Asset download failures (2026-12-20)

The maintainer reported on 2026-12-18 that the Pages demo ends in `runtime-error` on iPadOS (Safari and Chrome); the log text from the iPad has not been seen, so the cause there is not established. The same demo in Safari 26.6.1 on macOS failed once with `Asset HTTP 503` from GitHub Pages and then compiled in every later session (one repeat, then 8 of 8 fresh sessions). The compiler downloaded each asset once only. It now retries transient failures (HTTP 408/425/429/5xx gateway statuses, lost connections) up to three times after 0.5, 1.5 and 3 s, and the error names the asset. Permanent statuses, size limits and SHA-256 mismatches still fail at once. Not covered: failed loading of the worker's own modules, and the phase 08 service worker install. iPadOS acceptance NOT RUN.

Evidence: regression [50578757687](https://github.com/LilyForge/lilypond-wasm/actions/runs/50578757687) PASS (63613f9). Local Safari 26.6.1 against a server failing on purpose: with two 503 answers per asset, or a connection dropped mid-body, the previous demo code ends in `runtime-error` and the new code compiles; a permanent 503 fails after 4 attempts naming the asset. Ported to `phase07-preview` (658b52e): Pages deploy [50578856489](https://github.com/LilyForge/lilypond-wasm/actions/runs/50578856489) and demo acceptance [50578856484](https://github.com/LilyForge/lilypond-wasm/actions/runs/50578856484) PASS, then 8 of 8 fresh Safari sessions on the published demo. The source-build run triggered by the same push, [50578856508](https://github.com/LilyForge/lilypond-wasm/actions/runs/50578856508), FAILED while fetching sources (cairographics.org timed out); it built nothing and the demo does not use it.

## Pinned engine maintenance (2026-12-18)

Original engine artifact 17134530183 (run 50075003325, expires 2026-12-24T14:23:52Z) downloaded; ZIP SHA-256 matches GitHub's digest, `unzip -t` PASS, all three assets match manifest and existing stage pin; local copy kept in ignored `engine-archive/`. Phase 07-09 workflows now resolve archives from `scripts/ci/pinned-engine.json` and verify content (phase 07 previously did not). Staged release digest unchanged (1c9336ec…). Local regressions PASS (46 Python incl. 9 new, 7 phase05, 2 phase08 on actual engine, 25 Node). CI NOT RUN. Owner chose verified source rebuild as the durable CI source: `pinned-engine-rebuild.yml` accepts only byte-identical assets; first rebuild [50248933973](https://github.com/LilyForge/lilypond-wasm/actions/runs/50248933973) PASS: clean source build + phase 05 relink reproduced all three -Oz/128 MiB assets byte-identically (independently re-verified locally), host image cache hit, ~49 min build; added as archive (expires 2026-12-25T07:32:24Z). Consumer resolve/verify PASS in phase 09 smoke [50248933933](https://github.com/LilyForge/lilypond-wasm/actions/runs/50248933933). Archives still expire after 7 days; CI now discovers verified-rebuild artifacts automatically (same repository, rebuild workflow only; content still verified), so a refresh is `gh run rerun` without a pin commit. Discovery tested locally against the real API: 1 of 64 repository artifacts accepted, and selected when all static archives are expired. No new engine, no release.

## Continuous regression (2026-12-18)

New single entry point `regression.yml` on every `phase*` branch and PR to main/phase branches: unit tier (all Python/Node/TypeScript/syntax) then phase 07/08/09 pinned-engine browser acceptance as reusable workflows (their own push triggers removed). Pinned rebuild now triggers on any phase branch. Locally: unit job steps PASS (Python 57+7+2+5, Node 25, tsc 5.8.3, syntax). First CI [50272249597](https://github.com/LilyForge/lilypond-wasm/actions/runs/50272249597) PASS: unit, phase 07 real Chrome demo acceptance, phase 08 offline acceptance (zero compiler/app requests offline, corrupt upgrade rejected, rollback), phase 09 protocol and browser security; all engine jobs discovered and verified rebuild archive pinned-engine-50258280613-1. No duplicate runs. Third verified rebuild 50272249187 (trigger change) PASS byte-identical; archive pinned-engine-50272249187-1 expires 2026-12-25T10:04:02Z. Regression gains `restart / browser` (runtime restart cost, run 50281179150 PASS). Cross-browser (2026-12-18): phase 07 demo acceptance and phase 09 security suites also run per push on Playwright 1.66.1 desktop Chromium 161.0.8219.4, Firefox 162.0.1 and WebKit 27.2; regression [50301455316](https://github.com/LilyForge/lilypond-wasm/actions/runs/50301455316) PASS on all (1 + 5 browser suites each, offline handshake exercised). Firefox and WebKit exposed a real defect: the compiler worker CSP `worker-src 'none'` blocked the worker's own module imports under the service worker; fixed with `worker-src 'self'` (phase 09 report amendment). Phase 08 offline acceptance now runs on the same three engines too (scripts/browsers/phase08.mjs); regression [50311041097](https://github.com/LilyForge/lilypond-wasm/actions/runs/50311041097) PASS on all, WebKit 3/3 with reruns. It exposed two more defects, fixed: Firefox restored stale editor text after project storage loss, and on WebKit a failed upgrade install left cache entries that were later dropped, breaking the corrected upgrade (phase 08 report amendment). Native hosts can now opt into an app scheme (`allowedSchemes`, unit-tested; WKWebView end-to-end NOT RUN), and `memory.html` probes WebAssembly memory limits (PASS to 1 GiB on the four desktop engines; devices in phase 10). Desktop WebKit is not Safari/iPadOS/WKWebView; mobile gates unchanged.

**Integration decision (2026-12-18):** `main` stays at phase 04; `phase09-security` is the integration base until a release is approved; new phase branches start from it. See [ADR 0005](adr/0005-integration-branch.md). Source-build tiers (phase 01/02/04/05/06/07-preview, rebuild) remain on demand, not per push.

## Phase 09 (experimental branch)

Security smoke and supply-chain inventory CI PASS at f9ff15a, run 50241889348. Tested browser controls pass; exhaustive host capability audit, linked SBOM, full vulnerability coverage and legal compliance remain open. No release, no main merge. Research-only phase 10 testing may proceed without waiving previous gates. See [report](reports/09-security.md) and [ADR](adr/phase09-security.md).

## Phase 08 (experimental branch)

Web gate PASS on experimental Chromium Linux: final CI [50162810124](https://github.com/LilyForge/lilypond-wasm/actions/runs/50162810124) (15ef8c3), 39 browser checks. Verified install, compile and reload with disconnected static origin, SVG/PDF/MIDI + Scheme multifile, zero compiler/app HTTP requests (browser SW update denied), cache recovery, corrupt upgrade rejection, activation/rollback, IndexedDB deletion and actual portable backup restore PASS. Clean ESM and Vite consumers, TypeScript and local host capability probe PASS. Native WebViews/devices and quota pressure NOT RUN; graphical parity and physical-device latency gates unchanged. CI test bundle only, not deployed. [Report](reports/08-offline-storage-distribuzione.md), [ADR](adr/phase08-offline.md). No release, no main merge.

## Phase 07 (experimental branch)

Functional demo acceptance and Pages deployment PASS (50149387455, 50149387474). Actual cold/unchanged/edited browser timings 2417/945/906 ms (single Linux headless Chrome trials). User reports approximately 4–5 s on edited score on a smartphone, while unchanged takes approximately 900 ms. Interactive mobile performance NOT ACCEPTED. Diagnostic history deployed; physical-device profiling and remediation required. Previous graphical parity, offline, memory retention, security and physical-device gates remain open. See [phase07 report](reports/07-output-preview-point-and-click.md). No release, no main merge.

## Phase 06 (experimental branch)

Per-pass follow-up 2026-12-18: runtime files shared across passes without copying (sealed by `protectRuntime`), progress milestones per pass. Interleaved real-Chrome A/B run [50286458844](https://github.com/LilyForge/lilypond-wasm/actions/runs/50286458844) PASS: −56/−51 ms per warm job (40/40 pairs), identical outputs, hostile writes denied. Identified, not changed: startup before `Processing` 58% and SVG drawing 33% of main(); fontconfig writes no cache in MEMFS; repeated SVG font lookups need a LilyPond source patch.

Restart cost follow-up 2026-12-18 (on `phase09-security`): a new worker reuses the page's compiled Module when the manifest digest matches; opt-in `supersede: 'adaptive'` and `releaseModuleOnSuspend: false`; diagnostics counters. Real Chrome run [50281179150](https://github.com/LilyForge/lilypond-wasm/actions/runs/50281179150) PASS (identical outputs): retained Module −59 ms new-worker load (282→223 ms p50), restart total 912→861 ms; first job of a session ~1.2 s in both modes (one-time cost not removed); adaptive policy no measurable desktop benefit, so defaults keep the baseline. Device measurement phase 10. See [report](reports/06-runtime-scheduling.md).

Phase05b commit 57de7f1 and CI run 50031061025 experiments SUCCESS; owner selects -Oz/128 MiB for experiment only, production unchanged. Opt-in bounded scheduler and worker recycle/linear-memory telemetry implemented; fresh instance remains fallback. Unit tests PASS (19), full browser gate NOT RUN at implementation, phase 10 physical devices NOT RUN. See [report](reports/06-runtime-scheduling.md) and [ADR](adr/phase06-runtime.md). No phase07 handoff or release.

## Phase 05 (experimental branch)

Empirical review 2026-12-18: phase 05b run 50031061025 and phase 06 run 50055016624 archived and reviewed. Measurement gate PASS on desktop Chrome: all four profiles exact-signature equivalent; oz-memory-128 −5.2% raw, −2.4% Brotli, −6.5% first compilation on a new worker, half allocated linear memory, warm latency unchanged within noise. Memory growth beyond initial size and mobile memory NOT RUN. **Selected profile (maintainer, 2026-12-18): oz-memory-128**, baseline kept as fallback; condition open: a real score forcing linear-memory growth beyond 128 MiB before/at phase 10. See `docs/adr/phase05-profile-selection.md`. See `docs/reports/05-ottimizzazione-toolchain.md`.

## Phase 04
Run 49837115042: 111 individual output/diagnostic checks, all MIDI comparisons and Chrome benchmark PASS; 40 strict SVG/PDF differences (24 reference, 16 candidate) FAIL. Exact observed deviations fingerprinted with engine/corpus/host identity. The next CI tests for any change against that baseline without normalizing away geometry; strict parity still FAIL. Run 49843763471: exact recorded-deviation regression and same-browser SVG raster measurement PASS, strict parity FAIL. Run 49881987959: matched browser corpus, warm benchmark, cold/cache-enabled startup scenarios and point-and-click URI tests PASS; all 1,000 sequential jobs succeeded with expected alternating MIDI fingerprints. The combined stress/memory step FAILed only on the first linear-memory observation (instrumentation depended on optional Emscripten HEAPU8). Corrected memory capture from actual Wasm export/import descriptors; profiling moved before stress; three real miniature Wasm unit tests PASS locally, actual engine measurement NOT RUN after correction. Run 49892642492: both protocol and actual-worker jobs PASS, including 1,000 sequential jobs and 30 actual-memory profiles, exact engine cache hit. Complete original ZIP archived with SHA-256, machine-readable review and raw trial CSV under `benchmarks/archives/49892642492/`. Strict graphical parity still FAIL (same 40 differences). Candidate paths and text match as exact multisets on all 21 SVG pages, but transforms/layout differ; no graphical fidelity waiver. Warm monody p50 571.2 ms, readiness p50 579.9 ms, 256 MiB allocated linear memory, compressed assets ~19.28 MB Brotli estimate. No optimization or release claims. Dedicated `phase04-http.yml` implements actual raw/gzip/Brotli loopback response accounting, fresh Chrome profiles/new-worker cache proof and candidate/reference/native font byte inventory; 5/5 local accounting/font tests PASS, actual CI NOT RUN at implementation. Run 49984042764 passed actual HTTP transfer/cache and font audit; original ZIP now archived at `benchmarks/archives/49984042764/`. Actual Brotli core transfer 19,284,149 bytes, no core requests for cached-new-worker trials; all 33 candidate fonts byte-identical with native. Strict graphical parity remains FAIL; experimental phase05 comparison does not waive it. See `docs/reports/04-compatibilita-e-benchmark.md`. Root-cause diagnostic run 50293491472 (2026-12-18, `benchmarks/archives/50293491472/`): the native reference's SVG text used the host's DejaVu Serif; with host fonts excluded, native text positions equal Wasm (44/44), all 21 SVG pages hold the same elements up to paint order, and all PDF pages are pixel-identical at 300 dpi. Strict parity still FAIL (order-sensitive signature); reference and gate changes await a decision.

## Phase 03

| Criterion | State |
|---|---|
| Snapshot, diff, delete, rename, limits, controller recovery | PASS protocol + real cancellation/full replay — runs 49791064154, 49803532582 |
| Real multifile, runtime integrity, isolation and synchronization byte counts | PASS — runs 49791064154 and 49803532582: multifile, delete, switch, runtime protection, dynamic includes, native MIDI equivalence, mount/symlink tests |
| Native equivalence for new fixtures, custom font selection, multipage, network isolation | PASS — run 49803532582, native 3-page font/image/bookpart oracle and actual Chrome warm-offline test |
| Handoff to phase 04 | PASS within phase 03 scope; phase 04 started after cache-hit validation |

See `docs/reports/03-vfs-progetti-multifile.md`. Phase 03 clean-build evidence retained. See `docs/adr/ci-runtime-cache.md` for the separate CI optimization; cold build, hydration and cache save PASS on run 49813288955; cross-run cache hit PASS on run 49822329174 (source build skipped; all real tests passed).

## Phase 02

| Criterion | State |
|---|---|
| Protocol 1, ESM API, types, lifecycle | IMPLEMENTED; 6 local unit tests and consumer type check PASS |
| Actual engine in Worker, heartbeat, cancel/timeout/restart | PASS — run 49374304140 (protocol and actual-worker jobs) |
| Security, offline, memory recovery, physical mobile | NOT RUN; later gates |
| Handoff to phase 03 | PASS — actual browser validation on run 49374304140 |

See `docs/reports/02-api-e-worker.md`. Integration authorized; real-worker CI succeeded on run 49374304140. Later security/offline/device gates remain open.

## Phase 01

| Criterion | State |
|---|---|
| New build/manifest/smoke scripts | IMPLEMENTED; foundation and phase 01 regression step PASS on run 48767604094 |
| Pinned source/SDK/native/reference input closure | PASS — all 24 phase 00 inputs and pinned Meson verified in run 48755054581 |
| Source build, host closure and offline build | PASS (two clean builds) — run 48767604094; independently reconstructible host lock still open |
| Native / Sightread / candidate smoke and browser | PASS — run 48755054581 actual Node candidate/reference, native and Chrome smoke |
| Reproducibility, debug/profiling and linked SBOM | PASS same-host byte comparison on run 48767604094; independent host reconstruction, debug/profiling and linked SBOM OPEN |
| Handoff to phase 02 | Candidate API work started; residual build limitations retained |

See `docs/reports/01-build-riproducibile.md` for detailed evidence and limitations. Phase 00 results below are retained as historical evidence.

| Phase-00 criterion | State | Evidence |
|---|---|---|
| Reference revision, source and artifact pins | PASS | 18 source/wrap and 3 released assets verified, run 48556779390 |
| Native input identity and asset manifest | PASS | official GitLab archive hash and 306-file manifest, independently reproduced on three runs |
| SDK candidate pin and compatibility of reference link flags | PASS (candidate probe only) | two archive SHA-256 pins, compiler identities, actual C++ exception/longjmp WASM probe; run 48559678246 |
| Architecture, ADR, feature matrix | PASS (design only) | `docs/architecture.md`, `docs/adr/`, `docs/features.md` |
| Environment check script | PASS (script); BLOCKED (local host) | `docs/reports/evidence/00-environment.json`; Linux CI functional |
| Source license classification | PASS (pre-build inventory) | source review, supplemental source texts, 42 classified native font assets, 61 SDK license candidates; **not** release compliance |
| Foundation tests | PASS | 17 tests on prior network CI, 20 tests locally including final lock validator; dedicated lock workflow checks every push to main and PR targeting main ([runs](https://github.com/LilyForge/lilypond-wasm/actions/workflows/phase00-lock.yml)) |
| Project license | PASS (owner decision) | `LICENSE`, `licenses/README.md` |
| Network audit and upstream smoke | PASS | actual Sightread SVG/MIDI output, run 48556779390 |
| Phase-01 handoff | READY | `build/provenance/phase00-lock.json`, `scripts/verify_phase00_lock.py`, `docs/reports/00-provenance-probe.md` |

**Phase 00 pre-build audit/handoff: PASS.** This does not certify a reproducible engine build. The original source registry and early reports are historical audit snapshots; the phase-00 lock and current source review supersede their provisional provenance status fields. The original `verify_inventory.py` full build inventory check can still report BLOCKED: container image and host tool closure, actual Guile/GC/LilyPond build, generated sysroot/link/asset SBOM, native/WASM parity, browser/device/security tests and final distribution compliance are not done. These are explicit phase 01 and later gates, not silently waived tests. At phase-00 handoff, phase 01 had not yet started; no release.
