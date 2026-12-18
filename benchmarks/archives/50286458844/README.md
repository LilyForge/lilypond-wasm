# Immutable evidence — per-pass profile and shared runtime files, run 50286458844

- Workflow run [50286458844](https://github.com/LilyForge/lilypond-wasm/actions/runs/50286458844) (`Phase regression`, job `restart / browser`), commit `b0cf41c`, conclusion success. Pinned engine oz-memory-128 discovered and verified.
- Artifact `runtime-restart-evidence` (id 17221364184, 19439 bytes, sha256:2e95086789ded0cd76ad77f5f3cf4b368ff54eb8c9d7f064ed0c175a2e611b7e, expires 2026-12-25T11:32:13Z). Files here are three of its `browser.json` results, unmodified (the restart-cost results of the same artifact are not repeated; see run 50281179150).
- Harness `scripts/phase06/profile.mjs`. `baseline` is the last copying implementation, `packages/compiler` at 0c7d2fb (runtime files copied into every pass's MEMFS); `current` shares the verified runtime bytes (`canOwn`).
  - `profile-baseline-browser.json`, `profile-current-browser.json`: separate sessions; first job, 20 warm jobs, 3 restarts, hostile writes to sealed runtime files and an integrity guard in the next job, A/B/A outputs.
  - `profile-interleaved-browser.json`: both implementations resident in one session, 40 warm job pairs alternated ABBA; outputs identical across implementations.

The earlier run 50285423277 (commit `c141d66`, separate sessions only) showed setup −42 ms but main() +44 ms; the interleaved design here removes session order and machine drift and shows main() unchanged. Headless Chrome 158, Linux x86_64, 4 hardware threads, one run each; runner speed differs between runs (warm monody about 0.6 s in run 50281179150, about 1.0 s here), so compare only within a run. Desktop only; no RSS or JS heap evidence. Reviewed in `docs/reports/06-runtime-scheduling.md`.
