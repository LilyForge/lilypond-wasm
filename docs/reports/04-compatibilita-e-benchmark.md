# Phase 04 — equivalence and benchmark candidate
Base: 7d60476c4f3b1c54f007eb96ecf288eaec854da0. Prior actual-worker run 49822329174 PASS; exact engine cache hit, build skipped. Scope: original corpus, offline native and Node comparison, initial actual Chrome latency measurements, CI evidence; no engine or desktop changes.

## Decisions and evidence
- 13 original synthetic projects, including nested tuplets, contemporary notation, microtones, Unicode, multi-bookpart, orchestra, includes, Scheme, invalid input and warning. Existing phase03 native resource oracle remains active.
- Pinned native and both low-level Wasm runtimes run the same fixture in the existing offline host; raw output bytes and hashes, per-run logs, exit codes, corpus hashes and machine metadata retained. Candidate production Worker measured separately in Chrome; Node numbers are not browser numbers.
- Structural SVG comparison retains geometry, text, IDs and child order; PDF compares pages, geometry, font inventory, text and exact 72-dpi raster hashes; MIDI parses absolute ticks, channel and meta events, normalizing running status and zero-velocity note-on only. Differences are unclassified until reviewed; exact raster equality is conservative, not a claim that every pixel mismatch is a musical regression. Golden auto-update deliberately absent.
- Tests mutate geometry, pitch and timing. Initial Chrome benchmark: five new workers with no-store server, one warmup, 30 measured warm jobs, raw trials and nearest-rank p50/p95. Not five independent fresh profiles; no claim of physical cache, cold transport, or first rendered page.
- Existing CI runtime cache is reused; no build inputs changed. Full artifacts are retained by existing CI for seven days, not yet immutable durable baseline publication.

## Gate at implementation commit
| Criterion | State |
|---|---|
| Corpus and harness | IMPLEMENTED; real run NOT RUN |
| Native/reference/candidate real comparison | NOT RUN |
| Mutation regressions | NOT RUN (CI protocol job) |
| Initial actual Chrome timing | NOT RUN |
| SVG raster, diagnostic location/point-and-click, full browser corpus | NOT RUN |
| Matched browser Sightread timing, independent cold profiles, cached startup, bytes/phase breakdown, peak linear memory, 1000-job stress | NOT RUN |
| Immutable measured baseline / handoff to phase 05 | BLOCKED pending evidence and outstanding criteria |

No measurement values are claimed. Provisional budgets remain those in benchmarks/PROTOCOL.md, not gates passed. No changes to public API or toolchain. Next: inspect actual CI comparison; fix fixture or actual engine defects without masking differences, then complete outstanding benchmark coverage and preserve reviewed baseline.

## Run 49837115042 — actual evidence, strict graphical parity FAIL

