# ADR 0002 — Worker and fresh engine per job
Status: accepted as baseline; validation pending.

Single dedicated worker; no pthreads or required SharedArrayBuffer/COOP/COEP. Reuse verified immutable assets and compiled module, instantiate a new engine and MEMFS per job. Guile globals, GC roots and compiler exit behavior make in-place reset unproven; fresh worker for every job is safer but adds module load/unpack overhead. Hard terminate active worker on abort/deadline, discard stale generation, recreate lazily. Test long Scheme loop, repeated jobs, concurrent cancellation, preload/dispose races, memory recovery and worker loss in phase 02/06. A fresh instance is not proof of isolation; keep the security gate open.

Phase 02 implements fresh engine per format pass and retains immutable runtime bytes and compiled module within the worker. Hard cancellation and deadlines terminate the worker; restart reloads static assets. Generation plus request sequence prevent stale results. Controller unit tests pass; actual browser/engine and memory recovery remain unverified. See phase 02 report.

Phase 06 retains A (fresh instance per pass) and rejects unproven in-place reset/pool by default. See [bounded runtime ADR](phase06-runtime.md) for opt-in queue, worker recycling, visibility and measurement policy.
