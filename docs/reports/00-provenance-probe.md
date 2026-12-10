# Phase 00 follow-up — SDK candidate, native manifest and license review

Starting remote head `7c3aabfd81b43f3fa1a4baae442d2275e87fad6e`, tree `76e6b46c1964051a6ce17182323d4e9fc5968f8e`. Scope remains phase 00; no port build or desktop changes. Previous CI was green, but did not prove the toolchain or full provenance.

## Decisions and implementation

- `build/provenance/candidate.json` records a content pin based on previously observed official native Linux x86_64 package bytes, explicitly distinct from authenticated upstream metadata. The probe queries GitLab package 58476196's file metadata, matches exact filename, size and SHA-256, and hashes the runtime data as copied by Sightread (ly/scm/fonts/ps); links resolve only inside the archive, never on the host. The archive is not executed. The previously verified reference Wasm is downloaded and its custom sections recorded; absent producer information does not establish an SDK version.
- Emsdk 6.0.9 is a candidate (not a recovered Sightread toolchain), chosen from its immutable tag `5eb0bde7585670252e8ba05e9d361627bffd08b5` and release mapping `f04ea239d533260dd1db760dd2d668d5f9a88d6b`. The SDK manifest and tags Git blobs are pinned. The workflow installs this candidate, tests the upstream link flags with a real C++ exception and setjmp/longjmp, and records selected executable/download hashes. A successful flag probe is not a full GC or LilyPond compatibility proof. SDK binary archive and sysroot provenance still require verification/lock; no rebuild before this probe. Host image is Ubuntu 24.04 hosted, not fully immutable.
- Dedicated Linux job, 15-minute timeout, path-scoped trigger and manual dispatch, read-only permissions, no secrets, seven-day evidence retention. No scheduled run or expensive LilyPond build. Candidate manifest placed in `build/provenance/` to avoid unrelated original audit triggers.
- `tests/test_provenance.py`: metadata mismatch, duplicate metadata, Wasm malformed/truncated section, native file/link hashing and escaping link rejection.

## License review

Original audit evidence recorded candidate notices for 17 of 18 source/wrap archives. License inventory remains separate from build input inventory. `licenses/source-review.md` classifies the evidence and explicitly records missing GC/GLib/FreeType texts and SDK/asset-specific notices; no distribution or legal compliance claim.

## Gate

Local regression results in `evidence/00-provenance-local.txt`; new CI result not yet known at authoring. Full phase 00 remains OPEN until SDK/native/notice provenance is resolved or a specifically documented outstanding build-validation dependency is carried into phase 01 with owner approval. Do not equate a flag probe with a full build. No phase 01 started.

## Run 48558527035 — 2026-12-10

