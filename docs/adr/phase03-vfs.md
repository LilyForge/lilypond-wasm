# ADR — Phase 03 project VFS, resources and synchronization

Status: validated on clean-build run 49803532582 within phase 03 scope.

MEMFS in the pinned Emscripten single-threaded build already provides a separate filesystem for each engine instance. Retain it instead of WasmFS (requires a toolchain rebuild and has no measured advantage here) or persistent FS (not needed; caller owns canonical snapshot). Keep runtime nodes read-only via operation guards, anchor workspace and output roots, and inspect regular output leaves only. Fresh instance per format pass means temporary files and font registration disappear on reset. These guards are not a hostile-code sandbox.

Use exact byte comparisons and acknowledged revision tokens, no result cache. POSIX NFC paths, case-sensitive, no implicit remote includes. Native LilyPond resolves relative includes; explicit /input/. compensates for its single-component absolute search-path issue (see phase report). Custom font files explicitly registered using native Scheme; standard fallback remains the pinned FontConfig configuration. No automatic registration, no filesystem outside the selected snapshot, no network retrieval of resources. Test PNG in SVG/Cairo PDF, not unsupported EPS modes. Keep network denial tests separate from offline storage and security gates.

Evidence: run 49791064154 passed core VFS tests; run 49803532582 passed the expanded gate; evidence and later limitations recorded in phase 03 report. No mobile claim.
