# Feature matrix

Classes from phase 00. State is the latest evidence on the integration branch `phase09-security` (updated 2026-12-18); "tested scope" means only the cases named in the evidence. Desktop browser results say nothing about Safari, iPadOS, WKWebView or Android. Gate-level view: [gates.md](gates.md).

| Feature | Class | State | Evidence | Open |
|---|---|---|---|---|
| GNU LilyPond 2.26.0 C++/Scheme | Required | PASS build; parity FAIL | Source build 48767604094, byte-identical rebuild 50248933973; 111 output/diagnostic checks 49837115042 | Strict graphical parity FAIL (40 differences; root cause in report 04) |
| Single/multifile, nested includes, include order | Required | PASS tested scope | Phase 03 runs 49791064154, 49803532582 (nested, dynamic includes, delete/rename); phase 08 offline two-file project 50311041097 | Cycle and symlink adversarial coverage bounded (report 03) |
| Guile musical Scheme and custom grobs | Required | Partial | Scheme corpus projects in 49837115042; offline Scheme multifile 50311041097 | Custom grobs, GC and callback parity stress NOT RUN |
| SVG single/multipage | Required | Partial | Multipage SVG and safe preview: phase 07 e2e on Chrome, Chromium, Firefox, WebKit desktop (50301455316); sanitizer hostile fixture | Strict SVG parity FAIL; same elements up to paint order once host fonts are excluded (50293491472) |
| PDF | Required | Partial | Cairo PDF, no Ghostscript; all PDF pages pixel-identical with hermetic native at 300 dpi (50293491472) | Strict signature parity FAIL; print parity on devices NOT RUN |
| MIDI | Required | PASS tested scope | All MIDI comparisons 49837115042; native MIDI bytes for dynamic includes 49803532582 | — |
| Point-and-click | Required | PASS tested scope | textedit URI tests 49881987959; click on an included note selects the source in phase 07 e2e (four desktop engines) | Physical devices NOT RUN |
| Fonts and Unicode | Required | Partial | 33 bundled fonts byte-identical with native 49984042764; Unicode corpus project 49837115042 | bidi and missing-glyph behaviour NOT RUN |
| Raw and structured diagnostics | Required | Partial | Invalid-input and warning projects in 49837115042; `diagnostics()` parser in protocol | Native position parity for multifile and Unicode NOT RUN |
| Cancel/timeouts and fresh VFS | Required | PASS tested scope | Hard cancel/timeout/restart 49374304140; cancellation with full replay 49803532582; overrun recovery 50239789353 | Device behaviour NOT RUN |
| Local/offline compile | Required | PASS desktop | Verified install, offline reload and compile, upgrade, rollback, backup: Chrome, Chromium, Firefox, WebKit desktop 50311041097 | PWA and WebViews on devices NOT RUN; quota pressure NOT RUN |
| Multi-format in one invocation | Conditional | Separate passes | One fresh instance per format pass, same request (phase 02/06) | Single-invocation multi-backend not pursued |
| Custom user fonts | Conditional | Partial | TTF registration fixture 49803532582 | License, memory and parity NOT RUN |
| PNG/PS/EPS | Conditional | Not exposed | API formats are svg, pdf, midi | — |
| LilyForge grob/trace probes | Conditional | NOT RUN | — | — |
| Pthreads/SharedArrayBuffer | Not baseline | Not used | Single worker, no cross-origin isolation required | Only after profiling and device checks |
| Native Guile JIT / dynamic native extensions | Not supported | Excluded | No native execution in the Wasm build | Exhaustive host import audit open (report 09) |
| Shell, process spawning, Ghostscript, network includes | Not supported | Denied in tested scope | Worker CSP network denial 50239514099 (Firefox/WebKit 50301455316); no Ghostscript | Exhaustive Guile host API audit open |
| Arbitrary host paths/files/network | Not supported | Denied in tested scope | Traversal and isolation tests (phase 03, phase 09 protocol) | — |

Phase 00 set every row to NOT RUN; this table replaces that snapshot. No release claim follows from any row.
