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

## Run 49487450145 and corrective change

[CI evidence](https://github.com/LilyForge/lilypond-wasm/actions/runs/49487450145/job/152345644788): protocol, clean build, native/candidate smoke and phase 02 browser regression PASS. Phase 03 first three browser scenarios PASS: full payload 262271 bytes, diff 15 bytes; deletion correctly failed, restore and project switch succeeded; isolation and attempted runtime write passed. Dynamic include failed with "cannot find file: dynamic.ily"; cancellation/full replay was not reached. Overall gate FAIL.

Two relevant upstream behaviors verified against LilyPond v2.26.0: [ly:parser-include-string](https://github.com/lilypond/lilypond/blob/v2.26.0/lily/lily-parser-scheme.cc#L309-L324) requires immediate Scheme evaluation ($ rather than #); [File_path::find](https://github.com/lilypond/lilypond/blob/v2.26.0/flower/file-path.cc#L195-L237) and [File_name](https://github.com/lilypond/lilypond/blob/v2.26.0/flower/file-name.cc) reconstruct search directories and can drop the leading slash from a single-component absolute path. LilyPond changes cwd to /output and prepends the original cwd. Explicit -I /input/. preserves the absolute project-root fallback, before caller include paths, without rewriting source or altering the upstream engine. The original source-relative lookup remains native. This explanation is source-derived, not yet validated experimentally.

Shared fixture at tests/phase03/fixtures/dynamic: nested entry, ordinary project-root fallback and immediate dynamic include; pinned native reference runs in offline build container and browser compares generated MIDI bytes with native. Existing phase 03 isolation, diff and cancellation checks retained. No gate waived. Native comparison and corrected browser run NOT RUN until new CI evidence. Custom font, image, cycles/symlink, network isolation and remaining criteria stay open.
