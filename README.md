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

`scheduler.export(request, signal)` prioritizes explicit exports; pending previews coalesce, bounded queues reject with resource errors. The caller retains persistent document snapshots and resubmits on page restoration. Existing `createCompiler` remains usable with optional recycling policy. See [runtime ADR](docs/adr/phase06-runtime.md) and [phase06 report](docs/reports/06-runtime-scheduling.md). Local tests: `node --test tests/phase06/*.test.mjs`. Real benchmark: `bash scripts/phase06/run.sh /absolute/path/to/experiments` after validated phase05 source build, relinks and corpus steps. Experimental profile only; no release.
