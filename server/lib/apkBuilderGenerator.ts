import type { GeneratedRepoFile } from './minecraftGenerator';

export const APK_WORKFLOW_FILENAME = 'build-minehost-apk.yml';
export const APK_ARTIFACT_NAME = 'minehost-android-apk';
export const APK_RELEASE_TAG = 'minehost-apk-latest';

export function validateApkAppUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return 'http://localhost:41937/';
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Please enter a valid HTTPS URL for the MineHost app.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('App URL must start with https://');
  }
  return parsed.toString().replace(/\/+$/, '');
}

export function sanitizeApkAppName(rawName: string): string {
  const cleaned = rawName
    .replace(/[<>&"'\\\r\n\t]/g, '')
    .trim()
    .slice(0, 28);
  return cleaned || 'MineHost';
}

export function generateAndroidApkFiles(params: {
  appUrl?: string;
  appName?: string;
}): GeneratedRepoFile[] {
  const appName = sanitizeApkAppName(params.appName || 'MineHost');

  const settingsGradle = `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "MineHostApp"
include ':app'
`;

  const gradleProperties = `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
android.nonTransitiveRClass=true
`;

  const rootBuildGradle = `plugins {
    id 'com.android.application' version '8.4.2' apply false
}
`;

  const appBuildGradle = `plugins {
    id 'com.android.application'
}

android {
    namespace 'com.minehost.app'
    compileSdk 34

    defaultConfig {
        applicationId "com.minehost.app"
        minSdk 26
        targetSdk 34
        versionCode 4
        versionName "4.0.0"
    }

    buildFeatures {
        buildConfig true
    }

    buildTypes {
        debug {
            minifyEnabled false
        }
    }

    compileOptions {
        sourceCompatibility JavaVersion.VERSION_17
        targetCompatibility JavaVersion.VERSION_17
    }
}

dependencies {
    implementation 'androidx.webkit:webkit:1.11.0'
    implementation 'androidx.browser:browser:1.8.0'
}
`;

  const networkSecurityConfigXml = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="false" />
    <domain-config cleartextTrafficPermitted="true">
        <domain includeSubdomains="false">localhost</domain>
        <domain includeSubdomains="false">127.0.0.1</domain>
    </domain-config>
</network-security-config>
`;

  const manifestXml = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />

    <queries>
        <intent>
            <action android:name="android.support.customtabs.action.CustomTabsService" />
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="https" />
        </intent>
        <package android:name="com.android.chrome" />
    </queries>

    <application
        android:allowBackup="true"
        android:hardwareAccelerated="true"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:networkSecurityConfig="@xml/network_security_config"
        android:usesCleartextTraffic="false"
        android:theme="@style/Theme.MineHost">
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:configChanges="orientation|screenSize|keyboardHidden|smallestScreenSize"
            android:launchMode="singleTask"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="minehost" android:host="auth-done" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`;

  const localAssetServerJava = `package com.minehost.app;

import android.content.Context;
import android.content.res.AssetManager;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/**
 * Lightweight loopback-only HTTP server serving bundled APK web assets on http://localhost:41937.
 * Because localhost is an authorized Firebase Auth domain, real Android Chrome can sign in with
 * Google without disallowed_useragent errors and hand the verified token straight back to WebView.
 */
public final class LocalAssetServer {
    private static final int[] PREFERRED_PORTS = {41937, 41938, 41939, 41940, 41941, 41942};
    private static final int MAX_AUTH_BODY_BYTES = 16384;
    private static LocalAssetServer instance;

    public interface AuthReceivedListener {
        void onAuthReceived();
    }

    private final AssetManager assets;
    private final SecureRandom secureRandom = new SecureRandom();
    private final ExecutorService executor = Executors.newCachedThreadPool();
    private ServerSocket serverSocket;
    private int boundPort = 41937;
    private volatile boolean running = false;

    private final Object authLock = new Object();
    private String expectedNonce = null;
    private String pendingAuthJson = null;
    private volatile AuthReceivedListener authListener = null;

    private LocalAssetServer(Context appContext) {
        this.assets = appContext.getApplicationContext().getAssets();
    }

    public static synchronized LocalAssetServer getInstance(Context context) {
        if (instance == null) {
            instance = new LocalAssetServer(context.getApplicationContext());
        }
        instance.ensureStarted();
        return instance;
    }

    public void setAuthListener(AuthReceivedListener listener) {
        this.authListener = listener;
    }

    public int getPort() {
        return boundPort;
    }

    public String getBaseUrl() {
        return "http://localhost:" + boundPort;
    }

    public synchronized void ensureStarted() {
        if (running && serverSocket != null && !serverSocket.isClosed()) {
            return;
        }
        try {
            InetAddress loopback = InetAddress.getByName("127.0.0.1");
            ServerSocket socket = null;
            for (int port : PREFERRED_PORTS) {
                try {
                    ServerSocket candidate = new ServerSocket();
                    candidate.setReuseAddress(true);
                    candidate.bind(new java.net.InetSocketAddress(loopback, port), 32);
                    socket = candidate;
                    boundPort = port;
                    break;
                } catch (IOException ignored) {
                    // try next port
                }
            }
            if (socket == null) {
                socket = new ServerSocket(0, 32, loopback);
                boundPort = socket.getLocalPort();
            }
            this.serverSocket = socket;
            this.running = true;

            Thread acceptThread = new Thread(() -> {
                while (running && serverSocket != null && !serverSocket.isClosed()) {
                    try {
                        final Socket client = serverSocket.accept();
                        executor.execute(() -> handleClient(client));
                    } catch (IOException ignored) {
                        if (!running) break;
                    }
                }
            }, "MineHostAssetServer");
            acceptThread.setDaemon(true);
            acceptThread.start();
        } catch (IOException ignored) {
            running = false;
        }
    }

    public String startGoogleAuthSessionUrl() {
        byte[] bytes = new byte[16];
        secureRandom.nextBytes(bytes);
        StringBuilder sb = new StringBuilder(32);
        for (byte b : bytes) {
            sb.append(String.format(Locale.US, "%02x", b & 0xff));
        }
        String nonce = sb.toString();
        synchronized (authLock) {
            expectedNonce = nonce;
            pendingAuthJson = null;
        }
        return getBaseUrl() + "/?apkAuth=1&nonce=" + nonce;
    }

    public boolean hasPendingAuth() {
        synchronized (authLock) {
            return pendingAuthJson != null && !pendingAuthJson.isEmpty();
        }
    }

    public String consumePendingAuthJson() {
        synchronized (authLock) {
            if (pendingAuthJson == null) {
                return "";
            }
            String out = pendingAuthJson;
            pendingAuthJson = null;
            return out;
        }
    }

    private void handleClient(Socket client) {
        try {
            client.setSoTimeout(8000);
            InputStream rawIn = new BufferedInputStream(client.getInputStream());
            OutputStream out = client.getOutputStream();

            String requestLine = readLine(rawIn);
            if (requestLine == null || requestLine.isEmpty()) {
                client.close();
                return;
            }
            String[] parts = requestLine.split(" ");
            if (parts.length < 2) {
                writeResponse(out, 400, "text/plain", "Bad Request".getBytes(StandardCharsets.UTF_8));
                client.close();
                return;
            }
            String method = parts[0].toUpperCase(Locale.US);
            String rawTarget = parts[1];

            int contentLength = 0;
            String headerLine;
            while ((headerLine = readLine(rawIn)) != null && !headerLine.isEmpty()) {
                int colon = headerLine.indexOf(':');
                if (colon > 0) {
                    String name = headerLine.substring(0, colon).trim().toLowerCase(Locale.US);
                    String val = headerLine.substring(colon + 1).trim();
                    if ("content-length".equals(name)) {
                        try {
                            contentLength = Integer.parseInt(val);
                        } catch (NumberFormatException ignored) {
                            contentLength = 0;
                        }
                    }
                }
            }

            String pathOnly = rawTarget;
            int qIdx = pathOnly.indexOf('?');
            if (qIdx >= 0) {
                pathOnly = pathOnly.substring(0, qIdx);
            }

            if ("POST".equals(method) && "/__apk_auth_complete".equals(pathOnly)) {
                handleAuthComplete(rawIn, contentLength, out);
                client.close();
                return;
            }

            if (!"GET".equals(method) && !"HEAD".equals(method)) {
                writeResponse(out, 405, "text/plain", "Method Not Allowed".getBytes(StandardCharsets.UTF_8));
                client.close();
                return;
            }

            serveAsset(pathOnly, "HEAD".equals(method), out);
            client.close();
        } catch (Exception ignored) {
            try {
                client.close();
            } catch (IOException ignored2) {
            }
        }
    }

    private void handleAuthComplete(InputStream in, int contentLength, OutputStream out) throws IOException {
        if (contentLength <= 0 || contentLength > MAX_AUTH_BODY_BYTES) {
            writeJson(out, 400, "{\\"error\\":\\"Invalid payload size\\"}");
            return;
        }
        byte[] bodyBytes = new byte[contentLength];
        int readTotal = 0;
        while (readTotal < contentLength) {
            int n = in.read(bodyBytes, readTotal, contentLength - readTotal);
            if (n < 0) break;
            readTotal += n;
        }
        String bodyStr = new String(bodyBytes, 0, readTotal, StandardCharsets.UTF_8);
        try {
            JSONObject obj = new JSONObject(bodyStr);
            String nonce = obj.optString("nonce", "");
            String idToken = obj.optString("idToken", "");
            String accessToken = obj.optString("accessToken", "");

            boolean accepted = false;
            synchronized (authLock) {
                if (expectedNonce != null
                        && !expectedNonce.isEmpty()
                        && !nonce.isEmpty()
                        && MessageDigest.isEqual(
                                expectedNonce.getBytes(StandardCharsets.UTF_8),
                                nonce.getBytes(StandardCharsets.UTF_8))
                        && (!idToken.isEmpty() || !accessToken.isEmpty())) {
                    JSONObject safeOut = new JSONObject();
                    safeOut.put("idToken", idToken);
                    safeOut.put("accessToken", accessToken);
                    pendingAuthJson = safeOut.toString();
                    expectedNonce = null;
                    accepted = true;
                }
            }

            if (!accepted) {
                writeJson(out, 403, "{\\"error\\":\\"Invalid or expired sign-in session\\"}");
                return;
            }

            writeJson(out, 200, "{\\"ok\\":true}");
            AuthReceivedListener listener = this.authListener;
            if (listener != null) {
                listener.onAuthReceived();
            }
        } catch (Exception e) {
            writeJson(out, 400, "{\\"error\\":\\"Malformed JSON\\"}");
        }
    }

    private void serveAsset(String rawPath, boolean headOnly, OutputStream out) throws IOException {
        String decoded = URLDecoder.decode(rawPath, "UTF-8");
        if (decoded.contains("..") || decoded.contains("\\\\") || decoded.indexOf('\\0') >= 0) {
            writeResponse(out, 403, "text/plain", "Forbidden".getBytes(StandardCharsets.UTF_8));
            return;
        }
        String assetPath = decoded.startsWith("/") ? decoded.substring(1) : decoded;
        if (assetPath.isEmpty()) {
            assetPath = "index.html";
        }

        byte[] data = readAssetBytes(assetPath);
        if (data == null && !assetPath.contains(".")) {
            assetPath = "index.html";
            data = readAssetBytes(assetPath);
        }
        if (data == null) {
            writeResponse(out, 404, "text/plain", "Not Found".getBytes(StandardCharsets.UTF_8));
            return;
        }

        String mime = guessMimeType(assetPath);
        if (headOnly) {
            writeHeaders(out, 200, mime, data.length);
            out.flush();
        } else {
            writeResponse(out, 200, mime, data);
        }
    }

    private byte[] readAssetBytes(String assetPath) {
        try (InputStream is = assets.open(assetPath)) {
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int n;
            while ((n = is.read(chunk)) >= 0) {
                buffer.write(chunk, 0, n);
            }
            return buffer.toByteArray();
        } catch (IOException e) {
            return null;
        }
    }

    private static String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream lineBuf = new ByteArrayOutputStream();
        int b;
        while ((b = in.read()) != -1) {
            if (b == '\\n') break;
            if (b != '\\r') lineBuf.write(b);
            if (lineBuf.size() > 8192) break;
        }
        if (b == -1 && lineBuf.size() == 0) return null;
        return new String(lineBuf.toByteArray(), StandardCharsets.UTF_8);
    }

    private static void writeJson(OutputStream out, int code, String json) throws IOException {
        writeResponse(out, code, "application/json; charset=utf-8", json.getBytes(StandardCharsets.UTF_8));
    }

    private static void writeHeaders(OutputStream out, int code, String mime, int length) throws IOException {
        String statusText = code == 200 ? "OK" : code == 404 ? "Not Found" : code == 403 ? "Forbidden" : "Error";
        String headers = "HTTP/1.1 " + code + " " + statusText + "\\r\\n"
                + "Content-Type: " + mime + "\\r\\n"
                + "Content-Length: " + length + "\\r\\n"
                + "Cache-Control: no-store\\r\\n"
                + "Connection: close\\r\\n\\r\\n";
        out.write(headers.getBytes(StandardCharsets.UTF_8));
    }

    private static void writeResponse(OutputStream out, int code, String mime, byte[] body) throws IOException {
        writeHeaders(out, code, mime, body.length);
        out.write(body);
        out.flush();
    }

    private static String guessMimeType(String path) {
        String lower = path.toLowerCase(Locale.US);
        if (lower.endsWith(".html") || lower.endsWith(".htm")) return "text/html; charset=utf-8";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript; charset=utf-8";
        if (lower.endsWith(".css")) return "text/css; charset=utf-8";
        if (lower.endsWith(".json") || lower.endsWith(".webmanifest")) return "application/json; charset=utf-8";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".ico")) return "image/x-icon";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".woff")) return "font/woff";
        if (lower.endsWith(".wasm")) return "application/wasm";
        return "application/octet-stream";
    }
}
`;

  const mainActivityJava = `package com.minehost.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.os.Message;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.widget.Toast;
import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.customtabs.CustomTabsIntent;

public class MainActivity extends Activity {
    private LocalAssetServer assetServer;
    private WebView webView;
    private ProgressBar loadingBar;

    private final class MineHostAndroidBridge {
        @JavascriptInterface
        public boolean isNativeApk() {
            return true;
        }

        @JavascriptInterface
        public void startGoogleSignIn() {
            runOnUiThread(() -> {
                if (assetServer == null) return;
                String authUrl = assetServer.startGoogleAuthSessionUrl();
                openBrowserForGoogleSignIn(Uri.parse(authUrl));
            });
        }

        @JavascriptInterface
        public String consumePendingAuthJson() {
            if (assetServer == null) return "";
            return assetServer.consumePendingAuthJson();
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        assetServer = LocalAssetServer.getInstance(getApplicationContext());
        assetServer.setAuthListener(() -> runOnUiThread(this::deliverPendingAuthToWebView));

        FrameLayout rootLayout = new FrameLayout(this);
        rootLayout.setBackgroundColor(Color.parseColor("#090D16"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#090D16"));
        webView.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setSupportMultipleWindows(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setAllowFileAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false);

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        webView.addJavascriptInterface(new MineHostAndroidBridge(), "MineHostAndroid");

        loadingBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        loadingBar.setIndeterminate(true);
        if (loadingBar.getIndeterminateDrawable() != null) {
            loadingBar.getIndeterminateDrawable().setTint(Color.parseColor("#10B981"));
        }
        FrameLayout.LayoutParams barParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(3)
        );
        barParams.gravity = Gravity.TOP;
        loadingBar.setLayoutParams(barParams);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                loadingBar.setVisibility(View.VISIBLE);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                loadingBar.setVisibility(View.GONE);
                CookieManager.getInstance().flush();
                deliverPendingAuthToWebView();
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
                String host = uri.getHost() != null ? uri.getHost().toLowerCase() : "";

                // Keep all local bundled MineHost screens inside the native WebView
                if (("localhost".equals(host) || "127.0.0.1".equals(host))
                        && uri.getPort() == assetServer.getPort()) {
                    return false;
                }

                if ("http".equals(scheme) || "https".equals(scheme)) {
                    openInCustomTab(uri);
                    return true;
                }

                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {
                }
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
                WebView.HitTestResult hit = view.getHitTestResult();
                String extra = hit != null ? hit.getExtra() : null;
                if (extra != null && (extra.startsWith("http://") || extra.startsWith("https://"))) {
                    openInCustomTab(Uri.parse(extra));
                    return false;
                }
                if (resultMsg == null || !(resultMsg.obj instanceof WebView.WebViewTransport)) {
                    return false;
                }
                final WebView tempView = new WebView(MainActivity.this);
                tempView.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                        if (req != null && req.getUrl() != null) {
                            openInCustomTab(req.getUrl());
                        }
                        tempView.destroy();
                        return true;
                    }
                });
                WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
                transport.setWebView(tempView);
                resultMsg.sendToTarget();
                return true;
            }
        });

        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimetype, long contentLength) {
                try {
                    DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
                    req.setMimeType(mimetype);
                    String fileName = URLUtil.guessFileName(url, contentDisposition, mimetype);
                    req.setTitle(fileName);
                    req.setDescription("Downloading from MineHost");
                    req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);
                    DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
                    if (dm != null) {
                        dm.enqueue(req);
                        Toast.makeText(MainActivity.this, "Downloading " + fileName, Toast.LENGTH_SHORT).show();
                    }
                } catch (Exception e) {
                    openInCustomTab(Uri.parse(url));
                }
            }
        });

        rootLayout.addView(webView);
        rootLayout.addView(loadingBar);
        setContentView(rootLayout);

        webView.loadUrl(assetServer.getBaseUrl() + "/");
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        deliverPendingAuthToWebView();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (assetServer != null) {
            assetServer.ensureStarted();
        }
        deliverPendingAuthToWebView();
    }

    private void deliverPendingAuthToWebView() {
        if (webView != null && assetServer != null && assetServer.hasPendingAuth()) {
            webView.evaluateJavascript("window.__minehostCheckApkAuth && window.__minehostCheckApkAuth();", null);
        }
    }

    private void openBrowserForGoogleSignIn(Uri uri) {
        try {
            // Prefer real Chrome browser so Firebase Google popup sign-in completes reliably
            Intent chromeIntent = new Intent(Intent.ACTION_VIEW, uri);
            chromeIntent.setPackage("com.android.chrome");
            chromeIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(chromeIntent);
            return;
        } catch (Exception ignored) {
            // Fallback to system default browser
        }
        try {
            Intent browserIntent = new Intent(Intent.ACTION_VIEW, uri);
            browserIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(browserIntent);
        } catch (Exception e) {
            openInCustomTab(uri);
        }
    }

    private void openInCustomTab(Uri uri) {
        try {
            CustomTabColorSchemeParams darkColors = new CustomTabColorSchemeParams.Builder()
                    .setToolbarColor(Color.parseColor("#0B0F17"))
                    .setNavigationBarColor(Color.parseColor("#0B0F17"))
                    .build();

            CustomTabsIntent customTabsIntent = new CustomTabsIntent.Builder()
                    .setDefaultColorSchemeParams(darkColors)
                    .setShowTitle(true)
                    .build();

            customTabsIntent.launchUrl(this, uri);
        } catch (Exception e) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, uri));
            } catch (Exception ignored) {
            }
        }
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (assetServer != null) {
            assetServer.setAuthListener(null);
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                value,
                getResources().getDisplayMetrics()
        ));
    }
}
`;

  const stringsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">${appName}</string>
</resources>
`;

  const stylesXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.MineHost" parent="android:Theme.DeviceDefault.NoActionBar">
        <item name="android:windowBackground">#090D16</item>
        <item name="android:statusBarColor">#090D16</item>
        <item name="android:navigationBarColor">#090D16</item>
    </style>
</resources>
`;

  const icLauncherBgXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#0B0F17"
        android:pathData="M0,0h108v108h-108z" />
</vector>
`;

  const icLauncherFgXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#34D399"
        android:pathData="M54,24 L80,39 L54,54 L28,39 Z" />
    <path
        android:fillColor="#059669"
        android:pathData="M28,39 L54,54 L54,84 L28,69 Z" />
    <path
        android:fillColor="#10B981"
        android:pathData="M80,39 L54,54 L54,84 L80,69 Z" />
</vector>
`;

  const adaptiveIconXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>
`;

  const workflowYaml = `name: Build MineHost Android APK

on:
  workflow_dispatch:

permissions:
  contents: write

jobs:
  build-apk:
    name: Build Standalone MineHost-App.apk & Upload to GitHub Releases
    runs-on: ubuntu-latest
    timeout-minutes: 25
    steps:
      - name: Checkout Repository
        uses: actions/checkout@v4

      - name: Set up Node.js 22
        uses: actions/setup-node@v4
        with:
          node-version: "22"

      - name: Build Exact MineHost UI Bundle for Android Assets
        env:
          VITE_STANDALONE_APK: "true"
        run: |
          npm install --no-audit --no-fund
          npm run build
          rm -rf android-app/app/src/main/assets
          mkdir -p android-app/app/src/main/assets
          cp -r dist/. android-app/app/src/main/assets/
          ls -lh android-app/app/src/main/assets

      - name: Set up Java 17
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: "17"

      - name: Set up Gradle 8.7
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: "8.7"

      - name: Accept Android SDK Licenses
        run: |
          SDK_ROOT="\${ANDROID_HOME:-\${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
          if [ -x "$SDK_ROOT/cmdline-tools/latest/bin/sdkmanager" ]; then
            yes | "$SDK_ROOT/cmdline-tools/latest/bin/sdkmanager" --licenses >/dev/null 2>&1 || true
          fi

      - name: Compile Self-Contained Android APK
        working-directory: android-app
        run: |
          gradle :app:assembleDebug --no-daemon
          mkdir -p ../dist-apk
          cp app/build/outputs/apk/debug/app-debug.apk ../dist-apk/MineHost-App.apk
          ls -lh ../dist-apk/MineHost-App.apk

      - name: Upload MineHost-App.apk Artifact
        uses: actions/upload-artifact@v4
        with:
          name: ${APK_ARTIFACT_NAME}
          path: dist-apk/MineHost-App.apk
          retention-days: 30

      - name: Upload MineHost-App.apk to GitHub Releases
        continue-on-error: true
        env:
          GH_TOKEN: \${{ secrets.GITHUB_TOKEN }}
        run: |
          if gh release view "${APK_RELEASE_TAG}" >/dev/null 2>&1; then
            gh release upload "${APK_RELEASE_TAG}" dist-apk/MineHost-App.apk --clobber
          else
            gh release create "${APK_RELEASE_TAG}" dist-apk/MineHost-App.apk \\
              --target "\${{ github.ref_name }}" \\
              --title "MineHost Android App (v4.0 Google Sign-In APK)" \\
              --notes "Self-contained MineHost Android APK v4.0 with working Google Sign-In bridge, Main Admin dashboard, Friend Start/Stop controls, and live notifications. Download MineHost-App.apk below and install on Android."
          fi
`;

  return [
    {
      path: `.github/workflows/${APK_WORKFLOW_FILENAME}`,
      content: workflowYaml,
      description: 'GitHub Actions workflow that bundles the exact MineHost React UI into MineHost-App.apk v4.0 and uploads it to GitHub Releases',
    },
    {
      path: 'android-app/settings.gradle',
      content: settingsGradle,
      description: 'Gradle settings for MineHost Standalone Android APK',
    },
    {
      path: 'android-app/gradle.properties',
      content: gradleProperties,
      description: 'Gradle AndroidX properties',
    },
    {
      path: 'android-app/build.gradle',
      content: rootBuildGradle,
      description: 'Root Android Gradle Plugin 8.4.2 configuration',
    },
    {
      path: 'android-app/app/build.gradle',
      content: appBuildGradle,
      description: 'Android application module configuration (SDK 34 + Google Sign-In Bridge v4.0)',
    },
    {
      path: 'android-app/app/src/main/AndroidManifest.xml',
      content: manifestXml,
      description: 'Android manifest with loopback network security config and minehost://auth-done deep link',
    },
    {
      path: 'android-app/app/src/main/res/xml/network_security_config.xml',
      content: networkSecurityConfigXml,
      description: 'Allows cleartext HTTP strictly for on-device localhost/127.0.0.1 while enforcing HTTPS externally',
    },
    {
      path: 'android-app/app/src/main/java/com/minehost/app/LocalAssetServer.java',
      content: localAssetServerJava,
      description: 'Loopback-only HTTP server serving bundled assets on localhost:41937 with nonce-verified Google auth handoff',
    },
    {
      path: 'android-app/app/src/main/java/com/minehost/app/MainActivity.java',
      content: mainActivityJava,
      description: 'Native Android Activity with localhost WebView and Chrome Google Sign-In bridge',
    },
    {
      path: 'android-app/app/src/main/res/values/strings.xml',
      content: stringsXml,
      description: 'App display name resource',
    },
    {
      path: 'android-app/app/src/main/res/values/styles.xml',
      content: stylesXml,
      description: 'Dark launch screen theme',
    },
    {
      path: 'android-app/app/src/main/res/drawable/ic_launcher_background.xml',
      content: icLauncherBgXml,
      description: 'Adaptive launcher icon dark background',
    },
    {
      path: 'android-app/app/src/main/res/drawable/ic_launcher_foreground.xml',
      content: icLauncherFgXml,
      description: 'Adaptive launcher icon emerald cube foreground',
    },
    {
      path: 'android-app/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
      content: adaptiveIconXml,
      description: 'Adaptive Android app icon',
    },
    {
      path: 'android-app/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml',
      content: adaptiveIconXml,
      description: 'Adaptive round Android app icon',
    },
  ];
}
