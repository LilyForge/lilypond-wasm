# Phase 08 — Offline, persistence and packaging (experimental)

Base: phase07-preview at 9e39ae27edc79201479e1677b110783a13cab73c.
Phase07 browser acceptance PASS at fc77c38 (50149387455). Physical mobile edited-source latency is still NOT ACCEPTED; strict graphical parity remains FAIL. Neither gate is waived by this phase.

## Scope and implementation

The phase07 engine artifact (run 50075003325, artifact 17134530183, ZIP SHA-256 bf3f3c410cbe10699f9d4b03d25a078ea24f24e4a254bffd7a44fbc566eddb1e) was downloaded and verified locally. It contains 13,612,661-byte WASM, 186,475-byte glue and 15,966,399-byte compressed runtime (70,333,269 bytes unpacked). Stage validates exact manifest and each pinned asset, with PDF, native SVG, MIDI, fonts and standard library of the previously tested candidate. No toolchain or engine flags changed.

Files: scripts/phase08/stage.py, service worker and install UI, app manifest/icons, recovery and host probe, clean consumer and Vite example, browser acceptance driver; packages/compiler/package.json, project-store.mjs, engine streaming-compile fallback; phase07 demo snapshot accessors (existing behavior unchanged); phase08 tests/workflow; ADR and README. The engine is not rebuilt.

See [ADR](../adr/phase08-offline.md) for atomic install, cache/version ownership, project recovery, native host and package decisions. A verified release is a single digest-bound graph, not a signed package. No automatic activation when old clients exist. The demo has explicit Save, backup/export and import. The recovery page unregisters only its scoped SW; close all tabs and return online. It does not erase projects. Browser persistence is not guaranteed.

## Evidence at implementation

- Local Node v24.24.0: 23/23 controller, snapshot and project-store tests PASS.
- Python 3.12: 37/37 original Python regressions and 7/7 Phase05 tests PASS. Phase00 lock metadata PASS (full archive/host verification not repeated).
- Real phase07 artifact: SHA-256 matched; stage checks all asset hashes and sizes; Phase08 stage tests 2/2 PASS with actual engine candidate.
- npm pack from staged package and clean consumer npm install --offline --ignore-scripts --no-audit --no-fund: PASS, ESM export resolves. Browser package compilation and TypeScript consumer check await CI.
- Local Chrome/ChromeDriver unavailable (installed wrapper has no executable, no driver); actual browser automation NOT RUN locally. CI tests real candidate using ChromeDriver and CDP offline, with request accounting, reload, multifile, output signatures, saved project, eviction/recovery, corrupt/fixed upgrade, rollback and fresh manifest mismatch. Test evidence is acceptance/browser.json in CI artifact.
- Physical iPadOS/Android, native WebView host probe, storage pressure/quota on devices, actual PWA home-screen install, Vite build, cross-browser and security gates: NOT RUN. No release claim.
- The artifact expires 2026-12-24: regenerate and re-pin exact engine evidence before further ephemeral CI runs. No Pages/registry deployment, no main merge.

## Gate at implementation

| Criterion | Status |
|---|---|
| Pinned release inputs and complete manifest integrity | PASS locally |
| Missing/corrupt asset, upgrade and recovery without project loss | IMPLEMENTED; real browser NOT RUN pending CI |
| Verified actual compile and reload offline, multifile, SVG/PDF/MIDI | NOT RUN pending CI |
| Clean npm installation and ESM export | PASS local, types/browser pending CI |
| Native WebView and physical devices | NOT RUN |
| Strict graphical parity and mobile edited-source latency | FAIL / NOT ACCEPTED inherited |

Handoff: inspect CI evidence before acceptance or phase09. Device tests remain phase10; retain phase07 mobile diagnostics, not fixed here.

### First CI run 50161150172 (1669584)

Chrome 158 Linux real browser: clean package actual SVG/PDF/MIDI PASS, fresh install PASS, offline reload and saved multifile snapshot PASS, offline real SVG/PDF/MIDI PASS including signatures. Overall FAIL: one HTTP request occurred during the measurement following reload; raw artifact 17165823232 lists it as the browser's automatic /app/sw.js update check. Engine/data requests were not observed in that segment. Do not waive the strict job-window no-request check. Revised harness disconnects the static origin physically before offline reload, retains evidence of denied requests, waits for navigation/update-check settling, and asserts zero requests during the job window. Repair/upgrade/rollback were not reached in the first run. TypeScript clean consumer and prior regressions/staging PASS in CI.

### Second CI run 50161508893 (05691a5)

