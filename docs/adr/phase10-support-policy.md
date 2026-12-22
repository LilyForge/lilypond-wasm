# ADR — Device validation harness and evidence-based support tiers
Status: proposed (maintainer approval pending); experimental.

Context: earlier phases measured desktop engines only. Mobile readiness cannot be inferred from them, and Playwright WebKit is neither Safari nor WKWebView.

Decision:
- One harness page and one suite module run unchanged on every target; drivers only open a URL and read what the page persisted (WebDriver, DevTools over adb, a WKWebView tool). Results never leave a device except by its own export.
- The harness is part of the offline release built for testing, so the offline scenario covers it. It is not part of the npm package.
- Minimal hosts: a WebView APK without INTERNET permission serving packaged assets by request interception, and a WKWebView `WKURLSchemeHandler` tool. Neither is an application.
- Android tablets with 2 GB RAM are unsupported (maintainer decision, 2026-12-22): the compiler is not blocked on them, but they carry no timing or completion guarantee and do not gate the Android release. The measurements and defect P10-5 stay recorded.
- Support tiers follow measurements only ([support policy](../support-policy.md)): a target without physical evidence is "not verified", never "supported".

Alternatives: hosting the harness on GitHub Pages (needs publication, not requested); plain HTTP on the LAN (not a secure context, no Web Crypto or service worker); AndroidX WebViewAssetLoader (same interception technique, adds a downloaded dependency); Appium (dependency without added evidence here).

Consequences: device HTTPS used a temporary, name-constrained local CA that must be removed from the device after testing. WKWebView on a physical iPad or iPhone stays blocked until Developer Mode, a matching Xcode and a signing team are available.
