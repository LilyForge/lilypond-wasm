# ADR 0005 — Integration branch until release
Status: accepted (maintainer decision 2026-12-18).

Context: `main` holds phases 00–04 (e1e9538). Phases 05–09 are a linear stack of experimental branches (`phase05-toolchain` → `phase05b-combined` → `phase06-runtime` → `phase07-preview` → `phase08-offline` → `phase09-security`), each containing all previous work. Their gates remain partly open (strict graphical parity FAIL, physical devices NOT RUN, linked SBOM/legal BLOCKED), so none is release-approved.

Decision: keep `main` at phase 04 and use `phase09-security` as the integration base until a release is approved.

- New phase branches (e.g. phase 10) start from the current `phase09-security` head; maintenance that every later phase needs (pinned engine, regression, audit fixes) lands on `phase09-security` and is merged forward into newer phase branches.
- Pull requests for integrated work target `phase09-security`, not `main`. `regression.yml` runs on every `phase*` push and on pull requests to `main` or a phase branch.
- Older phase branches (`phase05-toolchain` … `phase08-offline`) are frozen historical evidence; their workflows and pinned run IDs are not updated.
- `main` changes only through a separately authorized release integration after the aggregated gate (phase 11) and audit (phase 12); merging the stack then is a fast-forward-compatible linear history.

Alternatives rejected for now: merging phases 05–09 into `main` (would present experimental, partially failing gates as the default branch); a new `integration` branch (duplicates `phase09-security` without benefit).

Consequences: workflows that only trigger on `main` (phase 00 audit/lock/provenance, phase 01 build, phase 02 worker, phase 04 HTTP) do not run on the integration branch; their fast checks (phase 00 lock metadata, unit tests) run in `regression.yml`, the source-build tiers remain on demand. Caches saved only by `main` (host image, phase 01 runtime) are readable from phase branches but refreshed only by access; the pinned engine rebuild refreshes the host image entry. Scheduled workflows run only on the default branch, so the weekly pinned engine refresh stays manual (`gh run rerun`, see README).
