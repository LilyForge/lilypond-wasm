# Distribution compliance checklist

Status: BLOCKED for binary release; experimental research CI only.

- LilyPond and Sightread: GPL-3.0-or-later; retain copyright, license and modification notices.
- Guile, GLib, Pango and other LGPL components: verify actual static linkage and applicable relinking/source obligations.
- Emscripten/sysroot: identify actual linked runtime objects and retain applicable notices.
- Fonts: reconcile shipped bytes with native font classifications in phase00-lock.json; verify exceptions and source obligations.
- Preserve exact source archives, patches, build scripts, toolchain pins and installation information where required; verify corresponding source against shipped WASM.
- Candidate inventory and source lock are not proof of linked-component completeness.
- PWA: publish corresponding source and notices alongside binaries before public release; assess host integration license separately.
- iOS/iPadOS: review current Apple App Review Guidelines 2.5.2, downloaded executable code, offline bundling, GPL compatibility and distribution terms. NOT RUN.
- Android: review current Google Play executable-code and distribution policies. NOT RUN.
- No store submission or binary publication authorized by this checklist.

Official review entry points:
https://developer.apple.com/app-store/review/guidelines/
https://play.google.com/about/developer-content-policy/
https://www.gnu.org/licenses/gpl-3.0.html

Release requires complete linked SBOM, vulnerability triage, corresponding-source verification and applicable legal/store review. No automatic exemption for a separate host application.
