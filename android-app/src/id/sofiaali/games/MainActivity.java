package id.sofiaali.games;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.AssetFileDescriptor;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/** Offline, local-only game shell. No bridge, internet permission, or device-data access. */
public final class MainActivity extends Activity {
    static final String ORIGIN = "https://appassets.androidplatform.net";
    static final String HOST = "appassets.androidplatform.net";
    static final String ONLINE = "https://adduranil-beep.github.io/";
    private WebView game;
    private String current;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        immersive();
        if (saved != null) {
            String previous = saved.getString("screen");
            if (local(Uri.parse(previous == null ? "" : previous))) { launch(previous); return; }
        }
        home();
    }
    @Override public void onWindowFocusChanged(boolean focus) { super.onWindowFocusChanged(focus); if (focus) immersive(); }
    @Override public void onConfigurationChanged(Configuration c) { super.onConfigurationChanged(c); immersive(); }
    @Override protected void onSaveInstanceState(Bundle out) { if (current != null) out.putString("screen", current); super.onSaveInstanceState(out); }

    private void immersive() {
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController insets = getWindow().getInsetsController();
            if (insets != null) {
                insets.hide(WindowInsets.Type.systemBars());
                insets.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else getWindow().getDecorView().setSystemUiVisibility(5894);
    }
    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private GradientDrawable paint(int start, int end, int corner) {
        GradientDrawable bg = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{start,end});
        bg.setCornerRadius(dp(corner)); return bg;
    }
    private TextView label(String s, int size, int color, int style) {
        TextView t = new TextView(this); t.setText(s); t.setTextColor(color); t.setTextSize(size);
        t.setTypeface(Typeface.DEFAULT,style); t.setGravity(Gravity.CENTER); return t;
    }
    private Button card(String text, int base, View.OnClickListener click) {
        Button b = new Button(this); b.setAllCaps(false); b.setText(text); b.setTextSize(19);
        b.setTextColor(Color.WHITE); b.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        b.setPadding(dp(14),dp(10),dp(14),dp(10)); b.setMinHeight(dp(64));
        b.setBackground(paint(base,0xff22365a,19)); b.setOnClickListener(click); return b;
    }
    private void add(LinearLayout v, View child, int margin) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1,-2);
        p.setMargins(0,dp(margin),0,0); v.addView(child,p);
    }
    private void home() {
        if (game != null) {game.stopLoading();game.destroy();game=null;}
        current = null;
        ScrollView scroll = new ScrollView(this);scroll.setFillViewport(true);
        scroll.setBackground(paint(0xff101a35,0xff314d81,0));
        LinearLayout content = new LinearLayout(this);content.setOrientation(LinearLayout.VERTICAL);
        content.setGravity(Gravity.CENTER);int h=dp(20);content.setPadding(h,h,h,h);
        scroll.addView(content,new ScrollView.LayoutParams(-1,-2));
        add(content,label("✦  PETUALANGAN KELUARGA  ✦",12,0xffffd98e,Typeface.BOLD),0);
        add(content,label("Sofia & Ali",36,0xfffff3d1,Typeface.BOLD),8);
        add(content,label("Dua dunia, satu petualangan!",17,0xffe0eafa,Typeface.NORMAL),4);
        add(content,card("🌟  Petualangan Super\n30 level • platformer",0xff265b8c,new View.OnClickListener(){public void onClick(View v){launch(ORIGIN+"/");}}),20);
        add(content,card("⚔  Legenda Kakak & Adik\n20 level • RPG",0xff7350a2,new View.OnClickListener(){public void onClick(View v){launch(ORIGIN+"/legenda/");}}),12);
        add(content,label("Main sendiri tanpa internet. Progres tersimpan di aplikasi ini.",13,0xffd2e3ff,Typeface.NORMAL),14);
        add(content,card("🌐  Buka versi web online",0xff3a776d,new View.OnClickListener(){public void onClick(View v){openOnline();}}),12);
        add(content,label("Versi web membuka browser, bukan ruang permainan offline.",12,0xffd2e3ff,Typeface.NORMAL),6);
        setContentView(scroll); immersive();
    }
    private void openOnline() {
        try { startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(ONLINE))); }
        catch(ActivityNotFoundException e){Toast.makeText(this,"Browser belum tersedia.",Toast.LENGTH_SHORT).show();}
    }
    static boolean local(Uri uri) {
        return "https".equalsIgnoreCase(uri.getScheme()) && HOST.equalsIgnoreCase(uri.getHost()) &&
               (uri.getPort()==-1||uri.getPort()==443) && uri.getUserInfo()==null;
    }
    static String assetPath(Uri uri) {
        if (!local(uri)) return null;
        String path = uri.getPath(); if(path==null || path.isEmpty() || path.equals("/")) return "web/index.html";
        if(path.equals("/legenda")||path.equals("/legenda/")) return "web/legenda/index.html";
        if (path.equals("/index.html") || path.equals("/legenda/index.html") ||
            path.equals("/legenda/three.min.js") || path.equals("/tumbuhlah.mp3")) return "web"+path;
        if(path.matches("/alb/n(?:0[1-9]|1[0-7])\\.webp")) return "web"+path;
        return null;
    }
    static String mime(String path) {
        if(path.endsWith(".html"))return "text/html";
        if(path.endsWith(".js"))return "application/javascript";
        if(path.endsWith(".webp"))return "image/webp";
        if(path.endsWith(".mp3"))return "audio/mpeg";
        return "application/octet-stream";
    }
    static WebResourceResponse failure(int status, String reason) {
        return new WebResourceResponse("text/plain","UTF-8",status,reason,
            new HashMap<String,String>(),new ByteArrayInputStream(new byte[0]));
    }
    private WebResourceResponse serve(WebResourceRequest request) {
        String path=assetPath(request.getUrl());
        if(path==null)return failure(404,"Not Found");
        String kind=mime(path);
        Map<String,String> hdr = new HashMap<>(); hdr.put("Cache-Control","no-store");hdr.put("X-Content-Type-Options","nosniff");
        try{
            if(path.endsWith(".mp3")){
                // The bundled, user-provided audio asset supports seekable media requests.
                final AssetFileDescriptor fd = getAssets().openFd(path);
                final long total=fd.getLength();
                final InputStream stream=fd.createInputStream();
                hdr.put("Accept-Ranges","bytes");
                String range=request.getRequestHeaders().get("Range");
                if(range==null)range=request.getRequestHeaders().get("range");
                if(range!=null&&range.startsWith("bytes=")){
                    String[] r=range.substring(6).split("-",2);
                    long start, end;
                    try{
                        if(r.length!=2)throw new IllegalArgumentException();
                        if(r[0].isEmpty()){long suffix=Long.parseLong(r[1]);if(suffix<=0)throw new IllegalArgumentException();start=Math.max(0,total-suffix);end=total-1;}
                        else { start=Long.parseLong(r[0]);end=r[1].isEmpty()?total-1:Math.min(total-1,Long.parseLong(r[1])); }
                        if(start<0||end<start||start>=total)throw new IllegalArgumentException();
                    }catch(RuntimeException e){stream.close();hdr.put("Content-Range","bytes */"+total);return new WebResourceResponse(kind,null,416,"Range Not Satisfiable",hdr,new ByteArrayInputStream(new byte[0]));}
                    long remain=start;while(remain>0){long skipped=stream.skip(remain);if(skipped<=0){if(stream.read()<0)throw new IOException("media seek");skipped=1;}remain-=skipped;}
                    final long count=end-start+1;hdr.put("Content-Range","bytes "+start+"-"+end+"/"+total);hdr.put("Content-Length",Long.toString(count));
                    return new WebResourceResponse(kind,null,206,"Partial Content",hdr,new BoundedStream(stream,count));
                }
                hdr.put("Content-Length",Long.toString(total));
                return new WebResourceResponse(kind,null,200,"OK",hdr,stream);
            }
            return new WebResourceResponse(kind,path.endsWith(".html")||path.endsWith(".js")?"UTF-8":null,200,"OK",hdr,getAssets().open(path));
        }catch(IOException e){return failure(404,"Not Found");}
    }
    static final class BoundedStream extends InputStream {
        private final InputStream in;private long remaining;
        BoundedStream(InputStream in,long remaining){this.in=in;this.remaining=remaining;}
        @Override public int read() throws IOException {if(remaining<=0)return -1;int r=in.read();if(r>=0)remaining--;return r;}
        @Override public int read(byte[] b,int off,int len)throws IOException{if(len==0)return 0;if(remaining<=0)return -1;int n=in.read(b,off,(int)Math.min(len,remaining));if(n>0)remaining-=n;return n;}
        @Override public void close() throws IOException {in.close();}
    }
    private void launch(String url) {
        if(!local(Uri.parse(url)))return;
        if(game!=null){game.destroy();game=null;}
        current=url;game=new WebView(this);game.setBackgroundColor(0xff101a35);
        WebSettings s=game.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(true);s.setBuiltInZoomControls(false);s.setDisplayZoomControls(false);
        game.setWebChromeClient(new WebChromeClient(){@Override public void onPermissionRequest(PermissionRequest req){req.deny();}});
        game.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){return serve(req);}
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){
                Uri uri=req.getUrl();return assetPath(uri)==null || !req.isForMainFrame();
            }
            @Override public void onPageFinished(WebView view,String url){if(local(Uri.parse(url)))current=url;immersive();}
        });
        setContentView(game);game.loadUrl(url);immersive();
    }
    @Override public void onBackPressed() {
        if(game==null){super.onBackPressed();return;}
        new AlertDialog.Builder(this).setTitle("Kembali ke pilihan game?")
            .setMessage("Progres yang sudah tersimpan tetap ada. Selesaikan pertarungan sebelum keluar.")
            .setNegativeButton("Lanjut bermain",null)
            .setPositiveButton("Menu game",new android.content.DialogInterface.OnClickListener(){public void onClick(android.content.DialogInterface d,int w){
                WebView g=game;
                g.evaluateJavascript("try{if(typeof gameSave==='function'&&state!=='title'){gameSave(true)}else if(typeof save==='function'&&state==='map'&&!busy){save()}}catch(e){}",new android.webkit.ValueCallback<String>(){public void onReceiveValue(String ignored){home();}});
            }}).show();
    }
    @Override protected void onPause(){if(game!=null)game.onPause();super.onPause();}
    @Override protected void onResume(){super.onResume();if(game!=null)game.onResume();immersive();}
    @Override protected void onDestroy(){if(game!=null){game.destroy();game=null;}super.onDestroy();}
}
