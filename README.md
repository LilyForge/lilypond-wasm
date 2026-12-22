# LilyForge / lilypond-wasm

Browser-native GNU LilyPond engine for LilyForge: local compilation, mobile-first (iPadOS, then Android), offline after verified asset installation. Desktop LilyForge remains unchanged. Phase 01 candidate builds and smoke tests passed in CI; phase 02 supplies a browser Worker API candidate. No release.

## Phase 04 — compatibility and benchmark candidate

Original fixture corpus in `tests/phase04/`, native/Node comparator and Chrome benchmark in `scripts/phase04/`. The integration workflow runs these on the validated cached engine; raw evidence is retained in the CI artifact. Run comparator mutation tests with `python3 -m unittest discover -s tests -p test_phase04_compare.py -v`. See [phase 04 report](docs/reports/04-compatibilita-e-benchmark.md). Gate pending; no optimization or release.

## Phase 03 — multifile project synchronization candidate

Opt into differential synchronization by passing `projectId` and `revision` with the existing complete `files` snapshot. The caller retains authoritative content; the worker receives only changed bytes for a consecutive job of the same project, plus deletion metadata. The first job, project switch or worker reset replays the full snapshot. This is not incremental engraving. Results include `synchronization` payload counters on acknowledged jobs. Paths are case-sensitive POSIX NFC; binary files use Uint8Array. For custom TTF/OTF resources, include the file in the snapshot and register it in the source with native LilyPond, e.g. `#(ly:font-config-add-font (ly:find-file "fonts/MyFont.ttf" #t))`. The bundled font configuration is reused per fresh instance; PNG works with SVG/Cairo PDF, not an arbitrary image conversion service. Font/image/bookpart and warm-offline tests passed on clean-build run 49803532582; full security validation remains open.

```sh
node --test tests/phase02/*.test.mjs tests/phase03/*.test.mjs
bash scripts/phase02/stage.sh work/phase01-runs/release-1/candidate work/phase03-browser
cp scripts/phase03/browser.mjs work/phase03-browser/browser.mjs
python3 scripts/phase01/browser_test.py work/phase03-browser work/phase03-evidence
```

See [phase 03 report](docs/reports/03-vfs-progetti-multifile.md). Phase 03 gate PASS on run 49803532582 (clean build).

## Phase 02 — browser Worker API candidate

The API uses a dedicated module Worker, fresh engine instances, versioned messages, and hard cancellation. See [phase 02 report](docs/reports/02-api-e-worker.md) for limitations.

```js
import { createCompiler } from './packages/compiler/index.mjs';
const compiler = createCompiler({ distURL: new URL('./dist/', import.meta.url) });
await compiler.preload();
const result = await compiler.compile({entry:'score.ly', files:[{path:'score.ly',bytes:new TextEncoder().encode("{ c'4 }")}],formats:['svg'],timeoutMs:60000,pointAndClick:false});
compiler.dispose();
```

Run `node --test tests/phase02/*.test.mjs`. After building phase 01, run `bash scripts/phase02/stage.sh work/phase01-runs/release-1/candidate work/phase02-browser`, then `python3 scripts/phase01/browser_test.py work/phase02-browser work/phase02-evidence`. To use the demo, serve the staged directory and open `/browser.html#demo`. Real-engine gate passed on run 49374304140; no mobile/security/offline certification.

## Phase 01 — candidate source-build pipeline

Two clean candidate builds and their smoke tests passed on run 48767604094 (same host image). Run from a clean Linux/amd64 checkout with Docker, Python 3.11+, curl and Git:

```sh
bash scripts/phase01/driver.sh bootstrap       # verified inputs + host image acquisition/lock verification
JOBS=2 bash scripts/phase01/driver.sh build release-1  # clean build, no network
bash scripts/phase01/driver.sh smoke release-1        # real Node/native compiler tests
python3 scripts/phase01/serve.py work/phase01-runs/release-1/browser
# Open http://127.0.0.1:8000/browser.html in a real browser.
```

