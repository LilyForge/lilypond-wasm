# ADR 0004 — Web/PWA and app bundle separately
Status: accepted as target split; release approval unresolved.

Static hosting only for distribution; PWA loads verified local assets. iPadOS Safari/PWA and WKWebView are distinct physical validation targets; Android Chrome/PWA and System WebView likewise. For a native app bundle prefer shipping engine and assets in the bundle rather than downloading executable functionality after review. Apple App Review Guidelines 2.5.2 and 2.5.6 require separate interpretation (https://developer.apple.com/app-store/review/guidelines/); GPL/LGPL corresponding source, relinking and downstream distribution/store terms require independent review. No store approval implied. Browser web release has separate gate from store distribution. No Rust rewrite, no native runtime and no remote compilation fallback as prerequisites.

Maintainer decision 2026-12-10: GPL-3.0-or-later for the new engine repository; independently assess desktop integration. Source repository publication and bounded CI authorized; no binary release or store submission authorized.
