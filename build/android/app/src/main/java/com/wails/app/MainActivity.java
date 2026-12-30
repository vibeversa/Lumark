package com.wails.app;

import android.annotation.SuppressLint;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.res.Configuration;
import android.database.Cursor;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.os.SystemClock;
import android.widget.Toast;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.util.Log;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebChromeClient.FileChooserParams;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.activity.OnBackPressedCallback;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.app.AppCompatDelegate;
import androidx.core.content.FileProvider;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebSettingsCompat;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * MainActivity hosts the WebView and manages the Wails application lifecycle.
 * It uses WebViewAssetLoader to serve assets from the Go library without
 * requiring a network server.
 */
public class MainActivity extends AppCompatActivity {
    private static final String TAG = "WailsActivity";
    private static final boolean DEBUG = BuildConfig.DEBUG;
    private static final String WAILS_SCHEME = "https";
    private static final String WAILS_HOST = "wails.localhost";
    private static final int FILE_PICKER_REQUEST = 7001;

    private WebView webView;
    private WailsBridge bridge;
    // Battery: system-event receivers are registered only while the activity is
    // in the foreground (onStart) and torn down in onStop, so background battery/
    // network/screen broadcasts don't wake the app.
    private boolean systemReceiversRegistered = false;
    private WebViewAssetLoader assetLoader;

    // The Go-side dialog ID of the in-flight file picker (-1 when idle)
    private int pendingFilePickerCallbackID = -1;
    private static final int PHOTO_CAPTURE_REQUEST = 7002;
    private static final int VIDEO_CAPTURE_REQUEST = 7003;
    private static final int CAMERA_PERMISSION_REQUEST = 7010;

    // In-flight callback for an HTML <input type="file"> chooser opened by the
    // WebView's WebChromeClient (null when idle).
    private static final int WEBVIEW_FILE_CHOOSER_REQUEST = 7004;
    private ValueCallback<Uri[]> webViewFileChooserCallback;
    private File pendingCaptureFile;
    private boolean pendingCaptureIsVideo;

    // System-event sources (battery/power, screen lock, network). Registered in
    // onCreate, torn down in onDestroy. Each forwards a "system:*" event to JS
    // via the bridge.
    private BroadcastReceiver batteryReceiver;
    private BroadcastReceiver screenReceiver;
    private BroadcastReceiver powerSaveReceiver;
    private ConnectivityManager connectivityManager;
    private ConnectivityManager.NetworkCallback networkCallback;

    // External document intent handling (ACTION_VIEW / ACTION_SEND)
    private static final long DUPLICATE_INTENT_WINDOW_MS = 1500L;
    private static final long MAX_INTENT_FILE_BYTES = 64L * 1024L * 1024L;
    private final Object openDocLock = new Object();
    private final List<JSONObject> pendingOpenDocumentEvents = new ArrayList<>();
    private boolean pageReady = false;
    private String lastProcessedIntentSignature = null;
    private long lastProcessedIntentTimeMs = 0L;
    private boolean bypassBackGuard = false;
    private int backRequestSeq = 0;
    private static final long DOUBLE_BACK_EXIT_WINDOW_MS = 2000L;
    private String exitConfirmMessageOverride = null;
    private long lastRootBackPressMs = 0L;
    private Toast exitToast = null;
    private WebView printWebView = null;
    private OnBackPressedCallback backPressedCallback;
    private static final String PREFS_THEME_NAME = "lumark_theme_prefs";
    private static final String PREF_RESOLVED_THEME = "resolved_theme";
    private static final String PREF_THEME_MODE = "theme_mode";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Apply persisted theme before inflating the window content so system
        // bars and background match Lumark's explicit theme on the first frame.
        applyPersistedThemeOnStartup();
        setContentView(R.layout.activity_main);

        // Register deterministic AndroidX Back dispatcher callback (API 29+ safe)
        setupBackPressedHandler();

        // Initialize the native Go library
        bridge = new WailsBridge(this);
        bridge.initialize();

        // Set up WebView
        setupWebView();

        // Load the application
        loadApplication();

        // Handle any launch intent (ACTION_VIEW / ACTION_SEND) when not recreating
        handleIncomingIntent(getIntent(), savedInstanceState != null);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        resetExitConfirmation();
        setIntent(intent);
        handleIncomingIntent(intent, false);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void setupWebView() {
        webView = findViewById(R.id.webview);
        bridge.setWebView(webView);

        // Configure WebView settings
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        // Disable Android 10+ / OEM Force Dark & WebView algorithmic darkening
        // so Lumark's explicit Light/Dark theme selection always takes precedence.
        disableWebViewForceDark(webView, settings);

        // Enable debugging in debug builds
        if (DEBUG) {
            WebView.setWebContentsDebuggingEnabled(true);
        }

        // Set up asset loader for serving local assets
        assetLoader = new WebViewAssetLoader.Builder()
                .setDomain(WAILS_HOST)
                .addPathHandler("/", new WailsPathHandler(bridge))
                .build();

        // Set up WebView client to intercept requests
        webView.setWebViewClient(new WebViewClient() {
            @Nullable
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                // Handle wails.localhost requests
                if (request.getUrl().getHost() != null &&
                        request.getUrl().getHost().equals(WAILS_HOST)) {

                    // For wails API calls (runtime, capabilities, etc.) pass the
                    // full URL including the query string, because
                    // WebViewAssetLoader.PathHandler strips query params
                    String path = request.getUrl().getPath();
                    if (path != null && path.startsWith("/wails/")) {
                        String fullPath = path;
                        String query = request.getUrl().getQuery();
                        if (query != null && !query.isEmpty()) {
                            fullPath = path + "?" + query;
                        }
                        if (DEBUG) Log.d(TAG, "Wails API call: " + fullPath);

                        byte[] data = bridge.serveAsset(fullPath, request.getMethod(), "{}");
                        if (data != null && data.length > 0) {
                            java.io.InputStream inputStream = new java.io.ByteArrayInputStream(data);
                            java.util.Map<String, String> headers = new java.util.HashMap<>();
                            headers.put("Access-Control-Allow-Origin", "*");
                            headers.put("Cache-Control", "no-cache");
                            headers.put("Content-Type", "application/json");

                            // Detect error envelopes: if the body starts with
                            // {"ok":false, return HTTP 500 so the fallback
                            // transport's fetch() rejects the promise.
                            int status = 200;
                            String reason = "OK";
                            if (data.length > 12) {
                                String prefix = new String(data, 0, Math.min(data.length, 20),
                                        java.nio.charset.StandardCharsets.UTF_8);
                                if (prefix.contains("\"ok\":false")) {
                                    status = 500;
                                    reason = "Internal Error";
                                }
                            }

                            return new WebResourceResponse(
                                "application/json",
                                "UTF-8",
                                status,
                                reason,
                                headers,
                                inputStream
                            );
                        }
                        // Return error response if data is null
                        return new WebResourceResponse(
                            "application/json",
                            "UTF-8",
                            500,
                            "Internal Error",
                            new java.util.HashMap<>(),
                            new java.io.ByteArrayInputStream("{}".getBytes())
                        );
                    }

                    // Stream captured photos/videos from the cache with HTTP Range
                    // support so <video> can seek/stream a clip of any length.
                    if (path != null && path.startsWith("/__capture__/")) {
                        return serveCaptureFile(path.substring("/__capture__/".length()), request);
                    }

                    // For regular assets, use the asset loader
                    return assetLoader.shouldInterceptRequest(request.getUrl());
                }

                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (DEBUG) Log.d(TAG, "Page loaded: " + url);
                bridge.onPageFinished(url);
                // Now that JS listeners are mounted, push a snapshot of the
                // current battery / network / theme so the UI starts populated.
                emitSystemSnapshot();
                // Flush any queued external-document intents after initial commit.
                view.post(() -> flushPendingOpenDocumentEvents());
            }
        });

