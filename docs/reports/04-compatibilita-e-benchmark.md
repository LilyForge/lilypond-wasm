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
