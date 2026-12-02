package com.raajsoftware.hrm;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

/**
 * The HRM staff app: the check-in page (pms.raajsoftware.com/hr) in a full-screen web view, with the camera, location and photos it needs.
 * The page and the app talk through window.HRMApp: once the person scans their face and says "this phone is mine", the page hands the app
 * a key; the app keeps it and starts the task watcher (TaskService), which shows new tasks over the screen.
 * Everything is icons first, Bangla and English — many staff cannot read.
 */
public class MainActivity extends Activity {
    private static final int REQ_PERMS = 1, REQ_FILE = 2, REQ_OVERLAY = 3;
    private WebView web;
    private ValueCallback<Uri[]> fileCb;
    private Uri camUri;
    private PermissionRequest pendingWebPerm;
    private boolean askedOverlay;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Hrm.channels(this);
        if (Hrm.site(this).isEmpty()) { pickSite(); return; }
        start();
    }

    /** First run: which hotel — two big buttons */
    private void pickSite() {
        LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setGravity(Gravity.CENTER); l.setPadding(dp(24), dp(24), dp(24), dp(24));
        l.setBackgroundColor(Color.parseColor("#0B1020"));
        TextView t = new TextView(this); t.setText("🏨\nকোন হোটেল?\nWhich hotel?"); t.setTextColor(Color.WHITE); t.setTextSize(28); t.setGravity(Gravity.CENTER); t.setTypeface(Typeface.DEFAULT_BOLD);
        l.addView(t, new LinearLayout.LayoutParams(-1, -2));
        String[][] sites = {{"makkah", "🕋  মক্কা · Makkah"}, {"medina", "🕌  মদিনা · Madina"}};
        for (String[] s : sites) {
            Button btn = new Button(this); btn.setText(s[1]); btn.setTextSize(26); btn.setAllCaps(false); btn.setTypeface(Typeface.DEFAULT_BOLD);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, dp(110)); lp.topMargin = dp(20);
            btn.setOnClickListener(v -> { Hrm.prefs(this).edit().putString("site", s[0]).apply(); start(); });
            l.addView(btn, lp);
        }
        setContentView(l);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void start() {
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0B1020"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false); s.setGeolocationEnabled(true);
        s.setUserAgentString(s.getUserAgentString() + " HRMApp/" + Hrm.version(this));
        web.addJavascriptInterface(new Bridge(), "HRMApp");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if ("pms.raajsoftware.com".equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest r) {   // the page's camera (face scan)
                runOnUiThread(() -> {
                    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) r.grant(r.getResources());
                    else { pendingWebPerm = r; requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_PERMS); }
                });
            }
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) { cb.invoke(origin, true, false); }
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {   // a photo for a task or a doctor's note
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                camUri = PhotoProvider.newPhoto(MainActivity.this, "page");
                Intent cam = new Intent(android.provider.MediaStore.ACTION_IMAGE_CAPTURE).putExtra(android.provider.MediaStore.EXTRA_OUTPUT, camUri)
                        .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try { startActivityForResult(cam, REQ_FILE); } catch (Exception e) { fileCb.onReceiveValue(null); fileCb = null; return false; }
                return true;
            }
        });
        setContentView(web);
        web.loadUrl(Hrm.PAGE + "?site=" + Hrm.site(this) + "&app=1");
        askPermissions();
        if (!Hrm.key(this).isEmpty()) TaskService.start(this);
        checkUpdate();
    }

    private void askPermissions() {
        List<String> want = new ArrayList<>();
        for (String p : new String[]{Manifest.permission.CAMERA, Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION})
            if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) want.add(p);
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) want.add(Manifest.permission.POST_NOTIFICATIONS);
        if (!want.isEmpty()) requestPermissions(want.toArray(new String[0]), REQ_PERMS);
        else askOverlay();
    }
    @Override public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
        if (pendingWebPerm != null) {
            if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) pendingWebPerm.grant(pendingWebPerm.getResources()); else pendingWebPerm.deny();
            pendingWebPerm = null;
        }
        askOverlay();
    }

    /** "Display over other apps" — so a new task shows on top of whatever is on the screen */
    private void askOverlay() {
        if (askedOverlay) return;
        askedOverlay = true;
        if (Settings.canDrawOverlays(this)) { askBattery(); return; }
        big("📋⬆️\n\nনতুন কাজ পর্দার উপরে দেখাতে অনুমতি দিন\n\nAllow HRM to show new tasks over the screen",
                "✅  ঠিক আছে · OK", () -> {
                    try { startActivityForResult(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())), REQ_OVERLAY); }
                    catch (Exception e) { askBattery(); }
                });
    }
    /** Keep the task watcher running on phones that put apps to sleep */
    @SuppressLint("BatteryLife")
    private void askBattery() {
        PowerManager pm = getSystemService(PowerManager.class);
        if (pm == null || pm.isIgnoringBatteryOptimizations(getPackageName())) return;
        big("🔋\n\nকাজের খবর পেতে HRM চালু রাখুন\n\nKeep HRM running to get your tasks", "✅  ঠিক আছে · OK", () -> {
            try { startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName()))); } catch (Exception ignored) { }
        });
    }
    private void big(String msg, String ok, Runnable then) {
        TextView t = new TextView(this); t.setText(msg); t.setTextSize(22); t.setGravity(Gravity.CENTER); t.setPadding(dp(20), dp(24), dp(20), dp(8)); t.setTextColor(Color.BLACK);
        new AlertDialog.Builder(this).setView(t).setCancelable(false).setPositiveButton(ok, (d, w) -> then.run()).show();
    }

    /** A newer app on the download page → "update" (the page itself is always the newest — this is for the app shell) */
    private void checkUpdate() {
        new Thread(() -> {
            try {
                JSONObject v = new JSONObject(Hrm.get(Hrm.VERSION_URL + "?t=" + System.currentTimeMillis()));
                if (v.optLong("code", 0) > Hrm.versionCode(this)) runOnUiThread(() -> big("⬇️📱\n\nনতুন HRM অ্যাপ এসেছে\n\nA new HRM app is ready", "⬇️  আপডেট · Update", () -> {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(v.optString("url", "https://pms.raajsoftware.com/hrm/downloads/")))); } catch (Exception ignored) { }
                }));
            } catch (Exception ignored) { }
        }).start();
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        if (req == REQ_FILE && fileCb != null) { fileCb.onReceiveValue(res == RESULT_OK && camUri != null ? new Uri[]{camUri} : null); fileCb = null; }
        if (req == REQ_OVERLAY) askBattery();
    }
    @Override public void onBackPressed() { if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed(); }
    @Override protected void onResume() { super.onResume(); if (web != null && !Hrm.key(this).isEmpty()) TaskService.start(this); }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    /** window.HRMApp — called by the check-in page */
    private final class Bridge {
        @JavascriptInterface public String getKey() { return Hrm.key(MainActivity.this); }
        @JavascriptInterface public void setKey(String key, String site, String name) {
            Hrm.prefs(MainActivity.this).edit().putString("key", key).putString("site", site).putString("name", name).remove("seen").remove("shown").remove("leaves").apply();
            runOnUiThread(() -> TaskService.start(MainActivity.this));
        }
        @JavascriptInterface public void clearKey() {
            Hrm.prefs(MainActivity.this).edit().remove("key").remove("name").remove("seen").remove("shown").remove("leaves").apply();
            runOnUiThread(() -> TaskService.stop(MainActivity.this));
        }
        @JavascriptInterface public void setLang(String l) { Hrm.prefs(MainActivity.this).edit().putString("lang", l).apply(); }
        @JavascriptInterface public String model() { return (Build.MANUFACTURER + " " + Build.MODEL).trim(); }
        @JavascriptInterface public String version() { return Hrm.version(MainActivity.this); }
    }
}
