# Phase 00 — audit and foundation report

## Scope and starting state
Target `LilyForge/lilypond-wasm` (public, default main, GitHub size 0, recent commits empty); no starting commit. GitHub connector read metadata and pinned source files. Container `git ls-remote` for target and Sightread failed DNS (`Could not resolve host: github.com`). Initialized dedicated local empty checkout, set origin to target, no changes to desktop repo, no push/PR. The source archives and comparison binaries could not be retrieved in this host. Local files created: README, .gitignore, build JSON registries, scripts and unit tests, draft compiler contract, musical fixtures, architecture/ADRs/feature matrix/status/report, benchmark protocol and license/patch policies. No imported upstream code or production runtime placeholders.

## Source evidence and graph
Sightread commit `c6f21637ef7e9b75f5ab64a06f2762311f564f46` inspected via pinned file reads: `README.md`, `DEVELOPMENT.md`, `package.json`, `LICENSE`, `build/sources.json`, `build/build.sh`, `build/package-runtime.mjs`, `build/fetch-dist.mjs`, `src/index.d.ts`, `src/index.mjs`, `src/runtime.mjs`, `src/worker.mjs`, `src/worker-body.mjs`, `src/dist-files.mjs`, `benchmarks/compile.ts`, `licenses/THIRD-PARTY-NOTICES.txt`, six patch headers/content (large Guile patch excerpt only), `build/stubs/spawn.c`. Source links use `https://github.com/sightread/lilypond-wasm/blob/c6f21637ef7e9b75f5ab64a06f2762311f564f46/` + path. GNU official source and release: https://lilypond.org/source.html and https://gitlab.com/lilypond/lilypond/-/releases/v2.26.0. GLib wrap read at https://github.com/GNOME/glib/blob/2.82.5/subprojects/pcre2.wrap (blob `1e529149839b8d082fed852c21cf0d23383debaf`), both source and wrap-patch hashes recorded. No full checkout/tree audit, and hashes not checked against archive bytes. Source release is LilyPond 2.26.0, native comparator same. Sightread package 0.2.0 actually points at engine release v0.1.1. Dist declared byte sizes sum to 31,370,072 bytes (~29.9 MiB), not measured wire size. No performance benchmark run.

Cross build actual order: zlib → libpng → expat → FreeType → HarfBuzz → libunistring → libffi → Boehm GC → Guile → GLib/PCRE2 → FriBidi → Pixman → Fontconfig → Cairo → Pango → LilyPond `flower` and `lily` objects → link → data → notices. Dependencies: FreeType uses PNG/zlib; HarfBuzz uses FreeType; Guile uses GC, libffi, libunistring and mini-GMP; GLib wraps PCRE2; Fontconfig uses Expat/FreeType; Cairo uses Pixman/Fontconfig/FreeType/PNG/zlib; Pango uses GLib, HarfBuzz, FriBidi, FreeType, Fontconfig/Cairo; link all static target libs. Host Guile 3.0.11 compiles Scheme bytecode for wasm32; native LilyPond 2.26.0 supplies `ly`, `scm`, fonts, `ps`; runtime packaging generates LilyPond bytecode using target engine, then gzips manifest + data. Host Node/Bun, build generators, FlexLexer.h, Autotools/CMake/Meson/Ninja and compiler tools needed. Source tarball alone cannot generate bundled fonts with this pipeline. Native install currently unpinned; no font binaries available here. Toolchain flags use native Wasm exceptions and longjmp, `--spill-pointers` for conservative GC scanning, emulated function pointer casts, 32 MiB stack, initial 256 MiB memory, growth up to 4 GiB; these are configuration values not device limits or measured RSS. No pthreads. SVG native backend, Cairo PDF/PNG/PS/EPS, MIDI via score block; SVG+Cairo format mix uses different backend, EPS exclusive. Ghostscript absent. `-dno-point-and-click` hardcoded. Runtime creates a fresh engine and VFS each compile; cached assets and WebAssembly.Module survive. It downloads on demand and validates manifest ranges/path prefixes but runtime `readDist` does not hash downloaded bytes; release-fetch script does. Need integrity and offline lifecycle, resource limits, stale-job/race tests; static review not runtime exploit or proof.

### Patch classification
| Patch / mechanism | Role | Required verification |
|---|---|---|
| libunistring-emscripten-locale | port fallback C locale, potential Unicode limitation | locale and Unicode parity |
| gc-emscripten-static-roots | correctness: static data roots | GC stress and symbol lifetime |
| guile-wasm | indirect-call signature, target word size, no threads/locale | full patch review, bytecode, Scheme/GC |
| guile-module-init | correct module callback trampoline | custom modules |
| glib-emscripten-size-type | compile-time type probe | target ABI |
| pango-single-thread | inline fontconfig tasks | font/layout parity, no deadlock |
| spawn/DNS stubs, no networking/JIT/threads | feature restrictions / host adaptation | no process/network; safe failure |
| font tool stubs, data copied from native, gzip packaging, scrub paths | build/packaging choice | reproducible native inputs, complete outputs, inspect other stubs |

