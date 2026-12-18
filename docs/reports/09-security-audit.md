> **Superseded.** Preliminary draft written before phase 09 CI evidence existed; its NOT RUN states are historical. The phase 09 report of record is [09-security.md](09-security.md). Kept unchanged below as an audit snapshot.

# Phase 09 — preliminary security audit

Status: incomplete; NOT release-approved. Baseline phase08-offline 57f20a6; inherited Chromium evidence run 50162810124 is not phase09 evidence.

## Threat model

Treat LilyPond/Scheme source, includes, project imports, generated SVG/PDF/MIDI and logs as untrusted. Trust the application/controller, browser implementation and authenticated immutable engine distribution. A compromised distribution origin is outside the current integrity guarantee: the manifest is not independently authenticated and verified glue is subsequently imported by URL.

| Boundary | Existing or added controls | Remaining risk / evidence |
|---|---|---|
| Controller/worker | generation, job and sequence correlation; bounded result validation; same-origin asset URL independently checked | malformed-message tests NOT RUN |
| Scheme/host | fresh Wasm instance per pass, MEMFS runtime sealing | imports and Guile host API audit NOT RUN; worker is not a security sandbox |
| Network | same-origin asset loading, redirect rejection | effective worker CSP and hostile-source network denial NOT RUN |
| Project isolation | snapshot project identity and fresh instance | adversarial cross-project tests NOT RUN |
| Resource exhaustion | timeout terminates worker; input/output/log limits; early log allocation guard | infinite loop, memory exhaustion, MEMFS/JS allocation and recovery tests NOT RUN |
| Output | regular files only, format/MIME/size checks | active SVG/PDF content and external navigation audit NOT RUN; do not treat output as trusted markup |
| Offline cache | inherited digest verification and phase08 cache tests | phase09 corrupt-cache regressions NOT RUN |

## Distribution gates

SBOM, dependency vulnerability review, pinned CI dependencies and least privilege audit NOT RUN. License inventory and corresponding source obligations for LilyPond, Guile, Sightread, Emscripten, fonts and linked libraries remain to be verified. Apple guideline 2.5.2 and Android distribution review NOT RUN; no store compliance claim.

Strict graphical parity FAIL and physical-device edited-source latency NOT ACCEPTED remain inherited blockers. Physical WebView and device security testing NOT RUN.

No release, main merge or deployment. Local checkout unavailable due to DNS; changes made via GitHub contents API. All phase09 tests remain NOT RUN until actual CI evidence is obtained.
