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

## Physical-device performance feedback and diagnostic follow-up

Mobile user observation (2026-12-17, device/browser details not yet collected):
initial default score 3856 ms, repeated identical score approximately 900 ms,
changing one note approximately 4–5 s. These are reported observations, not a
controlled benchmark. Interactive mobile performance is **NOT ACCEPTED** on this
evidence. The previous desktop CI and phase 06 stress exercise primarily repeat
fixtures and cannot establish edited-source latency on physical devices.

Code inspection and controller regression: an idle scheduler.cancel() does not
terminate the worker, and the worker snapshot diff transfers the changed file;
no compiled-output cache is present. Every engraving still instantiates an
isolated native LilyPond/Guile execution, copies runtime files into its fresh
VFS and calls native main. Do not infer the mobile bottleneck without timings.
Hard cancellation while running, background suspension and recycling can still
make a subsequent job cold.

The demo now removes the redundant 150 ms debounce for explicit Compile clicks,
and exposes the last 12 completed jobs under Performance diagnostics. Optional
compiler result timings distinguish worker readiness/preload, fresh WASM
instantiation and setup (including filesystem time), native main (including
Guile startup and engraving), extraction, result arrival and first mounted SVG.
The latter is elapsed until the first SVG is mounted, not browser paint.
Source sync metrics distinguish unchanged/diff/full and transferred bytes.
No source contents are recorded/transmitted; the history is page-local and
bounded. The mobile retest should keep the tab foregrounded, compile the
default once, compile it unchanged 5 times, change alternating notes and
compile 5 times, then copy the diagnostics and record device/browser.

Acceptance now checks cold/unchanged/real edited SVG on one worker, source
delta, distinct rendered output, and diagnostics with real phase timings.
The pinned artifact provides the same verified WASM and runtime assets; fast
acceptance/Pages overlay the current controller modules rather than stale
ones. Full inherited CI remains available unchanged. Local Node v24.24.0:
7/7 phase06 scheduler unit tests pass; modified module syntax checks pass.
Real browser and device measures await CI and user retest.

Proposed interactive performance target (not a proven capability): warm
single-note edits on representative short scores p50 <= 1 s, p95 <= 1.5 s
on physical target devices, with fresh/complex-score latency reported
separately. If measured native main dominates, profile Guile initialization and
evaluate safe optimizations or a verifiable reset/fresh preinitialized variant;
do not share mutable Scheme state without isolation tests. If preload dominates,
investigate worker lifecycle/recycle and cache. If setup dominates, profile
runtime filesystem construction before changing memory/asset ownership.
No performance improvement claimed beyond removal of manual debounce;
production/mobile readiness remains blocked. Candidate -Oz/128 MiB,
fresh instance isolation, prior native graphical parity, offline, security,
memory retention and physical device gates remain unchanged.

### CI empirical review — 2026-12-17

[Fast acceptance 50149387455](https://github.com/LilyForge/lilypond-wasm/actions/runs/50149387455) at fc77c38: controller regressions 20/20 PASS and real headless Chrome 158 Linux browser acceptance PASS. [Pages 50149387474](https://github.com/LilyForge/lilypond-wasm/actions/runs/50149387474) completed successfully. Full inherited rebuild 50149387434 pending at review. Raw browser evidence saved as `benchmarks/archives/50149387455/browser.json` (artifact 17160441312).

| Scenario | Compile elapsed ms | Worker ready | Preload ms | Instance/setup ms | Native main ms | First SVG mounted ms |
|---|---:|---|---:|---:|---:|---:|
| cold | 2417 | false | 553.1 | 222.2 | 1639.7 | 2436 |
| untouched | 945 | true | 0.0 | 82.8 | 861.1 | 948 |
| edited | 906 | true | 0.1 | 77.9 | 827.1 | 910 |

Single observed trial per scenario; edited and unchanged both retained the worker; edited SVG differed. The native main dominated the two warm trials. This neither reproduces nor resolves the reported mobile 4–5 s latency. All observed jobs allocated 128 MiB linear memory. Physical-device edited-source gate remains NOT ACCEPTED pending measured remediation; no release or progression claim.

## Amendment 2026-12-18 — Pages actions pinned to commits

`phase07-pages.yml` now pins `actions/configure-pages` to 983d7736 (v5.0.0) and `actions/deploy-pages` to d6db9016 (v4.0.5). `actions/upload-pages-artifact` v3.0.1 is replaced by its own two steps (tar with the same options, then `actions/upload-artifact` at the commit already used elsewhere, ea165f8d, v4.6.2), because that composite action calls `actions/upload-artifact@v4` by tag. Every external action in every workflow is now pinned to a commit; `tests/test_regression_workflow.py` enforces it. The same pins were applied on `phase07-preview` (e40a66a, f16d2bb; that branch still downloads the engine from run 50075003325): Pages build and deploy [50339300869](https://github.com/LilyForge/lilypond-wasm/actions/runs/50339300869) PASS, site and `dist/lilypond.wasm` served (application/wasm); demo acceptance [50339609241](https://github.com/LilyForge/lilypond-wasm/actions/runs/50339609241) PASS.

