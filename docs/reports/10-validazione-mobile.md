# Phase 10 — Validation on browsers, iPadOS and Android (2026-12-22)

Base: 76aaa4ff76fd976124e6f38deb5672b55108aa62 (`phase09-security`). Changes are on branch `phase10-validation`, pushed; no PR. Engine in every run: the pinned `oz-memory-128-locals` (`lilypond.wasm` a92d1c19…, rebuild artifact `pinned-engine-50748094138-1`, verified against `scripts/ci/pinned-engine.json`). Comparison engine: pinned Sightread 0.2.0 / engine v0.1.1, three assets verified against `build/sightread-baseline.json`.

Evidence: [`benchmarks/archives/phase10-20261222/`](../../benchmarks/archives/phase10-20261222/summary.md) (summary, per-run JSON, `trials.csv`; device serials, UDIDs, names and LAN addresses removed). Reproduction: [device test plan](../device-test-plan.md).

## Outcome

The engine produces the same SVG and MIDI on every target measured, and works offline on a physical iPad. It is not proven for release on either mobile platform: no WKWebView on a physical Apple device, no Home Screen or Airplane Mode check, and the only Android WebView evidence is from a device far below the interactive budget.

## Scope and changes

| Path | Change |
|---|---|
| `scripts/phase10/` | Suite, harness page, staging, drivers, static server, offline scenario, summary tool, Android WebView host, WKWebView host |
| `tests/phase10/` | 5 Node and 4 Python tests without engine |
| `scripts/phase08/stage.py` | `stage()` accepts extra release files; release metadata takes the engine profile from the pin (it still said `oz-memory-128`) |
| `.github/workflows/regression.yml` | Runs the phase 10 tests |
| `docs/` | This report, support policy, test plan, ADR, gates, status; amendments to the phase 05 and 06 ADRs |

`packages/compiler` is unchanged. No desktop repository change.

## Device matrix

| Label | Model | OS | RAM | Engine | Priority | Connection |
|---|---|---|---|---|---|---|
| iPad | iPad Air 13-inch (M3), iPad15,5 | iPadOS 27.2 | 8 GB (Apple specification) | Safari 27.2 | recent iPad | HTTPS over Wi-Fi |
| Huawei | AGS-L09 | Android 7.0 (API 24) | 1.9 GB (`MemTotal`) | Chrome and System WebView 114.0.5735.196 | low-resource Android tablet | USB |
| Xiaomi | 2210132G (13 Pro) | Android 16 (API 36) | 10.9 GB (`MemTotal`) | Chrome 159.0.8154.112 | recent Android phone | wireless adb |
| Mac | Mac15,9 (M3 Max) | macOS 14.8.9 | 64 GB | Chrome 159.0.8154.113, Safari 26.6.1, WebKit 19618.3.11.11.5 (WKWebView), Playwright Firefox 162.0.1 | desktop | loopback |

Not available: a low-resource iPad, a mid-range Android, an iPhone. Desktop figures are not mobile figures.

## Method

Profiles: *full* = 5 cold starts, 30 warm jobs per score, 200-job session, 20-edit bursts, large scores 4–128 bars, allocation 64/192/384 MiB; *quick* = 3, 10, 25, 12, 4–32 bars, 64/192 MiB. Percentiles are nearest rank. Full: iPad, Xiaomi (partial), Chrome, Firefox, Safari, WKWebView on the Mac. Quick: Huawei Chrome and WebView, every Sightread run. A large score is ten staves of sixteenth notes, one repeated bar pattern, SVG only; ladders stop at the first failure.

The harness received fixes while the phase ran (screen wake lock, custom schemes, reference output filtering, persistence request timeout, scheduler policy comparison). The engine and `packages/compiler` did not change; timing scenarios are the same code across runs. Engines ran one after the other, not interleaved, and some Mac runs overlapped device runs served from the same Mac: treat differences of a few tens of percent as inconclusive.

## Measurements (ms unless stated; p50 / p95)