Optional automated real-browser smoke (requires matching Chrome and ChromeDriver):

```sh
python3 scripts/phase01/browser_test.py work/phase01-runs/release-1/browser work/phase01-runs/release-1/evidence/browser
```

For a second clean build, use a distinct name `release-2`, then compare with `python3 scripts/phase01/compare.py work/phase01-runs/release-1 work/phase01-runs/release-2`. `driver.sh clean RUN` removes only the named run. The verified input cache is retained. The candidate output lives under `work/phase01-runs/RUN/candidate`, never under the separate `reference` directory. CI supports manual dispatch and pushes to main changing the workflow, pinned-input downloader or host provisioning files/driver. The phase 01 workflow separates input fetch, host provisioning and offline build; its exact-key main-branch cache stores only the validated host image, never target objects or compiler outputs. The separate phase 02/03 worker workflow uses an exact-input runtime cache to avoid rebuilding an unchanged engine. See [CI cache ADR](docs/adr/ci-runtime-cache.md). Force a clean worker build via manual dispatch; the phase 01 reproducibility workflow always builds clean. Initial host provisioning resolves signed official Ubuntu mirrors and emits `host-lock-candidate.json` plus full package evidence. This first acquisition is not independently reproducible; review the CI candidate before committing `build/provenance/phase01-host-lock.json`. Once committed, provisioning requires the exact locked image (cache restore or existing local image) and rejects differences. Cache is evictable; durable archive retention remains open. `fetch` and `provision` can be run separately. Unrelated source pushes do not launch the costly build. This is not a release workflow. See [phase 01 report](docs/reports/01-build-riproducibile.md) and [ADR](docs/adr/phase01-source-build.md) for gates and limitations.

## Foundation checks (Python 3.11+, Git, optional TypeScript compiler)

```sh
python3 -m unittest discover -s tests -v
python3 scripts/check_env.py --json
python3 scripts/verify_inventory.py
bash -n scripts/checkout_baseline.sh
tsc --strict --noEmit --target ES2022 --lib ES2022,DOM packages/compiler/contract.ts
```

`check_env.py` and `verify_inventory.py` return 2 for incomplete prerequisites/provenance, 1 for invalid inventory or bad archive bytes (`verify_inventory.py`), 0 only for the corresponding complete check. No command silently installs packages. The phase 02 API is a candidate, not a published release.

On a network-enabled host, fetch the immutable reference (not an engine build):

```sh
bash scripts/checkout_baseline.sh
# After separately acquiring original archives and the pinned comparison binaries:
python3 scripts/verify_inventory.py --sources /path/to/archives --dist /path/to/sightread/dist
```

See [status](docs/status.md), [architecture](docs/architecture.md), [audit](docs/reports/00-audit.md), [features](docs/features.md), [benchmarks](benchmarks/PROTOCOL.md), [provenance](licenses/README.md). Work and dist are scratch/outputs, not versioned. No remote compile service, Wasmtime requirement, pthreads, mandatory SharedArrayBuffer, or Rust rewrite.

## Layout

- `build/`: immutable reference metadata and the phase-01 candidate host build recipe.
- `patches/`: provenance policy; no imported patch bodies yet.
- `packages/compiler/`: phase 02 browser ESM Worker API and TypeScript contract.
- `tests/fixtures/`: original musical fixtures for later real compiler tests.
- `scripts/`, `tests/`: executable foundation checks.
- `docs/adr/`, `docs/reports/`: decisions and evidence.

No third-party code or fonts are vendored here. Project-owned code and build scripts are licensed under GPL-3.0-or-later (see LICENSE and licenses/README.md); downstream port distribution must comply with upstream GPL and dependency/font terms. Desktop integration and release compliance remain separate decisions.

## Phase 00 network audit

