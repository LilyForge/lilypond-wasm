# Phase 09 — Security and distribution readiness

Base: ed8d956930738e530d5f08ff089bb0b0ff0f449a. Validated checkpoint: f9ff15a83defd7cba21961c07a1c405a235ad1b8, CI [50241889348](https://github.com/LilyForge/lilypond-wasm/actions/runs/50241889348). Experimental Chromium/Linux only.

## Threat model and decisions
Untrusted scores and Scheme, project files, fonts, generated SVG/PDF, worker messages, cached assets and upstream dependencies cross distinct trust boundaries. Attackers may exhaust CPU/memory/storage, traverse paths, leak project data, inject markup, corrupt cache or exploit parser/host capabilities. Worker isolation, validated paths/messages, hard termination, bounded logs/output, SVG sanitization and verified cache are layered controls, not a proof of sandbox completeness. No host filesystem mount is intended. Preserve musical Scheme; no keyword blacklist. Same-origin CSP permits same-origin connections; dedicated origin and exhaustive Guile/host import audit remain open. No credentials or sensitive score contents should enter telemetry. PDF parser/viewer and font attack coverage incomplete.

## Evidence and gates
| Gate | State |
|---|---|
| Protocol, traversal, project isolation, cancellation and timeout recovery | PASS tested cases |
| Oversized log/output and recovery | PASS CI 50239789353 |
| Allocation attack | bounded failure tested; actual OOM not independently confirmed |
| Worker CSP | PASS test-only worker at production URL, CI 50239514099; not exhaustive engine network audit |
| Offline PWA recovery and corrupt cache repair | PASS tested cases; bare worker without persistent assets cannot guarantee restart |
| Asset pinning and distribution inventory | PASS CI 50240406973 |
| CycloneDX source candidates | generated CI 50241534604; linked SBOM BLOCKED |
| OSV | upstream commit lookup implemented; full coverage BLOCKED |
| Corresponding source, licenses and store review | BLOCKED / NOT RUN |
| Strict graphical parity | prior FAIL unchanged |
| Physical mobile devices and latency | NOT RUN / prior mobile latency not accepted |

Limits: output 64 MiB, logs 1 MiB; post-write output checks are not a pre-write filesystem quota. Cache verification adds hashing overhead; no new performance acceptance claimed. CI evidence artifact: phase09-browser-security-evidence. No release or main merge. Research-only phase 10 testing may proceed with these gates explicitly open; no production security signoff.

## Changed areas
Compiler controller/protocol/engine and tests; preview SVG sanitizer; offline service worker; phase09 workflow and supply_chain.py; licenses/phase09-distribution.md. See git history for exact diff. Source candidate inventory is not proof of actual linkage. Critical vulnerability findings must block release pending remediation. ReleaseAllowed remains false.

## Amendment 2026-12-18 — compiler worker CSP on Firefox and WebKit

Running the same phase 09 browser suite on Playwright desktop Firefox 162.0.1 and WebKit 27.2 (Playwright 1.66.1, CI [50296898997](https://github.com/LilyForge/lilypond-wasm/actions/runs/50296898997)) passed every adversarial check (deadline, cancellation, path rejection, project isolation, bounded allocation, oversized log and output, cross-origin engine, resource limits) and offline compilation without persistent cache, but the compiler Worker failed to start under the service worker on both. WebKit reported the cause: the worker policy `worker-src 'none'` refused the worker's own static imports (`protocol.mjs`, `engine.mjs`, `snapshot.mjs`). Module worker imports are fetched with destination "worker" and checked against `worker-src`; Chrome checks them against `script-src`, which is why the Chrome-only suite passed. Firefox closed the worker silently; policy variants (CI [50300508247](https://github.com/LilyForge/lilypond-wasm/actions/runs/50300508247)) passed without worker CSP, with `worker-src 'self'` and with `worker-src` omitted, and failed with an exact-URL allowlist of the four imports on the loopback origin (cause of that mismatch not determined).

Change: the service worker now sends `worker-src 'self'` for `packages/compiler/worker.mjs` (other directives unchanged: `default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; object-src 'none'; base-uri 'none'`). Under this service worker only integrity-checked release files are served same-origin, so a nested worker could only run release code; the compiler starts none. `tests/phase08/test_worker_csp.py` pins the directives and checks that the worker's static imports are same-directory modules. Regression [50301455316](https://github.com/LilyForge/lilypond-wasm/actions/runs/50301455316) (ed9dc76): all five phase 09 browser checks PASS on Chrome, Playwright Chromium 161.0.8219.4, Firefox 162.0.1 and WebKit 27.2, including the worker CSP probe (cross-origin `connect-src` violation reported) and cache tampering/repair. The worker CSP gate now holds on three desktop engines; it is still not an exhaustive engine network audit, and desktop WebKit is not Safari or WKWebView.
