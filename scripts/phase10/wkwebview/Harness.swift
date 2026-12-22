// Minimal WKWebView host for the phase 10 harness (not an application). The staged release is
// served from the custom scheme lilyforge://harness/ by a WKURLSchemeHandler: no server, no network.
//
// macOS:  swiftc -parse-as-library Harness.swift -o wkharness
//         ./wkharness SITE 'harness.html#auto=1&profile=quick&device=x' OUT.json
// iPadOS: add this file to an empty iOS App target (Xcode that supports the device's OS), add the
//         staged site as a folder reference named "site", run on the device, and export with the
//         page's Share button.
import SwiftUI
import WebKit

final class SiteHandler: NSObject, WKURLSchemeHandler {
    let root: URL
    init(root: URL) { self.root = root.standardizedFileURL }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        let types = ["html": "text/html", "mjs": "text/javascript", "json": "application/json",
                     "wasm": "application/wasm", "png": "image/png"]
        let file = root.appendingPathComponent(url.path.isEmpty ? "index.html" : String(url.path.dropFirst())).standardizedFileURL
        // Paths must stay inside the packaged directory.
        let data = file.path.hasPrefix(root.path + "/") ? try? Data(contentsOf: file) : nil
        let response = HTTPURLResponse(url: url, statusCode: data == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: [
            "Content-Type": types[file.pathExtension] ?? "application/octet-stream",
            "Content-Length": String(data?.count ?? 0),
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        ])!
        task.didReceive(response)
        task.didReceive(data ?? Data())
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

func makeWebView(site: URL) -> WKWebView {
    let configuration = WKWebViewConfiguration()
    configuration.setURLSchemeHandler(SiteHandler(root: site), forURLScheme: "lilyforge")
    let view = WKWebView(frame: CGRect(x: 0, y: 0, width: 1180, height: 820), configuration: configuration)
    if #available(macOS 13.3, iOS 16.4, *) { view.isInspectable = true }
    return view
}

#if os(iOS)
struct Web: UIViewRepresentable {
    func makeUIView(context: Context) -> WKWebView {
        let view = makeWebView(site: Bundle.main.bundleURL.appendingPathComponent("site"))
        view.load(URLRequest(url: URL(string: "lilyforge://harness/harness.html")!))
        return view
    }
    func updateUIView(_ view: WKWebView, context: Context) {}
}

@main struct HarnessApp: App {
    var body: some Scene { WindowGroup { Web() } }
}
#else
@MainActor final class Driver: NSObject, WKNavigationDelegate {
    var terminated = 0
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        terminated += 1
        webView.reload()
    }

    func run(site: URL, page: String, out: URL) async {
        let view = makeWebView(site: site)
        view.navigationDelegate = self
        let window = NSWindow(contentRect: view.frame, styleMask: [.titled], backing: .buffered, defer: false)
        window.contentView = view
        window.orderFrontRegardless()
        view.load(URLRequest(url: URL(string: "lilyforge://harness/" + page)!))
        let started = Date()
        var count = -1, progressed = Date(), state = "null", failure: String? = nil
        while true {
            try? await Task.sleep(nanoseconds: 2_000_000_000)
            let probe = try? await view.evaluateJavaScript("JSON.stringify([!!globalThis.__phase10?.done, globalThis.__phase10?.state()?.records.length ?? 0])") as? String
            if let json = try? await view.evaluateJavaScript("JSON.stringify(globalThis.__phase10?.state() ?? null)") as? String { state = json }
            if let probe, let value = try? JSONSerialization.jsonObject(with: Data(probe.utf8)) as? [Any], value.count == 2 {
                let n = value[1] as? Int ?? 0
                if n != count { count = n; progressed = Date() }
                if value[0] as? Bool == true { break }
            }
            if Date().timeIntervalSince(progressed) > 420 { failure = "no new record for 420 s"; break }
            if Date().timeIntervalSince(started) > 5400 { failure = "driver timeout"; break }
        }
        let os = ProcessInfo.processInfo.operatingSystemVersionString
        let webkit = Bundle(for: WKWebView.self).infoDictionary?["CFBundleVersion"] as? String ?? "unknown"
        let error = failure.map { "\"\($0)\"" } ?? "null"
        let report = "{\"driver\":\"wkwebview-macos\",\"os\":\"\(os)\",\"webkit\":\"\(webkit)\",\"contentProcessTerminations\":\(terminated),\"driverError\":\(error),\"result\":\(state)}\n"
        try? Data(report.utf8).write(to: out)
        print("\(out.path): \(count) records\(failure.map { ", " + $0 } ?? "")")
        exit(failure == nil ? 0 : 1)
    }
}

@main struct HarnessTool {
    @MainActor static func main() {
        let args = CommandLine.arguments
        guard args.count == 4 else { print("usage: wkharness SITE PAGE OUT.json"); exit(2) }
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        let driver = Driver()
        Task { await driver.run(site: URL(fileURLWithPath: args[1], isDirectory: true), page: args[2], out: URL(fileURLWithPath: args[3])) }
        app.run()
    }
}
#endif
