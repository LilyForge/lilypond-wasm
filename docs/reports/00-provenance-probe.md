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