The [Phase 00 provenance audit](.github/workflows/phase00-audit.yml) runs on Linux on relevant pushes or manual dispatch. It validates pinned upstream Git blobs, downloads and hashes sources and baseline binaries, records candidate license texts and a native archive hash, and runs an upstream SVG smoke test only after integrity checks. It does not rebuild LilyPond or assert phase completion. Evidence is retained for seven days; no engine binaries or font files are uploaded.

```sh
bash scripts/checkout_baseline.sh
python3 scripts/audit_baseline.py
node scripts/smoke_sightread.mjs # only after the audit succeeds
```

The follow-up phase 00 provenance workflow (`phase00-provenance.yml`) validates a candidate SDK and native runtime-data manifest. See `docs/reports/00-provenance-probe.md` for limits; it does not build LilyPond.

Phase-00 handoff inputs and evidence: [`build/provenance/phase00-lock.json`](build/provenance/phase00-lock.json). Validate metadata with `python3 scripts/verify_phase00_lock.py`; optionally verify staged archives with `--sdk-downloads DIR --native-dir DIR`. The verified pre-build lock is not a custom engine build or release. See `docs/status.md` for current gate states.

### Phase 05 controlled experiments (experimental branch only)

The `phase05-toolchain` branch runs `.github/workflows/phase05-experiments.yml` on one Ubuntu runner with one clean phase01 build and guarded final relinks. See `docs/reports/05-ottimizzazione-toolchain.md` and `docs/adr/phase05-link-experiments.md` for the matrix, measurements, and limitations; no automatic production-profile change. Local harness tests: `python3 -m unittest discover -s tests/phase05 -v`.

### Phase 06 interactive scheduler (experimental)

```js
import {createScheduler} from './packages/compiler/index.mjs';
const scheduler = createScheduler({distURL: new URL('./dist/', import.meta.url)});
const outcome = await scheduler.preview({projectId:'score', revision:'1', entry:'score.ly',
  files:[{path:'score.ly', bytes:new TextEncoder().encode("{ c'4 }")}],
  formats:['svg'], timeoutMs:60000, pointAndClick:false});
// Render only a completed result with the editor's still-current revision.
if (outcome.outcome === 'completed' && outcome.result.revision === '1') {
  // consume artifacts; revoke any obsolete object URLs in the UI.
}
scheduler.dispose();
```

`scheduler.export(request, signal)` prioritizes explicit exports; pending previews coalesce, bounded queues reject with resource errors. The caller retains persistent document snapshots and resubmits on page restoration. A new worker reuses the page's verified compiled Module (`retainModule`, default true); options `supersede: 'adaptive'` and `releaseModuleOnSuspend: false` are opt-in until device measurements, and `getDiagnostics()` reports worker starts, Module reuses and termination reasons. Runtime files are shared across passes without copying (read-only, sealed), and each pass's `timings.passes[].milestones` reports when LilyPond's progress lines were emitted. Restart cost is measured in real Chrome by `.github/workflows/runtime-restart.yml` (part of the regression). Existing `createCompiler` remains usable with optional recycling policy. See [runtime ADR](docs/adr/phase06-runtime.md) and [phase06 report](docs/reports/06-runtime-scheduling.md). Local tests: `node --test tests/phase06/*.test.mjs`. Real benchmark: `bash scripts/phase06/run.sh /absolute/path/to/experiments` after validated phase05 source build, relinks and corpus steps. Experimental profile only; no release.

## Pinned engine

Phase 07-09 CI and `scripts/phase08/stage.py` consume one experimental engine
(-Oz final link, 128 MiB initial memory, Wasm locals coalesced after the GC
pointer spill; see `docs/adr/phase05-wasm-locals.md`) identified by content only:
`scripts/ci/pinned-engine.json` holds the manifest and asset SHA-256 and the
original build run (provenance). The GitHub artifacts that store it are
interchangeable retrieval sources listed under `archives`; repository artifact
retention is capped at 7 days, so every archive expires.

    python3 scripts/ci/pinned_engine.py resolve        # newest unexpired archive
    python3 scripts/ci/pinned_engine.py verify evidence  # exact content check

