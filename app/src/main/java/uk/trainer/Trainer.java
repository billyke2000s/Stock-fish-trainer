package uk.trainer;

import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.webkit.JavascriptInterface;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import android.os.Build;
import android.content.res.Configuration;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.*;
import java.io.IOException;

public class Trainer extends Activity {
    private static final int SAVE_PGN_REQUEST=203;
    private String pendingPgn;
    private WebView chessView;
    private LocalTaunts localTaunts;
    public class ExportBridge {
        @JavascriptInterface public void savePgn(String pgn) {
            runOnUiThread(() -> {
                if(pgn==null || pgn.trim().isEmpty()){notifyExport(false,"No moves to export");return;}
                pendingPgn=pgn;
                Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("application/x-chess-pgn");
                intent.putExtra(Intent.EXTRA_TITLE,"chess-studio-game.pgn");
                try{startActivityForResult(intent,SAVE_PGN_REQUEST);}catch(Exception e){pendingPgn=null;notifyExport(false,"Could not open file picker");}
            });
        }
    }
    private void notifyExport(boolean ok,String message){
        if(chessView!=null)chessView.evaluateJavascript("window.pgnExportResult && window.pgnExportResult("+ok+","+org.json.JSONObject.quote(message)+")",null);
    }
    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data){
        super.onActivityResult(requestCode,resultCode,data);
        if(requestCode!=SAVE_PGN_REQUEST)return;
        String pgn=pendingPgn;pendingPgn=null;
        if(resultCode!=RESULT_OK || data==null || data.getData()==null){notifyExport(false,"Export cancelled");return;}
        try(OutputStream stream=getContentResolver().openOutputStream(data.getData())){
            if(stream==null)throw new IOException("Cannot open destination");
            stream.write(pgn.getBytes(StandardCharsets.UTF_8));
            stream.flush();notifyExport(true,"PGN saved successfully");
        }catch(Exception e){notifyExport(false,"Unable to save PGN: "+e.getMessage());}
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        WebView view = new WebView(this);
        chessView=view;
        localTaunts = new LocalTaunts(this, view);
        view.addJavascriptInterface(localTaunts, "AndroidTaunts");
        view.addJavascriptInterface(new ExportBridge(),"AndroidPgn");
        android.widget.FrameLayout frame = new android.widget.FrameLayout(this);
        frame.setBackgroundColor(0xff101a17);
        view.setBackgroundColor(0xff101a17);
        frame.addView(view);
        frame.setOnApplyWindowInsetsListener(new android.view.View.OnApplyWindowInsetsListener() {
            @Override public android.view.WindowInsets onApplyWindowInsets(android.view.View root, android.view.WindowInsets insets) {
            root.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
            }
        });
        getWindow().getDecorView().setSystemUiVisibility(0);
        getWindow().setStatusBarColor(0xff101a17);
        getWindow().setNavigationBarColor(0xff101a17);
        view.getSettings().setJavaScriptEnabled(true);
        view.getSettings().setDomStorageEnabled(true);
        view.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                String path = r.getUrl().getPath();
                if ("trainer.invalid".equals(r.getUrl().getHost()) && path != null && path.matches("/[a-z.]+")) {
                    try {
                        String mime = path.endsWith(".webp") ? "image/webp" : path.endsWith(".ogg") ? "audio/ogg"
                                : path.endsWith(".js") || path.endsWith(".mjs") ? "application/javascript" : path.endsWith(".css") ? "text/css"
                                : path.endsWith(".wasm") ? "application/wasm" : path.endsWith(".onnx") ? "application/octet-stream" : "text/html";
                        boolean text = mime.startsWith("text/") || mime.equals("application/javascript");
                        return new WebResourceResponse(mime, text ? "UTF-8" : null, getAssets().open(path.substring(1)));
                    } catch (IOException ignored) {}
                }
                return new WebResourceResponse("text/plain", "UTF-8", null);
            }
        });
        setContentView(frame);
        updateSystemBars();
        view.loadUrl("https://trainer.invalid/index.html");
    }

    @Override protected void onDestroy() {
        if (localTaunts != null) localTaunts.close();
        super.onDestroy();
    }

    // Reclaim the status/navigation bars for the board in landscape.
    // A swipe from the edge temporarily reveals the Android controls.
    private void updateSystemBars() {
        boolean landscape = getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                if (landscape) controller.hide(WindowInsets.Type.systemBars());
                else controller.show(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(landscape
                    ? View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    : 0);
        }
    }

    @Override public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        updateSystemBars();
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) updateSystemBars();
    }
}