| Target | Preload | First compile | Warm monody | Warm quartet | Orchestra SVG | Largest bars OK | Session |
|---|---|---|---|---|---|---|---|
| iPad Safari | 383 / 5551 | 549 / 550 | 434 / 458 | 456 / 587 | 27.6 s | 128 | 353 / 424 (n=200) |
| Huawei Chrome | 1846 / 1898 | 13490 / 19092 | 13206 / 13254 | 14038 / 14890 | timeout 300 s | 4 | 10305 / 10418 (n=25) |
| Huawei WebView | 1867 / 1952 | 12152 / 21061 | 12170 / 15887 | 13270 / 13939 | timeout 300 s | 4 | 9288 / 9409 (n=25) |
| Xiaomi Chrome | 720 / 8887 | 1445 / 1783 | 1304 / 1429 | 1431 / 1543 | 108.3 s | 4 (run stopped during 8) | NOT RUN |
| Mac Chrome | 149 / 156 | 486 / 616 | 471 / 483 | 520 / 528 | 39.1 s | 128 | 378 / 385 (n=200) |
| Mac Safari | 183 / 188 | 610 / 633 | 470 / 599 | 502 / 641 | 30.9 s | 128 | 445 / 461 (n=200) |
| Mac WKWebView | 171 / 186 | 657 / 666 | 490 / 519 | 516 / 522 | 33.3 s | 64 (128 timeout) | 377 / 386 (n=200) |
| Mac Firefox | 214 / 341 | 617 / 621 | 584 / 602 | 622 / 631 | 38.5 s | 128 | 483 / 509 (n=200) |

The preload p95 on the iPad and Xiaomi is the first load over Wi-Fi. First page (SVG image decoded) adds 1–20 ms to a warm compile; editor paint was not measured. The Xiaomi run was stopped when the phone had to leave: 155 records, none failed; why it is about three times slower than the iPad on warm jobs is not established (unplugged; thermal and vendor power policy not examined).

### Same device, LilyForge and Sightread

| Target | Warm monody p50 | First compile p50 | Orchestra SVG | Corpus |
|---|---|---|---|---|
| iPad Safari | 434 vs **all fail** | 549 vs fail | 27.6 s vs fail | 37/37 vs 0/37 |
| Huawei Chrome | 13206 vs 12918 | 13490 vs 21604 | both time out | 36/37 vs 36/37 |
| Mac Chrome | 471 vs 524 | 486 vs 830 | 39.1 vs 41.0 s | 37/37 both |
| Mac Safari | 470 vs 435 | 610 vs 595 | 30.9 vs 29.4 s | 37/37 both |
| Mac Firefox | 584 vs 629 | 617 vs 656 | 38.5 vs 38.6 s | 37/37 both |

On the iPad, Sightread fails with a stack overflow in Guile's `convert_assignment`, the defect fixed by [coalesced locals](../adr/phase05-wasm-locals.md). Elsewhere neither engine is clearly faster. Xiaomi comparison NOT RUN.

### Output equivalence

SVG and MIDI are byte-identical to Mac Chrome on iPad (24/24), Xiaomi (24/24), Huawei Chrome and WebView (23/23; the missing one is the orchestra timeout), Safari, WKWebView and Firefox (24/24). PDF bytes differ even between two runs of the same browser, so their hashes are not comparable; PDF content equivalence across devices was not checked. This is equivalence between Wasm hosts, not with native LilyPond: the phase 04 strict parity FAIL is unchanged.

### Memory

Allocated linear memory: 128 MiB for simple scores; growth to 382 MiB (Huawei), 649 MiB (Xiaomi, WKWebView) and 856 MiB (iPad, 128 bars). The phase 05 open condition (a real score growing past 128 MiB) is met. Process memory, peak PSS from `dumpsys meminfo` sampled about every 8 s over a whole run: Huawei Chrome renderer 491 MiB (all Chrome processes 660 MiB); Huawei WebView app process 1326 MiB (no separate renderer on Android 7). Apple platforms: not measurable from the page, not inferred. Heap, GC and retained memory not measured.

### UI, lifecycle and recovery

- UI thread: largest 50 ms-timer gap 56 ms (iPad), 173 ms (Huawei Chrome), 648 ms (Huawei WebView, foreground; a 1030 ms gap occurred only while backgrounded). Mac Safari and WKWebView automation windows show ~1 s gaps, probably timer throttling of an unfocused window (not verified).
- Recovery, every target that ran it: deadline → `timed-out`; runaway recursion → `failed` (`allocate_stack failed`); Scheme error → diagnostic; cancel → `cancelled`; the next job succeeds in each case. Sightread on Huawei did not recover on the job following a large-score timeout.
- Huawei WebView: 61 s in background and two rotations during a run; it continued and finished.
- Long session: no upward drift (iPad first/last tenth p50 358/352 ms; 200 jobs, 0 failures). Mobile stress beyond 200 jobs NOT RUN.