[CI](https://github.com/LilyForge/lilypond-wasm/actions/runs/49837115042) and [raw artifact](https://github.com/LilyForge/lilypond-wasm/actions/runs/49837115042/artifacts/17017764439), ZIP SHA-256 `c73d5ae350255609990034398f0063ff49f4d084e81dba33b306e3dce69fad88`. All 111 individual checks and all native MIDI comparisons passed, including expected error/warning and nine-page orchestral output. Existing phase02/03 smoke and real Chrome benchmark passed. The strict gate failed on 40 graphical comparisons: reference SVG 12/PDF 12; candidate SVG 12/PDF 4. No compiler crash or missing artifact. Cache hit; source build skipped.

Offline inspection of the original diff JSON: candidate/native exact SVG path-data and tspan text multisets agree for all twelve valid projects, with the same page root attributes and direct child counts. Coordinate changes and drawing-order differences remain (e.g. monody staff vertical difference 0.0019 viewBox units; common tagline white-box width 18.5740 versus 17.0034; contemporary and Unicode have real layout shifts). These cannot be erased by XML sorting. Reference also differs in musical glyph path outlines. Candidate PDF differences are 72-dpi raster digest for chamber, orchestra and Scheme and whitespace-only extracted text difference for contemporary; page geometries and fonts agree. Local diagnostic re-render of original PDFs, Poppler 25.06.0, 144 dpi grayscale, sum absolute pixel differences / native ink: maximum candidate ~0.013% (orchestral pages 2/3); reference maximum ~0.723% (piano). This is separate from the locked-host 72-dpi strict check, not a tolerance or substitute for SVG raster validation.

Observed initial Chrome results (ms, same profile, no-store, five new workers, 30 measured warm jobs): startup p50 330.6/p95 355.2; first compile 1386.1/1440.5; warm 644.1/735.1. Node monody SVG single trial: native 372.47 ms (fresh process), Sightread 1323.76 ms (warm module), candidate 1394.92 ms (warm module); not statistically valid as a comparative timing distribution. Runner AMD EPYC 9V74, 4 logical CPUs, ~16 GB RAM, Ubuntu 24.04.5, Node 24.19.0, host pinned image. The warm 500 ms hypothesis was not met.

### Recorded-deviation regression control
`benchmarks/results/49837115042/reviewed-deviations.json` pins the exact original strict mismatch fingerprint, corpus and engine inventory digests, host ID, artifact SHA, classifications and known limitations. No comparison thresholds changed and no signature fields removed. Default `compare.py` continues to fail on any strict difference. The integration CI explicitly selects the recorded-baseline regression mode: any changed difference, different corpus/engine/host with a remaining discrepancy, critical failure or MIDI mismatch fails; exact reproduction is a regression PASS **only**, not strict native parity. A partial improvement also requires review, deliberately. `comparison.json` retains strict FAIL, all full diff files, per-pair hashes, and an independent regressionGate. An explicit `python3 scripts/phase04/review_digest.py EVIDENCE_DIR` prints the fingerprint for manual review; no automatic golden update. A new same-Chrome canvas raster measurement compares every SVG page at 144 dpi, records gray differences normalized by native ink and bounding boxes; common browser fallback fonts, no threshold or fidelity approval. This measurement is NOT RUN until the next real CI completes.

| Gate | State after run 49837115042 |
|---|---|
| Corpus and individual real outputs/diagnostics | PASS (111 checks) |
| MIDI equivalence | PASS |
| Strict graphical parity | FAIL (40 retained differences) |
| Initial Chrome timing | PASS (measurement only); warm target missed |
| Exact reviewed-deviation regression and SVG raster | NOT RUN (new CI) |
| Full matched browser benchmark / stress / point-and-click / memory / immutable full baseline | OPEN |
| Phase 05 handoff | BLOCKED |

The preceding implementation-time table is historical. No claim of full equivalence or readiness, no threshold waiver, no toolchain changes. Rendering differences require investigation in typography and layout; optimization still not authorized by this incomplete gate.

## Run 49843763471 and next measurement tranche
Both protocol and actual-worker jobs passed. Engine cache hit, strict 40-deviation fingerprint reproduced, same-browser SVG raster measurement completed. Strict parity remains FAIL; this is not a waiver. New code adds pinned Sightread public reusable Worker vs candidate public Worker in the same Chrome environment: full corpus once per engine/format with artifact hashes, 30 measured warm trials each for monody and quartet (one explicit warmup), five independent browser sessions per engine with cold profile and new worker in the same cache-enabled session, interleaved order. Cache-enabled startup is an attempted HTTP-cache scenario; cache hits and actual wire bytes not yet proven. Raw/gzip/optional Brotli asset sizes separate. First-page readiness is SVG image decode, not editor paint. Point-and-click verifies URI and nested include source lines, not actual editor/PDF navigation. Stress uses 1000 sequential public API jobs alternating pitches, checks MIDI fingerprints each time; separate 30 internal profiling jobs record preload stages, instantiation/setup, callMain (includes Guile initialization), extraction, and initial/final linear-memory bytes. No RSS, GC, retained memory or separate Guile timing inferred. Internal observer defaults to no-op; no public contract change; toolchain/cache inputs unchanged. New tests are NOT RUN until actual CI evidence. Further repetitions across every fixture, measured transfer/cache hit, diagnostics parity and independent immutable data archival remain open. No desktop changes. Phase 05 handoff remains BLOCKED pending complete evidence and review of SVG deviations.

## Run 49881987959 — real stress PASS, memory instrumentation FAIL

[CI](https://github.com/LilyForge/lilypond-wasm/actions/runs/49881987959), [raw artifact](https://github.com/LilyForge/lilypond-wasm/actions/runs/49881987959/artifacts/17039802675), ZIP SHA-256 `94ef2344b80b26396a4dc49fd9923b8d21dd4c205aa5857308e0bb2f2188e389`. Exact cache hit, build skipped. Protocol, phase 02/03 regressions, native/Node comparison, initial Chrome benchmark, same-browser raster, reviewed-deviation regression, matched browser corpus, warm benchmark, startup scenarios and point-and-click URI tests passed. Strict graphical parity remains FAIL. The final combined step completed all 1,000 actual sequential public-worker jobs with expected alternating MIDI fingerprints, no detected output contamination: p50 489.9 ms, p95 543.9 ms, min 426.3 ms, max 622.8 ms (sum job elapsed 492276 ms). This is one desktop Chrome stress distribution, not mobile performance or an equivalence approval. The first instrumented compilation failed the memory availability check after preload; no valid linear-memory samples were available. Full paired benchmark/startup distributions remain in the artifact pending durable archival and review.

### Corrective instrumentation (base 0c9681cb19afe65c651b6d2ccd9c5051c08aa6f5)
- `packages/compiler/engine.mjs`: in the profiling path only, capture the real WebAssembly.Memory from the instantiated module's memory export/import descriptors (deduplicate a re-export of an imported memory). Read the current buffer length, not an optional or stale Emscripten HEAPU8 view. Missing or ambiguous memory is not fabricated. Public worker does not enumerate descriptors; build and cache inputs remain unchanged.
- `scripts/phase04/stress.mjs`: profile 30 real jobs before the long stress sequence, with fingerprints from the public worker, and record the offending sample before validating a unique pass with positive page-aligned, nonshrinking memory sizes. Dispose profiling worker before creating a fresh public worker, check both warmups, then execute the unchanged 1,000 sequential job requirement.
- `tests/phase02/linear-memory.test.mjs`: genuine small Wasm modules test named/minified export, buffer growth, imported memory including re-export, and absent memory. Local Node v24.24.0: `node --test tests/phase02/linear-memory.test.mjs` PASS 3/3; `node --check packages/compiler/engine.mjs` and `node --check scripts/phase04/stress.mjs` PASS. Full real-engine CI after the correction NOT RUN yet.

The metric is allocated linear-memory bytes at callMain boundaries (final size is the peak for nonshrinking memory during that call), not RSS, used heap, retained memory, or GC. No lowered thresholds or skipped stress iterations. Phase 05 handoff remains BLOCKED until measurement, baseline archival and graphical difference review are complete.

## Run 49892642492 — complete CI PASS, archived measured baseline

[CI](https://github.com/LilyForge/lilypond-wasm/actions/runs/49892642492), tested commit `b1e54f47bda1dd2ace2a20292a5bdcdbf0bb3ee2`. Protocol and actual-worker jobs PASS, exact engine cache hit, engine build skipped. Full original artifact `17046195688`, 2,766,737 bytes, SHA-256 `e98a29ffc2c962d500623b93686905bf9a401e8f5c018ae413ac9bf28e890957`, now archived unchanged at `benchmarks/archives/49892642492/phase02-evidence.zip`. All 434 entries preserved (raw outputs, logs, fingerprints, environment and browser trials, including earlier regressions). The original ZIP digest matches the GitHub-published digest and `unzip -t` passed. `benchmarks/review_archive.py` reproduces the derived `review.json` and `trials.csv` from that archive; two independent local executions were byte-identical (`cmp` PASS; Python syntax check PASS). Historical evidence lives outside the CI path filter for `benchmarks/results/**`; no engine, comparator, or test threshold changed. The previous regression fingerprint remains the approved input for the exact regression gate.

### Comparable browser benchmark

Chrome 158.0.8127.88 headless, Linux Ubuntu 24.04.5, 4 logical CPUs AMD EPYC 9V45, approximately 16 GB RAM (runner metadata; physical power/thermal state not captured), Node 24.19.0 for separate low-level tests; native LilyPond 2.26.0. These timings are one common desktop runner, not mobile and not comparable to earlier runs with different hardware as a controlled speedup.

| Scenario | Candidate p50 / p95 (ms) | Sightread p50 / p95 (ms) |
|---|---:|---:|
| Monody warm (30 per engine) | 571.2 / 618.1 | 565.5 / 602.5 |
| Quartet warm (30 per engine) | 622.1 / 675.6 | 611.0 / 637.3 |
| Monody first SVG ready, warm (image decode included) | 579.9 / 628.0 | 574.0 / 611.9 |
| Quartet first SVG ready, warm | 630.9 / 685.5 | 619.8 / 646.8 |

Startup (five independent profiles each; p50 ms): fresh profile preload candidate 352.0, reference 309.8; first compile candidate 1293.0, reference 1265.9; fresh worker in cache-enabled profile preload candidate 309.3, reference 275.8; first compile 1237.5 and 1248.0. This is a cache-enabled scenario, **not proof** of an HTTP cache hit, zero-byte transfer, or external network download speed. All raw startup p50/p95 distributions (nearest rank) are in the derived review. Browser corpus: 74 per-engine/fixture/format rows (63 success, 9 warning success, 2 expected failures). Four included-file point-and-click URI locations validated; PDF/editor navigation remains untested.

| Asset totals (three main payloads; decimal MB) | Candidate | Sightread |
|---|---:|---:|
| Raw | 31.410 | 31.370 |
| Gzip level 9 estimate | 20.679 | 20.624 |
| Brotli level 11 estimate | 19.284 | 19.230 |

Transport estimates are offline compressions, not measured HTTP transfers; wrapper/manifest overhead excluded. Candidate's 15 MB compressed hypothesis is missed on both estimates. The 500 ms representative warm monody hypothesis is missed; 1 s warm first-page-ready proxy is met at p50 and p95 on both fixtures.

The 1,000 alternating public API jobs all completed; p50 493.1 ms, p95 546.7 ms, min/max 431.2/621.4 ms, total elapsed 495111.1 ms. The 30 internal profiling compilations all reported exactly 268435456 bytes (256 MiB) allocated linear memory before and after callMain. No measured growth inside those 30 calls; this neither measures retained worker memory across jobs nor demonstrates absence of a leak. The 150 MB hypothesis is missed for allocated linear memory. Internal profiling p50: instantiation/setup 44.7 ms (FS setup included 41.9 ms), callMain 426.1 ms (includes Guile initialization), extraction 0.1 ms. First internal trial is included, not discarded. No RSS, GC, used heap or separate Guile timing inferred.

### Graphical deviation review (diagnostic, not acceptance)

All 111 individual native/reference/candidate checks PASS and all MIDI comparisons PASS; strict parity remains FAIL (12 candidate SVG + 4 candidate PDF; 12 Sightread SVG + 12 Sightread PDF). Observed strict-difference fingerprint `0b1220069eb0562550c781b12a714fabb3b8284b7925c9f176ed5d0570ac8a05` exactly reproduces the recorded baseline with matching engine/corpus/host identity. No compatibility difference hidden or newly waived.

- **SVG glyph/text identity:** on all 21 paired candidate/native pages, exact path-data multisets, text-label multisets and root attributes agree. Sightread has unmatched path data on all 21 pages (text-label multisets match). This does not guarantee identical glyph positions, line/rectangle geometry, inherited styling or drawing order.
- **SVG layout and typography, significant:** candidate path data with ordered ancestor transform strings differs on six pages: monody, rhythm, contemporary, Unicode and both book pages. Text position transforms differ on all 21 pages. Example: contemporary *sul pont.* vertical translation 8.7533 native vs 8.3120 candidate; Unicode title horizontal translation 48.5347 vs 49.3371; common tagline horizontal translation 50.4638 vs 51.2491. These are inspection findings, not a proven causal font diagnosis. Text is preserved, but positioning must be investigated (font/metrics/layout), particularly rhythm, Unicode and contemporary notation. The includes and warning candidate raster differences are confined to the footer bounding box on their only page, a lower-priority visual discrepancy.
- **SVG raster:** 144-dpi same-Chrome canvas with common browser fallback fonts, 21 pages each. Total absolute grayscale difference / native ink, weighted by page ink: candidate 1.840%, Sightread 2.351%. Candidate worst per-page ratios are contemporary 109.426%, Unicode 96.447%, rhythm 92.218%; on sparse pages moved glyphs can produce a ratio above 100%, so these are neither percent of pixels nor percent musical error. These gaps are substantial and cannot be dismissed by the lower weighted aggregate (large orchestra pages dominate). The derived review lists each page and its changed bounding box.
- **PDF:** candidate chamber, orchestra and Scheme differ only in exact 72-dpi raster digest; contemporary differs only in extracted text whitespace. Same artifact names, page geometry and font signature, text equal after removing whitespace for this *diagnostic* check. Sightread all twelve PDF raster signatures differ; contemporary also extraction whitespace. PDF comparison remains strict; previous independent 144-dpi local PDF diagnostic remains separate from the SVG canvas numbers.

Suggested investigation priorities: isolate font metric/fallback and text layout changes (especially contemporary, rhythm, Unicode), then inspect transform/spacing propagation and exact SVG drawing order; re-run the strict comparison on actual candidate changes, and if differences change require explicit review rather than silently updating the golden. Do not equate exact path contours with full engraving equivalence.

| Criterion | Gate state after run 49892642492 |
|---|---|
| Corpus, native/Node/real browser outputs, MIDI, protocol/VFS regressions | PASS in measured scope |
| Recorded-deviation regression, raster measurement | PASS (measurement/regression, not strict parity) |
| Strict graphical parity | FAIL; review documented above; typography/layout investigation pending |
| Representative warm, startup, first-SVG-ready, internal timings | PASS as measurements; warm simple target missed |
| Asset sizing and HTTP cache/transfer evidence | PASS offline sizes; actual HTTP cache-hit and wire bytes NOT MEASURED |
| 1,000 sequential desktop jobs and allocated linear-memory profiling | PASS; 150 MB target missed; retained heap/GC/process attribution not measured |
| Immutable full data and reproducible derived summary | PASS (complete artifact archived and verified) |
| Phase 05 handoff | BLOCKED pending measured transfer evidence and resolution or explicit review decision on strict graphical deviations |

No engine optimization undertaken in this archival commit. Phase 04 benchmarks are a preserved baseline, not a declaration of full musical/graphical equivalence or mobile readiness.

## Targeted follow-up: actual HTTP and font supply audit (base 043920d1d22ef64fce833d86a914cd42a49364b7)

The archived run is unchanged. To separate true transfer/cache behavior from the previous timing and compression estimates, `benchmarks/transport/` implements a loopback-only static HTTP server, precomputed raw/gzip-9/Brotli-11 representations with exact raw hashes, per-request response status/encoding/body bytes and header bytes, marker-bounded phases, and an actual Chrome comparison using the existing monody fixture and public candidate/Sightread worker APIs. Five independent profiles per engine per encoding (30 Chrome sessions), alternating engine order; each session compiles and decodes SVG in a cold worker and a new worker in the same profile. Fresh profile download of each of the three main assets is required; no core request, 304-only revalidation, and payload retransmission are explicitly distinct outcomes. Measurements report successful application response bytes at the server, not request bytes, packet/TLS overhead or WAN latency. The original compressor/engine payloads remain unchanged; HTTP encoding is an outer representation. All request rows and browser output hashes are evidence.

A separate `font_inventory.py` compares exact font hashes and fontconfig text in hydrated candidate/reference runtime packages and native distribution, including same-name/different-byte and no-bundle-match cases. This is diagnostic only: byte identity cannot prove actual Fontconfig/Pango selection or explain typography/layout differences. Strict parity remains FAIL, no comparator or tolerance changes. The next investigation should isolate font selection and native vs Wasm text metrics using these results.

Dedicated trusted-main workflow `.github/workflows/phase04-http.yml` verifies and hydrates the existing exact-key engine cache and pinned host. A cache miss fails visibly rather than triggering a full build. The new path filter does not invoke the full integration stress suite. No release or engine optimization.

Local checks: `python3 -m unittest discover -s benchmarks/transport -p 'test_*.py' -v` PASS 5/5 (actual HTTP gzip/conditional payload and diagnostic accounting, font inventory classification and malformed input); `node --check benchmarks/transport/browser.mjs`, `python3 -m py_compile benchmarks/transport/*.py`, workflow YAML parse PASS. Local Chrome executable wasn't runnable and ChromeDriver/Brotli CLI unavailable, so actual browser/engine and Brotli transfer measurements remain NOT RUN until the dedicated CI completes. Font inventory against real engines NOT RUN. Preserve original raw CI artifact after actual execution before final baseline handoff.

## Root cause of the strict graphical deviations — 2026-12-18 (diagnostic, run 50293491472)

Diagnostic workflow `.github/workflows/parity-text-metrics.yml`, scripts `scripts/phase04/text_metrics.py` and `scripts/phase04/signature_diff.py`; evidence in `benchmarks/archives/50293491472/`. Nothing in the comparator, the reviewed baseline or the engine changed; strict parity remains FAIL.

- **Text positions: host fonts in the native reference.** The official native binary's own `fonts.conf` scans `/usr/share/fonts`. In the SVG backend it receives `DejaVuSerif.ttf` from the host for text; in the PDF backend it uses the bundled `C059-Roman.otf`. With a fonts.conf restricted to the bundled LilyPond fonts, native SVG uses `texgyreschola-regular.otf` (advance widths equal to C059) and every one of 44 text positions equals the Wasm candidate. The unrestricted run reproduces the archived native positions exactly (44/44), so the archived reference carries the same dependency. Page-centred texts confirm it: implied width vs C059 advance widths +4.3% to +8.5% for archived native, −0.2% to −0.7% for both Wasm and restricted native. Hinting settings change nothing. Archived native and Wasm PDFs already placed text identically (same `Tm`/`TJ` operators).
- **The earlier text-stack hypothesis is refuted for this corpus.** The native binary uses newer FreeType/HarfBuzz/Pango/GLib than the Wasm lock, but with the same fonts selected the outputs agree; no engine rebuild is needed to explain the deviations.
- **Remaining SVG difference: paint order.** Against the restricted native, all 21 candidate SVG pages contain exactly the same elements and attributes, in a different order (0/21 with the host-font native). The strict signature preserves child order, so it still reports 12 candidate SVG differences. The order's cause is not determined.
- **Remaining PDF difference: rasterisation at 72 dpi.** All candidate PDF pages are pixel-identical at 300 dpi (CI and local poppler). At 72 dpi chamber and Scheme differ by one pixel of delta 1/255; orchestra has 189–294 pixels per page of delta 1/255 and, on pages 2–3, one small glyph snapped one pixel. Contemporary differs only in `pdftotext -layout` whitespace with an identical raster.

Decisions open (not taken): whether the phase 04 native reference should run with host fonts excluded, and whether to add a paint-order-insensitive SVG level and a 300-dpi PDF level reported next to the strict signature. Either changes the recorded differences, so the reviewed baseline would need explicit re-review; it is never updated automatically.
