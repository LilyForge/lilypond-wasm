# Immutable evidence — phase 05b run 50031061025

- Workflow run [50031061025](https://github.com/LilyForge/lilypond-wasm/actions/runs/50031061025) (`Phase 05b combined toolchain experiment`), commit `57de7f1`, conclusion success.
- Original artifact `phase05b-combined-evidence` (id 17115396616, 11,652,211 bytes, expires 2026-12-24T10:25:00Z): SHA-256 `d26058c9a1435ad197aff8e3a2e34d63a83975fd95a1a371d1ec6d6abf96f2f8`, equal to GitHub's published digest; `unzip -t` PASS (1,683 files). The complete ZIP is retained by the maintainer outside Git (`engine-archive/50031061025-17115396616/`), not committed because of its size.
- `review.json`: the run's own machine-readable review (`scripts/phase05/review.py`), unmodified: all four profiles (baseline -O2/256 MiB, link-oz, memory-128, oz-memory-128), build/corpus/browser gates, asset bytes, actual Brotli HTTP transfer, cold and cached-new-worker startup, warm monody/quartet trials, 1,000-job stress and allocated linear memory.
- `interleaved-browser.json`: unmodified raw interleaved warm trials (30 jobs per fixture and profile in one Chrome session).

Desktop headless Chrome 158 on Linux x86_64 only; one run. Not mobile, RSS or strict native parity evidence. Reviewed in `docs/reports/05-ottimizzazione-toolchain.md` (empirical review) and `docs/adr/phase05-profile-selection.md`.