### Rapid editing

Time from the last edit to its preview, default `terminate` policy vs `adaptive`, edits 400 ms apart:

| Target | terminate | adaptive |
|---|---|---|
| iPad | 899 | 498 |
| Mac Chrome | 653 | 522 |
| Huawei | 12178 | 12031 |

On the Huawei a compilation (about 10 s) is longer than any typing pause, so with either policy only the final revision is published, even with edits 1.5 s apart. On the Xiaomi (`terminate`) it was 7143 ms: the estimated load of a new worker with a retained Module rose to 5.9 s against 0.9 s cold; cause not established, not reproduced elsewhere. The default policy is unchanged; see the [runtime ADR](../adr/phase06-runtime.md).

### PWA and offline (separate from the suite)

Interrupted engine download is refused, retry installs, the origin is then stopped and a reload compiles, deleting the caches fails closed with 503, repair restores: 5/5 PASS on Mac Chrome, Mac Firefox, iPad Safari and Huawei Chrome. This is an unreachable origin, not Airplane Mode, and a browser tab, not a Home Screen app. Eviction was simulated by deleting caches; real quota eviction NOT RUN. `navigator.storage.persist()` was not granted anywhere. Playwright WebKit offline: BLOCKED on this host (below). The Android WebView host runs from packaged assets without INTERNET permission, so its whole suite is offline by construction; it has no service worker.

### Touch and keyboard (Huawei, Chrome, demo page)

With real touch input through adb: compile, type with the on-screen keyboard, read the diagnostic of a broken edit (file:line:column, 7 s), tap a note and get the source selection. The note target is 5×4 CSS px: a touch 2 mm off selected nothing. Save/restore and PDF export by touch NOT RUN. iPad touch workflow NOT RUN.

## Budgets (benchmarks/PROTOCOL.md hypotheses)

| Budget | Result |
|---|---|
| Warm simple compile ≤ 500 ms | Met: iPad, Mac Chrome, Safari, WKWebView. Missed: Firefox (584), Xiaomi (1304), Huawei (12–13 s) |
| Warm readiness ≤ 1 s (SVG decoded) | Met: iPad, all Mac targets. Missed: Xiaomi (1317), Huawei |
| Compressed download ≤ 15 MB | Missed: 20.0 MB gzip estimate for the whole test release (phase 04: 19.3 MB Brotli) |
| Simple-score memory ≤ 150 MB | 134 MB allocated linear memory (met for that metric only); process memory of a simple score not measured |

## Scores beyond mobile capability

Orchestral corpus score (ten staves, 24 bars) in SVG: not possible within 300 s on the Huawei; 108 s on the Xiaomi; 28 s on the iPad. The same score as PDF or MIDI takes about 2 s on the Mac. Ten staves × 8 bars of sixteenths already exceeds 300 s on the Huawei.

## Defects and limits recorded for correction

| Id | Severity | Finding |
|---|---|---|
| P10-1 | Blocking for orchestral use | SVG output of large scores is about 20× slower than PDF, in both engines; on Mac Chrome the time falls after layout, between LilyPond's "output" (1.6 s) and "drawing" (39 s) progress lines. Cause not investigated |
| P10-2 | Blocking for slow devices | Rapid typing starves the preview when a compile outlasts the pauses |
| P10-3 | Open | Xiaomi new-worker load rose to 5.9 s after repeated termination |
| P10-4 | Usability | Point-and-click targets too small for touch |
| P10-5 | Out of scope (maintainer, 2026-12-22) | 2 GB Android 7 class is outside the interactive budget; declared unsupported |

Harness defects found and fixed during the phase (not engine defects): DevTools rejections were swallowed; `storage.persist()` blocked installation on Firefox; a second tab with the same run ID interrupted a run; Sightread's MIDI was decoded as SVG.

## Regressions

