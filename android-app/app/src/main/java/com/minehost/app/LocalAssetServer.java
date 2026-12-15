package com.minehost.app;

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
            writeJson(out, 400, "{\"error\":\"Invalid payload size\"}");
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
                writeJson(out, 403, "{\"error\":\"Invalid or expired sign-in session\"}");
                return;
            }

            writeJson(out, 200, "{\"ok\":true}");
            AuthReceivedListener listener = this.authListener;
            if (listener != null) {
                listener.onAuthReceived();
            }
        } catch (Exception e) {
            writeJson(out, 400, "{\"error\":\"Malformed JSON\"}");
        }
    }

    private void serveAsset(String rawPath, boolean headOnly, OutputStream out) throws IOException {
        String decoded = URLDecoder.decode(rawPath, "UTF-8");
        if (decoded.contains("..") || decoded.contains("\\") || decoded.indexOf('\0') >= 0) {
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
            if (b == '\n') break;
            if (b != '\r') lineBuf.write(b);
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
        String headers = "HTTP/1.1 " + code + " " + statusText + "\r\n"
                + "Content-Type: " + mime + "\r\n"
                + "Content-Length: " + length + "\r\n"
                + "Cache-Control: no-store\r\n"
                + "Connection: close\r\n\r\n";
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
