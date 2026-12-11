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

## Run 48596366995 — transport integrity rejection

- [CI run](https://github.com/LilyForge/lilypond-wasm/actions/runs/48596366995), commit `f0c7737b571da20eccac2dc7ec05158cc73fc08c`: 26 tests PASS and lock metadata PASS. Upstream checkout verified; source fetch rejected zlib 1.3.1 because the downloaded bytes differed from the pinned SHA-256. Docker was not reached, so the CA bootstrap correction remains untested. The cause of the mismatch (server, intermediary, or incomplete/different content) is unknown; original log did not record the observed digest. Bootstrap evidence artifact [16429016728](https://github.com/LilyForge/lilypond-wasm/actions/runs/48596366995/artifacts/16429016728) uploaded successfully.
- Correction: allow the official madler/zlib v1.3.1 GitHub release asset as a transport alternative, confirmed by its GitHub release metadata (1512791 bytes; no upstream digest in that metadata). Its bytes must match the existing `9a93b2b7dfdac77ceba5a558a580e74667dd6fede4585b91eefb60f03b72df23` pin before acceptance. Two rounds per HTTPS source, bounded curl time/size, fresh temporary files, no publication of rejected bytes; pre-existing corrupt cache still fails closed. Logs report expected/observed hash, byte count, HTTP status, effective URL without credentials/query/fragment, and attempt/result. New mocked tests cover mirror success after mismatch, all attempts failing, bad cache and diagnostic URL redaction. Source registry and phase-00 lock unchanged; mirror availability and identity not yet proven by execution. CI trigger includes the downloader path, so this correction and subsequent downloader changes can launch the bounded build; no scheduled runs or changes to build limits.

## Run 48652095974 — snapshot availability failure

- [CI run](https://github.com/LilyForge/lilypond-wasm/actions/runs/48652095974), commit `6b83e44390796706b5ff76667081f94ab45e7ba4`: 29 regressions PASS, phase-00 lock PASS, 24 input archives/assets verified; zlib 1512791 bytes matched the original pin on its primary URL (fallback not needed). Ubuntu snapshot HTTPS and archive index retrieval progressed without the previous CA error. APT failed closed on HTTP 500 for noble-backports InRelease and HTTP 503 for noble-security/multiverse Packages; no host packages installed and no compiler executed. Bootstrap log artifact [16459816054](https://github.com/LilyForge/lilypond-wasm/actions/runs/48652095974/artifacts/16459816054).
- Correction: preserve the Ubuntu digest and snapshot timestamp; use explicit signed amd64 sources noble, noble-updates, noble-security with main/universe only. The requested packages are ordinary build tools; their complete dependency closure must pass APT simulation before download, not assumed verified. Two bounded full attempts (15s backoff) for index refresh and package download, per-request retries/timeouts; install once from verified local packages with --no-download. No TLS or archive signature bypass. Existing historical Valid-Until override retained.
- CI separates pinned input fetch, host provisioning, host cache save and offline source compilation into steps in the same bounded job. The exact-key cache is limited to main, keyed by provisioning files and driver, never target objects, SDK caches or compiler outputs. Restore checks compressed archive digest, local image ID, recipe label, platform, dpkg manifest consistency and tool availability; these detect corruption/mismatch, not malicious cache authorship. Trust GitHub Actions main cache scope; no fallback keys accepted. Cache save occurs before source build so a later compile error does not discard the provisioned image. This is a CI optimization, not a published compiler, nor proof of independent host reproducibility. Fresh clean builds can be forced by omitting cache env flags locally. Separate fetch/provision logs and host package manifest retained. Cache and APT recipe still require real CI validation.

## Run 48654349616 — required snapshot service unavailable; change of acquisition strategy

- [CI run](https://github.com/LilyForge/lilypond-wasm/actions/runs/48654349616) passed 29 tests and all 24 pinned input checks. Cache miss; both APT attempts failed at required noble-security InRelease (HTTP 503). No image saved, no compilation. Evidence artifact 16459509964.
- Initial host acquisition now uses signed HTTPS official Ubuntu archive/security mirrors, with expiry checks enabled, same immutable base image and requested packages. This intentionally changes the earlier fixed-snapshot acquisition policy: initial package resolution is time-dependent and cannot be called reproducible. Source/SDK/reference pins are unchanged. Record base and final dpkg inventories, SHA-256 and size of every downloaded deb including upgrades, signed InRelease hashes, sources and solver plan. Require every final package to be accounted for by base or authenticated downloaded archive. Inherited packages are bound to base-image digest, not claimed to have individual deb hashes. Install only after successful download with --no-download.
- Export host-lock-candidate.json with exact image ID, recipe digest, base index, platform and evidence digests. Save only the validated image to main cache before compilation, exact key v2 keyed by provisioning files (not driver edits). Candidate lock is not yet a committed lock; a reviewed CI candidate must be promoted to build/provenance/phase01-host-lock.json. Once present the driver refuses another image or closure and fails on absence of exact image; it does not re-resolve mirrors. Cache is evictable, not permanent storage; a durable digest-addressed image archive and independent host reconstruction remain open. No publication, no target object cache. Source build and smoke stay offline. Candidate CI is still bounded to 120 minutes, two compilation jobs; no success claim before execution.

## Run 48655418696 — first offline cross-build

Host provisioning and cache save PASS; offline build reached Fontconfig 2.17.1 after Pixman. Fontconfig requires Meson >=1.6.1; Ubuntu supplies 1.3.2. Pin upstream Meson 1.8.5 zipapp by SHA256 from official GitHub release metadata, separately from phase-00 inputs. Fetch and verify before offline build, reverify and check version inside container; prepend wrapper to PATH. No target dependency or musical semantics changes. Host cache key changes with driver; fresh provisioning may occur. New Meson input is recorded in build/phase01/meson.lock; host image lock alone does not cover it. Actual corrected build pending.

## Run 48720333094 — Meson zipapp self-invocation

Phase 00 lock, regressions, input fetch (including pinned Meson 1.8.5), exact host cache restore and host validation passed. Offline FreeType configuration and all 45 compilation/link targets completed with Meson 1.8.5, but Ninja's install command directly executed `/inputs/host-tools/meson.pyz` and failed with Permission denied. Fontconfig was not reached on this run. Evidence artifact 16491620868. The previous shell wrapper did not account for Meson's recorded self-invocation path. Correction: copy verified zipapp unchanged into writable run-local tool directory with executable mode, recheck digest, expose it via symlink, directly execute/version-check both names, and run a minimal real Meson/Ninja setup/install/cmp probe before building Guile. No changes to the immutable source cache, Meson version/hash, host image cache key, or network isolation. Probe and actual cross-build await CI; no local Docker execution available.

## Run 48723704395 — missing Flex development header

Phase 00 and regressions, pinned input fetch, cached host validation, Meson install probe and FreeType install passed. Offline build progressed through Fontconfig, Cairo and Pango to the LilyPond step, which stopped at upstream's explicit check for `/usr/include/FlexLexer.h` (or `/usr/local/include`). Ubuntu Noble's flex recommends libfl-dev, which was omitted by --no-install-recommends. Add libfl-dev explicitly to the authenticated host package closure and require readable header, package ownership and a C++ syntax-only include probe during initial provisioning and restored-image validation. The host recipe cache key changes automatically; a fresh candidate host lock will be required. No source/SDK/Meson digest changes. Earlier GLib optional inspector/fuzzing links failed on shared-memory/atomics and posix_spawnp; Pango viewer failed on posix_spawnp. Libraries were installed by the inherited recipe, not proof of final link validity. Final required link and real runtime smoke remain hard gates; upstream spawn stub is already present in final link recipe, not yet tested. Evidence artifact 16494050536. No local Docker available; corrected build awaiting CI.

## Run 48737737817 — Flex cross-compiler include isolation

Host provisioning and native FlexLexer header validation passed. LilyPond configure reached all required pkg-config dependency checks but failed AC_CHECK_HEADERS(FlexLexer.h) and the yyFlexLexer.yypop_buffer_state compile test. Upstream recipe passes /usr/include to --with-flexlexer-dir; the v2.26.0 STEPMAKE_FLEXLEXER macro adds -I$FLEXLEXER_DIR to CPPFLAGS, which risks native libc headers shadowing the Emscripten sysroot. Original config.log was not retained, so the exact compiler diagnostic remains unconfirmed. Copy only the installed architecture-independent FlexLexer.h to a private run-local include directory, record its SHA256 and compare bytes, require a real em++ compile probe matching the upstream C++ test before native Guile build, and make the guarded upstream recipe adaptation select that directory. Move SDK extraction/setup ahead of host Guile for early failure; native build still uses default native toolchain. Retain LilyPond config.log on success/failure. Unit regression checks exact adaptation and mismatch rejection. No input digest changes or cache-key changes. Evidence artifact 16501051614; corrected CI pending. Optional GLib/Pango tool link failures still require final engine link/runtime verification.
