# Conventions
English technical docs and code. Keep build, runtime, packaging, audit and benchmarks separated. Every phase records starting commit, changed files, commands, actual results and gate. PASS means evidence; FAIL means failed verification; BLOCKED means missing prerequisite; NOT RUN means no execution. Immutable sources, patch provenance, no hidden dependency fetch during compile, no generated binaries in git. No desktop repo changes. No remote push/publication without separate authorization.

Formatting: `packages/compiler` follows Prettier 3.10.3 with `.prettierrc.json` (pinned in `scripts/format`; `npm --prefix scripts/format run write`), checked in the regression unit job. Formatting changes go in their own commits, without behaviour changes. A linter is a phase 11 task.
