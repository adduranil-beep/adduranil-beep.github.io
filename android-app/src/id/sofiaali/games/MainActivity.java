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
import android.os.Handler;
import android.os.Looper;
import android.os.Build;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.os.VibrationAttributes;
import android.media.AudioAttributes;
import android.os.VibrationEffect;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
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
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.File;
import java.io.FileInputStream;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.HashMap;
import java.util.Map;
import java.util.Locale;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;

/** Local game shell. Only fixed Skyways weather and satellite requests may use HTTPS; no bridge or device-data access. */
public final class MainActivity extends Activity {
    static final String ORIGIN = "https://appassets.androidplatform.net";
    static final String HOST = "appassets.androidplatform.net";
    static final String ONLINE = "https://adduranil-beep.github.io/";
    static final String ONLINE_FLIGHT = ONLINE+"flight/";
    private WebView game;
    private volatile String current;
    private volatile boolean hybridSession;
    private volatile boolean cbForeground,cbFocused,cbFlightSession;
    private long lastCbHaptic=-10000,lastTouchHaptic=-10000;
    private volatile TextToSpeech radioTts;
    private volatile boolean radioReady;
    private volatile Voice radioEnglish,radioIndonesian;
    private final AtomicBoolean radioBusy=new AtomicBoolean(false);
    private int radioGeneration;
    // Voice gender is not standardized by Android TTS. Prefer explicit male names
    // when exposed, and use distinct lower-pitched speech profiles in either locale.
    private static int voiceScore(Voice v,String country){
        String name=v.getName().toLowerCase(Locale.ROOT);
        int score=name.matches(".*\\b(male|man|pria|laki|daniel|david|alex|fred|mark|thomas|guy|james|george|andrew|bima|ardi|bagus)\\b.*")?100:0;
        if(name.matches(".*\\b(female|woman|wanita|perempuan)\\b.*"))score-=100;
        return score+(country.equals(v.getLocale().getCountry())?5:0);
    }
    private void initRadio(){
        final int generation=++radioGeneration;
        radioReady=false;
        try{
            radioTts=new TextToSpeech(this,new TextToSpeech.OnInitListener(){@Override public void onInit(final int status){new Handler(Looper.getMainLooper()).post(new Runnable(){@Override public void run(){
                TextToSpeech engine=radioTts;
                if(generation!=radioGeneration||engine==null||status!=TextToSpeech.SUCCESS)return;
                try{
                    Voice en=null,in=null;
                    if(engine.getVoices()!=null)for(Voice v:engine.getVoices()){
                        if(v.isNetworkConnectionRequired()||v.getFeatures()!=null&&v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED))continue;
                        String language=v.getLocale().getLanguage();
                        if("en".equals(language)&&(en==null||voiceScore(v,"US")>voiceScore(en,"US")))en=v;
                        if(("id".equals(language)||"in".equals(language))&&(in==null||voiceScore(v,"ID")>voiceScore(in,"ID")))in=v;
                    }
                    if(en!=null||in!=null){radioEnglish=en;radioIndonesian=in;engine.setSpeechRate(.95f);radioReady=true;}
                }catch(RuntimeException ignored){}
            }});}});
        }catch(RuntimeException|LinkageError ignored){}
    }
    private void releaseRadio(){
        radioGeneration++;radioReady=false;radioEnglish=radioIndonesian=null;TextToSpeech t=radioTts;radioTts=null;
        if(t!=null)try{t.stop();t.shutdown();}catch(RuntimeException ignored){}
    }
    // No JavaScript bridge, microphone or arbitrary URL. A bounded same-origin request
    // returns a temporary WAV generated by an installed on-device English or Indonesian voice.
    static String radioText(Uri uri){
        if(!local(uri)||uri.getFragment()!=null||!"/flight/radio-speech".equals(uri.getPath()))return null;
        try{
            int count=uri.getQueryParameterNames().size();
            if(uri.getQueryParameters("text").size()!=1||count<1||count>3)return null;
            for(String key:uri.getQueryParameterNames())if(!"text".equals(key)&&!"lang".equals(key)&&!"role".equals(key))return null;
            if(uri.getQueryParameterNames().contains("lang")&&(uri.getQueryParameters("lang").size()!=1||!("id".equals(uri.getQueryParameter("lang"))||"en".equals(uri.getQueryParameter("lang")))))return null;
            if(uri.getQueryParameterNames().contains("role")&&(uri.getQueryParameters("role").size()!=1||!("pilot".equals(uri.getQueryParameter("role"))||"atc".equals(uri.getQueryParameter("role"))||"cabin".equals(uri.getQueryParameter("role")))))return null;
            String t=uri.getQueryParameter("text");
            return t!=null&&t.length()>0&&t.length()<=420&&t.matches("[A-Za-z0-9 .,:;'/!?%()-]+")?t:null;
        }catch(RuntimeException e){return null;}
    }
    private WebResourceResponse radioSpeechRequest(WebResourceRequest req){
        String active=current;if(active==null||!active.startsWith(ORIGIN+"/flight/")||req.isForMainFrame()||!"GET".equals(req.getMethod()))return failure(403,"Forbidden");
        String text=radioText(req.getUrl());if(text==null)return failure(400,"Bad Request");
        TextToSpeech engine=radioTts;if(engine==null||!radioReady||!radioBusy.compareAndSet(false,true))return failure(503,"Voice unavailable");
        File f=null;
        try{
            Voice voice="id".equals(req.getUrl().getQueryParameter("lang"))?radioIndonesian:radioEnglish;
            if(voice==null||engine.setVoice(voice)!=TextToSpeech.SUCCESS)return failure(503,"Voice unavailable");
            String role=req.getUrl().getQueryParameter("role");
            engine.setPitch("pilot".equals(role)?.76f:"cabin".equals(role)?.88f:.83f);
            engine.setSpeechRate("pilot".equals(role)?.95f:"cabin".equals(role)?.94f:.98f);
            final String id=UUID.randomUUID().toString();
            final CountDownLatch done=new CountDownLatch(1);final AtomicBoolean ok=new AtomicBoolean(false);
            engine.setOnUtteranceProgressListener(new UtteranceProgressListener(){
                @Override public void onStart(String x){}
                @Override public void onDone(String x){if(id.equals(x)){ok.set(true);done.countDown();}}
                @Override public void onError(String x){if(id.equals(x))done.countDown();}
                @Override public void onStop(String x,boolean interrupted){if(id.equals(x))done.countDown();}
            });
            f=File.createTempFile("skyways-radio-",".wav",getCacheDir());
            if(engine.synthesizeToFile(text,new Bundle(),f,id)!=TextToSpeech.SUCCESS||!done.await(12,TimeUnit.SECONDS)||!ok.get()||engine!=radioTts){engine.stop();return failure(503,"Voice unavailable");}
            if(f.length()<44||f.length()>2200000)return failure(502,"Voice size");
            ByteArrayOutputStream out=new ByteArrayOutputStream();try(InputStream in=new FileInputStream(f)){byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1){if(out.size()+n>2200000)return failure(502,"Voice size");out.write(b,0,n);}}
            byte[] bytes=out.toByteArray();if(bytes.length<44||bytes[0]!=82||bytes[1]!=73||bytes[2]!=70||bytes[3]!=70||bytes[8]!=87||bytes[9]!=65||bytes[10]!=86||bytes[11]!=69)return failure(502,"Voice format");
            Map<String,String> hdr=new HashMap<>();hdr.put("Cache-Control","no-store");hdr.put("X-Content-Type-Options","nosniff");
            return new WebResourceResponse("audio/wav",null,200,"OK",hdr,new ByteArrayInputStream(bytes));
        }catch(InterruptedException e){Thread.currentThread().interrupt();return failure(503,"Voice interrupted");}
        catch(IOException|RuntimeException e){return failure(503,"Voice unavailable");}
        finally{if(f!=null)f.delete();radioBusy.set(false);}
    }

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        // Volume keys always control game audio, not the ringer.
        setVolumeControlStream(android.media.AudioManager.STREAM_MUSIC);
        // Do not enter immersive mode or construct WebView before the launcher is visible.
        // Always reopen the launcher after process restoration; saved game data stays local.
        try { home(); }
        catch (RuntimeException | LinkageError failure) { showStartupFailure("Menu", failure); }
    }
    @Override public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);cbFocused=focus;if(!focus)cancelCbHaptic();
        if (focus && game != null) immersive();
    }
    @Override public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        if (game != null) immersive();
    }

    private void immersive() {
        if (game == null) return;
        // Best-effort fullscreen only after WebView is attached. No startup-critical
        // WindowInsetsController access; OEM implementations can reject early calls.
        try {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        } catch (RuntimeException | LinkageError ignored) { }
    }
    private void resetSystemBars() {
        try { getWindow().getDecorView().setSystemUiVisibility(0); }
        catch (RuntimeException | LinkageError ignored) { }
    }
    // Accept only an explicit document selection on the two Skyways pages.
    // No filesystem or directory access is granted to the WebView.
    private android.webkit.ValueCallback<Uri[]> atlasResult;
    private int atlasRequest=5100;
    private void finishAtlas(Uri selected){
        android.webkit.ValueCallback<Uri[]> callback=atlasResult;
        atlasResult=null;
        if(callback!=null)callback.onReceiveValue(selected==null?null:new Uri[]{selected});
    }
    private boolean atlasPage(WebView v){
        if(v==null||v!=game||v.getUrl()==null)return false;
        Uri u=Uri.parse(v.getUrl());
        return onlineFlightPage(u)||"web/flight/index.html".equals(assetPath(u));
    }
    private WebChromeClient chrome(){
        return new WebChromeClient(){
            @Override public void onPermissionRequest(PermissionRequest req){req.deny();}
            @Override public boolean onShowFileChooser(WebView v,android.webkit.ValueCallback<Uri[]> cb,FileChooserParams params){
                if(phoneEdition()||!atlasPage(v)||atlasResult!=null)return false;
                atlasResult=cb;
                Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"application/zip","application/x-zip-compressed","image/webp"});
                atlasRequest=atlasRequest>=6100?5100:atlasRequest+1;
                try{startActivityForResult(i,atlasRequest);}catch(RuntimeException e){finishAtlas(null);}
                return true;
            }
        };
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request!=atlasRequest||atlasResult==null)return;
        Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
        if(uri==null||!"content".equals(uri.getScheme())||!atlasPage(game)){finishAtlas(null);return;}
        try{
            String mime=getContentResolver().getType(uri);
            if(!"application/zip".equals(mime)&&!"application/x-zip-compressed".equals(mime)&&!"image/webp".equals(mime))uri=null;
        }catch(RuntimeException e){uri=null;}
        finishAtlas(uri);
    }
    private void releaseGame() {
        hybridSession=false;
        finishAtlas(null);
        cbFlightSession=false;cancelCbHaptic();releaseRadio();
        WebView previous = game;
        game = null;
        if (previous == null) return;
        try {
            if (previous.getParent() instanceof ViewGroup) ((ViewGroup)previous.getParent()).removeView(previous);
            previous.stopLoading();
            previous.destroy();
        } catch (RuntimeException | LinkageError ignored) { }
    }
    private void showStartupFailure(String phase, Throwable failure) {
        releaseGame(); current = null; resetSystemBars();
        // Display only exception class and app source line; no contacts, device IDs or logs.
        String line = "";
        for (StackTraceElement f : failure.getStackTrace()) {
            if (f.getClassName().startsWith("id.sofiaali.games")) {
                line = " (" + f.getMethodName() + ":" + f.getLineNumber() + ")"; break;
            }
        }
        LinearLayout fallback = new LinearLayout(this);
        fallback.setOrientation(LinearLayout.VERTICAL);
        fallback.setPadding(dp(24), dp(24), dp(24), dp(24));
        TextView reason = new TextView(this);
        reason.setText("Sofia & Ali: " + phase + " tidak dapat dibuka.\n" +
            failure.getClass().getSimpleName() + line +
            "\nKirim tangkapan layar kode ini kepada Abi.");
        reason.setTextSize(18); fallback.addView(reason);
        Button retry = new Button(this); retry.setText("Coba menu lagi");
        retry.setOnClickListener(new View.OnClickListener(){public void onClick(View view){
            try { home(); } catch(RuntimeException | LinkageError e){showStartupFailure("Menu",e);}
        }}); fallback.addView(retry);
        Button online = new Button(this); online.setText("Buka versi web");
        online.setOnClickListener(new View.OnClickListener(){public void onClick(View view){openOnline();}});
        fallback.addView(online); setContentView(fallback);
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
    private boolean phoneEdition(){return "id.sofiaali.skyways.hp463".equals(getPackageName());}
    // One fixed version string. No flight/identity information, redirects or downloads.
    private String phoneVersionStatus(){
        HttpsURLConnection cn=null;
        try{
            cn=(HttpsURLConnection)new URL("https://raw.githubusercontent.com/adduranil-beep/adduranil-beep.github.io/main/android-app/phone/version.txt").openConnection();
            cn.setInstanceFollowRedirects(false);
            cn.setUseCaches(false);
            cn.setConnectTimeout(5000);
            cn.setReadTimeout(5000);
            if(cn.getResponseCode()==200){
                byte[] buf=new byte[24];
                int n=0;
                try(InputStream input=cn.getInputStream()){
                    for(int b;n<buf.length&&(b=input.read())!=-1;)buf[n++]=(byte)b;
                }
                String v=new String(buf,0,n,"US-ASCII").trim();
                if(n<buf.length&&v.matches("[0-9]{1,3}\\.[0-9]{1,3}")){
                    String[] parts=v.split("\\.");
                    int major=Integer.parseInt(parts[0]),minor=Integer.parseInt(parts[1]);
                    if(major>4||(major==4&&minor>66))return "Pembaruan v"+v+" tersedia. Periksa folder Skyways di Dropbox.";
                    return "Versi HP 4.66 sudah terbaru.";
                }
            }
        }catch(IOException|RuntimeException ignored){
        }finally{if(cn!=null)cn.disconnect();}
        return "Versi belum bisa diperiksa. Penerbangan lokal tetap tersedia.";
    }
    private static final String HYBRID_FLIGHT=ORIGIN+"/flight/?hybrid=1";
    private void phoneHome(){
        ScrollView scroll=new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackground(paint(0xff071a2e,0xff124154,0));
        LinearLayout menu=new LinearLayout(this);
        menu.setOrientation(LinearLayout.VERTICAL);
        menu.setGravity(Gravity.CENTER);
        menu.setPadding(dp(22),dp(18),dp(22),dp(18));
        scroll.addView(menu,new ScrollView.LayoutParams(-1,-2));
        add(menu,label("✈   SKYWAYS",32,0xfff0f8ff,Typeface.BOLD),0);
        add(menu,label("HP LOKAL   /   4.66   •   1×",13,0xff83f6d4,Typeface.BOLD),4);
        add(menu,label("Grafis di HP • Cuaca dan radar via internet",15,0xffcee4ee,Typeface.NORMAL),8);
        add(menu,card("Terbang LIVE",0xff087869,new View.OnClickListener(){
            public void onClick(View v){launch(HYBRID_FLIGHT);}
        }),12);
        add(menu,label("Lokasi pesawat simulasi tanpa GPS HP. Jika data tidak tersedia, penerbangan tetap berjalan.",13,0xffc7e0e9,Typeface.NORMAL),4);
        add(menu,card("Terbang offline",0xff255378,new View.OnClickListener(){
            public void onClick(View v){launch(ORIGIN+"/flight/");}
        }),10);
        add(menu,label("Cuaca dan radar simulasi. Bisa dimainkan tanpa sinyal.",13,0xffc7e0e9,Typeface.NORMAL),5);
        final TextView status=label("Cek versi tanpa mengunduh aset game.",13,0xffc7e0e9,Typeface.NORMAL);
        add(menu,card("Cek pembaruan",0xff255378,new View.OnClickListener(){
            public void onClick(final View v){
                v.setEnabled(false);status.setText("Memeriksa versi…");
                new Thread(new Runnable(){ @Override public void run(){
                    final String result=phoneVersionStatus();
                    runOnUiThread(new Runnable(){ @Override public void run(){
                        if(!isFinishing()&&!isDestroyed()&&v.isAttachedToWindow()){
                            status.setText(result);v.setEnabled(true);
                        }
                    }});
                }},"SkywaysVersion").start();
            }
        }),16);
        add(menu,status,5);
        setContentView(scroll);
    }
    private void home() {
        releaseGame(); resetSystemBars();
        current = null;
        if(phoneEdition()){phoneHome();return;}
        ScrollView scroll = new ScrollView(this);scroll.setFillViewport(true);
        scroll.setBackground(paint(0xff101a35,0xff314d81,0));
        LinearLayout content = new LinearLayout(this);content.setOrientation(LinearLayout.VERTICAL);
        content.setGravity(Gravity.CENTER);int h=dp(20);content.setPadding(h,h,h,h);
        scroll.addView(content,new ScrollView.LayoutParams(-1,-2));
        add(content,label("✦  PETUALANGAN KELUARGA  ✦",12,0xffffd98e,Typeface.BOLD),0);
        add(content,label("Sofia & Ali",36,0xfffff3d1,Typeface.BOLD),8);
        add(content,label("Empat dunia, satu petualangan!",17,0xffe0eafa,Typeface.NORMAL),4);
        add(content,card("🌟  Petualangan Super\n30 level • platformer",0xff265b8c,new View.OnClickListener(){public void onClick(View v){launch(ORIGIN+"/");}}),20);
        add(content,card("⚔  Legenda Kakak & Adik\n20 level • RPG",0xff7350a2,new View.OnClickListener(){public void onClick(View v){launch(ORIGIN+"/legenda/");}}),12);
        add(content,card("✈  Skyways — Simulator Penerbangan\nJet penumpang • kokpit 3D",0xff286989,new View.OnClickListener(){public void onClick(View v){launch(ORIGIN+"/flight/");}}),12);
        add(content,card("⛏  Coalworks — Simulator Tambang\n7 alat berat • tambang batubara 3D",0xff85602d,new View.OnClickListener(){public void onClick(View v){launch(ORIGIN+"/mine/");}}),12);
        add(content,label("Main sendiri tanpa internet. Cuaca aktual, citra dan elevasi detail Skyways memerlukan internet; progres tetap lokal.",13,0xffd2e3ff,Typeface.NORMAL),14);
        add(content,card("🌐  Skyways online — visual terbaru\nMemerlukan internet",0xff326c82,new View.OnClickListener(){public void onClick(View v){launchOnlineFlight();}}),12);
        add(content,card("🌐  Buka versi web online",0xff3a776d,new View.OnClickListener(){public void onClick(View v){openOnline();}}),12);
        add(content,label("Versi web membuka browser, bukan ruang permainan offline.",12,0xffd2e3ff,Typeface.NORMAL),6);
        setContentView(scroll);
    }
    private void openOnline() {
        try { startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(ONLINE))); }
        catch(ActivityNotFoundException e){Toast.makeText(this,"Browser belum tersedia.",Toast.LENGTH_SHORT).show();}
    }
    private void warnIfMuted(){
        try{
            android.media.AudioManager audio=(android.media.AudioManager)getSystemService(AUDIO_SERVICE);
            if(audio!=null&&audio.getStreamVolume(android.media.AudioManager.STREAM_MUSIC)==0)
                Toast.makeText(this,"Volume media HP masih 0. Tekan tombol volume naik.",Toast.LENGTH_LONG).show();
        }catch(RuntimeException ignored){}
    }
    // The online WebView has its own client and no appassets/native handlers.
    private static boolean onlineFlightPage(Uri u) {
        return "https".equalsIgnoreCase(u.getScheme()) &&
            "adduranil-beep.github.io".equalsIgnoreCase(u.getHost()) &&
            (u.getPort()==-1||u.getPort()==443)&&u.getUserInfo()==null &&
            ("/flight/".equals(u.getPath())||"/flight/index.html".equals(u.getPath()));
    }
    private void launchOnlineFlight(){
        try{
            releaseGame();current=ONLINE_FLIGHT;game=new WebView(this);game.setBackgroundColor(0xff101a35);
            WebSettings s=game.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
            s.setAllowFileAccess(false);s.setAllowContentAccess(false);
            s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);
            s.setJavaScriptCanOpenWindowsAutomatically(false);s.setSupportMultipleWindows(false);
            s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            s.setCacheMode(WebSettings.LOAD_NO_CACHE);s.setMediaPlaybackRequiresUserGesture(false);
            game.setWebChromeClient(chrome());
            game.setWebViewClient(new WebViewClient(){
                @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){return !req.isForMainFrame()||!onlineFlightPage(req.getUrl());}
                @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){
                    Uri u=req.getUrl();
                    if(!req.isForMainFrame()&&"data".equalsIgnoreCase(u.getScheme())&&u.toString().startsWith("data:image/"))return null;
                    if(!"https".equalsIgnoreCase(u.getScheme())||u.getUserInfo()!=null||local(u)||
                       (req.isForMainFrame()&&!onlineFlightPage(u)))return failure(403,"Forbidden");
                    return null;
                }
                @Override public boolean onRenderProcessGone(WebView view,RenderProcessGoneDetail detail){
                    if(game==view)showStartupFailure("Skyways online",new IllegalStateException("Renderer stopped"));return true;
                }
                @Override public void onReceivedError(WebView view,WebResourceRequest req,WebResourceError error){
                    if(game==view&&req.isForMainFrame())showStartupFailure("Skyways online",new IllegalStateException("Internet unavailable"));
                }
            });
            setContentView(game);warnIfMuted();game.loadUrl(ONLINE_FLIGHT);game.post(new Runnable(){public void run(){immersive();}});
        }catch(RuntimeException|LinkageError e){showStartupFailure("Skyways online",e);}
    }
    static boolean local(Uri uri) {
        return "https".equalsIgnoreCase(uri.getScheme()) && HOST.equalsIgnoreCase(uri.getHost()) &&
               (uri.getPort()==-1||uri.getPort()==443) && uri.getUserInfo()==null;
    }
    static String assetPath(Uri uri) {
        if (!local(uri)) return null;
        String path = uri.getPath(); if(path==null || path.isEmpty() || path.equals("/")) return "web/index.html";
        if(path.equals("/legenda")||path.equals("/legenda/")) return "web/legenda/index.html";
        if(path.equals("/flight")||path.equals("/flight/")) return "web/flight/index.html";
        if(path.equals("/mine")||path.equals("/mine/")) return "web/mine/index.html";
        if(path.equals("/mine/index.html")||path.equals("/mine/world.js")||path.equals("/mine/mine.js"))return "web"+path;
        if(path.equals("/flight/index.html")||path.equals("/flight/realism.js")||path.equals("/flight/realism-boost.js")||path.equals("/flight/pro-ultra.js")||path.equals("/flight/ultra.js")||path.equals("/flight/ultra-manifest.js")||path.equals("/flight/ultra-elevations.js")||path.equals("/flight/ultra/ATTRIBUTION.txt")||path.equals("/flight/flight.js")||path.equals("/flight/performance.js") || path.equals("/flight/ground.js")||path.equals("/flight/airport-detail.js")||path.equals("/flight/airport-detail-data.js")||path.equals("/flight/airport-layout.js")||path.equals("/flight/airport-layout-data.js")||path.equals("/flight/landcover.js")||path.equals("/flight/landcover-data.js")||path.equals("/flight/deck.js")||path.equals("/flight/airlines.js")||path.equals("/flight/brand-assets.js")||path.equals("/flight/indonesia-livery.js")||path.equals("/flight/panels.js")||path.equals("/flight/panel-ui.js")||path.equals("/flight/alerts.js")||path.equals("/flight/incidents.js")||path.equals("/flight/audio.js")||path.equals("/flight/radio-voice.js")||path.equals("/flight/systems.js")||path.equals("/flight/radar.js")||path.equals("/flight/weather.js")||path.equals("/flight/runways.js")||path.equals("/flight/navigation.js")||path.equals("/flight/elevation.js")||path.equals("/flight/elevation-offline.js")||path.equals("/flight/routes.js")||path.equals("/flight/airports.js")||path.equals("/flight/earth.webp")||path.equals("/flight/indonesia.webp")||path.equals("/flight/night-lights.webp")||path.equals("/flight/night-regions.webp")) return "web"+path;
        if (path.equals("/index.html") || path.equals("/legenda/index.html") ||
            path.equals("/legenda/three.min.js") || path.equals("/tumbuhlah.mp3")) return "web"+path;
        // Exact, local raster asset names only; no arbitrary file path or network URL.
        if(path.matches("/flight/brands/(ga|qg|jt|id|qz|iu|ip|sq|mh|tg|cx|nh|jl|ke|qf|ql|ek|ey|qr|tk|lh|af|ba|kl|dl|iw|il|tn-atr|nz|pg|fy|6e|jc)-(logo|tail|bodyLogo)\\.webp")) return "web"+path;
        if(path.matches("/flight/ultra/(java-0[1-7]|jakarta|bandung|cirebon|semarang|yogyakarta|surabaya|bromo|bali|lombok|medan|palembang|makassar|balikpapan|jayapura|ambon|jakarta-close|bandung-close|surabaya-close|bali-close|jakarta-pro|bandung-pro|bromo-pro|merapi-pro|bali-pro)\\.webp")) return "web"+path;
        if(path.matches("/flight/radio/(pilot|tower|control|cabin|pilot-id|atc-id|cabin-id)\\.bin")) return "web"+path;
        if(path.matches("/flight/radio/(ready|climb|cruise|approach|landed|manual|weather|free)-p\\.mp3")) return "web"+path;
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
    private static final String WEATHER_FIELDS="temperature_2m,is_day,weather_code,cloud_cover,precipitation,rain,showers,snowfall,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility";
    private static final String WEATHER_HOURLY="cape,freezing_level_height,cloud_cover_1000hPa,geopotential_height_1000hPa,wind_speed_1000hPa,wind_direction_1000hPa,cloud_cover_975hPa,geopotential_height_975hPa,wind_speed_975hPa,wind_direction_975hPa,cloud_cover_925hPa,geopotential_height_925hPa,wind_speed_925hPa,wind_direction_925hPa,cloud_cover_850hPa,geopotential_height_850hPa,wind_speed_850hPa,wind_direction_850hPa,cloud_cover_700hPa,geopotential_height_700hPa,wind_speed_700hPa,wind_direction_700hPa,cloud_cover_600hPa,geopotential_height_600hPa,wind_speed_600hPa,wind_direction_600hPa,cloud_cover_500hPa,geopotential_height_500hPa,wind_speed_500hPa,wind_direction_500hPa,cloud_cover_400hPa,geopotential_height_400hPa,wind_speed_400hPa,wind_direction_400hPa,cloud_cover_300hPa,geopotential_height_300hPa,wind_speed_300hPa,wind_direction_300hPa,cloud_cover_250hPa,geopotential_height_250hPa,wind_speed_250hPa,wind_direction_250hPa,cloud_cover_200hPa,geopotential_height_200hPa,wind_speed_200hPa,wind_direction_200hPa,cloud_cover_150hPa,geopotential_height_150hPa,wind_speed_150hPa,wind_direction_150hPa,cloud_cover_100hPa,geopotential_height_100hPa,wind_speed_100hPa,wind_direction_100hPa";
    /** Only two typed, fixed public weather APIs. No arbitrary URL or arbitrary query forwarding. */
    private static String weatherUrl(Uri uri) {
        if(!local(uri)||uri.getFragment()!=null)return null;
        try {
            if("/flight/weather-live".equals(uri.getPath())){
                if(uri.getQueryParameterNames().size()!=2||!uri.getQueryParameterNames().contains("lat")||!uri.getQueryParameterNames().contains("lon")||
                   uri.getQueryParameters("lat").size()!=1||uri.getQueryParameters("lon").size()!=1)return null;
                String a=uri.getQueryParameter("lat"),b=uri.getQueryParameter("lon");
                if(a==null||b==null||!a.matches("-?[0-9]{1,3}\\.[0-9]{2}")||!b.matches("-?[0-9]{1,3}\\.[0-9]{2}"))return null;
                double lat=Double.parseDouble(a),lon=Double.parseDouble(b);
                if(lat < -90||lat > 90||lon < -180||lon > 180)return null;
                return String.format(Locale.US,"https://api.open-meteo.com/v1/forecast?latitude=%.2f&longitude=%.2f&current=%s&hourly=%s&wind_speed_unit=kn&timezone=auto&timeformat=unixtime&forecast_hours=3&past_hours=1",lat,lon,WEATHER_FIELDS,WEATHER_HOURLY);
            }
            if("/flight/metar-live".equals(uri.getPath())){
                if(uri.getQueryParameterNames().size()!=1||uri.getQueryParameters("icao").size()!=1)return null;
                String icao=uri.getQueryParameter("icao");
                if(icao==null||!icao.matches("[A-Z]{4}"))return null;
                return "https://aviationweather.gov/api/data/metar?ids="+icao+"&format=json";
            }
        } catch(RuntimeException ignored) {}
        return null;
    }
    private WebResourceResponse weatherRequest(WebResourceRequest req) {
        String active=current;
        // Other games, non-GET, top-level pages and malformed parameters cannot use the weather route.
        if(active==null||!active.startsWith(ORIGIN+"/flight/")||req.isForMainFrame()||!"GET".equals(req.getMethod()))return failure(403,"Forbidden");
        String target=weatherUrl(req.getUrl());if(target==null)return failure(400,"Bad Request");
        HttpsURLConnection c=null;
        try{
            c=(HttpsURLConnection)new URL(target).openConnection();
            c.setInstanceFollowRedirects(false);c.setConnectTimeout(6500);c.setReadTimeout(6500);c.setUseCaches(false);
            c.setRequestMethod("GET");c.setRequestProperty("Accept","application/json");
            c.setRequestProperty("User-Agent","SkywaysGame/2.4 (Civil flight game)");
            int status=c.getResponseCode();
            if(status==429)return trafficLimit(c.getHeaderField("Retry-After"));
            byte[] bytes;
            if(status==204)bytes="[]".getBytes("UTF-8");
            else if(status==200){
                if(c.getContentLength()>32768)return failure(502,"Bad Gateway");
                ByteArrayOutputStream out=new ByteArrayOutputStream();
                try(InputStream in=c.getInputStream()){
                    byte[] buf=new byte[2048];int n;
                    while((n=in.read(buf))!=-1){if(out.size()+n>32768)return failure(502,"Bad Gateway");out.write(buf,0,n);}
                }
                bytes=out.toByteArray();
            }else return failure(503,"Service Unavailable");
            Map<String,String> hdr=new HashMap<>();hdr.put("Cache-Control","no-store");hdr.put("X-Content-Type-Options","nosniff");
            return new WebResourceResponse("application/json","UTF-8",200,"OK",hdr,new ByteArrayInputStream(bytes));
        }catch(IOException|RuntimeException ex){return failure(503,"Service Unavailable");}
        finally{if(c!=null)c.disconnect();}
    }
    /** Fixed, bounded EOX WMS only for the current Skyways game location. */
    private static String satelliteUrl(Uri uri) {
        if(!local(uri)||uri.getFragment()!=null||!"/flight/satellite-live".equals(uri.getPath()))return null;
        try{
            if(uri.getQueryParameterNames().size()!=3||uri.getQueryParameters("lat").size()!=1||uri.getQueryParameters("lon").size()!=1||uri.getQueryParameters("span").size()!=1)return null;
            String a=uri.getQueryParameter("lat"),b=uri.getQueryParameter("lon"),sp=uri.getQueryParameter("span");
            if(a==null||b==null||sp==null||!a.matches("-?[0-9]{1,3}\\.[0-9]{4}")||!b.matches("-?[0-9]{1,3}\\.[0-9]{4}")||!sp.matches("0\\.035|0\\.06|0\\.12|0\\.24|0\\.48|1\\.2|3|6"))return null;
            double lat=Double.parseDouble(a),lon=Double.parseDouble(b),span=Double.parseDouble(sp);
            if(lat < -84||lat > 84||lon < -180||lon > 180)return null;
            double dx=span/2/Math.max(.12,Math.cos(Math.toRadians(lat))),dy=span/2;
            double cx=Math.max(-180+dx,Math.min(180-dx,lon));
            return String.format(Locale.US,"https://tiles.maps.eox.at/wms?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=s2cloudless-2024&STYLES=&SRS=EPSG:4326&BBOX=%.6f,%.6f,%.6f,%.6f&WIDTH=2048&HEIGHT=2048&FORMAT=image/jpeg",cx-dx,lat-dy,cx+dx,lat+dy);
        }catch(RuntimeException ignored){return null;}
    }
    /** NASA GIBS historical 2016 night radiance, game coordinates only. */
    static String nightMapUrl(Uri uri){
        if(!local(uri)||uri.getFragment()!=null||!"/flight/night-live".equals(uri.getPath()))return null;
        try{
            if(uri.getQueryParameterNames().size()!=2||uri.getQueryParameters("lat").size()!=1||uri.getQueryParameters("lon").size()!=1)return null;
            String a=uri.getQueryParameter("lat"),b=uri.getQueryParameter("lon");
            if(a==null||b==null||!a.matches("-?[0-9]{1,3}\\.[0-9]{4}")||!b.matches("-?[0-9]{1,3}\\.[0-9]{4}"))return null;
            double lat=Double.parseDouble(a),lon=Double.parseDouble(b);
            if(lat < -84||lat > 84||lon < -180||lon > 180)return null;
            double dx=.4/Math.max(.12,Math.cos(Math.toRadians(lat))),cx=Math.max(-180+dx,Math.min(180-dx,lon));
            return String.format(Locale.US,"https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=VIIRS_Night_Lights&STYLES=&SRS=EPSG:4326&BBOX=%.6f,%.6f,%.6f,%.6f&WIDTH=384&HEIGHT=384&FORMAT=image/png&TIME=2016-01-01",cx-dx,lat-.4,cx+dx,lat+.4);
        }catch(RuntimeException ignored){return null;}
    }
    private WebResourceResponse satelliteRequest(WebResourceRequest req){
        String active=current;if(active==null||!active.startsWith(ORIGIN+"/flight/")||req.isForMainFrame()||!"GET".equals(req.getMethod()))return failure(403,"Forbidden");
        boolean night="/flight/night-live".equals(req.getUrl().getPath());String target=night?nightMapUrl(req.getUrl()):satelliteUrl(req.getUrl());if(target==null)return failure(400,"Bad Request");String kind=night?"image/png":"image/jpeg";int max=night?600000:6500000;
        HttpsURLConnection c=null;
        try{
            c=(HttpsURLConnection)new URL(target).openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(9000);c.setReadTimeout(9000);c.setUseCaches(false);
            c.setRequestMethod("GET");c.setRequestProperty("Accept",kind);c.setRequestProperty("User-Agent","SkywaysGame/2.5 (Civil flight game; non-commercial)");
            if(c.getResponseCode()!=200||c.getContentType()==null||!c.getContentType().startsWith(kind)||c.getContentLength()>max)return failure(503,"Service Unavailable");
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            try(InputStream in=c.getInputStream()){byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){if(out.size()+n>max)return failure(502,"Bad Gateway");out.write(buf,0,n);}}
            byte[] bytes=out.toByteArray();if(bytes.length<8||(night?((bytes[0]&255)!=137||bytes[1]!=80||bytes[2]!=78||bytes[3]!=71):((bytes[0]&255)!=255||(bytes[1]&255)!=216)))return failure(502,"Bad Gateway");
            Map<String,String> hdr=new HashMap<>();hdr.put("Cache-Control","no-store");hdr.put("X-Content-Type-Options","nosniff");
            return new WebResourceResponse(kind,null,200,"OK",hdr,new ByteArrayInputStream(bytes));
        }catch(IOException|RuntimeException e){return failure(503,"Service Unavailable");}finally{if(c!=null)c.disconnect();}
    }
    /** Elevation tile source is fixed; only bounded zooms and integer tile IDs. */
    private static String elevationUrl(Uri uri){
        if(!local(uri)||uri.getFragment()!=null||!"/flight/elevation-live".equals(uri.getPath()))return null;
        try{
            if(uri.getQueryParameterNames().size()!=3||uri.getQueryParameters("z").size()!=1||uri.getQueryParameters("x").size()!=1||uri.getQueryParameters("y").size()!=1)return null;
            String zs=uri.getQueryParameter("z"),xs=uri.getQueryParameter("x"),ys=uri.getQueryParameter("y");
            if(zs==null||xs==null||ys==null||!zs.matches("[0-9]{1,2}")||!xs.matches("[0-9]{1,4}")||!ys.matches("[0-9]{1,4}"))return null;
            int z=Integer.parseInt(zs),x=Integer.parseInt(xs),y=Integer.parseInt(ys);
            if(!((z>=5&&z<=6)||(z>=8&&z<=10))||x<0||y<0||x>=(1<<z)||y>=(1<<z))return null;
            return "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/"+z+"/"+x+"/"+y+".png";
        }catch(RuntimeException e){return null;}
    }
    private WebResourceResponse elevationRequest(WebResourceRequest req){
        String active=current;if(active==null||!active.startsWith(ORIGIN+"/flight/")||req.isForMainFrame()||!"GET".equals(req.getMethod()))return failure(403,"Forbidden");
        String target=elevationUrl(req.getUrl());if(target==null)return failure(400,"Bad Request");
        HttpsURLConnection c=null;
        try{
            c=(HttpsURLConnection)new URL(target).openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(9000);c.setReadTimeout(9000);c.setUseCaches(false);
            c.setRequestMethod("GET");c.setRequestProperty("Accept","image/png");c.setRequestProperty("User-Agent","SkywaysGame/3.0 (Civil flight game)");
            if(c.getResponseCode()!=200||c.getContentType()==null||!c.getContentType().startsWith("image/png")||c.getContentLength()>600000)return failure(503,"Service Unavailable");
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            try(InputStream in=c.getInputStream()){byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){if(out.size()+n>600000)return failure(502,"Bad Gateway");out.write(buf,0,n);}}
            byte[] bytes=out.toByteArray();if(bytes.length<8||(bytes[0]&255)!=137||bytes[1]!=80||bytes[2]!=78||bytes[3]!=71||bytes[4]!=13||bytes[5]!=10||bytes[6]!=26||bytes[7]!=10)return failure(502,"Bad Gateway");
            Map<String,String> hdr=new HashMap<>();hdr.put("Cache-Control","no-store");hdr.put("X-Content-Type-Options","nosniff");
            return new WebResourceResponse("image/png",null,200,"OK",hdr,new ByteArrayInputStream(bytes));
        }catch(IOException|RuntimeException ex){return failure(503,"Service Unavailable");}finally{if(c!=null)c.disconnect();}
    }
    /** Fixed read-only ADS-B point query around the simulator position, never device GPS. */
    static String trafficUrl(Uri uri) {
        if(!local(uri)||uri.getFragment()!=null||!"/flight/traffic-live".equals(uri.getPath()))return null;
        try {
            if(uri.getQueryParameterNames().size()!=2||uri.getQueryParameters("lat").size()!=1||uri.getQueryParameters("lon").size()!=1)return null;
            String a=uri.getQueryParameter("lat"),b=uri.getQueryParameter("lon");
            if(a==null||b==null||!a.matches("-?[0-9]{1,3}\\.[0-9]{2}")||!b.matches("-?[0-9]{1,3}\\.[0-9]{2}"))return null;
            double lat=Double.parseDouble(a),lon=Double.parseDouble(b);
            if(lat < -90||lat > 90||lon < -180||lon > 180)return null;
            return String.format(Locale.US,"https://api.adsb.lol/v2/lat/%.2f/lon/%.2f/dist/100",lat,lon);
        }catch(RuntimeException ignored){return null;}
    }
    private long lastTrafficRequest=0;
    private WebResourceResponse trafficLimit(String retry){
        Map<String,String> hdr=new HashMap<>();hdr.put("Cache-Control","no-store");
        if(retry!=null&&retry.matches("[0-9]{1,6}"))hdr.put("Retry-After",retry);
        return new WebResourceResponse("text/plain","UTF-8",429,"Too Many Requests",hdr,new ByteArrayInputStream(new byte[0]));
    }
    private WebResourceResponse trafficRequest(WebResourceRequest req){
        String active=current;
        if(active==null||!active.startsWith(ORIGIN+"/flight/")||req.isForMainFrame()||!"GET".equals(req.getMethod()))return failure(403,"Forbidden");
        String target=trafficUrl(req.getUrl());if(target==null)return failure(400,"Bad Request");
        synchronized(this){
            long now=android.os.SystemClock.elapsedRealtime();
            if(lastTrafficRequest>0&&now-lastTrafficRequest<190000)return trafficLimit(Long.toString((190000-now+lastTrafficRequest+999)/1000));
            lastTrafficRequest=now;
        }
        HttpsURLConnection c=null;
        try{
            c=(HttpsURLConnection)new URL(target).openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(7000);c.setReadTimeout(7000);c.setUseCaches(false);
            c.setRequestMethod("GET");c.setRequestProperty("Accept","application/json");
            c.setRequestProperty("User-Agent","SkywaysGame/3.9 (Non-commercial civil flight game)");
            int status=c.getResponseCode();if(status==429)return trafficLimit(c.getHeaderField("Retry-After"));
            if(status!=200||c.getContentType()==null||!c.getContentType().startsWith("application/json")||c.getContentLength()>600000)return failure(503,"Service Unavailable");
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            try(InputStream in=c.getInputStream()){byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){if(out.size()+n>600000)return failure(502,"Bad Gateway");out.write(buf,0,n);}}
            Map<String,String> hdr=new HashMap<>();hdr.put("Cache-Control","no-store");hdr.put("X-Content-Type-Options","nosniff");
            return new WebResourceResponse("application/json","UTF-8",200,"OK",hdr,new ByteArrayInputStream(out.toByteArray()));
        }catch(IOException|RuntimeException ex){return failure(503,"Service Unavailable");}finally{if(c!=null)c.disconnect();}
    }
    static String airportLayoutUrl(Uri uri){
        if(!local(uri)||uri.getFragment()!=null||!"/flight/airport-layout".equals(uri.getPath()))return null;
        try{
            if(uri.getQueryParameterNames().size()!=2||uri.getQueryParameters("lat").size()!=1||uri.getQueryParameters("lon").size()!=1)return null;
            String a=uri.getQueryParameter("lat"),b=uri.getQueryParameter("lon");
            if(a==null||b==null||!a.matches("-?[0-9]{1,3}\\.[0-9]{5}")||!b.matches("-?[0-9]{1,3}\\.[0-9]{5}"))return null;
            double lat=Double.parseDouble(a),lon=Double.parseDouble(b);if(lat< -90||lat>90||lon< -180||lon>180)return null;
            String q="[out:json][timeout:22];(way[\"aeroway\"~\"^(apron|terminal|taxiway|taxilane|parking_position|jet_bridge)$\"](around:7000,"+a+","+b+");node[\"aeroway\"~\"^(parking_position|gate)$\"](around:7000,"+a+","+b+"););out tags geom;";
            return "https://overpass.kumi.systems/api/interpreter?data="+java.net.URLEncoder.encode(q,"UTF-8");
        }catch(Exception ignored){return null;}
    }
    private long lastAirportLayoutRequest=0;
    private WebResourceResponse airportLayoutRequest(WebResourceRequest req){
        if(current==null||!current.startsWith(ORIGIN+"/flight/")||req.isForMainFrame()||!"GET".equals(req.getMethod()))return failure(403,"Forbidden");
        String target=airportLayoutUrl(req.getUrl());if(target==null)return failure(400,"Bad Request");
        synchronized(this){long t=android.os.SystemClock.elapsedRealtime();if(lastAirportLayoutRequest>0&&t-lastAirportLayoutRequest<15000)return failure(429,"Too Many Requests");lastAirportLayoutRequest=t;}
        HttpsURLConnection c=null;try{
            c=(HttpsURLConnection)new URL(target).openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(7000);c.setReadTimeout(23000);c.setUseCaches(false);
            c.setRequestProperty("Accept","application/json");c.setRequestProperty("User-Agent","SkywaysGame/4.36 civil airport visual scenery");
            if(c.getResponseCode()!=200||c.getContentLength()>7000000)return failure(503,"Service Unavailable");
            ByteArrayOutputStream out=new ByteArrayOutputStream();try(InputStream in=c.getInputStream()){byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1){if(out.size()+n>7000000)return failure(502,"Data too large");out.write(b,0,n);}}
            Map<String,String> hdr=new HashMap<>();hdr.put("Cache-Control","no-store");hdr.put("X-Content-Type-Options","nosniff");
            return new WebResourceResponse("application/json","UTF-8",200,"OK",hdr,new ByteArrayInputStream(out.toByteArray()));
        }catch(IOException|RuntimeException e){return failure(503,"Service Unavailable");}finally{if(c!=null)c.disconnect();}
    }
    // Fixed, bounded local haptic events. No arbitrary vibration lengths or repeats.
    static String cbHapticKind(Uri uri){
        if(!local(uri)||uri.getFragment()!=null||!"/flight/cb-haptic".equals(uri.getPath()))return null;
        try{
            if(uri.getQueryParameterNames().size()!=1||uri.getQueryParameters("kind").size()!=1)return null;
            String kind=uri.getQueryParameter("kind");
            return "light".equals(kind)||"medium".equals(kind)||"strong".equals(kind)||"touch-soft".equals(kind)||"touch-firm".equals(kind)||"touch-hard".equals(kind)||"test".equals(kind)||"stop".equals(kind)?kind:null;
        }catch(RuntimeException ignored){return null;}
    }
    private Vibrator gameVibrator(){
        if(Build.VERSION.SDK_INT>=31){VibratorManager manager=(VibratorManager)getSystemService(VIBRATOR_MANAGER_SERVICE);if(manager!=null)return manager.getDefaultVibrator();}
        return (Vibrator)getSystemService(VIBRATOR_SERVICE);
    }
    private synchronized void cancelCbHaptic(){
        try{Vibrator v=gameVibrator();if(v!=null)v.cancel();}catch(RuntimeException ignored){}
    }
    private synchronized WebResourceResponse cbHapticRequest(WebResourceRequest req){
        if(current==null||!current.startsWith(ORIGIN+"/flight/")||req.isForMainFrame()||!"GET".equals(req.getMethod()))return failure(403,"Forbidden");
        String kind=cbHapticKind(req.getUrl());if(kind==null)return failure(400,"Bad Request");
        if("stop".equals(kind)){cancelCbHaptic();return failure(204,"No Content");}
        if(!cbForeground||!cbFocused||!cbFlightSession)return failure(403,"Forbidden");
        long now=android.os.SystemClock.elapsedRealtime();boolean contact=kind.startsWith("touch-");
        if(contact){if(now-lastTouchHaptic<1300)return failure(429,"Too Many Requests");lastTouchHaptic=now;lastCbHaptic=now;}
        else{if(now-lastCbHaptic<1000)return failure(429,"Too Many Requests");lastCbHaptic=now;}
        try{
            Vibrator v=gameVibrator();
            if(v==null||!v.hasVibrator())return failure(503,"Vibrator unavailable");
            // All game events use the same sustained waveform confirmed
            // by the manual test. Short interrupted pulses may not spin up a rotor.
            long duration="touch-hard".equals(kind)?2200:"strong".equals(kind)?1800:
                "touch-firm".equals(kind)?1800:"touch-soft".equals(kind)?1400:"medium".equals(kind)?1500:1200;
            long[] times=new long[]{0,duration};int[] amplitudes=new int[]{0,255};
            if(Build.VERSION.SDK_INT>=26){
                VibrationEffect effect=v.hasAmplitudeControl()?VibrationEffect.createWaveform(times,amplitudes,-1):VibrationEffect.createWaveform(times,-1);
                if(Build.VERSION.SDK_INT>=33)v.vibrate(effect,new VibrationAttributes.Builder().setUsage(VibrationAttributes.USAGE_MEDIA).build());
                else v.vibrate(effect,new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).build());
            }else v.vibrate(times,-1,new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).build());
            // Success means a request was issued, not that physical motion was measured.
            Map<String,String> headers=new HashMap<>();headers.put("Cache-Control","no-store");
            return new WebResourceResponse("text/plain","UTF-8",200,"OK",headers,new ByteArrayInputStream(new byte[]{79,75}));
        }catch(RuntimeException|LinkageError ignored){return failure(503,"Vibrator unavailable");}
    }
    private WebResourceResponse serve(WebResourceRequest request) {
        Uri uri=request.getUrl();
        if(phoneEdition()){
            if(!local(uri))return failure(403,"Local assets only");
            String path=uri.getPath();
            if("/flight/airport-layout".equals(path)||"/flight/night-live".equals(path)||
                "/flight/satellite-live".equals(path)||"/flight/elevation-live".equals(path))
                return failure(404,"Packaged scenery");
            if((!hybridSession||!HYBRID_FLIGHT.equals(current))&&("/flight/weather-live".equals(path)||"/flight/metar-live".equals(path)||"/flight/traffic-live".equals(path)))
                return failure(403,"Simulation mode");
        }
        if(local(uri)&&"/flight/cb-haptic".equals(uri.getPath()))return cbHapticRequest(request);
        if(local(uri)&&"/flight/airport-layout".equals(uri.getPath()))return airportLayoutRequest(request);
        if(local(uri)&&"/flight/radio-speech".equals(uri.getPath()))return radioSpeechRequest(request);
        if(local(uri)&&"/flight/traffic-live".equals(uri.getPath()))return trafficRequest(request);
        if(local(uri)&&"/flight/elevation-live".equals(uri.getPath()))return elevationRequest(request);
        if(local(uri)&&("/flight/satellite-live".equals(uri.getPath())||"/flight/night-live".equals(uri.getPath())))return satelliteRequest(request);
        if(local(uri)&&("/flight/weather-live".equals(uri.getPath())||"/flight/metar-live".equals(uri.getPath())))return weatherRequest(request);
        String path=assetPath(uri);
        if(path==null)return failure(404,"Not Found");
        String kind=mime(path);
        Map<String,String> hdr = new HashMap<>(); hdr.put("Cache-Control","no-store");hdr.put("X-Content-Type-Options","nosniff");
        if(phoneEdition())hdr.put("Content-Security-Policy","default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob: data:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'");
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
        try { launchGame(url); }
        catch(RuntimeException | LinkageError failure){showStartupFailure("Game",failure);}
    }
    private void launchGame(String url) {
        if(!local(Uri.parse(url)))return;
        releaseGame();
        hybridSession=HYBRID_FLIGHT.equals(url);
        current=url;cbFlightSession=url.startsWith(ORIGIN+"/flight/");if(cbFlightSession)initRadio();game=new WebView(this);game.setBackgroundColor(0xff101a35);
        WebSettings s=game.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(false);s.setBuiltInZoomControls(false);s.setDisplayZoomControls(false);
        game.setWebChromeClient(chrome());
        game.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){return serve(req);}
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){
                Uri uri=req.getUrl();return assetPath(uri)==null || !req.isForMainFrame();
            }
            @Override public void onPageFinished(WebView view,String url){if(game==view&&local(Uri.parse(url)))current=url;}
            @Override public boolean onRenderProcessGone(WebView view,RenderProcessGoneDetail detail) {
                if(game==view) { releaseGame(); showStartupFailure("WebView",new IllegalStateException("Renderer stopped")); }
                return true;
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if(game==view&&request.isForMainFrame()) showStartupFailure("Halaman game",new IllegalStateException("Local page unavailable"));
            }
        });
        setContentView(game);warnIfMuted();game.loadUrl(url);game.post(new Runnable(){public void run(){immersive();}});
    }
    @Override public void onBackPressed() {
        if(game==null){super.onBackPressed();return;}
        if(phoneEdition()){
            new AlertDialog.Builder(this).setTitle("Kembali ke menu Skyways?")
                .setMessage("Penerbangan ini akan berakhir.")
                .setNegativeButton("Lanjut terbang",null)
                .setPositiveButton("Menu",new android.content.DialogInterface.OnClickListener(){
                    public void onClick(android.content.DialogInterface d,int w){home();}
                }).show();
            return;
        }
        new AlertDialog.Builder(this).setTitle("Kembali ke pilihan game?")
            .setMessage("Progres yang sudah tersimpan tetap ada. Selesaikan pertarungan sebelum keluar.")
            .setNegativeButton("Lanjut bermain",null)
            .setPositiveButton("Menu game",new android.content.DialogInterface.OnClickListener(){public void onClick(android.content.DialogInterface d,int w){
                WebView g=game;
                if(g==null||ONLINE_FLIGHT.equals(current)){home();return;}
                g.evaluateJavascript("try{if(typeof gameSave==='function'&&state!=='title'){gameSave(true)}else if(typeof save==='function'&&state==='map'&&!busy){save()}}catch(e){}",new android.webkit.ValueCallback<String>(){public void onReceiveValue(String ignored){home();}});
            }}).show();
    }
    @Override protected void onPause(){cbForeground=false;cancelCbHaptic();try{if(radioTts!=null)radioTts.stop();if(game!=null)game.onPause();}catch(RuntimeException ignored){}super.onPause();}
    @Override protected void onResume(){super.onResume();cbForeground=true;try{if(game!=null)game.onResume();}catch(RuntimeException ignored){}}
    @Override protected void onDestroy(){releaseGame();super.onDestroy();}
}
