# Immutable evidence — run 49892642492

- Tested commit: `b1e54f47bda1dd2ace2a20292a5bdcdbf0bb3ee2`.
- [Workflow](https://github.com/LilyForge/lilypond-wasm/actions/runs/49892642492), [original artifact](https://github.com/LilyForge/lilypond-wasm/actions/runs/49892642492/artifacts/17046195688).
- `phase02-evidence.zip`: unmodified, complete original GitHub Actions artifact, all 434 entries (including phase 02/03 evidence, all phase 04 raw browser trials, native/reference/candidate outputs, diagnostics, comparison details, engine hashes and environment).
- SHA-256: `e98a29ffc2c962d500623b93686905bf9a401e8f5c018ae413ac9bf28e890957`, size 2,766,737 bytes. The local SHA-256 agrees with GitHub's published digest; archive integrity test passed.
- `review.json`: deterministic diagnostic summary, including per-page SVG counter and raster review, PDF signature field differences, timing distributions and asset-byte estimates.
- `trials.csv`: flat observations of warm/cold/cache-enabled startup, public stress and internal compilation profiling. The original JSON (including preload details and raw output logs) remains in the ZIP.

Reproduce from repository root with Python 3:

```sh
sha256sum benchmarks/archives/49892642492/phase02-evidence.zip
unzip -t benchmarks/archives/49892642492/phase02-evidence.zip
python3 benchmarks/review_archive.py benchmarks/archives/49892642492/phase02-evidence.zip --csv /tmp/phase04-trials.csv > /tmp/phase04-review.json
cmp /tmp/phase04-review.json benchmarks/archives/49892642492/review.json
cmp /tmp/phase04-trials.csv benchmarks/archives/49892642492/trials.csv
```

This is immutable historical evidence, not a new golden, a distribution of the engine, or a release. Exact regression gate PASS; absolute strict graphical parity FAIL. No acceptance threshold was adjusted. Archive placement outside `benchmarks/results/**` deliberately avoids triggering another full engine CI solely for historical report archival.
