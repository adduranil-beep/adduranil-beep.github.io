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
    private WebView game;
    private volatile String current;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        // Do not enter immersive mode or construct WebView before the launcher is visible.
        // Always reopen the launcher after process restoration; saved game data stays local.
        try { home(); }
        catch (RuntimeException | LinkageError failure) { showStartupFailure("Menu", failure); }
    }
    @Override public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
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
    private void releaseGame() {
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
    private void home() {
        releaseGame(); resetSystemBars();
        current = null;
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
        add(content,card("🌐  Buka versi web online",0xff3a776d,new View.OnClickListener(){public void onClick(View v){openOnline();}}),12);
        add(content,label("Versi web membuka browser, bukan ruang permainan offline.",12,0xffd2e3ff,Typeface.NORMAL),6);
        setContentView(scroll);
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
        if(path.equals("/flight")||path.equals("/flight/")) return "web/flight/index.html";
        if(path.equals("/mine")||path.equals("/mine/")) return "web/mine/index.html";
        if(path.equals("/mine/index.html")||path.equals("/mine/world.js")||path.equals("/mine/mine.js"))return "web"+path;
        if(path.equals("/flight/index.html")||path.equals("/flight/flight.js") || path.equals("/flight/ground.js")||path.equals("/flight/airport-detail.js")||path.equals("/flight/airport-detail-data.js")||path.equals("/flight/landcover.js")||path.equals("/flight/landcover-data.js")||path.equals("/flight/deck.js")||path.equals("/flight/airlines.js")||path.equals("/flight/brand-assets.js")||path.equals("/flight/indonesia-livery.js")||path.equals("/flight/panels.js")||path.equals("/flight/panel-ui.js")||path.equals("/flight/alerts.js")||path.equals("/flight/incidents.js")||path.equals("/flight/audio.js")||path.equals("/flight/systems.js")||path.equals("/flight/radar.js")||path.equals("/flight/weather.js")||path.equals("/flight/runways.js")||path.equals("/flight/navigation.js")||path.equals("/flight/elevation.js")||path.equals("/flight/elevation-offline.js")||path.equals("/flight/routes.js")||path.equals("/flight/airports.js")||path.equals("/flight/earth.webp")||path.equals("/flight/indonesia.webp")||path.equals("/flight/night-lights.webp")||path.equals("/flight/night-regions.webp")) return "web"+path;
        if (path.equals("/index.html") || path.equals("/legenda/index.html") ||
            path.equals("/legenda/three.min.js") || path.equals("/tumbuhlah.mp3")) return "web"+path;
        // Exact, local raster asset names only; no arbitrary file path or network URL.
        if(path.matches("/flight/brands/(ga|qg|jt|id|qz|iu|ip|sq|mh|tg|cx|nh|jl|ke|qf|ql|ek|ey|qr|tk|lh|af|ba|kl|dl|iw|il|tn-atr|nz|pg|fy|6e|jc)-(logo|tail|bodyLogo)\\.webp")) return "web"+path;
        if(path.matches("/flight/radio/(ready|climb|cruise|approach|landed|manual|weather|free)-[pa]\\.mp3")) return "web"+path;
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
            return String.format(Locale.US,"https://tiles.maps.eox.at/wms?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=s2cloudless-2024&STYLES=&SRS=EPSG:4326&BBOX=%.6f,%.6f,%.6f,%.6f&WIDTH=768&HEIGHT=768&FORMAT=image/jpeg",cx-dx,lat-dy,cx+dx,lat+dy);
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
        boolean night="/flight/night-live".equals(req.getUrl().getPath());String target=night?nightMapUrl(req.getUrl()):satelliteUrl(req.getUrl());if(target==null)return failure(400,"Bad Request");String kind=night?"image/png":"image/jpeg";int max=night?600000:1600000;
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
    private WebResourceResponse serve(WebResourceRequest request) {
        Uri uri=request.getUrl();
        if(local(uri)&&"/flight/traffic-live".equals(uri.getPath()))return trafficRequest(request);
        if(local(uri)&&"/flight/elevation-live".equals(uri.getPath()))return elevationRequest(request);
        if(local(uri)&&("/flight/satellite-live".equals(uri.getPath())||"/flight/night-live".equals(uri.getPath())))return satelliteRequest(request);
        if(local(uri)&&("/flight/weather-live".equals(uri.getPath())||"/flight/metar-live".equals(uri.getPath())))return weatherRequest(request);
        String path=assetPath(uri);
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
        try { launchGame(url); }
        catch(RuntimeException | LinkageError failure){showStartupFailure("Game",failure);}
    }
    private void launchGame(String url) {
        if(!local(Uri.parse(url)))return;
        releaseGame();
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
            @Override public void onPageFinished(WebView view,String url){if(game==view&&local(Uri.parse(url)))current=url;}
            @Override public boolean onRenderProcessGone(WebView view,RenderProcessGoneDetail detail) {
                if(game==view) { releaseGame(); showStartupFailure("WebView",new IllegalStateException("Renderer stopped")); }
                return true;
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if(game==view&&request.isForMainFrame()) showStartupFailure("Halaman game",new IllegalStateException("Local page unavailable"));
            }
        });
        setContentView(game);game.loadUrl(url);game.post(new Runnable(){public void run(){immersive();}});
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
    @Override protected void onPause(){try{if(game!=null)game.onPause();}catch(RuntimeException ignored){}super.onPause();}
    @Override protected void onResume(){super.onResume();try{if(game!=null)game.onResume();}catch(RuntimeException ignored){}}
    @Override protected void onDestroy(){releaseGame();super.onDestroy();}
}
