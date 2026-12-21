# Acceptance gates — consolidated

One row per gate of the plan's acceptance matrix, with the latest state on the integration branch `phase09-security` (2026-12-18). States: PASS needs evidence; FAIL is a failed test; BLOCKED is a missing prerequisite; NOT RUN is a test not performed. A row can carry two states when the gate covers different targets. Web and mobile releases have separate gates. Details are in the linked reports and in [status.md](status.md).

| Gate | Phase | State | Evidence | Open |
|---|---|---|---|---|
| Provenance | 00–01 | PASS | Phase 00 lock, 24 pinned inputs 48755054581 ([00](reports/00-provenance-probe.md), [01](reports/01-build-riproducibile.md)) | Linked SBOM BLOCKED (phase 09) |
| Build | 01 | PASS | Source build 48767604094; byte-identical rebuild 50248933973 and later | Independent host reconstruction NOT RUN; debug/profiling build open |
| API and cancellation | 02 | PASS | Real worker, heartbeat, cancel, timeout, restart 49374304140 ([02](reports/02-api-e-worker.md)) | — |
| Projects and isolation | 03 | PASS | 49791064154, 49803532582 ([03](reports/03-vfs-progetti-multifile.md)); adversarial cases phase 09 | — |
| Musical equivalence | 04, 07 | FAIL | MIDI and 111 output checks PASS 49837115042; strict SVG/PDF parity 40 differences ([04](reports/04-compatibilita-e-benchmark.md)) | Decision pending on hermetic native reference (root cause 50293491472) |
| Performance | 04–06, 10 | PASS desktop / NOT RUN devices | Desktop Chrome benchmarks 49881987959, 50031061025, 50281179150 ([05](reports/05-ottimizzazione-toolchain.md), [06](reports/06-runtime-scheduling.md)) | Informal smartphone report of 4–5 s on edited score not accepted; physical-device measurement phase 10 |
| Memory | 05–06, 10 | PASS desktop / NOT RUN devices | Peak linear memory profiles 49892642492; -Oz/128 MiB selected; memory probe to 1 GiB on four desktop engines 50314461433 | Real score growing past 128 MiB; iOS/Android limits phase 10 |
| Guile state | 06 | PASS | Fresh instance per pass; 1,000 sequential jobs 49892642492 | — |
| Output | 07 | PASS desktop | Phase 07 e2e (SVG/PDF/MIDI, multipage, safe preview, point-and-click) on Chrome, Chromium, Firefox, WebKit 50301455316 ([07](reports/07-output-preview-point-and-click.md)) | Devices NOT RUN; strict parity under Musical equivalence |
| Offline | 08, 10 | PASS desktop / NOT RUN devices | Install, offline compile, upgrade, rollback, backup on four desktop engines 50311041097 ([08](reports/08-offline-storage-distribuzione.md)) | PWA and WebViews on devices, quota pressure phase 10 |
| Security | 09 | PASS tested cases / BLOCKED | Protocol, isolation, CSP, cache, limits ([09](reports/09-security.md)) | Linked SBOM and full OSV coverage BLOCKED; exhaustive host audit open |
| Web browsers | 10 | PASS Playwright desktop / NOT RUN Safari | Chromium 161, Firefox 162, WebKit 27.2 for phases 07–09 | Real Safari on macOS; desktop WebKit is not Safari |
| iPad | 10 | PASS demo in Safari (tested scope) / NOT RUN | iPadOS 27.2: demo and phase 04 corpus compile in a Safari worker after the stack fix ([ADR](adr/phase05-wasm-locals.md), [status](status.md)) | PWA, WKWebView, other iPadOS versions; phase 10 measurements |
| Android | 10 | NOT RUN | — | Chrome/PWA and System WebView on a physical device |
| Licenses/store | 09, 11 | BLOCKED | Inventory and source candidates ([licenses](../licenses/phase09-distribution.md)) | Corresponding source, legal and store review |
| Package | 11 | NOT RUN | Private npm staging and clean consumers PASS in phase 08 (test bundle only) | RC, versioned tarball, release CI |
| Handoff | 12 | NOT RUN | — | — |

Release: not allowed. Any FAIL or BLOCKED above blocks the relevant release; a desktop result never stands in for a mobile one.
