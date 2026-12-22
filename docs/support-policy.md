# Support policy (experimental, proposed)

Derived only from the [phase 10 evidence](reports/10-validazione-mobile.md) on engine `oz-memory-128-locals`. No release exists; "supported" means tested and within the interactive budget in the measured scope. It is not a promise for other models, OS or browser versions. Status: proposed, maintainer approval pending, except that the maintainer decided on 2026-12-22 that 2 GB Android tablets are unsupported ([ADR](adr/phase10-support-policy.md)).

| Tier | Target (exact tested versions) | What was seen |
|---|---|---|
| Tested, within interactive budget | Safari on iPadOS 27.2, iPad Air 13-inch (M3) | Warm simple score 0.43 s; offline after install; 128-bar, ten-staff score completes in 143 s |
| Tested, within interactive budget | Google Chrome 159 and Safari 26.6.1 on macOS 14.8.9 (M3 Max); Firefox 162 (Playwright build) | Warm 0.47–0.58 s (Firefox slightly over the 0.5 s target) |
| Works, slower than budget | Chrome 159 on Xiaomi 13 Pro, Android 16 (partial run) | Warm 1.3 s; orchestral SVG 108 s |
| Unsupported: Android tablets with 2 GB RAM (may work, no timing or completion guarantee) | Measured on one: Chrome 114 and System WebView on Huawei AGS-L09, Android 7.0 | Warm 12–13 s; rapid typing publishes no preview until it stops; orchestral SVG exceeds 300 s |
| Not verified | iPad and iPhone WKWebView, iPhone Safari, Home Screen PWA, Airplane Mode, any low-resource iPad, any mid-range Android, other versions | NOT RUN |

Required features: secure context, module workers, `DecompressionStream`, WebAssembly, Web Crypto; offline use adds Service Worker and Cache API. A native host on its own scheme must opt that scheme in (`allowedSchemes`).

## Public limits

- One compilation per call is bounded by `timeoutMs` (at most 300 s). Large scores hit it first on slow devices; the result is `timed-out`, and the next job runs in a fresh worker.
- SVG is much slower than PDF or MIDI for large scores (orchestral corpus score on the iPad: SVG 28 s). Offer PDF for large scores instead of failing silently.
- Allocated linear memory grows with the score: 134 MB for simple scores, about 900 MB for 128 bars on ten staves. Devices with little RAM may kill the page before the engine reports an error; keep the source saved outside the worker.
- Note hit targets in the preview are about 5×4 CSS pixels at default zoom, far below touch guidelines.
- Storage can be evicted by the browser; keep an exported project backup.

## Messages a host should show

| `status` / `errorKind` | Suggested action |
|---|---|
| `timed-out` / `timeout` | "This score takes too long on this device." Offer a smaller selection or PDF on a faster device. |
| `failed` / `compile` | Show the diagnostics with file, line and column. |
| `runtime-error` / `worker-crash` | Retry once in a fresh worker (automatic for the next job), then report. |
| `io` | Name the asset; retry when online, or repair the offline install. |

No cloud fallback exists or is planned; no mode sends sources anywhere.
