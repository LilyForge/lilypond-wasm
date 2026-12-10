# Feature requirements (not implemented or qualified)

| Feature | Class | Evidence required |
|---|---|---|
| GNU LilyPond 2.26.0 C++/Scheme | Required | Real WASM build, native equivalence |
| Single/multifile, nested includes, include order | Required | Real corpus; paths and job isolation |
| Guile musical Scheme and custom grobs | Required | Scheme, GC and callback parity stress |
| SVG single/multipage | Required | Native SVG semantic/geometric diff, safe preview |
| PDF | Required | Cairo output and print parity; no Ghostscript fallback |
| MIDI | Required | Scores with MIDI blocks; compare events, tempo and timing |
| Point-and-click | Required | Enable and test textedit URIs; Sightread disables it |
| Fonts and Unicode | Required | Bundled font parity; diacritics, non-Latin, bidi and missing glyph behavior |
| Raw and structured diagnostics | Required | Native positions, malformed scores, multi-file and Unicode |
| Cancel/timeouts and fresh VFS | Required | Infinite-loop cancel, restart, cross-job isolation |
| Local/offline compile | Required | Verified asset install, offline reload and compile |
| Multi-format in one invocation | Conditional | Backend differences; separate invocations acceptable if equivalent |
| Custom user fonts | Conditional | License, memory, parsing and parity |
| PNG/PS/EPS | Conditional | Cairo parity; EPS exclusivity and memory |
| LilyForge grob/trace probes | Conditional | Probe Scheme/output equivalence, security and performance |
| Pthreads/SharedArrayBuffer | Not baseline | Optional future candidate only after profiling and device checks |
| Native Guile JIT / dynamic native extensions | Not supported | No external native execution |
| Shell, process spawning, Ghostscript, network includes | Not supported | Fail safely, no host capabilities |
| Arbitrary host paths/files/network | Not supported | Explicit input-only import, adversarial isolation tests |

Every row: NOT RUN in phase 00; no compatibility or safety claim. Required features must pass before relevant release, not all before phase 01.
