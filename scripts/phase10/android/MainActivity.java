package org.lilyforge.phase10harness;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.os.Bundle;
import android.util.Log;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

/**
 * Minimal test host for the phase 10 harness, not an application. The staged release is packaged
 * in assets/site and served on a reserved https origin by request interception (the same technique
 * as AndroidX WebViewAssetLoader, without the dependency). The APK declares no INTERNET
 * permission, so every run is offline. File and content access stay disabled.
 */
public class MainActivity extends Activity {
    static final String ORIGIN = "https://appassets.androidplatform.net/";
    private static final String TAG = "phase10";
    private WebView view;
    private String url;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        url = ORIGIN + "harness.html";
        String requested = getIntent().getStringExtra("url");
        if (requested != null && requested.startsWith(ORIGIN)) url = requested;
        WebView.setWebContentsDebuggingEnabled(true);
        open();
    }

    private void open() {
        view = new WebView(this);
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        view.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest request) {
                return asset(request.getUrl().toString());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest request) {
                return !request.getUrl().toString().startsWith(ORIGIN);
            }

            // API 26+: recover instead of letting the app die with its renderer.
            @Override
            public boolean onRenderProcessGone(WebView w, RenderProcessGoneDetail detail) {
                Log.e(TAG, "render process gone, crashed=" + detail.didCrash());
                view.destroy();
                open();
                return true;
            }
        });
        setContentView(view);
        view.loadUrl(url);
    }

    private WebResourceResponse asset(String requested) {
        if (!requested.startsWith(ORIGIN)) return null;
        String path = requested.substring(ORIGIN.length()).split("[?#]")[0];
        if (path.isEmpty()) path = "index.html";
        String mime = path.endsWith(".mjs") ? "text/javascript" : path.endsWith(".wasm") ? "application/wasm"
                : path.endsWith(".html") ? "text/html" : path.endsWith(".json") ? "application/json"
                : path.endsWith(".png") ? "image/png" : "application/octet-stream";
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        headers.put("X-Content-Type-Options", "nosniff");
        if (!path.contains("..")) {
            try {
                return new WebResourceResponse(mime, null, 200, "OK", headers, getAssets().open("site/" + path));
            } catch (IOException missing) {
                Log.w(TAG, "missing asset " + path);
            }
        }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers,
                new ByteArrayInputStream(new byte[0]));
    }

    // Test control from adb: rotate without changing any system setting.
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String rotate = intent.getStringExtra("rotate");
        if ("portrait".equals(rotate)) setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        if ("landscape".equals(rotate)) setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE);
    }
}
