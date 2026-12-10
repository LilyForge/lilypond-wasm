# Source license evidence review — phase 00

Source: verified archive notices collected by Actions run 48556779390; path and SHA-256 index in `docs/reports/evidence/00-ci-audit.json`. This classifies components and identifies gaps; it does not certify the corresponding-source obligation or a complete license bundle. Source inputs include tests/build scripts not necessarily linked into the final runtime. Check actual linked objects and packaged assets in phase 01. Preserve full original notices, not this summary, before distribution.

| Component | License status | Evidence / remaining work |
|---|---|---|
| zlib | Zlib | root LICENSE; contrib license separate |
| libpng | Libpng-2.0 for current reference library, legacy terms also in LICENSE | root LICENSE; contrib MIT/GPL distinct |
| Expat | MIT | COPYING |
| FreeType | FTL selected | LICENSE.TXT identifies dual licensing; docs/FTL.TXT retrieved from verified archive in supplemental evidence; check optional parts |
| HarfBuzz | old MIT-style (HPND-family; preserve full notices) | COPYING; individual components/test fonts separately licensed |
| libunistring | LGPL-3.0-or-later | COPYING.LIB plus COPYING |
| libffi | MIT | LICENSE, LICENSE-BUILDTOOLS separate |
| Boehm GC | permissive, multiple copyright notices | README.QUICK license excerpt retrieved from verified archive; other file notices and modification attribution required |
| Guile | LGPL-3.0-or-later | LICENSE, COPYING.LESSER, COPYING; lightening separate, JIT disabled |
| GLib | LGPL-2.1-or-later | glib/gmain.c SPDX header LGPL-2.1-or-later retrieved from verified archive; gvdb LGPL and docs separate |
| FriBidi | LGPL-2.1-or-later | COPYING |
| Pixman | MIT-style | COPYING |
| Fontconfig | MIT-style | COPYING |
| Cairo | LGPL-2.1 or MPL-1.1; LGPL selected | COPYING, COPYING-LGPL-2.1; util/test licensing separate |
| Pango | LGPL-2.1-or-later upstream declaration; COPYING historical LGPL v2 text | source headers must be checked for precise effective version |
| LilyPond | GPL-3.0-or-later | LICENSE, COPYING; documentation GFDL; Emmentaler OFL |
| PCRE2 | BSD-3-Clause and listed additional notices | LICENCE |
| Meson wrap patch | MIT | exact LICENSE.build preserved here |
| Native fonts/data | Emmentaler OFL-1.1, URW AGPL-3.0 + font exception, TeX Gyre GUST Font License | 42 OTF/SVG assets individually mapped to families, hashes and upstream reference notice blobs in phase00-lock.json; font source release/embedded terms still to be checked before distribution |
| SDK/runtime/sysroot | mixed; Emscripten MIT/NCSA, LLVM Apache-2.0 with LLVM exception, Binaryen Apache-2.0 | 61 installed SDK license candidates indexed by path and SHA-256; linked runtime subset and sysroot provenance to be completed during actual build. Installed compiler tools are distinct from linked runtime code |

No font binaries are included. Project license GPL-3.0-or-later does not replace third-party terms. Phase 00 source license classification has evidence; full distribution gate remains BLOCKED.

## Supplemental evidence and reference notice provenance

`docs/reports/evidence/00-supplemental-source-notices.json` preserves the previously missing license evidence from verified archives. The native font manifest and `build/provenance/phase00-lock.json` tie the identified font families to exact asset bytes and immutable Sightread notice blobs; no font binary is included in this repository. Reference notice files are from the cited upstream revision, not a newly generated license bundle for a future build. The SDK license index covers the candidate installation, not an actual link map.
