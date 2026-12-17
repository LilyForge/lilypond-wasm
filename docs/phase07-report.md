# Phase 07 — Browser preview experiment

Base: phase06-runtime, c8d68d4; functional CI 50055016624.
Candidate: experimental -Oz, 128 MiB linear memory. Main unchanged.

## Evidence
- Full inherited build and runtime evidence: run 50075003325.
- Browser acceptance at 4298204: run 50145129998, passed.
- Real WASM compilation, multipage SVG, PDF/SVG/MIDI signatures, public SVG without source links.
- Flat multifile upload and include, source selection including Unicode and tabs in tested fixture.
- Hostile SVG fixture filtering; twelve-page viewport mounting and unmounting.
- Full rebuild at latest tested revision was pending when this report was prepared.

## Limits
No general SVG security audit, strict native graphical parity, physical iPad/Android validation, RSS or retained JS heap measurements, or proof of full resource release. Virtualization limits mounted DOM, not retained SVG bytes. Flat project filenames only. Unicode coverage is fixture-specific. No production release or merge. Offline deployment caching remains unverified for this demo.

## Static demo
The phase07-pages workflow stages the previously validated engine, runs acceptance again and publishes static files only. The pinned evidence artifact expires; refresh the engine evidence and update the run ID before expiry. GitHub Pages must be enabled with Actions as source and the deployment environment must permit phase07-preview. Manual dispatch requires the workflow to exist on the default branch; do not modify main without authorization. Alternatively download the evidence artifact, overlay the current demo files, and serve the staged directory locally with python3 -m http.server 8000.

Physical device acceptance and deployment are outstanding.