- [Actions run](https://github.com/LilyForge/lilypond-wasm/actions/runs/48558527035), commit `9a945548c24ef91d68c5a9b8b7b92143163440cb`: 16 unit tests PASS, native download and official GitLab package metadata PASS. Native manifest (306 files, 10,054,768 bytes) is now committed and hash-checked; verified archive 42,590,078 bytes. Manifest covers native runtime data, not separately compiled Guile modules or final WASM bundle.
- Reference Wasm contains only `name` custom section: no producers metadata, so original SDK cannot be recovered from this evidence.
- SDK installation/activation succeeded, Emscripten 6.0.9 (`4e4223852a0835923411059a3929907d7df1232e`), emsdk Node 24.19.0. Job FAIL exit 127: `wasm-opt` absent from shell PATH despite SDK installation. Compiler link/runtime probe NOT RUN. Correction: add exact SDK `upstream/bin` to PATH, explicitly call its LLVM/Binaryen binaries and SDK Node rather than runner Node. Repeat on fresh runner; do not mark SDK compatible yet.
- Preserved raw evidence in `evidence/00-probe-run1.json` and `evidence/00-probe-run1-sdk.log`; source artifact digest verified (`6610c375b4bab6ab2e59b0703c69fe559a4f24954a0f67e4f6f03a0f1e298900`).

## Run 48558985385 — corrected probe

- [Actions run](https://github.com/LilyForge/lilypond-wasm/actions/runs/48558985385), commit `11399494b9f10bed7545f541fd4f1dae02acd421`: **completed / success**. 16 regressions PASS. Native manifest independently reproduced byte-identically. Emscripten 6.0.9 (`4e4223852a0835923411059a3929907d7df1232e`), Binaryen 132 (`version_132-49-gd03c25ea4`), clang 24.0.0git (`510126255f89d693717c1ce7105b593f995f07c1`), Node 24.19.0. Actual WASM fixture link and execution PASS with native C++ exceptions, longjmp, and original reference link flags including spill-pointers. No actual Guile/GC or LilyPond build performed.
- SDK installed executable hashes recorded in `evidence/00-probe-run2-sdk-observed.json`, raw logs in `evidence/00-probe-run2-sdk.log`. Artifact `16412590346` digest checked `8429f6642d57de4306c9a058326f22d1859d740169246410b6255e9857ea42a3`. SDK default installation removed the downloaded archives: archive hash lock not yet available. One final targeted run will retain archives via documented `EMSDK_KEEP_DOWNLOADS=1` and index available SDK licenses.

## Run 48559678246 — archive and notice closure

- [Actions run](https://github.com/LilyForge/lilypond-wasm/actions/runs/48559678246), commit `5b4250ba05f90d4479c141156c58a4c3ffaa7fff`: **completed / success**. 17 tests PASS on CI. Native archive/manifest matched again. SDK flag probe PASS; selected installed executable digests matched run 2. Retained SDK and Node archives (298,541,944 and 31,633,904 bytes) hashed, exact digest/URL/size in `build/provenance/phase00-lock.json`. These are observed content pins, not independently signed official hashes; phase 01 must fetch and verify before extraction. No further CI run for evidence-only finalization.
- Retrieved GC `README.QUICK` license excerpt, FreeType `docs/FTL.TXT` full text, GLib `glib/gmain.c` LGPL-2.1-or-later header from verified source archives. 61 candidate SDK notice paths and digests recorded; 42 OTF/SVG native font assets mapped to three font families and pinned upstream reference notice texts. No font binaries or compiler packages committed. Actual linked subset, corresponding source and independent distribution checks are still required.
- Evidence artifact `16411591924` SHA-256 `7382267634ea8d90e7b1aa7b4f1eab227ceaa7b7524243f8373554a0eef528d2` verified. Relevant evidence files preserved in `evidence/00-probe-run3*`, `00-sdk-license-index.json`, `00-supplemental-source-notices.json`.
- Consolidated pre-build lock records source/baseline registry SHA-256, native manifest/asset digests, pinned emsdk/LLVM/Binaryen/Node identities, both archive URLs/digests, reference notice blob identities, and residuals. `scripts/verify_phase00_lock.py` validates metadata and optionally the staged native/SDK archive bytes. Final local regression suite: 20 tests PASS (see `evidence/00-phase00-final-local.txt`). No local archive-byte verification (container lacks network); remote observation above is the actual evidence.

### Final phase-00 acceptance

All audit/handoff criteria in prompt 00 now have evidence: pinned reference and source bytes, candidate SDK archive lock and real flag probe, official native package and asset manifest, known license states with explicit release obligations, ADRs and feature matrix, working environment checker and risk backlog. **Phase 00 pre-build handoff PASS.** This is narrower than a reproducible source-build or complete release license gate: exact original Sightread SDK could not be recovered; full phase 01 pipeline must pin the Linux image and host tools, verify retained archive digests before extraction, test Guile/GC/LilyPond and produce linked/generator SBOM; browser and release gates are NOT RUN/BLOCKED as applicable. The original audit inventory checker still intentionally reports missing full-build inputs. Phase 01 not started.