        // Add JavaScript interface for Go communication
        webView.addJavascriptInterface(new WailsJSBridge(bridge, webView), "wails");
        // Add narrowly scoped Lumark Android bridge (theme sync, native print)
        webView.addJavascriptInterface(new LumarkAndroidBridge(), "lumarkAndroid");

        // A WebChromeClient is required for HTML <input type="file"> elements to
        // work; without onShowFileChooser the WebView silently ignores clicks on
        // file inputs. It also forwards JS console messages to logcat for
        // debugging. Note: in-page permission prompts (geolocation, getUserMedia)
        // require an onPermissionRequest override which is not provided here;
        // those requests will be denied by the default implementation until a
        // scoped permissions handler is added.
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage msg) {
                if (DEBUG) {
                    Log.d(TAG, "[WebView] " + msg.messageLevel() + ": " + msg.message()
                            + " (" + msg.sourceId() + ":" + msg.lineNumber() + ")");
                }
                return true;
            }

            @Override
            public boolean onShowFileChooser(WebView view,
                                             ValueCallback<Uri[]> filePathCallback,
                                             FileChooserParams fileChooserParams) {
                // Cancel any previous, still-pending chooser before starting a new one.
                if (webViewFileChooserCallback != null) {
                    webViewFileChooserCallback.onReceiveValue(null);
                }
                webViewFileChooserCallback = filePathCallback;

                Intent intent = fileChooserParams.createIntent();
                try {
                    startActivityForResult(intent, WEBVIEW_FILE_CHOOSER_REQUEST);
                } catch (android.content.ActivityNotFoundException e) {
                    webViewFileChooserCallback = null;
                    filePathCallback.onReceiveValue(null);
                    return false;
                }
                return true;
            }
        });
    }

    private void loadApplication() {
        String url = WAILS_SCHEME + "://" + WAILS_HOST + "/";
        if (DEBUG) Log.d(TAG, "Loading URL: " + url);
        webView.loadUrl(url);
    }

    /**
     * Launch the system camera to capture a photo (video=false) or a video
     * (video=true). The capture is written to a FileProvider URI in the cache and
     * the result is delivered to JS as a "common:capture" event.
     */
    public void launchCameraCapture(boolean video) {
        if (checkSelfPermission("android.permission.CAMERA") != PackageManager.PERMISSION_GRANTED) {
            pendingCaptureIsVideo = video;
            requestPermissions(new String[]{"android.permission.CAMERA"}, CAMERA_PERMISSION_REQUEST);
            return;
        }
        try {
            File dir = new File(getCacheDir(), "captures");
            if (!dir.exists()) dir.mkdirs();
            pendingCaptureFile = new File(dir, "capture_" + System.currentTimeMillis() + (video ? ".mp4" : ".jpg"));
            pendingCaptureIsVideo = video;
            Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", pendingCaptureFile);
            Intent intent = new Intent(video ? MediaStore.ACTION_VIDEO_CAPTURE : MediaStore.ACTION_IMAGE_CAPTURE);
            intent.putExtra(MediaStore.EXTRA_OUTPUT, uri);
            intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            // Don't pre-check with resolveActivity(): Android 11+ package visibility
            // hides other apps' intents unless declared in <queries>, so it can
            // return null even when a camera app exists. Just launch and handle a miss.
            startActivityForResult(intent, video ? VIDEO_CAPTURE_REQUEST : PHOTO_CAPTURE_REQUEST);
        } catch (android.content.ActivityNotFoundException e) {
            bridge.emitEvent("common:capture", "{\"error\":\"no camera app available\"}");
        } catch (Exception e) {
            Log.e(TAG, "launchCameraCapture failed", e);
            bridge.emitEvent("common:capture", "{\"error\":\"capture failed\"}");
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == CAMERA_PERMISSION_REQUEST) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                launchCameraCapture(pendingCaptureIsVideo);
            } else {
                bridge.emitEvent("common:capture", "{\"error\":\"camera permission denied\"}");
            }
            return;
        }
        if (bridge != null) {
            bridge.onRequestPermissionsResult(requestCode, grantResults);
        }
    }

    private void handleCaptureResult(int resultCode, @Nullable Intent data) {
        File file = pendingCaptureFile;
        final boolean video = pendingCaptureIsVideo;
        pendingCaptureFile = null;
        if (resultCode != RESULT_OK) {
            bridge.emitEvent("common:capture", "{\"cancelled\":true}");
            return;
        }
        // Some camera apps (commonly for video) ignore EXTRA_OUTPUT and instead
        // return a content URI in the result data; copy that into our cache.
        if ((file == null || !file.exists() || file.length() == 0)
                && data != null && data.getData() != null) {
            String copied = copyUriToCache(data.getData());
            if (copied != null) file = new File(copied);
        }
        final File f = file;
        if (f == null || !f.exists() || f.length() == 0) {
            bridge.emitEvent("common:capture", "{\"cancelled\":true}");
            return;
        }
        new Thread(() -> {
            try {
                JSONObject o = new JSONObject();
                o.put("type", video ? "video" : "photo");
                o.put("path", f.getAbsolutePath());
                o.put("size", f.length());
                if (!video) {
                    String thumb = makePhotoThumbnail(f);
                    if (thumb != null) o.put("thumb", thumb);
                }
                // Stream URL works for both: <video>/<img> load it from the cache
                // via shouldInterceptRequest (Range-enabled), no size limit.
                o.put("streamUrl", captureStreamUrl(f));
                bridge.emitEvent("common:capture", o.toString());
            } catch (Exception e) {
                Log.e(TAG, "handleCaptureResult failed", e);
                bridge.emitEvent("common:capture", "{\"error\":\"result processing failed\"}");
            }
        }).start();
    }

    /** Downscale a captured photo into a base64 JPEG data URL for display in the webview. */
    @Nullable
    private String makePhotoThumbnail(File file) {
        try {
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(file.getAbsolutePath(), bounds);
            int sample = 1;
            while (Math.max(bounds.outWidth, bounds.outHeight) / sample > 640) sample *= 2;
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = sample;
            Bitmap bmp = BitmapFactory.decodeFile(file.getAbsolutePath(), opts);
            if (bmp == null) return null;
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            bmp.compress(Bitmap.CompressFormat.JPEG, 70, baos);
            bmp.recycle();
            return "data:image/jpeg;base64," + Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * Build a same-origin URL the webview can stream a capture from. Served by
     * serveCaptureFile (via shouldInterceptRequest); the path is relative to the
     * cache dir so both camera files (captures/) and copied content URIs
     * (wails-picker/) resolve.
     */
    private String captureStreamUrl(File file) {
        String base = getCacheDir().getAbsolutePath() + File.separator;
        String abs = file.getAbsolutePath();
        String rel = abs.startsWith(base) ? abs.substring(base.length()) : file.getName();
        return "/__capture__/" + Uri.encode(rel, "/");
    }

    /**
     * Serve a captured file (under the app cache) to the webview with HTTP Range
     * support, so &lt;video&gt; can stream and seek a clip of any length without
     * inlining it as a data URL.
     */
    private WebResourceResponse serveCaptureFile(String relPath, WebResourceRequest request) {
        try {
            File cache = getCacheDir();
            File file = new File(cache, Uri.decode(relPath));
            // Path-traversal guard: only ever serve files under the cache dir.
            if (!file.getCanonicalPath().startsWith(cache.getCanonicalPath() + File.separator)
                    || !file.exists() || !file.isFile()) {
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                        new java.util.HashMap<>(), new java.io.ByteArrayInputStream(new byte[0]));
            }
            String name = file.getName().toLowerCase();
            String mime = name.endsWith(".mp4") ? "video/mp4"
                    : name.endsWith(".mov") ? "video/quicktime"
                    : name.endsWith(".jpg") || name.endsWith(".jpeg") ? "image/jpeg"
                    : name.endsWith(".png") ? "image/png" : "application/octet-stream";
            long length = file.length();
            java.util.Map<String, String> reqHeaders = request.getRequestHeaders();
            String range = reqHeaders != null ? reqHeaders.get("Range") : null;
            if (range == null && reqHeaders != null) range = reqHeaders.get("range");

            java.util.Map<String, String> headers = new java.util.HashMap<>();
            headers.put("Accept-Ranges", "bytes");
            headers.put("Cache-Control", "no-store");

            if (range != null && range.startsWith("bytes=")) {
                long start = 0, end = length - 1;
                String spec = range.substring(6).trim();
                int dash = spec.indexOf('-');
                if (dash >= 0) {
                    try {
                        if (dash > 0) start = Long.parseLong(spec.substring(0, dash).trim());
                        String e = spec.substring(dash + 1).trim();
                        if (!e.isEmpty()) end = Long.parseLong(e);
                    } catch (NumberFormatException ignored) { }
                }
                if (start < 0) start = 0;
                if (end >= length) end = length - 1;
                if (start > end) { start = 0; end = length - 1; }
                long count = end - start + 1;
                java.io.InputStream in = new java.io.FileInputStream(file);
                long toSkip = start;
                while (toSkip > 0) {
                    long s = in.skip(toSkip);
                    if (s <= 0) break;
                    toSkip -= s;
                }
                headers.put("Content-Range", "bytes " + start + "-" + end + "/" + length);
                headers.put("Content-Length", String.valueOf(count));
                return new WebResourceResponse(mime, null, 206, "Partial Content",
                        headers, new LimitedInputStream(in, count));
            }
            headers.put("Content-Length", String.valueOf(length));
            return new WebResourceResponse(mime, null, 200, "OK", headers,
                    new java.io.FileInputStream(file));
        } catch (Exception e) {
            Log.e(TAG, "serveCaptureFile failed", e);
            return new WebResourceResponse("text/plain", "UTF-8", 500, "Error",
                    new java.util.HashMap<>(), new java.io.ByteArrayInputStream(new byte[0]));
        }
    }

    /** Wraps a stream to yield at most a fixed number of bytes (for Range responses). */
    private static final class LimitedInputStream extends java.io.FilterInputStream {
        private long remaining;
        LimitedInputStream(java.io.InputStream in, long limit) {
            super(in);
            this.remaining = limit;
        }
        @Override public int read() throws java.io.IOException {
            if (remaining <= 0) return -1;
            int b = super.read();
            if (b >= 0) remaining--;
            return b;
        }
        @Override public int read(byte[] b, int off, int len) throws java.io.IOException {
            if (remaining <= 0) return -1;
            int n = super.read(b, off, (int) Math.min(len, remaining));
            if (n > 0) remaining -= n;
            return n;
        }
    }

    /**
     * Launch the system document picker. Results are copied into the app's
     * cache directory so Go receives real filesystem paths. Called by
     * WailsBridge on the main thread.
     */
    public void launchFilePicker(int callbackID, boolean multiple) {
        synchronized (this) {
            if (pendingFilePickerCallbackID != -1) {
                // Only one picker can be in flight
                bridge.filePickerDone(callbackID);
                return;
            }
            pendingFilePickerCallbackID = callbackID;
        }

        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, multiple);
        try {
            startActivityForResult(intent, FILE_PICKER_REQUEST);
        } catch (Exception e) {
            Log.e(TAG, "Failed to launch file picker", e);
            pendingFilePickerCallbackID = -1;
            bridge.filePickerDone(callbackID);
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, @Nullable Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == PHOTO_CAPTURE_REQUEST || requestCode == VIDEO_CAPTURE_REQUEST) {
            handleCaptureResult(resultCode, data);
            return;
        }
        if (requestCode == WEBVIEW_FILE_CHOOSER_REQUEST) {
            if (webViewFileChooserCallback == null) {
                return;
            }
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    // Multiple selection (<input type="file" multiple>) is
                    // returned as ClipData. FileChooserParams.parseResult only
                    // reads getData(), so it would drop all but one (and return
                    // null when getData() is empty) — read every item explicitly.
                    int count = data.getClipData().getItemCount();
                    java.util.List<Uri> validated = new java.util.ArrayList<>(count);
                    for (int i = 0; i < count; i++) {
                        Uri uri = data.getClipData().getItemAt(i).getUri();
                        if (isFileChooserUriSafe(uri)) validated.add(uri);
                    }
                    if (!validated.isEmpty()) {
                        results = validated.toArray(new Uri[0]);
                    }
                } else if (data.getData() != null) {
                    Uri uri = data.getData();
                    if (isFileChooserUriSafe(uri)) {
                        results = new Uri[]{ uri };
                    }
                }
            }
            if (results == null) {
                // Fallback for pickers that report the result differently.
                results = FileChooserParams.parseResult(resultCode, data);
            }
            webViewFileChooserCallback.onReceiveValue(results);
            webViewFileChooserCallback = null;
            return;
        }
        if (requestCode != FILE_PICKER_REQUEST) {
            return;
        }
        final int callbackID = pendingFilePickerCallbackID;
        pendingFilePickerCallbackID = -1;
        if (callbackID == -1) {
            return;
        }

        final List<Uri> uris = new ArrayList<>();
        if (resultCode == RESULT_OK && data != null) {
            if (data.getClipData() != null) {
                for (int i = 0; i < data.getClipData().getItemCount(); i++) {
                    uris.add(data.getClipData().getItemAt(i).getUri());
                }
            } else if (data.getData() != null) {
                uris.add(data.getData());
            }
        }

        // Copy the documents off the main thread, then notify Go
        new Thread(() -> {
            for (Uri uri : uris) {
                String path = copyUriToCache(uri);
                if (path != null) {
                    bridge.filePickerResult(callbackID, path);
                }
            }
            bridge.filePickerDone(callbackID);
        }).start();
    }

    /**
     * Validate that a file-chooser URI is safe to pass to the WebView.
     * Rejects file:// URIs pointing at the app's own private data (a malicious
     * third-party picker could return such URIs to exfiltrate sensitive files).
     * Only content:// URIs (the standard document-picker output) are accepted.
     */
    private boolean isFileChooserUriSafe(Uri uri) {
        if (uri == null) return false;
        String scheme = uri.getScheme();
        // content:// URIs are the standard, safe output of document pickers.
        if ("content".equals(scheme)) return true;
        // Reject file:// URIs — they can point at app-private data.
        // Also reject anything else (null scheme, unknown schemes).
        if (DEBUG) Log.w(TAG, "Rejected unsafe file-chooser URI: " + uri);
        return false;
    }

    /**
     * Copy a content URI into the app cache using a single unified, deterministic
     * URI-keyed directory (`docs/<sha256-16>/<name>`) so reopening the same file
     * through either the SAF picker or ACTION_VIEW/ACTION_SEND resolves to the
     * exact same cached path and activates its existing tab.
     * Note: keyed by URI string (not content hash or filename), so distinct files
     * with identical filenames or contents remain separate documents.
     */
    @Nullable
    private String copyUriToCache(Uri uri) {
        return copyDocumentUriToCache(uri, null, false);
    }

    @Nullable
    private String copyDocumentUriToCache(Uri uri, @Nullable String preferredDisplayName, boolean enforceSizeLimit) {
        String name = preferredDisplayName;
        if (name == null || name.trim().isEmpty()) {
            name = "document";
            try (Cursor cursor = getContentResolver().query(uri, null, null, null, null)) {
                if (cursor != null && cursor.moveToFirst()) {
                    int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                    if (idx >= 0 && !cursor.isNull(idx)) {
                        name = cursor.getString(idx);
                    }
                }
            } catch (Exception ignored) {
            }
        }
        name = sanitizeIntentFilename(name);

        File tempFile = null;
        try {
            String key = sha256Prefix(uri.toString(), 16);
            File dir = new File(getCacheDir(), "docs/" + key);
            if (!dir.exists() && !dir.mkdirs()) {
                return null;
            }
            File out = new File(dir, name);
            tempFile = new File(dir, ".tmp-" + System.nanoTime());
            long totalBytes = 0L;
            try (InputStream in = getContentResolver().openInputStream(uri);
                 OutputStream os = new FileOutputStream(tempFile)) {
                if (in == null) {
                    return null;
                }
                byte[] buf = new byte[64 * 1024];
                int n;
                while ((n = in.read(buf)) > 0) {
                    if (enforceSizeLimit) {
                        totalBytes += n;
                        if (totalBytes > MAX_INTENT_FILE_BYTES) {
                            Log.w(TAG, "Intent document exceeds max supported size: " + totalBytes);
                            return null;
                        }
                    }
                    os.write(buf, 0, n);
                }
                os.flush();
            }
            if (out.exists() && !out.delete()) {
                Log.w(TAG, "Could not replace previous cached document");
            }
            if (!tempFile.renameTo(out)) {
                Log.e(TAG, "Failed to move temporary document into place");
                return null;
            }
            tempFile = null;
            return out.getAbsolutePath();
        } catch (Exception e) {
            Log.e(TAG, "Failed to copy document URI to cache", e);
            return null;
        } finally {
            if (tempFile != null && tempFile.exists()) {
                //noinspection ResultOfMethodCallIgnored
                tempFile.delete();
            }
        }
    }

    /**
     * Handle incoming ACTION_VIEW / ACTION_SEND intents for Markdown documents.
     * Copies content:// (and safe non-private file://) URIs off the main thread
     * and emits "android:open-document" once the WebView page is ready.
     */
    private void handleIncomingIntent(@Nullable Intent intent, boolean isRecreated) {
        if (intent == null || isRecreated) {
            return;
        }
        final String action = intent.getAction();
        if (!Intent.ACTION_VIEW.equals(action) && !Intent.ACTION_SEND.equals(action)) {
            return;
        }

        final Uri uri = extractDocumentUri(intent, action);
        if (uri == null) {
            return;
        }

        final String signature = action + "|" + uri.toString();
        final long now = System.currentTimeMillis();
        synchronized (openDocLock) {
            if (signature.equals(lastProcessedIntentSignature)
                    && (now - lastProcessedIntentTimeMs) < DUPLICATE_INTENT_WINDOW_MS) {
                if (DEBUG) Log.d(TAG, "Ignoring duplicate document intent: " + signature);
                return;
            }
            lastProcessedIntentSignature = signature;
            lastProcessedIntentTimeMs = now;
        }

        final String scheme = uri.getScheme();
        if (!"content".equals(scheme) && !"file".equals(scheme)) {
            Log.w(TAG, "Ignoring unsupported document URI scheme: " + scheme);
            return;
        }
        if ("file".equals(scheme) && !isIntentFileUriSafe(uri)) {
            Log.w(TAG, "Rejected unsafe file:// intent URI pointing inside app-private storage");
            emitOpenDocumentError("Access to private application path is not allowed");
            return;
        }

        // Persist URI read permission only if the sender explicitly marked it persistable.
        if ("content".equals(scheme)
                && (intent.getFlags() & Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION) != 0) {
            try {
                getContentResolver().takePersistableUriPermission(
                        uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } catch (SecurityException ignored) {
                // Temporary read grant delivered with the intent remains valid for this open.
            }
        }

        final String declaredMime = intent.getType();
        final String resolvedMime = (declaredMime != null && !declaredMime.trim().isEmpty())
                ? declaredMime
                : getContentResolver().getType(uri);

        new Thread(() -> {
            final String displayName = resolveIntentDisplayName(uri);
            if (!isSupportedMarkdownDocument(uri, resolvedMime, displayName)) {
                Log.w(TAG, "Ignoring non-Markdown intent document (mime=" + resolvedMime
                        + ", name=" + displayName + ")");
                return;
            }

            final String cachedPath = copyIntentUriToCache(uri, displayName);
            if (cachedPath == null) {
                emitOpenDocumentError("Failed to read Markdown document: " + displayName);
                return;
            }

            try {
                JSONObject payload = new JSONObject();
                payload.put("path", cachedPath);
                payload.put("filename", displayName);
                payload.put("uri", uri.toString());
                if (resolvedMime != null) {
                    payload.put("mimeType", resolvedMime);
                }
                enqueueOrEmitDocumentEvent("android:open-document", payload);
            } catch (Exception e) {
                Log.e(TAG, "Failed to construct open-document payload", e);
                emitOpenDocumentError("Failed to open document");
            }
        }, "lumark-intent-loader").start();
    }

    @Nullable
    private Uri extractDocumentUri(Intent intent, String action) {
        if (Intent.ACTION_VIEW.equals(action)) {
            return intent.getData();
        }
        if (Intent.ACTION_SEND.equals(action)) {
            Uri stream;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                stream = intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class);
            } else {
                //noinspection deprecation
                stream = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            }
            if (stream != null) {
                return stream;
            }
            if (intent.getClipData() != null && intent.getClipData().getItemCount() > 0) {
                return intent.getClipData().getItemAt(0).getUri();
            }
        }
        return null;
    }

    private boolean isIntentFileUriSafe(Uri uri) {
        String rawPath = uri.getPath();
        if (rawPath == null || rawPath.isEmpty()) {
            return false;
        }
        try {
            String canonical = new File(rawPath).getCanonicalPath();
            String[] privateRoots = new String[]{
                    getApplicationInfo().dataDir,
                    getFilesDir().getCanonicalPath(),
                    getCacheDir().getCanonicalPath()
            };
            for (String root : privateRoots) {
                if (root == null || root.isEmpty()) continue;
                String canonicalRoot = new File(root).getCanonicalPath();
                if (canonical.equals(canonicalRoot) || canonical.startsWith(canonicalRoot + File.separator)) {
                    return false;
                }
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private String resolveIntentDisplayName(Uri uri) {
        String candidate = null;
        if ("content".equals(uri.getScheme())) {
            try (Cursor cursor = getContentResolver().query(
                    uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                if (cursor != null && cursor.moveToFirst()) {
                    int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                    if (idx >= 0 && !cursor.isNull(idx)) {
                        candidate = cursor.getString(idx);
                    }
                }
            } catch (Exception ignored) {
            }
        }
        if (candidate == null || candidate.trim().isEmpty()) {
            candidate = uri.getLastPathSegment();
        }
        return sanitizeIntentFilename(candidate);
    }

    private String sanitizeIntentFilename(@Nullable String raw) {
        if (raw == null) {
            return "document.md";
        }
        String normalized = raw.replace('\\', '/').replace("\0", "");
        int slash = normalized.lastIndexOf('/');
        String name = (slash >= 0 ? normalized.substring(slash + 1) : normalized).trim();
        if (name.isEmpty() || ".".equals(name) || "..".equals(name)) {
            return "document.md";
        }
        return name;
    }

    private boolean isSupportedMarkdownExtension(@Nullable String name) {
        if (name == null) return false;
        String lower = name.trim().toLowerCase(Locale.ROOT);
        return lower.endsWith(".md") || lower.endsWith(".markdown");
    }

    private String normalizeMimeType(@Nullable String mimeType) {
        if (mimeType == null) return "";
        String trimmed = mimeType.trim();
        int semi = trimmed.indexOf(';');
        if (semi >= 0) {
            trimmed = trimmed.substring(0, semi);
        }
        return trimmed.trim().toLowerCase(Locale.ROOT);
    }

    private boolean isSupportedMarkdownDocument(Uri uri, @Nullable String mimeType, String displayName) {
        String mime = normalizeMimeType(mimeType);
        if ("text/markdown".equals(mime) || "text/x-markdown".equals(mime)) {
            return true;
        }
        if (mime.isEmpty()
                || "text/plain".equals(mime)
                || "application/octet-stream".equals(mime)
                || "*/*".equals(mime)) {
            return isSupportedMarkdownExtension(displayName)
                    || isSupportedMarkdownExtension(uri.getPath());
        }
        return false;
    }

    @Nullable
    private String copyIntentUriToCache(Uri uri, String displayName) {
        return copyDocumentUriToCache(uri, displayName, true);
    }

    private String sha256Prefix(String input, int hexChars) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                sb.append(String.format(Locale.ROOT, "%02x", b));
            }
            return sb.substring(0, Math.min(hexChars, sb.length()));
        } catch (Exception e) {
            return Long.toHexString(input.hashCode() & 0xffffffffL);
        }
    }

    private void enqueueOrEmitDocumentEvent(String eventName, JSONObject payload) {
        boolean emitNow;
        synchronized (openDocLock) {
            emitNow = pageReady && bridge != null;
            if (!emitNow) {
                try {
                    JSONObject wrapped = new JSONObject();
                    wrapped.put("event", eventName);
                    wrapped.put("payload", payload);
                    pendingOpenDocumentEvents.add(wrapped);
                } catch (Exception ignored) {
                }
            }
        }
        if (emitNow) {
            bridge.emitEvent(eventName, payload.toString());
        }
    }

    private void flushPendingOpenDocumentEvents() {
        List<JSONObject> toEmit;
        synchronized (openDocLock) {
            pageReady = true;
            if (pendingOpenDocumentEvents.isEmpty() || bridge == null) {
                return;
            }
            toEmit = new ArrayList<>(pendingOpenDocumentEvents);
            pendingOpenDocumentEvents.clear();
        }
        for (JSONObject wrapped : toEmit) {
            String eventName = wrapped.optString("event", "");
            JSONObject payload = wrapped.optJSONObject("payload");
            if (!eventName.isEmpty() && payload != null && bridge != null) {
                bridge.emitEvent(eventName, payload.toString());
            }
        }
    }

    private void emitOpenDocumentError(String message) {
        try {
            JSONObject payload = new JSONObject();
            payload.put("error", message);
            enqueueOrEmitDocumentEvent("android:open-document-error", payload);
        } catch (Exception ignored) {
        }
    }

    /**
     * Execute JavaScript in the WebView from the Go side
     */
    public void executeJavaScript(final String js) {
        runOnUiThread(() -> {
            if (webView != null) {
                webView.evaluateJavascript(js, null);
            }
        });
    }

    // ---- System events ---------------------------------------------------
    // Battery/power, screen lock and network connectivity are surfaced to JS as
    // "system:*" events. The OS broadcasts used here (ACTION_BATTERY_CHANGED,
    // SCREEN_OFF, USER_PRESENT, POWER_SAVE_MODE_CHANGED) are protected system
    // broadcasts, so dynamic registration needs no RECEIVER_* export flag.

    private void registerSystemEventReceivers() {
        // Battery + charging state (sticky broadcast: the current value is
        // delivered to the receiver immediately on registration).
        batteryReceiver = new BroadcastReceiver() {
            @Override public void onReceive(Context context, Intent intent) {
                emitBattery(intent);
            }
        };
        registerReceiver(batteryReceiver, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));

        // Low-power (battery saver) mode toggles → re-emit battery with the flag.
        powerSaveReceiver = new BroadcastReceiver() {
            @Override public void onReceive(Context context, Intent intent) {
                emitBattery(registerSticky(Intent.ACTION_BATTERY_CHANGED));
            }
        };
        registerReceiver(powerSaveReceiver,
                new IntentFilter(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED));

        // Screen lock / unlock. SCREEN_OFF ≈ locked; USER_PRESENT = unlocked.
        screenReceiver = new BroadcastReceiver() {
            @Override public void onReceive(Context context, Intent intent) {
                String action = intent.getAction();
                if (Intent.ACTION_SCREEN_OFF.equals(action)) {
                    emitLock(true);
                } else if (Intent.ACTION_USER_PRESENT.equals(action)) {
                    emitLock(false);
                }
            }
        };
        IntentFilter screenFilter = new IntentFilter();
        screenFilter.addAction(Intent.ACTION_SCREEN_OFF);
        screenFilter.addAction(Intent.ACTION_USER_PRESENT);
        registerReceiver(screenReceiver, screenFilter);

        // Network connectivity / transport type / cellular signal strength.
        connectivityManager = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (connectivityManager != null) {
            networkCallback = new ConnectivityManager.NetworkCallback() {
                @Override public void onAvailable(Network network) { emitNetwork(network); }
                @Override public void onLost(Network network) { emitNetworkDisconnected(); }
                @Override public void onCapabilitiesChanged(Network network, NetworkCapabilities caps) {
                    emitNetwork(network);
                }
            };
            try {
                connectivityManager.registerDefaultNetworkCallback(networkCallback);
            } catch (Exception e) {
                Log.e(TAG, "registerDefaultNetworkCallback failed", e);
            }
        }
    }

    private void unregisterSystemEventReceivers() {
        safeUnregister(batteryReceiver);
        batteryReceiver = null;
        safeUnregister(powerSaveReceiver);
        powerSaveReceiver = null;
        safeUnregister(screenReceiver);
        screenReceiver = null;
        if (connectivityManager != null && networkCallback != null) {
            try {
                connectivityManager.unregisterNetworkCallback(networkCallback);
            } catch (Exception ignored) {
            }
            networkCallback = null;
        }
    }

    private void safeUnregister(BroadcastReceiver r) {
        if (r != null) {
            try {
                unregisterReceiver(r);
            } catch (Exception ignored) {
            }
        }
    }

    /** Read the current sticky value for an action without a standing receiver. */
    @Nullable
    private Intent registerSticky(String action) {
        return registerReceiver(null, new IntentFilter(action));
    }

    /** Push current battery / network / theme so a freshly-loaded UI is populated. */
    private void emitSystemSnapshot() {
        emitBattery(registerSticky(Intent.ACTION_BATTERY_CHANGED));
        if (connectivityManager != null) {
            Network active = connectivityManager.getActiveNetwork();
            if (active != null) {
                emitNetwork(active);
            } else {
                emitNetworkDisconnected();
            }
        }
        emitTheme();
    }

    private void emitBattery(@Nullable Intent batteryStatus) {
        try {
            float level = -1f;
            String state = "unknown";
            if (batteryStatus != null) {
                int lvl = batteryStatus.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                int scale = batteryStatus.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
                if (lvl >= 0 && scale > 0) {
                    level = lvl / (float) scale;
                }
                switch (batteryStatus.getIntExtra(BatteryManager.EXTRA_STATUS, -1)) {
                    case BatteryManager.BATTERY_STATUS_CHARGING: state = "charging"; break;
                    case BatteryManager.BATTERY_STATUS_FULL: state = "full"; break;
                    case BatteryManager.BATTERY_STATUS_DISCHARGING:
                    case BatteryManager.BATTERY_STATUS_NOT_CHARGING: state = "unplugged"; break;
                    default: state = "unknown"; break;
                }
            }
            boolean lowPower = false;
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                lowPower = pm.isPowerSaveMode();
            }
            JSONObject o = new JSONObject();
            o.put("level", (double) level);
            o.put("state", state);
            o.put("lowPowerMode", lowPower);
            if (bridge != null) bridge.emitSystemEvent("android:BatteryChanged", o.toString());
        } catch (Exception e) {
            Log.e(TAG, "emitBattery failed", e);
        }
    }

    private void emitNetwork(@Nullable Network network) {
        try {
            boolean connected = false;
            String type = "none";
            boolean metered = false;
            Integer signal = null;
            if (connectivityManager != null && network != null) {
                NetworkCapabilities caps = connectivityManager.getNetworkCapabilities(network);
                if (caps != null) {
                    connected = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
                    if (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) {
                        type = "wifi";
                    } else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) {
                        type = "cellular";
                    } else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) {
                        type = "wired";
                    } else {
                        type = "other";
                    }
                    metered = !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        int s = caps.getSignalStrength();
                        if (s != Integer.MIN_VALUE) {
                            signal = s; // dBm; closer to 0 is a stronger signal
                        }
                    }
                }
            }
            JSONObject o = new JSONObject();
            o.put("connected", connected);
            o.put("type", type);
            o.put("metered", metered);
            if (signal != null) {
                o.put("signal", (int) signal);
            }
            if (bridge != null) bridge.emitSystemEvent("android:NetworkChanged", o.toString());
        } catch (Exception e) {
            Log.e(TAG, "emitNetwork failed", e);
        }
    }

    private void emitNetworkDisconnected() {
        try {
            JSONObject o = new JSONObject();
            o.put("connected", false);
            o.put("type", "none");
            o.put("metered", false);
            if (bridge != null) bridge.emitSystemEvent("android:NetworkChanged", o.toString());
        } catch (Exception ignored) {
        }
    }

    private void emitLock(boolean locked) {
        // Lock/unlock are signals (no payload); name carries the state.
        if (bridge != null) {
            bridge.emitSystemEvent(locked ? "android:ScreenLocked" : "android:ScreenUnlocked", "{}");
        }
    }

    private void emitTheme() {
        try {
            int mode = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
            JSONObject o = new JSONObject();
            // "isDarkMode" matches the context key the desktop platforms use.
            o.put("isDarkMode", mode == Configuration.UI_MODE_NIGHT_YES);
            if (bridge != null) bridge.emitSystemEvent("android:ThemeChanged", o.toString());
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        // Fires for light/dark switches because the manifest lists uiMode in
        // android:configChanges (otherwise the activity would be recreated).
        emitTheme();
    }

    @Override
    protected void onStart() {
        super.onStart();
        // Battery: only monitor system events while the app is visible.
        if (!systemReceiversRegistered) {
            registerSystemEventReceivers();
            systemReceiversRegistered = true;
        }
        if (bridge != null) {
            bridge.onStart();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (bridge != null) {
            bridge.onResume();
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        resetExitConfirmation();
        if (bridge != null) {
            bridge.onPause();
        }
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (systemReceiversRegistered) {
            unregisterSystemEventReceivers();
            systemReceiversRegistered = false;
        }
        if (bridge != null) {
            bridge.onStop();
        }
    }

    @Override
    public void onLowMemory() {
        super.onLowMemory();
        if (bridge != null) {
            bridge.onLowMemory();
        }
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        resetExitConfirmation();
        unregisterSystemEventReceivers();
        if (printWebView != null) {
            printWebView.destroy();
            printWebView = null;
        }
        if (bridge != null) {
            bridge.shutdown();
            bridge = null;
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
    }

    @SuppressWarnings("deprecation")
    private void disableWebViewForceDark(@Nullable WebView targetWebView, WebSettings settings) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && targetWebView != null) {
                targetWebView.setForceDarkAllowed(false);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
                    WebSettingsCompat.setAlgorithmicDarkeningAllowed(settings, false);
                }
            } else if (WebViewFeature.isFeatureSupported(WebViewFeature.FORCE_DARK)) {
                WebSettingsCompat.setForceDark(settings, WebSettingsCompat.FORCE_DARK_OFF);
            }
        } catch (Throwable t) {
            Log.w(TAG, "Failed to disable WebView Force Dark", t);
        }
    }

    private void applyPersistedThemeOnStartup() {
        try {
            android.content.SharedPreferences prefs =
                    getSharedPreferences(PREFS_THEME_NAME, Context.MODE_PRIVATE);
            String mode = prefs.getString(PREF_THEME_MODE, "system");
            String resolved = prefs.getString(PREF_RESOLVED_THEME, null);

            if ("light".equalsIgnoreCase(mode)) {
                AppCompatDelegate.setDefaultNightMode(AppCompatDelegate.MODE_NIGHT_NO);
                resolved = "light";
            } else if ("dark".equalsIgnoreCase(mode)) {
                AppCompatDelegate.setDefaultNightMode(AppCompatDelegate.MODE_NIGHT_YES);
                resolved = "dark";
            } else {
                AppCompatDelegate.setDefaultNightMode(AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM);
                if (resolved == null) {
                    int uiMode = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
                    resolved = (uiMode == Configuration.UI_MODE_NIGHT_YES) ? "dark" : "light";
                }
            }
            applyNativeSystemTheme(resolved, mode);
        } catch (Exception e) {
            Log.w(TAG, "Failed to apply persisted startup theme", e);
        }
    }

    /**
     * Synchronize Android system bar colors, icon contrast, and AppCompat night
     * mode with Lumark's resolved theme ("light" or "dark") and preference mode.
     */
    private void applyNativeSystemTheme(@Nullable String resolvedTheme) {
        applyNativeSystemTheme(resolvedTheme, null);
    }

    private void applyNativeSystemTheme(@Nullable String resolvedTheme, @Nullable String themeMode) {
        final boolean isLight = "light".equalsIgnoreCase(resolvedTheme);
        final int barColor = isLight ? Color.parseColor("#F2F1EC") : Color.parseColor("#242320");
        final int bgColor = isLight ? Color.parseColor("#F7F3EB") : Color.parseColor("#1C1B18");

        try {
            android.content.SharedPreferences.Editor ed =
                    getSharedPreferences(PREFS_THEME_NAME, Context.MODE_PRIVATE).edit();
            ed.putString(PREF_RESOLVED_THEME, isLight ? "light" : "dark");
            if (themeMode != null && ("light".equals(themeMode) || "dark".equals(themeMode) || "system".equals(themeMode))) {
                ed.putString(PREF_THEME_MODE, themeMode);
            }
            ed.apply();
        } catch (Exception ignored) {
        }

        runOnUiThread(() -> {
            try {
                if ("light".equalsIgnoreCase(themeMode)) {
                    AppCompatDelegate.setDefaultNightMode(AppCompatDelegate.MODE_NIGHT_NO);
                } else if ("dark".equalsIgnoreCase(themeMode)) {
                    AppCompatDelegate.setDefaultNightMode(AppCompatDelegate.MODE_NIGHT_YES);
                } else if ("system".equalsIgnoreCase(themeMode)) {
                    AppCompatDelegate.setDefaultNightMode(AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM);
                }

                getWindow().setStatusBarColor(barColor);
                getWindow().setNavigationBarColor(bgColor);
                getWindow().setBackgroundDrawable(new ColorDrawable(bgColor));

                WindowInsetsControllerCompat controller =
                        new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());
                controller.setAppearanceLightStatusBars(isLight);
                controller.setAppearanceLightNavigationBars(isLight);

                if (webView != null) {
                    webView.setBackgroundColor(bgColor);
                    disableWebViewForceDark(webView, webView.getSettings());
                }
            } catch (Exception e) {
                Log.w(TAG, "Failed to apply native system theme", e);
            }
        });
    }

    /**
     * Print the currently rendered active WebView directly via Android's
     * PrintManager so rendered Markdown, KaTeX, Mermaid, Shiki, and local
     * images print identically to what the user sees, governed by @media print.
     * Never destroys or replaces the active WebView.
     */
    private void startActiveWebViewPrint(@Nullable String jobName) {
        final String safeJobName = (jobName == null || jobName.trim().isEmpty())
                ? "Lumark Document"
                : jobName.trim();

        runOnUiThread(() -> {
            try {
                if (isFinishing() || isDestroyed()) {
                    return;
                }
                if (webView == null) {
                    emitOpenDocumentError("Document view is not ready for printing.");
                    return;
                }
                PrintManager printManager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                if (printManager == null) {
                    Toast.makeText(this, "Printing is not available on this device.", Toast.LENGTH_SHORT).show();
                    emitOpenDocumentError("Printing is not available on this device.");
                    return;
                }
                Log.i(TAG, "Starting native Android print job: " + safeJobName);
                disableWebViewForceDark(webView, webView.getSettings());
                PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter(safeJobName);
                printManager.print(
                        safeJobName,
                        adapter,
                        new PrintAttributes.Builder().build()
                );
            } catch (Exception e) {
                Log.e(TAG, "Failed to start active WebView print job", e);
                Toast.makeText(this, "Unable to open print dialog on this device.", Toast.LENGTH_SHORT).show();
                emitOpenDocumentError("Unable to open print dialog on this device.");
            }
        });
    }

    /**
     * Fallback print path using an off-screen WebView if needed.
     */
    @SuppressLint("SetJavaScriptEnabled")
    private void startPrintJob(@Nullable String jobName, @Nullable String htmlContent) {
        final String safeJobName = (jobName == null || jobName.trim().isEmpty())
                ? "Lumark Document"
                : jobName.trim();
        final String safeHtml = htmlContent == null ? "" : htmlContent;

        runOnUiThread(() -> {
            try {
                PrintManager printManager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                if (printManager == null) {
                    emitOpenDocumentError("Printing is not available on this device.");
                    return;
                }

                if (printWebView != null) {
                    printWebView.destroy();
                    printWebView = null;
                }

                WebView wv = new WebView(this);
                WebSettings s = wv.getSettings();
                s.setJavaScriptEnabled(false);
                s.setAllowFileAccess(false);
                s.setAllowContentAccess(false);
                s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
                disableWebViewForceDark(wv, s);

                wv.setWebViewClient(new WebViewClient() {
                    @Nullable
                    @Override
                    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                        if (request.getUrl().getHost() != null
                                && request.getUrl().getHost().equals(WAILS_HOST)
                                && assetLoader != null) {
                            String path = request.getUrl().getPath();
                            if (path != null && path.startsWith("/__capture__/")) {
                                return serveCaptureFile(path.substring("/__capture__/".length()), request);
                            }
                            return assetLoader.shouldInterceptRequest(request.getUrl());
                        }
                        return super.shouldInterceptRequest(view, request);
                    }

                    @Override
                    public void onPageFinished(WebView view, String url) {
                        try {
                            PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(safeJobName);
                            printManager.print(
                                    safeJobName,
                                    adapter,
                                    new PrintAttributes.Builder().build()
                            );
                        } catch (Exception e) {
                            Log.e(TAG, "Failed to start Android print job", e);
                            emitOpenDocumentError("Unable to open print dialog on this device.");
                        }
                    }
                });

                printWebView = wv;
                wv.loadDataWithBaseURL(
                        WAILS_SCHEME + "://" + WAILS_HOST + "/",
                        safeHtml,
                        "text/html",
                        "UTF-8",
                        null
                );
            } catch (Exception e) {
                Log.e(TAG, "startPrintJob failed", e);
                emitOpenDocumentError("Unable to prepare document for printing.");
            }
        });
    }

    /**
     * Narrowly scoped JS bridge for Lumark Android-native integrations.
     */
    private final class LumarkAndroidBridge {
        @JavascriptInterface
        public void setSystemTheme(String resolvedTheme) {
            applyNativeSystemTheme(resolvedTheme, null);
        }

        @JavascriptInterface
        public void setSystemThemeWithMode(String resolvedTheme, String themeMode) {
            applyNativeSystemTheme(resolvedTheme, themeMode);
        }

        @JavascriptInterface
        public void printActiveDocument(String jobName) {
            startActiveWebViewPrint(jobName);
        }

        @JavascriptInterface
        public void printDocument(String jobName, String htmlContent) {
            startPrintJob(jobName, htmlContent);
        }

        @JavascriptInterface
        public void setExitConfirmMessage(String message) {
            exitConfirmMessageOverride = (message != null && !message.trim().isEmpty())
                    ? message.trim()
                    : null;
        }
    }

    private void setupBackPressedHandler() {
        backPressedCallback = new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                dispatchAndroidBack();
            }
        };
        getOnBackPressedDispatcher().addCallback(this, backPressedCallback);
    }

    /**
     * Deterministic Back dispatch:
     * - Never interprets a missing JS response, error, or unmounted page as
     *   permission to finish the Activity.
     * - Only allows normal Android root Back exit when JS explicitly returns
     *   "exit" (meaning Home is active with no open overlays).
     * - Uses a monotonic sequence counter so stale async callbacks are ignored.
     */
    private void dispatchAndroidBack() {
        if (bypassBackGuard || webView == null) {
            bypassBackGuard = false;
            performDefaultSystemBack();
            return;
        }
        if (!pageReady) {
            if (DEBUG) Log.d(TAG, "Ignoring Back press before WebView page is ready");
            return;
        }

        final int requestSeq = ++backRequestSeq;
        webView.evaluateJavascript(
                "(function(){"
                        + "try {"
                        + "  if (typeof window.__lumarkHandleBackAction === 'function') {"
                        + "    return window.__lumarkHandleBackAction();"
                        + "  }"
                        + "  return 'handled';"
                        + "} catch (e) { return 'handled'; }"
                        + "})()",
                value -> {
                    if (requestSeq != backRequestSeq) {
                        return;
                    }
                    // evaluateJavascript JSON-encodes string returns (e.g. "\"exit\"").
                    boolean shouldExit = "\"exit\"".equals(value);
                    runOnUiThread(() -> {
                        if (requestSeq != backRequestSeq) {
                            return;
                        }
                        if (!shouldExit) {
                            resetExitConfirmation();
                            return;
                        }
                        handleDoubleBackExit();
                    });
                }
        );
    }

    /**
     * Standard Android double-Back confirmation at root Home.
     * - First Back press consumes the event and shows a Persian Toast.
     * - Second Back press within 2 seconds performs normal Android root exit.
     */
    private void handleDoubleBackExit() {
        long now = SystemClock.elapsedRealtime();
        if (lastRootBackPressMs > 0L && (now - lastRootBackPressMs) <= DOUBLE_BACK_EXIT_WINDOW_MS) {
            resetExitConfirmation();
            performDefaultSystemBack();
            return;
        }
        lastRootBackPressMs = now;
        if (exitToast != null) {
            exitToast.cancel();
        }
        String message = exitConfirmMessageOverride != null
                ? exitConfirmMessageOverride
                : getString(R.string.exit_confirm_message);
        exitToast = Toast.makeText(this, message, Toast.LENGTH_SHORT);
        exitToast.show();
    }

    private void resetExitConfirmation() {
        lastRootBackPressMs = 0L;
        if (exitToast != null) {
            exitToast.cancel();
            exitToast = null;
        }
    }

    private void performDefaultSystemBack() {
        if (backPressedCallback != null) {
            backPressedCallback.setEnabled(false);
            try {
                getOnBackPressedDispatcher().onBackPressed();
            } finally {
                backPressedCallback.setEnabled(true);
            }
        }
    }
}
