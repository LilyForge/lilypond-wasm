# Acceptance gates — consolidated

One row per gate of the plan's acceptance matrix, with the latest state on the integration branch `phase09-security` plus the phase 10 work on `phase10-validation` (2026-12-22). States: PASS needs evidence; FAIL is a failed test; BLOCKED is a missing prerequisite; NOT RUN is a test not performed. A row can carry two states when the gate covers different targets. Web and mobile releases have separate gates. Details are in the linked reports and in [status.md](status.md).

| Gate | Phase | State | Evidence | Open |
|---|---|---|---|---|
| Provenance | 00–01 | PASS | Phase 00 lock, 24 pinned inputs 48755054581 ([00](reports/00-provenance-probe.md), [01](reports/01-build-riproducibile.md)) | Linked SBOM BLOCKED (phase 09) |
| Build | 01 | PASS | Source build 48767604094; byte-identical rebuild 50248933973 and later | Independent host reconstruction NOT RUN; debug/profiling build open |
| API and cancellation | 02 | PASS | Real worker, heartbeat, cancel, timeout, restart 49374304140 ([02](reports/02-api-e-worker.md)) | — |
| Projects and isolation | 03 | PASS | 49791064154, 49803532582 ([03](reports/03-vfs-progetti-multifile.md)); adversarial cases phase 09 | — |
| Musical equivalence | 04, 07 | FAIL | MIDI and 111 output checks PASS 49837115042; strict SVG/PDF parity 40 differences ([04](reports/04-compatibilita-e-benchmark.md)) | Decision pending on hermetic native reference (root cause 50293491472) |
| Performance | 04–06, 10 | PASS desktop and iPad Safari / FAIL tested Android | [10](reports/10-validazione-mobile.md): warm simple score 434 ms iPad, 1.3 s Xiaomi 13 Pro, 12–13 s Android 7 2 GB | 500 ms budget missed on Android and Firefox; large-score SVG time; mid-range Android NOT RUN |
| Memory | 05–06, 10 | PASS tested scores / NOT RUN process on Apple | Linear memory to 856 MiB on iPad; Android PSS in [10](reports/10-validazione-mobile.md) | Low-resource iPad NOT RUN; simple-score process memory not measured |
| Guile state | 06 | PASS | Fresh instance per pass; 1,000 sequential jobs 49892642492 | — |
| Output | 07 | PASS desktop | Phase 07 e2e (SVG/PDF/MIDI, multipage, safe preview, point-and-click) on Chrome, Chromium, Firefox, WebKit 50301455316 ([07](reports/07-output-preview-point-and-click.md)) | Devices NOT RUN; strict parity under Musical equivalence |
| Offline | 08, 10 | PASS desktop, iPad Safari, Android Chrome | Interrupted install, origin stopped, cache deletion, repair ([10](reports/10-validazione-mobile.md)) | Home Screen app, Airplane Mode, real quota eviction NOT RUN |
| Security | 09 | PASS tested cases / BLOCKED | Protocol, isolation, CSP, cache, limits ([09](reports/09-security.md)) | Linked SBOM and full OSV coverage BLOCKED; exhaustive host audit open |
| Web browsers | 10 | PASS Chrome, Firefox, Safari on macOS / BLOCKED local Playwright WebKit | [10](reports/10-validazione-mobile.md); Chromium and WebKit on Linux CI for phases 07–09 | Phase 10 unit tests PASS in CI ([51049006678](https://github.com/LilyForge/lilypond-wasm/actions/runs/51049006678)); the device harness is not run in CI |
| iPad | 10 | PASS Safari (tested scope) / BLOCKED WKWebView | Full suite and offline on iPadOS 27.2 ([10](reports/10-validazione-mobile.md)) | WKWebView, Home Screen PWA, manual lifecycle checks, other versions |
| Android | 10 | FAIL interactive budget (low-resource) / NOT RUN mid-range | Chrome and WebView on Huawei AGS-L09 correct but 12–13 s; Chrome on Xiaomi 13 Pro partial ([10](reports/10-validazione-mobile.md)) | 2 GB class unsupported (maintainer, 2026-12-22); Xiaomi warm 1.3 s also misses 500 ms; mid-range device, Xiaomi WebView and complete run, PWA install |
| Licenses/store | 09, 11 | BLOCKED | Inventory and source candidates ([licenses](../licenses/phase09-distribution.md)) | Corresponding source, legal and store review |
| Package | 11 | NOT RUN | Private npm staging and clean consumers PASS in phase 08 (test bundle only) | RC, versioned tarball, release CI |
| Handoff | 12 | NOT RUN | — | — |

Release: not allowed. Any FAIL or BLOCKED above blocks the relevant release; a desktop result never stands in for a mobile one.
