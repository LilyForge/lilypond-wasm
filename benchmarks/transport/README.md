# Measured HTTP and font-resource evidence (phase 04)

The original baseline estimated gzip/Brotli sizes offline and timed fresh profiles
and cache-enabled workers. This follow-up tests actual local HTTP responses using
the same pinned candidate and Sightread engines, without rebuilding. It is not a
toolchain optimization or a replacement for the strict engraving comparison.

The dedicated `phase04-http.yml` workflow refuses to compile if verified cache
hydration is unavailable. It stages both engines and the existing monody fixture.
For raw, gzip-9 and Brotli-11 representations, it creates five independent Chrome
profiles per engine, using one fresh static origin per profile and alternating
engine order. Each profile compiles and decodes real SVG in a cold worker and a
new worker in the same profile. A static no-store phase marker separates stages;
all engine asset GETs are accounted for. Fresh profile download of each of the
three core assets is required. Recorded outcomes distinguish zero core requests,
304/revalidation (headers only), and payload retransmission. The browser may use
disk or memory cache: no claim about which is made. Any failed asset response,
wrong encoding/length, wrong engine, missing cold transfer, missing marker or
unsuccessful compile fails the measurement. Chrome profile paths must be unique.

Raw records include status, response-header bytes, successful body bytes, and
asset and marker sequence. Body accounting is at successful server socket writes,
not lower-level TCP packets, TLS, request bytes or a remote internet download.
The representations' hashes and exact raw/encoded sizes are retained separately;
all successful static GETs as well as core assets are summarized. Wrapper assets
and candidate manifest are not conflated with core payloads. Error responses
are retained but excluded from successful static totals. Runtime bin is gzip
internally; explicit HTTP encoding wraps it and the browser decodes the outer
layer. No dynamic execution endpoint; only loopback static files.

A separate font probe compares exact font bytes and fontconfig text from both
WASM packages and the verified native distribution. It cannot determine which
font Fontconfig/Pango actually selected or prove the cause of glyph shifts.
No font or build changes, tolerance adjustment, automatic golden update or device
claims. Next analysis must distinguish resource identity from font choice,
library version and layout effects.

Run unit tests:

```sh
python3 -m unittest discover -s benchmarks/transport -p 'test_*.py' -v
node --check benchmarks/transport/browser.mjs
python3 -m py_compile benchmarks/transport/*.py
```

Actual run requires Chrome, matching ChromeDriver, Brotli executable, the
preverified and staged candidate/reference distributions, browser page, fixture
corpus, marker, and measure module as configured in the workflow. From repo root:

```sh
python3 benchmarks/transport/font_inventory.py HYDRATED_DIR font-inventory.json
python3 benchmarks/transport/run.py STAGE_DIR NEW_EVIDENCE_DIR --trials 5
```

The CI archive is temporary; after the run the exact original evidence and measured
results must be added to the historical phase-04 baseline before handoff.
