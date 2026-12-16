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