Workflows resolve the archive, download it and verify the content before any
use; when no archive is unexpired they fail closed. Copies are refreshed by a
verified source rebuild: `.github/workflows/pinned-engine-rebuild.yml` runs the
clean phase 01 build and the phase 05 relink, stages the phase 07 layout and
uploads `pinned-engine-<run>-<attempt>` only if every asset is byte-identical to
the pin (a mismatch fails and uploads diagnostics, never an archive). In CI,
`resolve` discovers those artifacts through the GitHub API (read-only token;
same-repository runs of the rebuild workflow only) and picks the one that lives
longest, together with the static `archives` in the pin. Discovery chooses
only the download source; `verify` still decides. No commit is needed to
refresh:

    gh run rerun 50748094138   # before the newest copy expires (7-day cap)

GitHub allows re-running a workflow run for 30 days after it started; after
that, start a new rebuild by pushing a change to one of its trigger paths. Never
edit the digests to accept a different engine: that is a new engine and
requires the full phase 05-09 review. The rebuild restores the pinned host
image from the main-branch cache when present (each rebuild refreshes its
7-day idle eviction); on a miss it reprovisions the host from the pinned
recipe, and only the engine digests decide acceptance. A maintainer copy of
the original ZIP is kept outside Git in the ignored `engine-archive/`
directory.

## Continuous regression

Integration base: `phase09-security` (`main` stays at phase 04 until an
authorized release; see `docs/adr/0005-integration-branch.md`). Start new phase
branches from it and target it with pull requests.

`.github/workflows/regression.yml` is the single per-push entry point for every
`phase*` branch and for pull requests to `main` or a phase branch
(documentation-only changes are skipped). The `unit` job runs every Python,
Node and TypeScript regression plus syntax checks of all tracked scripts, with
no engine. After it passes, the phase 07 demo acceptance, phase 08 offline
acceptance and phase 09 security smoke run in parallel on the pinned, verified
engine (they are reusable workflows with no push trigger of their own, so there
are no duplicate runs). `tests/test_regression_workflow.py` fails if a new test
file falls outside the regression or a called workflow regains a push trigger.

The phase 07, 08 and 09 browser suites also run on Playwright desktop
Chromium (driver control), Firefox and WebKit: `browser_test.py --browser
chromium|firefox|webkit` delegates to `scripts/browsers/run.mjs` (same page
contract), and `scripts/browsers/phase08.mjs` repeats the phase 08 offline,
upgrade, rollback and backup scenario with Playwright offline emulation and the
same request-logging server. Playwright is pinned in
`scripts/browsers/package-lock.json` (CI-only, not shipped). Desktop WebKit on
Linux is not Safari, iPadOS Safari or WKWebView.

Not per push, because they need a source build or native reference (minutes to
hours): phase 01 build, phase 02 worker, phase 04 HTTP, phase 05 experiments,
phase 06 runtime, phase 07 preview build and the pinned engine rebuild. Their
last results are recorded in `docs/status.md`; run them when their inputs
change.

## Phase 10 — device validation (experimental)

Harness, drivers and minimal WebView/WKWebView hosts live in `scripts/phase10/`; results stay on the device until exported. Build with `python3 scripts/phase10/build.py DIST work/phase10/site`, then follow the [device test plan](docs/device-test-plan.md). Results and limits: [report](docs/reports/10-validazione-mobile.md), [support policy](docs/support-policy.md). Local tests: `node --test tests/phase10/*.test.mjs` and `python3 -m unittest discover -s tests/phase10 -v`.

## Phase 08 — experimental offline distribution

