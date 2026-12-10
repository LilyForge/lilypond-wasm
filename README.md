# LilyForge / lilypond-wasm

Browser-native GNU LilyPond engine for LilyForge: local compilation, mobile-first (iPadOS, then Android), offline after verified asset installation. Desktop LilyForge remains unchanged. This is a phase-00 foundation, **not yet a runnable compiler** or a release.

## Foundation checks (Python 3.11+, Git, optional TypeScript compiler)

```sh
python3 -m unittest discover -s tests -v
python3 scripts/check_env.py --json
python3 scripts/verify_inventory.py
bash -n scripts/checkout_baseline.sh
tsc --strict --noEmit --target ES2022 --lib ES2022,DOM packages/compiler/contract.ts
```

`check_env.py` and `verify_inventory.py` return 2 for incomplete prerequisites/provenance, 1 for invalid inventory or bad archive bytes (`verify_inventory.py`), 0 only for the corresponding complete check. No command silently installs packages. The type declaration is a draft, not a published API.

On a network-enabled host, fetch the immutable reference (not an engine build):

```sh
bash scripts/checkout_baseline.sh
# After separately acquiring original archives and the pinned comparison binaries:
python3 scripts/verify_inventory.py --sources /path/to/archives --dist /path/to/sightread/dist
```

See [status](docs/status.md), [architecture](docs/architecture.md), [audit](docs/reports/00-audit.md), [features](docs/features.md), [benchmarks](benchmarks/PROTOCOL.md), [provenance](licenses/README.md). Work and dist are scratch/outputs, not versioned. No remote compile service, Wasmtime requirement, pthreads, mandatory SharedArrayBuffer, or Rust rewrite.

## Layout

- `build/`: immutable reference metadata and unresolved host pins; phase 01 adds the build.
- `patches/`: provenance policy; no imported patch bodies yet.
- `packages/compiler/`: draft TS contract; phase 02 implements it.
- `tests/fixtures/`: original musical fixtures for later real compiler tests.
- `scripts/`, `tests/`: executable foundation checks.
- `docs/adr/`, `docs/reports/`: decisions and evidence.

No third-party code or fonts are vendored here. Project-owned code and build scripts are licensed under GPL-3.0-or-later (see LICENSE and licenses/README.md); downstream port distribution must comply with upstream GPL and dependency/font terms. Desktop integration and release compliance remain separate decisions.

## Phase 00 network audit

The [Phase 00 provenance audit](.github/workflows/phase00-audit.yml) runs on Linux on relevant pushes or manual dispatch. It validates pinned upstream Git blobs, downloads and hashes sources and baseline binaries, records candidate license texts and a native archive hash, and runs an upstream SVG smoke test only after integrity checks. It does not rebuild LilyPond or assert phase completion. Evidence is retained for seven days; no engine binaries or font files are uploaded.

```sh
bash scripts/checkout_baseline.sh
python3 scripts/audit_baseline.py
node scripts/smoke_sightread.mjs # only after the audit succeeds
```

The follow-up phase 00 provenance workflow (`phase00-provenance.yml`) validates a candidate SDK and native runtime-data manifest. See `docs/reports/00-provenance-probe.md` for limits; it does not build LilyPond.

Phase-00 handoff inputs and evidence: [`build/provenance/phase00-lock.json`](build/provenance/phase00-lock.json). Validate metadata with `python3 scripts/verify_phase00_lock.py`; optionally verify staged archives with `--sdk-downloads DIR --native-dir DIR`. The verified pre-build lock is not a custom engine build or release. See `docs/status.md` for current gate states.
