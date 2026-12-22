# ADR — Selected engine profile: -Oz final link, 128 MiB initial memory
Status: accepted (maintainer decision 2026-12-18); experimental, not release-approved. Since 2026-12-20 the pinned engine is `oz-memory-128-locals`, this profile plus coalesced Wasm locals ([ADR](phase05-wasm-locals.md)).

Context: the phase 05 link experiments (`phase05-link-experiments.md`) kept the -O2/256 MiB baseline as the only production profile until a manual gate review. Phases 07–09 were then validated on the -Oz/128 MiB candidate, which left the selected profile formally undecided. The empirical review in `docs/reports/05-ottimizzazione-toolchain.md` (runs 50031061025 and 50055016624, archived under `benchmarks/archives/`) found, on desktop headless Chrome 158/Linux:

- exact variant-to-baseline signatures for every corpus fixture and format (exit code, exact diagnostics, outputs); strict native graphical parity FAIL identically for all profiles (inherited);
- oz-memory-128 versus baseline: raw assets −5.2%, actual Brotli transfer −2.4%, first score compilation on a new worker −6.5% / −8.1% (cached assets), allocated linear memory 128 versus 256 MiB; warm latency equal within single-run variability; 1,000-job stress without failures in both phase 05b and phase 06.

Decision: oz-memory-128 is the project's selected engine profile from phase 10 onward. Its identity is the pinned content in `scripts/ci/pinned-engine.json` (phase 01 clean build + phase 05 relink, reproduced byte-identically by verified source rebuilds). The -O2/256 MiB baseline remains the documented fallback and the phase 04 comparison control; it is not deleted.

Condition (blocking any mobile claim, to close before or at the start of phase 10): exercise linear-memory growth. No observation so far grew beyond the initial size (270 samples), so a real score that forces growth beyond 128 MiB must compile with signatures equal to the baseline, recording initial and final allocated linear memory, in desktop CI and then on the phase 10 devices. If growth fails or regresses where 256 MiB does not, revisit this decision (initial memory only; the -Oz link is independent).

Not decided here: folding the relink into the phase 01 recipe (packaging, phase 11; would change build inputs and must reproduce the pinned bytes), PGO/LTO/binary splitting (deferred), release approval, mobile memory benefit (plausible, not demonstrated: no RSS, retained heap or device data).

Alternatives: keep -O2/256 MiB (would require re-validating phases 07–09 and a new pin, for no measured benefit); defer to phase 10 and measure both profiles on devices (doubles scarce physical-device time; the fallback stays available if the condition fails).


## Amendment 2026-12-22 (phase 10)

The open condition is met: compiled scores and held allocations grew linear memory beyond 128 MiB on physical devices (856 MiB for 128 bars on ten staves on an iPad Air M3; 382 MiB on a 2 GB Android tablet). No profile change. [Report](../reports/10-validazione-mobile.md).