Use an archive of the pinned engine (`python3 scripts/ci/pinned_engine.py resolve`; see [Pinned engine](#pinned-engine)). This stage intentionally refuses different engine bytes. Extract it into `evidence/`; `python3 scripts/ci/pinned_engine.py verify evidence` prints its `dist` directory (below, `evidence/phase07-browser/dist`; in a rebuild archive it is under `pinned-archive/`). Then:

    python3 scripts/phase08/stage.py evidence/phase07-browser/dist work/offline-app
    python3 -m http.server 8000 --bind 127.0.0.1 --directory work/offline-app

Open http://127.0.0.1:8000/, wait for **Offline ready**, save/export the project,
then reload with the network disabled. The initial install verifies every
asset. The old release remains active until all its clients close. Retry/repair
requires the matching release available online; if even the shell is missing,
open recover.html online and follow the instructions. Saved local data may be
evicted by the browser: keep a JSON backup. This preview supports flat text
projects; explicit Save is required before closing tabs.

Static hosting: use HTTPS (localhost loopback for development), same origin,
no CDN. Serve .wasm as application/wasm, .mjs as text/javascript, .bin as
application/octet-stream; gzip/Brotli HTTP encoding is permitted (hashes cover
decoded bytes). Use Cache-Control: no-cache for sw.js, release.json and shell
on the network, or use separate immutable release directories. The service worker retains its
own digest-bound cached version. Deploy the entire folder atomically; do not
overwrite individual assets from different releases. A starting CSP for the
existing preview is default-src 'self'; script-src 'self' 'wasm-unsafe-eval';
worker-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline';
img-src 'self' blob: data:; object-src 'none'; base-uri 'self'; validate it
on each supported browser/host (not a completed security audit). No COOP/COEP
requirement.

### Package and local native host

    python3 scripts/phase08/stage.py evidence/phase07-browser/dist work/npm-package --package
    npm pack ./work/npm-package --pack-destination work
    # Within a clean consumer:
    npm install --offline --ignore-scripts --no-audit --no-fund /absolute/path/to/lilyforge-lilypond-wasm-0.8.0-experimental.tgz

See scripts/phase08/consumer.html + consumer.mjs for vanilla ESM and
scripts/phase08/vite/ for Vite. In a Vite app, copy the installed package's
intact browser modules and dist from node_modules/@lilyforge/lilypond-wasm/
to public/lilypond/, preserving the directory layout, then use the example
entry point. Browser import and worker loading stay on the static origin.
The package is private and experimental; npm publish is not authorized.

For a **native WebView** copy the staged directory into the app bundle, and
load host.html on an appropriate app-local origin. The probe tests origin,
secure context, MIME, module Worker, fetch, actual SVG/PDF/MIDI and capability
availability without requiring a service worker. For Android, test the
AndroidX WebViewAssetLoader HTTPS asset origin; do not use universal file access.
For WKWebView, test both the packaged static loopback origin bound only to
localhost (no compilation API or remote assets) and an app scheme served by a
`WKURLSchemeHandler`: `createCompiler({distURL, allowedSchemes: ['app:']})`
accepts a scheme other than http/https only when listed, and only for a dist
with the page's own scheme, host and port; `file:`, `data:`, `blob:` and similar
are always refused. host.html opts in its own page scheme. Whether module
workers, fetch and MIME types work on a custom scheme is what the probe answers on
the device; nothing is assumed. `memory.html` checks that the host accepts the
engine's memory declaration (128 MiB initial, 4 GiB maximum, read from
`dist/lilypond.wasm`), fresh instances per pass, several live instances and
touched growth up to `?ceilingMiB=` (default 1024); the last state survives a
crash or page kill in localStorage. Bundled resource-serving implementation
and actual host policies must be independently tested on devices; these are
probe instructions, not a native app or store approval. Do not enable broad
transport security exceptions. See the [phase08 report](docs/reports/08-offline-storage-distribuzione.md).
