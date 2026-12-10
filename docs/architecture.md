# Architecture — phase 00

## Boundaries

```mermaid
flowchart LR
  U[Editor / PWA / WKWebView / Android WebView] --> A[TS compiler facade]
  A -->|Job ID / files / options| W[Dedicated worker: one active job]
  W --> E[Fresh Emscripten LilyPond + Guile instance]
  E --> V[Ephemeral MEMFS: input, runtime, output, tmp]
  S[Verified asset provider: local bundle or browser storage] --> W
  W -->|Transfer result bytes / diagnostics| A
  A --> P[Host safe preview / editor mapping]
  B[Host toolchain: pinned source + patches] --> M[Versioned manifest + engine/data assets]
  M --> S
```

Host UI never executes engraver synchronously. A worker is a scheduling boundary, not by itself a security sandbox. No host files, sockets, remote includes, secrets, arbitrary native commands, or native bridge reachable by score code. Keep untrusted SVG/PDF out of privileged DOM/origin; phase 09 verifies threat model. Runtime may keep immutable data and compiled WebAssembly.Module; never retain mutable Guile/VFS state across jobs without proof. User file snapshots are copied on submission, not shared writable buffers. Input root `/input`, output `/output`, runtime roots `/lilypond` and `/guile`; validate all relative paths, duplicate names, limits, and include semantics before staging. All artifacts scoped by job ID; no stale results displayed. Source mapping uses logical path and explicit coordinate encoding (measure, don't infer). No global host filesystem assumptions.

## Proposed lifecycle (phase 02)

Idle → loading → ready → running → ready. Cancel/timeout/crash → terminate worker → reject/resolve exactly once → idle; disposed terminal. A generation + job ID on each message prevents stale worker results; a cancelled queued job does not kill another active job. Preload cancel terminates its active worker; disposed prevents later spawn. Queue is bounded; host decides latest-wins vs explicit export, with fairness. Hard cancel via worker termination, not a message to synchronous WASM. Startup timeout separate from compile budget; use monotonic timestamps. Worker error/messageerror and unexpected exit are terminal for generation. `contract.ts` is the proposed typed surface only. No raw arbitrary CLI flags in baseline; options are explicitly allowlisted. Multiple output backends may require multiple invocations with deterministic output naming; phase 07 verifies parity.

## Asset and security boundary

Manifest includes schema version, LilyPond version, build identity, named files, bytes and SHA-256. Integrity requires trusted manifest origin; hash alone is not authenticity. Validate sizes before decompression; cap entry counts and total expanded bytes; reject collisions, traversal and overlapping ranges. Download/install is separate from compile; runtime provider must use already verified local bytes. On cold start offline failure is explicit; never silently fetch score content or switch to server compiler. Worker-level CSP/host permissions restrict network and imports; phase 09 tests this rather than inferring safety from `--disable-networking`. A native bundle must not give worker access to a privileged native bridge. Store compliance and licensing are release blockers.

## Desktop integration (read-only audit)

Private desktop repo inspected at `a5b747c2c2ecba22bc41e783ac767fa59d976999`: `README.md`, `Cargo.toml`, `crates/lilybuild/src/lib.rs`, `crates/lilybridge/src/lib.rs`, `crates/lilybridge/src/dto/build.rs`, `packages/lilybridge-client/package.json`, `apps/lilyforge/README.md`. No desktop file copied or modified. Existing frontend is Tauri v2/React/TypeScript/Monaco with typed `lilybridge` and build/preview domains. Desktop compile takes an absolute project root and relative entry/profile; browser adapter instead resolves a logical project snapshot and translates outcome statuses, log/progress, diagnostic path/position and opaque artifact handles. Desktop DTO distinguishes success with warnings, failure, timeout, cancellation and not-run; preserve semantics without treating musical failure as transport failure. Artifact bytes remain separate from JSON/event envelopes (transfer buffers, host-owned handle registry). `lilybuild` owns process-based execution; no desktop Rust binary is a requirement for WASM. Exact frontend dispatcher integration and `pointclick` conversion need a later contract review; this is not a drop-in replacement for the whole bridge. Instrumented grob/trace/playback outputs are not promised by the compiler baseline; probe compatibility must be assessed separately. Existing MIT/Apache desktop project and GPL engine distribution boundaries require licensing review, not assumptions.