Static origin disconnected in addition to CDP page offline: actual clean package, fresh install, offline reload, persisted multifile source and all output signatures PASS. Overall FAIL again because the browser scheduled a denied SW script update during the job window. Revised accounting records request headers and denial state. The only narrowly classified exception is a browser-managed service worker script update request (actual Service-Worker: script or Sec-Fetch-Dest: serviceworker header, exact SW URL, no served bytes); every other request during the compile window still fails. This separates platform lifecycle from compiler/app requests instead of claiming no browser request whatsoever. The test now actually closes old tabs for update and rollback activation.

### Third CI run 50161913638 (78f7b2b)

**PASS**. Chrome 158.0.8127.88 on Linux; raw artifact 17166710192. Actual candidate packaged compilation in clean consumer, fresh verified install, disconnected-origin reload, IndexedDB project restored, multifile SVG/PDF/MIDI and signatures PASS. The single denied automatic service worker update was conclusively identified by Service-Worker: script and Sec-Fetch-Dest: serviceworker headers. Zero compiler/application HTTP requests in the job window. Evicted runtime rejected readiness and compilation; repair restored project. Corrupt upgrade rejected, old version remained active; corrected version waited and activated only after closing all old clients; rollback retained project; invalid fresh manifest never claimed readiness. Release decoded asset size 29,824,407 bytes; gzip estimate 19,943,856 bytes. These are asset sizes, not measured browser RSS or transfer. Core phase08 browser gates PASS on Linux Chrome only; physical hosts remain NOT RUN.

Additional follow-up checks extend this evidence with actual downloaded backup, project database eviction and offline import, invalid import retention, Scheme execution during offline compile, Vite and browser-host probe. These follow-up tests are pending in the next CI, not claimed PASS here.

### Fourth CI run 50162459267 (46445e2)

Vite production build and actual local SVG PASS; bundled origin host probe without service worker in Chromium PASS; Scheme execution and all initial offline checks PASS. Overall FAIL: the new tab reopened while the browser was still activating the waiting worker and temporarily acquired the old controller. The revised harness closes the controlled tab and waits on an uncontrolled, same-origin page until the registration reports activation completed before reopening. This does not force activation or change the production update strategy. Backup/IndexedDB loss tests not reached.

### Final CI run 50162810124 (15ef8c3)

**Overall PASS**, 39 real-browser checks on Chrome 158.0.8127.88 Linux. All prior gates retested without waiver, including actual Scheme execution offline, local Vite production consumer, local bundle probe without SW, downloaded JSON backup, deliberate deletion of IndexedDB, offline import of original multifile project, invalid-import retention, and saved snapshot recovery. The compile window included zero compiler/application HTTP requests; the browser's one identified SW update-script request was denied by the disconnected static origin. Upgrade/rollback waited for activation outside the old client scope. The complete test log and JSON artifact are linked below.

- [Green final CI](https://github.com/LilyForge/lilypond-wasm/actions/runs/50162810124)
- [Raw evidence artifact](https://github.com/LilyForge/lilypond-wasm/actions/runs/50162810124/artifacts/17166163184): verified ZIP SHA-256 a87cfcc220866ece02f28bbc3942e85f50d189eedb1d5875667988c1795570e5. Browser result and release manifest archived under benchmarks/archives/50162810124.
- [Tested static PWA and local ESM package artifact](https://github.com/LilyForge/lilypond-wasm/actions/runs/50162810124/artifacts/17165798566): upload-reported ZIP SHA-256 191e6406becb4e1372646aa1e6f40c57800a44fb8866810042f2b2d3ef3f565d. Temporary CI artifact only, not published to Pages/npm or a production release.
- Actual decoded release assets 29,824,407 bytes (~28.44 MiB), gzip estimate 19,943,856 bytes (~19.02 MiB). No new runtime memory/latency claims.

| Final gate | Result |
|---|---|
| Full verified release, clean consumer, types, actual ESM/Vite compilation | PASS |
| Fresh installation and actual SVG/PDF/MIDI + Scheme multifile compilation after disconnected-origin reload | PASS |
| Missing/corrupt assets, upgrade, rollback, recovery | PASS |
| Project persistence, actual portable export & offline import after IndexedDB deletion | PASS |
| Native WebView/device, quota pressure, Firefox/WebKit, store review | NOT RUN |
| Inherited strict graphics parity, mobile edited-source latency | FAIL / NOT ACCEPTED |

Phase08 web gate PASS within the tested experimental Chromium scope. Ready to plan phase09, without any device or production-release claim. No main merge, no desktop repository changes.
