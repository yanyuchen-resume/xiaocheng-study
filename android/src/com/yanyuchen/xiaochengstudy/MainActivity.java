package com.yanyuchen.xiaochengstudy;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

public class MainActivity extends Activity {
    static final String ORIGIN = "https://kecheng.yycos.com.cn";
    private static final String PREFIX = ORIGIN + "/__study_bundle/";
    private static final String HOME = PREFIX + "index.html";
    private static final int OPEN = 1001;
    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private ExportPort exports;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().setStatusBarColor(Color.parseColor("#223328"));
        getWindow().setNavigationBarColor(Color.parseColor("#223328"));
        web = new WebView(this);
        setContentView(web);
        WebView.setWebContentsDebuggingEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                String raw = u.toString();
                if (raw.startsWith(PREFIX) && "GET".equals(r.getMethod())) {
                    String file = raw.substring(PREFIX.length());
                    if (file.matches("(assets/)?[a-zA-Z0-9_.-]+") && !file.contains("..")) {
                        try {
                            return new WebResourceResponse(mime(file), null, 200, "OK",
                                Collections.singletonMap("Cache-Control", "no-store"), getAssets().open(file));
                        } catch (IOException ignored) { return denied(); }
                    }
                }
                if (r.isForMainFrame() || !"https".equals(u.getScheme())
                        || "kecheng.yycos.com.cn".equalsIgnoreCase(u.getHost())) return denied();
                return null; // Cross-origin HTTPS fetch remains subject to CSP and CORS.
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (r.isForMainFrame() && HOME.equals(u.toString())) return false;
                if (r.isForMainFrame() && r.hasGesture() && "https".equals(u.getScheme())
                        && u.getHost()!=null && u.getUserInfo()==null && !r.isRedirect()) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE));
                    } catch (RuntimeException ex) { notice("未找到可打开链接的浏览器"); }
                }
                return true;
            }
            @Override public void onPageStarted(WebView v,String url,android.graphics.Bitmap icon) {
                if (exports != null) { exports.close(); exports = null; }
                if (!HOME.equals(url)) v.stopLoading();
            }
            @Override public void onPageFinished(WebView v, String url) {
                if (!HOME.equals(url) || !HOME.equals(v.getUrl()) || exports!=null) return;
                WebMessagePort[] pair = v.createWebMessageChannel();
                exports = new ExportPort(MainActivity.this, pair[0]);
                v.postWebMessage(new WebMessage("study-export-v1",new WebMessagePort[]{pair[1]}),
                                 Uri.parse(ORIGIN));
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (!HOME.equals(v.getUrl()) || chooser!=null || params.getMode()!=FileChooserParams.MODE_OPEN) {
                    callback.onReceiveValue(null);
                    return true;
                }
                chooser=callback;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), OPEN);
                } catch (RuntimeException e) {
                    finishOpen(null);
                    notice("无法打开系统文件选择器");
                }
                return true;
            }
            @Override public boolean onConsoleMessage(ConsoleMessage ignored) { return true; }
        });
        web.loadUrl(HOME);
    }

    private static String mime(String name) {
        if (name.endsWith(".js") || name.endsWith(".mjs")) return "text/javascript";
        if (name.endsWith(".html")) return "text/html";
        if (name.endsWith(".css")) return "text/css";
        if (name.endsWith(".svg")) return "image/svg+xml";
        if (name.endsWith(".png")) return "image/png";
        if (name.endsWith(".webmanifest")) return "application/manifest+json";
        return "application/octet-stream";
    }
    private static WebResourceResponse denied() {
        return new WebResourceResponse("text/plain","UTF-8",403,"Denied",
            Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
    }
    void notice(String text) { Toast.makeText(this,text,Toast.LENGTH_LONG).show(); }
    private void finishOpen(Uri uri) {
        ValueCallback<Uri[]> cb=chooser;
        chooser=null;
        if (cb!=null) cb.onReceiveValue(uri==null?null:new Uri[]{uri});
    }
    @Override protected void onActivityResult(int req,int result,Intent data) {
        super.onActivityResult(req,result,data);
        Uri u=result==RESULT_OK && data!=null?data.getData():null;
        if (u!=null && (!"content".equals(u.getScheme()) || u.getAuthority()==null)) u=null;
        if (req==OPEN) finishOpen(u);
        else if (req==ExportPort.CREATE && exports!=null) exports.chosen(u);
    }
    private void fallbackBack() {
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
    @Override public void onBackPressed(){
        if (!HOME.equals(web.getUrl())) { fallbackBack(); return; }
        // Fixed command on the bundled document only. No native object exposed to JS.
        web.evaluateJavascript("(function(){var d=document.querySelector('dialog[open]');"
            + "if(d){d.dispatchEvent(new Event('cancel',{cancelable:true}));return true;}"
            + "return !window.dispatchEvent(new Event('study-back',{cancelable:true}));})()",
            handled -> { if (!isFinishing() && !isDestroyed() && !"true".equals(handled)) fallbackBack(); });
    }
    @Override protected void onDestroy(){
        finishOpen(null);
        if(exports!=null) exports.close();
        if(web!=null) web.destroy();
        super.onDestroy();
    }
}
