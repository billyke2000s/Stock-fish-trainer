package uk.trainer;

import android.app.Activity;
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
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class LocalTaunts {
    private static final String MODEL_URL = "https://huggingface.co/bartowski/google_gemma-3-1b-it-GGUF/resolve/"
            + "fd9cc90e35ad30626265b03534320330c830bd80/google_gemma-3-1b-it-Q4_K_M.gguf";
    private static final String MODEL_SHA256 = "12bf0fff8815d5f73a3c9b586bd8fee8e7b248c935de70dec367679873d0f29d";
    private static final long MODEL_BYTES = 806058496;

    private final Activity activity;
    private final WebView webView;
    private static final String[][] MODELS = {
        {"standard","bartowski/google_gemma-3-1b-it-GGUF","google_gemma-3-1b-it-Q4_K_M.gguf"},
        {"abliterated","bartowski/huihui-ai_gemma-3-1b-it-abliterated-GGUF","gemma-3-1b-it-abliterated-Q4_K_M.gguf"},
        {"heretic","saidutta69/gemma-3-1b-it-heretic","gemma-3-1b-it-heretic-Q4_K_M.gguf"},
        {"heretic-abliterated","mradermacher/gemma-3-1b-it-heretic-abliterated-uncensored-GGUF","gemma-3-1b-it-heretic-abliterated-uncensored.Q4_K_M.gguf"},
        {"heretic-extreme","mradermacher/gemma-3-1b-it-heretic-extreme-uncensored-abliterated-GGUF","gemma-3-1b-it-heretic-extreme-uncensored-abliterated.Q4_K_M.gguf"},
        {"llama-roleplay","mradermacher/Llama3.2-1B-RolePlaying-Full-GGUF","Llama3.2-1B-RolePlaying-Full.Q4_K_M.gguf"},
        {"llama-uncensored","tensorblock/llama3.2-1b-Uncensored-GGUF","llama3.2-1b-Uncensored-Q4_K_M.gguf"}
    };
    private volatile String selected = "standard";
    private volatile File modelFile;
    private String[] entry(String id) { for(String[] m:MODELS) if(m[0].equals(id)) return m; return null; }
    private File file(String id) { return new File(activity.getNoBackupFilesDir(), id.equals("standard")?"gemma3-1b-it-q4.gguf":"dialogue-"+id+".gguf"); }
    @JavascriptInterface public String selectedModel(){return selected;}
    @JavascriptInterface public boolean installed(String id){return entry(id)!=null && valid(file(id),id);}
    private boolean valid(File f,String id){return id.equals("standard")?f.length()==MODEL_BYTES:f.isFile()&&f.length()>0&&f.length()<1000000000L;}
    @JavascriptInterface public void selectModel(String id){
        activity.runOnUiThread(()->{
            if(closed||downloading||entry(id)==null||id.equals(selected))return;
            active=false;pendingPrompt=null;selected=id;modelFile=file(id);
            activity.getPreferences(0).edit().putString("dialogueModel",id).apply();
            worker.execute(this::unload);
            status(state(),0);
        });
    }
    @JavascriptInterface public void deleteModel(String id){
        activity.runOnUiThread(()->{
            if(closed||downloading||entry(id)==null||id.equals(selected))return;
            file(id).delete();
            status(state(),0);
        });
    }
    private final boolean supported;
    private final ExecutorService worker = Executors.newSingleThreadExecutor(task -> new Thread(() -> {
        Process.setThreadPriority(Process.THREAD_PRIORITY_DEFAULT);
        task.run();
    }, "Chess dialogue"));

    private volatile boolean closed;
    private volatile boolean downloading;
    private boolean active;
    private boolean generating;
    private int pendingRequest;
    private String pendingPrompt;
    private long handle; // Accessed only on worker.

    LocalTaunts(Activity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
        selected=activity.getPreferences(0).getString("dialogueModel","standard");
        if(entry(selected)==null)selected="standard";
        modelFile=file(selected);
        supported = loadLibrary();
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
        return valid(modelFile,selected) ? "installed" : "missing";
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
        String id=selected;
        long bytes=MODEL_BYTES;
        String hash=MODEL_SHA256, url=MODEL_URL;
        if(!id.equals("standard")){
            String[] m=entry(id);
            HttpURLConnection meta=(HttpURLConnection)new URL("https://huggingface.co/api/models/"+m[1]+"/tree/main").openConnection();
            meta.setConnectTimeout(15000);meta.setReadTimeout(20000);
            try(InputStream input=meta.getInputStream()){
                java.io.ByteArrayOutputStream data=new java.io.ByteArrayOutputStream();
                byte[] buf=new byte[8192];int n;
                while((n=input.read(buf))!=-1){data.write(buf,0,n);if(data.size()>2000000)throw new IOException("Metadata too large");}
                org.json.JSONArray entries=new org.json.JSONArray(data.toString("UTF-8"));
                JSONObject found=null;
                for(int i=0;i<entries.length();i++){JSONObject e=entries.getJSONObject(i);if(m[2].equals(e.optString("path")))found=e;}
                if(found==null)throw new IOException("Model file not found");
                bytes=found.getLong("size");hash=found.getJSONObject("lfs").getString("oid");
                if(bytes<=0||bytes>=1000000000L||!hash.matches("[a-fA-F0-9]{64}"))throw new IOException("Invalid model metadata or exceeds 1 GB");
                url="https://huggingface.co/"+m[1]+"/resolve/main/"+m[2];
            }finally{meta.disconnect();}
        }
        File temporary = File.createTempFile("dialogue-", ".part", activity.getNoBackupFilesDir());
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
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
                    if (closed || count > bytes) throw new IOException("Model download stopped");
                    digest.update(buffer, 0, read);
                    output.write(buffer, 0, read);
                    int percent = (int) (100 * count / bytes);
                    if (percent >= previousPercent + 5) {
                        previousPercent = percent;
                        status("downloading", percent);
                    }
                }
            }
            byte[] expected = new byte[32];
            for (int i = 0; i < expected.length; i++) {
                expected[i] = (byte) Integer.parseInt(hash.substring(i * 2, i * 2 + 2), 16);
            }
            if (count != bytes || !Arrays.equals(digest.digest(), expected)) throw new IOException("Model checksum failed");
            if (!temporary.renameTo(modelFile)) throw new IOException("Model could not be saved");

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
                pendingPrompt = null;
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
            pendingRequest = request;
            pendingPrompt = prompt;
            generatePending();
        });
    }

    private void generatePending() {
        if (generating || pendingPrompt == null) return;
        int request = pendingRequest;
        String prompt = pendingPrompt;
        pendingPrompt = null;
        generating = true;
        worker.execute(() -> {
            byte[] result = closed || handle == 0 ? null : generate(handle, prompt.getBytes(StandardCharsets.UTF_8));
            String text = result == null ? "" : new String(result, StandardCharsets.UTF_8).trim();
            activity.runOnUiThread(() -> {
                generating = false;
                if (closed || !active) return;
                {
                    webView.evaluateJavascript("window.localTauntReply(" + request + "," + JSONObject.quote(text) + ")", null);
                }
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
