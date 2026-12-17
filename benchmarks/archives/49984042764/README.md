# Actual phase 04 HTTP/cache and font inventory evidence

Original ZIP (40 files, 76,915 bytes) from [run 49984042764](https://github.com/LilyForge/lilypond-wasm/actions/runs/49984042764), commit `e1e9538df04c1e0e1a617ebae702b3b26d4741a4`, artifact `17085240543`. SHA-256 `5c7519e0342418ee9d1f7984f1429d14b826144230003100f75d78b1c3131579` matches GitHub's published digest; `unzip -t` PASS. Complete original bytes retained, no edited trials. The previously archived 49892642492 evidence is unchanged.

Five fresh Chrome profiles per engine per encoding. Actual successful core HTTP response body bytes (not TCP/TLS overhead or WAN):

| Encoding | Candidate | Sightread |
|---|---:|---:|
| Raw | 31,410,396 | 31,370,072 |
| Gzip | 20,679,269 | 20,623,629 |
| Brotli | 19,284,149 | 19,230,010 |

All 30 paired cached-new-worker trials sent no core asset requests and zero core payload bytes; they compiled successfully. This confirms core payload reuse in the same Chrome profile, not offline reload or physical mobile behavior. The exact font inventory shows all 33 candidate fonts equal native by SHA-256; Sightread has 24 byte-identical and nine same-name/different-byte fonts. Font byte identity does not establish font selection or equal shaping/metrics. Strict graphical parity remains FAIL (see prior evidence).
