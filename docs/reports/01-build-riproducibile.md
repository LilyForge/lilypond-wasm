# Phase 01 — source-build candidate implementation

Base remote commit: `1d96be445cbba505a9ffb1478775e5fc9bf27980` (`main`). Phase 00 lock-validation run 48562584766 completed successfully. Scope: phase 01 only; no changes to desktop LilyForge and no phase 02 public API.

## Implementation

- `build/phase01/Dockerfile`: immutable Ubuntu index, timestamped Ubuntu package source, host package inventory. Actual availability and host closure unverified.
- `scripts/phase01/inputs.py`, `driver.sh`, `build.sh`, `sdk_config.py`, `adapt.py`: 24 pinned archive/asset inputs; verified upstream checkout and patch blobs; read-only input cache; separate clean host Guile/target build; SDK executable identities; native runtime data digest verification; offline build after fetch; upstream source steps and runtime/notice packaging. Source-built candidate and upstream released binaries separated. No copied upstream binary is accepted as candidate output.
- `manifest.py`, `compare.py`: raw/gzip sizes, MIME, SHA-256, runtime asset and generated sysroot inventories; initial input SBOM, optional clean-build comparison. Gzip sizes are measurements of actual output when run, not estimated performance.
- `smoke.sh`, `smoke-core.mjs`, `smoke-node.mjs`, `validate_outputs.py`: original fixture with notes, markup, Scheme function, nested include and syntax failure; real SVG/PDF/MIDI and exit/log checks; independent SVG XML and PDF parser. Native binary reference runs separately. `browser.html`, `browser.mjs`, `serve.py`, `browser_test.py`: real browser smoke via WebDriver, relative static paths and Wasm MIME.
- `tests/test_phase01.py`, `tests/phase01/`, `.github/workflows/phase01-build.yml`: local unit tests, manual CI, evidence retention. See ADR for adaptation and limits.

## Local evidence

Local environment: Linux, Python 3.13.5, Node 22.16.0, Git 2.47.3. Direct GitHub clone failed with DNS resolution error; GitHub connector read-only inspection succeeded. Docker, emcc and ChromeDriver absent. No full checkout available for execution; new code validated in an isolated overlay; the README/status base copies were verified against remote Git blob SHAs `e01c6946b5517b952f48481e34f6c4b54390988d` and `5dcf1a5ffd71367c671d64130fed7653d8f7dd1f`, respectively, and patch application tested against those copies. No remote ref changed or workflow run started.

| Check | Result |
|---|---|
| `python3 -m unittest discover -s tests -v` on the overlay | PASS (6 new tests only; full foundation regression NOT RUN in this environment) |
| `bash -n scripts/phase01/*.sh` (each file separately) | PASS |
| `node --check` each new MJS file | PASS |
| `python3 -m compileall -q scripts/phase01 tests` | PASS |
| Workflow YAML parse | PASS (syntax only; GitHub Actions validation NOT RUN) |
| Docker build, SDK extraction, actual source build | BLOCKED locally; no Docker, SDK or network |
| Native/Sightread/candidate compile and browser smoke | NOT RUN for phase 01 |

See `evidence/01-local.txt` for local checks. There are no candidate timing or size measurements yet. Existing phase-00 Sightread SVG/MIDI observation remains historical evidence and is not substituted for candidate tests.

## Phase 01 gates

| Criterion | State |
|---|---|
| Source build producing working Wasm | BLOCKED — implementation supplied, real build not executed |
| Browser SVG/PDF/MIDI | NOT RUN |
| Pinned Sightread binary and native package identity | PASS — phase 00 evidence; new fixture execution NOT RUN |
| Native and Sightread independent source reconstruction | BLOCKED — native source build is not implemented; exact original Sightread SDK unknown; candidate recipe unverified |
| Build without network after fetch | NOT RUN — Docker network isolation specified, execution unverified |
| Byte-identical / functional reproducibility | NOT RUN — compare command and second clean run opt-in |
| Host closure, linked-object/asset SBOM and release notices | OPEN/BLOCKED — initial input inventory and generated file inventories specified; not independently verified, linked object mapping incomplete |
| Debug/profiling variant | NOT IMPLEMENTED — inherited release flags only |
| Handoff phase 02 | BLOCKED — do not progress without working candidate and evidence |

## Handoff / integration

Apply patch against stated base after checking working-tree status; do not overwrite concurrent edits. The patch has not been pushed. Run the new unit tests together with foundation tests, then manually dispatch the bounded Linux workflow. Preserve failed-step logs and fix the first actual build blocker; do not suppress a failed gate. Only after a successful source build, Node/native/browser smoke, and reproducibility assessment promote the engine to phase 02. Do not publish the build before license, mobile, isolation and security gates.

## Integration and first remote validation

The maintainer authorized integration and the first CI run. The available GitHub connection cannot dispatch workflows directly, so the first push adds a narrowly path-scoped trigger (only changes to `.github/workflows/phase01-build.yml` on main), retaining manual dispatch for subsequent runs. The first run uses one clean build, two build jobs and a 120-minute timeout; the optional second build is not enabled. Phase 01 remains open until actual results are recorded. Six local tests were rerun on the final patch, together with independent shell and JavaScript syntax checks, before integration.

## Run 48588653423 — bootstrap failure and correction

- [CI run](https://github.com/LilyForge/lilypond-wasm/actions/runs/48588653423), commit `730ebdd03dd7f8db958b078cfec55763fe100cfa`: 26 tests PASS, phase-00 metadata PASS, 24 pinned inputs verified, pinned Ubuntu image pulled. Bootstrap FAILED before compiling: APT snapshot redirects to HTTPS, and the minimal image has no trusted CA store (`Certificate verification failed`, apt exit 100). Source build, native/Node/browser smoke and repeat build skipped. No evidence artifact was uploaded because bootstrap had no retained file; GitHub job logs are the evidence.
- Correction: BuildKit mounts the runner CA bundle read-only for the APT step (override path `PHASE01_CA_BUNDLE` for other Linux hosts); the actual ca-certificates package is installed from the same signed timestamped snapshot. Explicit HTTPS, default peer/host verification and Ubuntu archive signatures retained. Only the pre-existing historical snapshot Valid-Until override remains; apt update now fails on any index error. Host CA roots are an external trust input, not a pinned build package, and are not persisted in the image. Bootstrap output is captured via pipefail/tee and included in the evidence upload, even on failure. No changes to the engine, source digests, snapshot timestamp or build resource limits. Await corrected CI; no claim of successful host closure or source build.
