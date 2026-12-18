# ADR — Layered browser security
Status: experimental, validated in Chromium CI only.

Keep the compiler in a disposable Worker with hard cancellation, bounded protocol and virtual filesystem. Retain Scheme compatibility rather than blacklist language features. Verify pinned assets and cached responses, apply worker CSP and sanitize SVG before DOM insertion. Prefer a dedicated origin for future production integration; same-origin requests remain possible and CSP does not replace capability auditing. No remote compiler.

Tradeoffs: hashing overhead, worker restart cost, incomplete memory/filesystem quotas, browser-specific policy support. No production release until linked SBOM, vulnerability coverage, corresponding source and legal gates are resolved. See ../reports/09-security.md.

Amendment 2026-12-18: the compiler worker policy uses `worker-src 'self'` instead of `'none'`, because module worker static imports are checked against `worker-src` (WebKit and Firefox refused the worker's own imports). Same-origin resources under the offline service worker are integrity-checked release files only. See the phase 09 report amendment.
