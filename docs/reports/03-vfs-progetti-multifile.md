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

## Run 49791064154 and completion candidate

[CI 49791064154](https://github.com/LilyForge/lilypond-wasm/actions/runs/49791064154) on `10de9e33cb2c222aa2a2411e7aea46d38b5998dd`: both workflows PASS. The actual-worker job 153398681088 log records native MIDI structural validation and two successful real-browser smoke runs, including dynamic/root-relative includes, native MIDI byte equality, and cancellation/full replay. Artifact 17000907176, duration 57m46s. This resolves the prior failure, not the entire phase.

Changes in this follow-up: anchor writable /input and /output mount roots in VFS while retaining writable descendants; verify identity/type of output root before extracting artifacts; original 940-byte TTF and 81-byte PNG fixtures, pinned SHA-256, UTF-8 filenames, explicit native FontConfig registration and Scheme loading; native SVG/PDF oracle including exact output names, PDF page count and custom embedded font; browser validates identical native output names, image bytes, custom font selection and PDF embedding, deterministic bundled fallback across fresh jobs, no residual output, invalid snapshot paths, traversal, runtime and output symlink attempts, cyclic include bounded failure/recovery. Resource font is explicitly registered using LilyPond's own `ly:font-config-add-font`; no automatic directory scanning or additional font manager. Native implementation: https://github.com/lilypond/lilypond/blob/v2.26.0/lily/font-config-scheme.cc. PNG only for SVG/Cairo PDF; upstream EPS is not supported in these output modes. No broader image-format claim.

Network: test-only wrapper executes the real worker, rejects ordinary JS network APIs after ready; WebDriver shuts down the actual static server before warm compilation and checks local failure of an external URI include. Worker restart after offline asset eviction is a phase 08 concern, not claimed here. These checks do not establish hostile-code sandboxing or complete browser security (phase 09). MEMFS retained; no WasmFS migration or persistent storage. Input and output limits remain extraction/transfer limits rather than peak memory quotas. Native parity beyond the tested fixture remains phase 04/07.

New CI uses the same pinned clean source build, original browser regressions, native oracle and separate resources browser session; no third-party fixture downloads. Local direct Git access blocked by DNS, no local actual WASM execution. New tests NOT RUN until CI. Handoff stays BLOCKED pending all new evidence; no phase 04 start or release.

## Final phase 03 gate — PASS

[Run 49803532582](https://github.com/LilyForge/lilypond-wasm/actions/runs/49803532582), commit `29f5f2b5ac7b2e8c1b19bb735251049ad8b64c87`: protocol, actual-worker and separate lock-validation workflow 49803532919 all PASS. The clean source build, original Node/native and Chrome regression, native resource oracle, real project snapshot tests and real resource/isolation tests all succeeded. Job 153441823933 logs explicitly record "Native font/image/bookpart oracle PASS 3 pages", "Static HTTP server stopped after Worker preload", and three "Actual browser smoke PASS" markers. Artifact 17006537998 contains browser evidence and native oracle, duration 42m09s. No phase 03 tests waived. Phase 03 handoff PASS within scope.

Scope limits: explicit TTF/OTF registration (TTF fixture verified), PNG supported modes, bounded cycle recovery, symlink rejection or unavailable syscall, warm offline only. No hostile-code sandbox, peak-memory enforcement, cold offline install, physical mobile claim, general native parity or release certification. Earlier phase 01 independent-host reconstruction, debug/profiling and linked SBOM remain open. No desktop changes. Phase 04 work not yet started; CI cache optimization is a separate engineering task.
