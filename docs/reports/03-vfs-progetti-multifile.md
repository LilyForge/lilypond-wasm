# Phase 03 — project filesystem and revision synchronization candidate

Base: `ebd7a4ec0a702b8b4fb8ae05cc394e9cfd97de5a`. Phase 02 real-engine run 49374304140 passed both jobs. Direct repository integration requested. No desktop changes or release.

## Implementation

- `packages/compiler/snapshot.mjs`: opt-in projectId plus required revision; exact byte comparisons, atomic worker-side candidate validation, sequence/base acknowledgement within a worker generation. Full on first job, project switch, cancellation, timeout, crash, or after a legacy request; diff for subsequent same-project jobs. Deletion and rename (delete+add) supported. Same revision label is not a cache key; exact bytes are checked. Caller supplies complete canonical snapshot each time; controller copies it before transfer. No LilyPond incremental engraving or output cache.
- `protocol.mjs`: exact case-sensitive POSIX paths, NFC required (not silently normalized), UTF-8 limits, no symlinks in snapshot schema, traversal/absolute path/URI/collision rejection. Include resolution delegated to native LilyPond with explicit -I order, not a regex parser.
- `vfs.mjs`, `engine.mjs`: fresh MEMFS instance for every format pass; project at /input, output at /output, tmp/cache/home ephemeral. Runtime nodes protected by Emscripten operation guards (including rename destination, writes and truncation). This is not a complete hostile Scheme sandbox; absolute references inside the same virtual instance remain possible. No host files, unrelated projects or credentials mounted. Runtime assets and compiled module retained by worker only; output extraction sorted and regular-file-only.
- `tests/phase03/` tests deltas, exact bytes, transfer ownership, rejection, acknowledgement, reset. `scripts/phase03/browser.mjs` tests actual multifile changes, delete, isolation, runtime write attempt, Scheme dynamic include, cancellation and records payload byte counts. Existing real-engine CI reused to avoid a second build; new test stage separate.

## Evidence and gate

Local checkout and candidate unavailable (container DNS cannot reach GitHub); connector used for reading and atomic integration. No local execution claimed. CI on main runs foundation, phase 02/03 Node tests, TypeScript, syntax checks, pinned source build, original browser regressions and phase 03 actual-browser gate. Evidence: phase03-evidence/browser.json in workflow artifact. Payload bytes exclude message metadata and copies; no performance or memory improvement claimed before measurement.

| Criterion | State |
|---|---|
| Real multifile and revision/delete visibility | NOT RUN |
| Snapshot synchronization and fallback | NOT RUN |
| Isolated outputs, runtime integrity, path rejection | NOT RUN |
| Native parity on new fixtures and include edge cases | NOT RUN |
| Custom font selection/fallback, image rendering, bookpart/multipage output | OPEN — binary transport supported; rendering-specific tests not completed |
| Network independence | NOT RUN — adapter has no compile fetch, no adversarial network test |
| Handoff phase 04 | BLOCKED until evidence and remaining criteria addressed |

Remaining: native comparator for new fixtures, cycle and symlink adversarial tests, fontconfig custom font registration and deterministic fallback, page/bookpart and image tests, network instrumentation, explicit memory quotas during engine execution, hostile Scheme isolation (phase 09). MEMFS retained; WasmFS requires toolchain rebuild and is not justified by measured evidence. No physical device claim.
