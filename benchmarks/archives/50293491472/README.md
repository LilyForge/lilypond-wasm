# Native text metrics diagnostic — run 50293491472

Workflow `.github/workflows/parity-text-metrics.yml` at commit 1297360da4a7a7a88aa9b27d4cfc18c8f6d5c308,
`ubuntu-24.04` runner. Diagnostic only: no comparator, threshold, reviewed baseline or engine changed.

Inputs:

- Native: official `lilypond-2.26.0-linux-x86_64.tar.gz`, SHA-256
  `cd8a097a9f52cb2b9f4e7914774786f203f4fc61fcd299afcbb63c23fa5c6b24` (phase 00 lock), run directly on the runner.
- Wasm candidate and Sightread reference outputs: archived phase 04 evidence of run 49892642492
  (`benchmarks/archives/49892642492/phase02-evidence.zip`), unchanged.
- Corpus: `tests/phase04` (all 13 fixtures for the full comparator; monody, orchestra, unicode, book, chamber for the
  fontconfig variants).

Native configurations: `default` (the bundle's own `etc/fonts/fonts.conf`, which scans `/usr/share/fonts`) and
`minimal` (a fonts.conf with only the bundle's `share/lilypond/2.26.0/fonts/otf`, no host fonts). Hinting variants
(off, slight, full) are recorded in `text-metrics.txt`; they change nothing.

Files (extracted from the job log, which GitHub keeps for a limited time; the uploaded artifact
`native-text-metrics-evidence` expires after 7 days):

| File | Content |
|---|---|
| `fontconfig-files.txt` | Font files fontconfig returned to LilyPond under `FC_DEBUG=1`, monody, per configuration and backend |
| `text-metrics.txt` | `scripts/phase04/text_metrics.py`: text positions vs the archived native and the Wasm candidate, implied width of page-centred texts vs C059 advance widths |
| `full-comparator-and-signature-diff.txt` | `scripts/phase04/compare.py` strict result for both native configurations, then `scripts/phase04/signature_diff.py` per element (SVG, paint-order-insensitive) and per pixel (PDF at 72 and 300 dpi) |
| `native-version-strings.txt` | Count of exact version strings in the static native binary (diagnostic hint only) |

Findings:

1. With `default`, the native SVG backend resolves the text font to `/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf`
   (a host font); the native PDF backend uses `C059-Roman.otf`. `default` reproduces the archived native text positions
   exactly (44/44), so the archived phase 04 native reference had the same host-font dependency.
2. With `minimal`, the native SVG backend uses `texgyreschola-regular.otf`, whose advance widths equal C059's; all
   44 text positions equal the Wasm candidate, and the implied widths of page-centred texts are within 0.7% of the
   C059 advance widths (the `default` native is 4–8.5% wider).
3. Strict comparator: 40 differences in both configurations (the strict signature is order-sensitive). Against
   `minimal`, all 21 candidate SVG pages contain the same elements with the same attributes as native, in a different
   paint order (0/21 with `default`). All candidate PDF pages are pixel-identical at 300 dpi; at 72 dpi the remaining
   differences are anti-aliasing (max delta 1/255) and, on orchestra pages 2–3, one small glyph snapped one pixel
   (225 pixels; still present at 144 dpi, absent at 300 and 600 dpi when checked locally, absent at 300 dpi in CI). Contemporary PDF differs only in
   `pdftotext -layout` whitespace; its raster is identical.