Inspect exact full patch bodies before reuse. No patch modifications made. Risks: `meson_devel_build` tolerates ninja failure (`|| true`); lily target also tolerates failure and checks only some objects. Phase 01 must fail on missing required objects/libraries, with explicit expected-failure rationale or fix. GLib may fetch PCRE2 at build time; stage and verify both source and wrap patch before offline build. Toolchain version not declared in inspected script/docs; select/test compatible SDK, pin emsdk commit, compiler/LLVM/Binaryen/sysroot and host tool versions (do not claim a guessed version is proven).

## Decisions and alternatives
See ADRs 0001–0004. Preserve GNU source and patch series, separate facade from worker, single active compile, fresh Guile/VFS, local provider; no fork of desktop, no Rust rewrite, no external process or remote compilation. TypeScript draft contract deliberately not a runtime API. Desktop read-only audit detailed in architecture; full desktop integration not implemented. License selection deferred to owner; do not publish absent license and full notices.

## Tests and measurements
Actual logs under `docs/reports/evidence/`. Python unit tests, `tsc --strict --noEmit --target ES2022 --lib ES2022,DOM packages/compiler/contract.ts`, `bash -n scripts/checkout_baseline.sh`, metadata verification, host inventory. Test inputs for verifier use controlled temporary data, not simulated compiler outputs. No real compile, no browser/physical device run, no baseline performance or memory measurement. No before/after claim.

## Risk backlog and phase 01 prerequisites
| Priority | Risk | Required resolution |
|---|---|---|
| P0 | SDK/LLVM/Binaryen not pinned; EH/longjmp and spill-pointers need exact support | Recover upstream build toolchain if possible, otherwise prove candidate by real link and runtime, lock hashes |
| P0 | Native data and source archives not retrieved | Stage all source archives (including wrap), verify hashes; pin host-specific native data and font manifests |
| P0 | License completeness and static linking | Collect exact source notices and licenses; classify wrap patch, sysroot, generated assets; no release |
| P0 | GC correctness and unsafe reset | Fresh instance, stress and isolation; hard cancel/restart |
| P0 | Mobile memory initial 256 MiB plus JS/data copies | Measure linear/RSS/JS separately, Safari/WKWebView physical tests; optimize only after parity |
| P0 | Arbitrary Scheme / active SVG / privileged host bridge | Capability isolation and adversarial tests; sanitize or isolate preview |
| P1 | Safari EH/DecompressionStream, background/resume and process eviction | Feature probe and physical devices; recover from lost worker |
| P1 | Offline storage eviction and quotas | Verified install/reload, transactional update and explicit failure |
| P1 | App Store policy 2.5.2/2.5.6 and GPL terms | Bundle strategy, independent legal/store review before distribution |
| P1 | Native diagnostic positions/point-click, probe compatibility | Same-version differential tests, explicit mappings and fixtures |

## Gate
- Reference metadata identified: PASS (static metadata only); complete reproducible source/version/license inventory: BLOCKED (SDK, native assets, actual archive verification, additional licenses). No unknown silently ignored.
- ADRs, feature matrix, architecture boundary: PASS (design artifacts only).
- Environment check works and reports missing prerequisites: PASS; actual build environment readiness: BLOCKED.
- Handoff layout and reference pin: PASS; fully locked reproducible baseline: BLOCKED.
- All native/WASM compile, benchmark, browser, mobile, isolation tests: NOT RUN.

**Overall phase 00 gate OPEN/BLOCKED.** On a network-enabled host fetch reference via `scripts/checkout_baseline.sh`, verify Git identity/patch blobs against registry, retrieve archives, native data and licenses, resolve SDK and tools. Only then authorize phase 01. No silent waiver; no automatic continuation.

### Final test execution record
Linux x86_64, Python 3.13.5, Git 2.47.3, Node 22.16.0, TypeScript 5.8.3. Nine Python tests PASS (exit 0), TypeScript typecheck PASS (0), shell syntax PASS (0). During development one test initially failed after the PCRE2 hash was added because the test no longer constructed a missing-hash input; corrected the fixture and reran all tests. Metadata PASS; full inventory and environment BLOCKED (exit 2). The actual pinned checkout command exited 128 due to DNS; see `evidence/00-checkout.txt`. Sixteen host commands missing (SDK wrappers included); eleven present but unpinned. No fake compile or performance evidence. Local commit is a transferable draft; no remote commit or publication.

## Follow-up after publication
The historical no-push statements above describe the original audit session. The foundation was subsequently published on main at `5c5238b5aae0db8ccd925dc90cdd8430909a9316`, with identical tree `438e09fe757c48214939b2767b584d47b30fd99b`. The maintainer then approved GPL-3.0-or-later and Linux CI; see `00-ci-bootstrap.md` for the follow-up, not a phase-01 implementation.