| Command | Environment | Result |
|---|---|---|
| `python3 -m unittest discover` on `tests`, `tests/phase05`, `tests/phase08`, `tests/phase10`, `benchmarks/transport` | Mac, Python 3.13 | PASS (one phase 08 test skipped without `PHASE08_DIST`) |
| `node --test` over phases 02, 03, 06, 08, 09, 10 | Node 25.8.1 (CI pins 24) | 51/51 PASS |
| `tsc` 5.8.3 public contract; syntax of all scripts | Mac | PASS |
| `scripts/browsers/phase08.mjs firefox` with the Vite step removed in a temporary copy | Playwright Firefox 162 | PASS; **Vite step NOT RUN** (package not cached, download not authorized) |
| Phase 07 and 09 browser suites, local | — | NOT RUN (compiler unchanged); run in CI, next row |
| Regression [51049006678](https://github.com/LilyForge/lilypond-wasm/actions/runs/51049006678) on f7f102a: unit tier with the phase 10 tests, phase 07/08/09 browser suites (Vite step included), restart cost | Linux CI | PASS (the three per-engine `phase09 protocol` jobs are skipped; the single protocol job passed) |
| Playwright WebKit | macOS 14 | BLOCKED: build 2251 rejects a protocol setting (`Unknown setting: PushAPIEnabled`); Linux CI covers it for earlier phases |
| Playwright Chromium 161 | — | NOT RUN (not installed; installed Google Chrome used) |

## Gates

| Criterion | State |
|---|---|
| Real desktop tests automated and passing | PASS: Chrome, Firefox, Safari; WKWebView passes except 128 bars (size limit). WebKit/Chromium Playwright as above |
| Physical matrix holds evidence or NOT RUN for every scenario | PASS (matrix below) |
| iPadOS release gate (Safari and WKWebView physical) | BLOCKED: Safari evidence present; WKWebView needs Developer Mode, an Xcode supporting iPadOS 27 (this Mac has 15.4) and a signing team |
| Android release gate (Chrome and WebView physical) | FAIL: both run and are functionally correct on the Huawei, but miss every interactive budget; Xiaomi partial, WebView there NOT RUN |
| PWA/offline verified separately | PASS in browser tabs on four targets; Home Screen and Airplane Mode NOT RUN |
| Regressions, supported limits and recovery measured and reported | PASS |

## Scenario matrix (physical devices)

P = PASS, F = FAIL (size or budget limit), N = NOT RUN.

| Scenario | iPad Safari | iPad WKWebView | Huawei Chrome | Huawei WebView | Xiaomi Chrome | Xiaomi WebView / iPhone |
|---|---|---|---|---|---|---|
| Install, preload | P | N | P | P (packaged) | P | N |
| Cold and warm compile | P | N | F (budget) | F (budget) | F (budget) | N |
| Rapid editing | P | N | F (starved) | F (budget) | F (7 s) | N |
| Multifile, Scheme, fonts, all outputs, point-and-click | P | N | P | P | P | N |
| Large scores | P to 128 bars | N | F above 4 | F above 4 | P 4; 8 not finished | N |
| Long session | P (200) | N | P (25) | P (25) | N | N |
| Memory pressure | P to 384 MiB | N | P to 192 MiB | P to 192 MiB | P to 384 MiB | N |
| Cancel, timeout, error recovery | P | N | P | P | P | N |
| Page or renderer kill and recovery | N | N | N | N | N | N |
| Offline and reload | P | N | P | P (packaged) | N | N |
| Interrupted download, cache deletion | P | N | P | N (no service worker) | N | N |
| Home Screen app, Airplane Mode | N | — | N | — | N | N |
| Portrait and landscape | N | N | N | P | N | N |
| Background and foreground | N | N | N | P | N | N |
| Low Power Mode | N | N | N | N | N | N |
| Touch and keyboard workflow | N | N | P (partial) | N | N | N |

## Risks and limits

Single device per class; few trials on slow targets; thermal state not recorded (Android 7 has no thermal service; battery 26→31 °C on the Huawei during the first run, USB powered). Automation is not a person: WebDriver and DevTools runs do not exercise app switching or install flows. One corpus, synthetic. No App Store, Play or legal claim.

## Handoff to phase 11

1. Approve the rest of the support policy (proposed); 2 GB Android tablets were declared unsupported on 2026-12-22.
2. Run the manual checklist on the iPad; build the WKWebView host with a matching Xcode.
3. Measure a mid-range Android and finish the Xiaomi run, including WebView.
4. Investigate P10-1 before claiming orchestral use; evaluate `adaptive` as default (P10-2 needs a product answer besides it).

Phase 11 is not started by this work.
