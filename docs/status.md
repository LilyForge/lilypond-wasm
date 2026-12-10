# Status — 00 foundation

Current phase: 00 only. Foundation published on main. Maintainer approved GPL-3.0-or-later and bounded Linux CI on 2026-12-10. No engine build, no implementation of worker yet.

| Gate | State | Evidence |
|---|---|---|
| Reference revision, source manifest and baseline metadata | PASS (metadata only) | `build/*.json`, pinned GitHub reads |
| Complete provenance / SDK / native data and license lock | BLOCKED | 21 pinned downloads verified; exact SDK/native data pins and complete notices remain open |
| Architecture, ADR, feature matrix | PASS (design only) | `docs/architecture.md`, `docs/adr/`, `docs/features.md` |
| Environment check script | PASS (script); BLOCKED (host) | `docs/reports/evidence/00-environment.json` |
| Foundation tests | PASS (13 local tests) | `docs/reports/evidence/00-ci-local-tests.txt` |
| Project license | PASS (owner decision) | `LICENSE`, `licenses/README.md` |
| Network audit and upstream smoke | PASS | `docs/reports/evidence/00-ci-audit.json`, `00-ci-sightread-smoke.txt`; Actions run 48556779390 |
| Actual native/WASM compile, parity, security, physical mobile | NOT RUN | no toolchain / devices |
| Phase 01 handoff fully locked | BLOCKED | audit action items |

See `docs/reports/00-audit.md`. Gate 00 remains OPEN; do not mark PASS or auto-start phase 01. No release claims.

Phase 00 follow-up: `docs/reports/00-ci-bootstrap.md`. Successful audit collection alone does not close provenance or SDK gates.

Phase 00 follow-up probe: `docs/reports/00-provenance-probe.md` — immutable SDK candidate and native manifest/metadata checks prepared. CI results pending; gate remains OPEN.
