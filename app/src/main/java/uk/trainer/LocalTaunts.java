package uk.trainer;

import android.app.Activity;
import android.content.Context;
import android.net.ConnectivityManager;
import android.os.Process;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class LocalTaunts {
    private static final String MODEL_URL = "https://huggingface.co/second-state/gemma-3-270m-it-GGUF/resolve/"
            + "933112603635238bee72060998c4c2d1f8b7fefb/gemma-3-270m-it-Q4_K_M.gguf";
    private static final String MODEL_SHA256 = "57bbce8f2095939bde118bafbb65279c6e36ee8bcb09ee258f7f5d6a7b8e7f39";
    private static final long MODEL_BYTES = 253114880L;
    private static final String[] LEGACY_MODEL_FILES = {
        "qwen3-0.6b-q4.gguf",
        "gemma3-1b-it-q4.gguf",
        "dialogue-abliterated.gguf",
        "dialogue-heretic.gguf",
        "dialogue-heretic-abliterated.gguf",
        "dialogue-heretic-extreme.gguf",
        "dialogue-llama-roleplay.gguf",
        "dialogue-llama-uncensored.gguf"
    };

    private final Activity activity;
    private final WebView webView;
    private final File modelFile;
    private final boolean supported;
    private final ExecutorService worker = Executors.newSingleThreadExecutor(task -> new Thread(() -> {
        Process.setThreadPriority(Process.THREAD_PRIORITY_DEFAULT);
        task.run();
    }, "Chess dialogue"));

    private volatile boolean closed;
    private volatile boolean downloading;
    private boolean active;
    private boolean generating;
    private final ArrayDeque<ReplyRequest> pendingReplies = new ArrayDeque<>();

    private static final class ReplyRequest {
        final int id;
        final String prompt;

        ReplyRequest(int id, String prompt) {
            this.id = id;
            this.prompt = prompt;
        }
    }

    private long handle; // Accessed only on worker.

    LocalTaunts(Activity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
        File modelDirectory = activity.getNoBackupFilesDir();
        modelFile = new File(modelDirectory, "gemma3-270m-it-q4.gguf");
        supported = loadLibrary();
        worker.execute(() -> {
            for (String name : LEGACY_MODEL_FILES) {
                new File(modelDirectory, name).delete();
            }
            activity.getPreferences(0).edit().remove("dialogueModel").apply();
        });
    }

    private static boolean loadLibrary() {
        if (!Process.is64Bit()) return false;
        try {
            System.loadLibrary("trainer_taunts");
            return true;
        } catch (UnsatisfiedLinkError e) {
            return false;
        }
    }

    @JavascriptInterface public String state() {
        if (!supported) return "unavailable";
        if (downloading) return "downloading";
        return modelFile.isFile() && modelFile.length() == MODEL_BYTES ? "installed" : "missing";
    }

    /** True when the current connection may cost the player money, such as mobile data. */
    @JavascriptInterface public boolean metered() {
        ConnectivityManager connectivity = (ConnectivityManager) activity.getSystemService(Context.CONNECTIVITY_SERVICE);
        return connectivity == null || connectivity.isActiveNetworkMetered();
    }

    @JavascriptInterface public void download() {
        activity.runOnUiThread(() -> {
            if (closed || !state().equals("missing")) return;
            downloading = true;
            status("downloading", 0);
            worker.execute(() -> {
                String result = "installed";
                try {
                    downloadModel();
                } catch (Exception e) {
                    android.util.Log.w("LocalTaunts", "Model download failed", e);
                    result = "download-error";
                }
                String finished = result;
                activity.runOnUiThread(() -> {
                    downloading = false;
                    status(finished, 0);
                });
            });
        });
    }

    private void downloadModel() throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(MODEL_URL).openConnection();
        File temporary = File.createTempFile("dialogue-", ".part", modelFile.getParentFile());
        try {
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(20000);
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            long count = 0;
            int previousPercent = 0;
            try (InputStream input = connection.getInputStream(); FileOutputStream output = new FileOutputStream(temporary)) {
                byte[] buffer = new byte[65536];
                int read;
                while ((read = input.read(buffer)) != -1) {
                    count += read;
                    if (closed || count > MODEL_BYTES) throw new IOException("Model download stopped");
                    digest.update(buffer, 0, read);
                    output.write(buffer, 0, read);
                    int percent = (int) (100 * count / MODEL_BYTES);
                    if (percent >= previousPercent + 5) {
                        previousPercent = percent;
                        status("downloading", percent);
                    }
                }
            }
            byte[] expected = new byte[32];
            for (int i = 0; i < expected.length; i++) {
                expected[i] = (byte) Integer.parseInt(MODEL_SHA256.substring(i * 2, i * 2 + 2), 16);
            }
            if (count != MODEL_BYTES || !Arrays.equals(digest.digest(), expected)) throw new IOException("Model checksum failed");
            if (closed || !temporary.renameTo(modelFile)) throw new IOException("Model could not be saved");
        } finally {
            connection.disconnect();
            temporary.delete();
        }
    }

    @JavascriptInterface public void enable(boolean enabled) {
        activity.runOnUiThread(() -> {
            if (closed || !supported || enabled == active) return;
            active = enabled && state().equals("installed");
            if (active) {
                worker.execute(this::load);
            } else {
                pendingReplies.clear();
                worker.execute(this::unload);
            }
        });
    }

    private void load() {
        if (closed || handle != 0) return;
        handle = openModel(modelFile.getAbsolutePath());
        if (handle == 0) activity.runOnUiThread(() -> {
            if (active) status("load-error", 0);
        });
    }

    private void unload() {
        if (handle != 0) {
            closeModel(handle);
            handle = 0;
        }
    }

    @JavascriptInterface public void reply(int request, String prompt) {
        if (prompt == null || prompt.length() > 2400) return;
        activity.runOnUiThread(() -> {
            if (closed || !active) return;
            pendingReplies.addLast(new ReplyRequest(request, prompt));
            generatePending();
        });
    }

    @JavascriptInterface public void clearReplies() {
        activity.runOnUiThread(pendingReplies::clear);
    }

    private void generatePending() {
        if (generating || pendingReplies.isEmpty()) return;
        ReplyRequest request = pendingReplies.removeFirst();
        generating = true;
        worker.execute(() -> {
            byte[] result = closed || handle == 0 ? null : generate(handle, request.prompt.getBytes(StandardCharsets.UTF_8));
            String text = result == null ? "" : new String(result, StandardCharsets.UTF_8).trim();
            activity.runOnUiThread(() -> {
                generating = false;
                if (closed || !active) return;
                webView.evaluateJavascript("window.localTauntReply(" + request.id + "," + JSONObject.quote(text) + ")", null);
                generatePending();
            });
        });
    }

    private void status(String state, int progress) {
        activity.runOnUiThread(() -> {
            if (!closed) webView.evaluateJavascript("window.localTauntStatus && window.localTauntStatus("
                    + JSONObject.quote(state) + "," + progress + ")", null);
        });
    }

    void close() {
        closed = true;
        worker.execute(this::unload);
        worker.shutdown();
    }

    private static native long openModel(String path);
    private static native void closeModel(long handle);
    private static native byte[] generate(long handle, byte[] prompt);
}
