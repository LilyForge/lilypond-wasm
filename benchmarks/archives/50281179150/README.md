# Immutable evidence — runtime restart cost, run 50281179150

- Workflow run [50281179150](https://github.com/LilyForge/lilypond-wasm/actions/runs/50281179150) (`Phase regression`, job `restart / browser`), commit `6f57af0`, conclusion success. Pinned engine oz-memory-128 discovered and verified (`scripts/ci/pinned_engine.py`).
- Artifact `runtime-restart-evidence` (id 17219657178, 5144 bytes, sha256:ebfdb22ee2cb6d74738c25ea2a17892f529d6252629bf84de020e6180cee8d50, expires 2026-12-25T10:59:26Z). Files here are its two `browser.json` results, unmodified.
- `fresh-browser.json`: `?mode=fresh` (no retained Module; suspension releases it). `retained-browser.json`: `?mode=retained`. Separate Chrome sessions: V8 shares compiled code of identical live Modules within a process.
- Harness `scripts/phase06/restart.mjs`, workflow `.github/workflows/runtime-restart.yml`. That commit's scheduler defaulted to `supersede: 'adaptive'`; the burst scenario sets both policies explicitly, so the data are unaffected by the later default change.

Headless Chrome 158, Linux x86_64, 4 hardware threads, one run. Desktop only; no RSS, retained heap or device evidence. Reviewed in `docs/reports/06-runtime-scheduling.md` (restart cost follow-up).
