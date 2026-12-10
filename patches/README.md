# Patch series policy

No patch code imported in phase 00. Upstream patch blob IDs and exact reference commit are listed in `build/sightread-baseline.json`, dependency mapping in `build/dependencies.json`. Phase 01 fetches the complete pinned reference, verifies git identity, preserves copyright, and copies only audited patches with source commit, original blob SHA, local SHA-256 and rationale. Apply in upstream order and fail on failed hunks; never silently ignore errors. Keep platform patches separate from packaging decisions. See audit for categories.
