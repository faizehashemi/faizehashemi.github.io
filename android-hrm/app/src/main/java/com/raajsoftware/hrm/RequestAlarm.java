package com.raajsoftware.hrm;

import android.content.Context;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

/**
 * A guest / staff request (Rooms → Maintenance & services) that nobody has taken yet: the phone RINGS like an alarm — the alarm sound on a loop
 * and a long vibration — and a big card shows over the screen, until someone presses ✋ "I'm going" (it is theirs; everyone else's phone stops)
 * or 🔇 quiet. It stops by itself after 2 minutes and rings again 5 minutes later while still nobody has it (TaskService).
 */
final class RequestAlarm {
    private static View cur; private static long curId;
    private static MediaPlayer player; private static Handler ui = new Handler(Looper.getMainLooper());
    static long showing() { return cur == null ? 0 : curId; }

    static void ring(Context ctx, JSONObject r) {
        Context c = ctx.getApplicationContext();
        long id = r.optLong("id");
        if (cur != null && curId == id) return;
        stop(c);
        sound(c);
        if (Settings.canDrawOverlays(c)) card(c, r);
        curId = id;
        ui.postDelayed(() -> quiet(c), 120_000);   // never ring for ever
    }

    private static void sound(Context c) {
        try {
            Uri u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (u == null) u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            player.setDataSource(c, u); player.setLooping(true); player.prepare(); player.start();
        } catch (Exception e) { player = null; }
        try { Vibrator v = c.getSystemService(Vibrator.class); if (v != null) v.vibrate(VibrationEffect.createWaveform(new long[]{0, 900, 400, 900, 400, 1500, 700}, 0)); } catch (Exception ignored) { }
    }
    /** the sound and the vibration stop; the card stays */
    static void quiet(Context c) {
        try { if (player != null) { player.stop(); player.release(); } } catch (Exception ignored) { }
        player = null;
        try { Vibrator v = c.getSystemService(Vibrator.class); if (v != null) v.cancel(); } catch (Exception ignored) { }
    }
    /** everything stops: the request was taken (by anyone), done, or another one comes */
    static void stop(Context c) {
        quiet(c);
        ui.removeCallbacksAndMessages(null);
        if (cur != null) { try { c.getApplicationContext().getSystemService(WindowManager.class).removeView(cur); } catch (Exception ignored) { } }
        cur = null; curId = 0;
    }

    private static void card(Context c, JSONObject r) {
        long id = r.optLong("id");
        String kind = r.optString("kind"), room = r.optString("room"), bld = r.optString("building");
        boolean staff = "staffbot".equals(r.optString("source"));
        String what = join(r.optString("area"), r.optString("item"), r.optString("slot").isEmpty() ? "" : "⏰ " + r.optString("slot"));
        String icon = "roomservice".equals(kind) ? "🛎️" : "staff".equals(kind) ? "👷" : "🛠️";

        LinearLayout card = new LinearLayout(c); card.setOrientation(LinearLayout.VERTICAL); card.setPadding(dp(c, 20), dp(c, 18), dp(c, 20), dp(c, 18));
        GradientDrawable bg = new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[]{Color.parseColor("#FFF1E6"), Color.WHITE});
        bg.setCornerRadius(dp(c, 28)); bg.setStroke(dp(c, 6), Color.parseColor("#EA580C")); card.setBackground(bg);
        card.addView(text(c, "🔔 " + icon + "  " + Hrm.t(c, "newreq"), 22, "#C2410C", true));
        card.addView(text(c, (staff ? "👷 " : "🚪 ") + room + (bld.isEmpty() ? "" : "  ·  " + bld), 36, "#111827", true));
        if (!what.isEmpty()) card.addView(text(c, what, 24, "#1F2937", true));
        String t = r.optString("text"); if (!t.isEmpty()) card.addView(text(c, t.length() > 220 ? t.substring(0, 220) + "…" : t, 18, "#374151", false));

        LinearLayout row = new LinearLayout(c); row.setOrientation(LinearLayout.HORIZONTAL); row.setPadding(0, dp(c, 14), 0, 0);
        Button go = button(c, "✋\n" + Hrm.t(c, "going").replace(" · ", "\n"), "#22C55E");
        Button hush = button(c, "🔇\n" + Hrm.t(c, "silence").replace(" · ", "\n"), "#E5E7EB");
        go.setOnClickListener(v -> take(c, id, go));
        hush.setOnClickListener(v -> stop(c));
        LinearLayout.LayoutParams a = new LinearLayout.LayoutParams(0, -2, 1.5f), b = new LinearLayout.LayoutParams(0, -2, 1f); a.setMargins(6, 6, 6, 6); b.setMargins(6, 6, 6, 6);
        row.addView(go, a); row.addView(hush, b); card.addView(row);

        LinearLayout wrap = new LinearLayout(c); wrap.setGravity(Gravity.CENTER); wrap.setPadding(dp(c, 14), dp(c, 14), dp(c, 14), dp(c, 14));
        wrap.setBackgroundColor(Color.parseColor("#CC7C2D12")); wrap.addView(card, new LinearLayout.LayoutParams(-1, -2));
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(-1, -1, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON, PixelFormat.TRANSLUCENT);
        try { c.getSystemService(WindowManager.class).addView(wrap, lp); cur = wrap; } catch (Exception e) { cur = null; }
    }

    private static void take(Context c, long id, View btn) {
        btn.setEnabled(false); btn.setAlpha(.5f); quiet(c);
        new Thread(() -> {
            try {
                JSONObject r = Hrm.post(c, "/api/public/hr/app/request", new JSONObject().put("request_id", id).put("action", "take"));
                ui.post(() -> { stop(c); Overlay.toast(c, r.optBoolean("ok") ? "✋✅  " + Hrm.t(c, "yours") : "👤 " + Hrm.t(c, "takenby") + " " + r.optString("taken_by")); TaskService.now(c); });
            } catch (Exception e) { ui.post(() -> { btn.setEnabled(true); btn.setAlpha(1f); Overlay.toast(c, "❌ " + e.getMessage()); }); }
        }).start();
    }

    private static String join(String... p) { StringBuilder s = new StringBuilder(); for (String x : p) if (x != null && !x.isEmpty()) { if (s.length() > 0) s.append("  ·  "); s.append(x); } return s.toString(); }
    private static TextView text(Context c, String s, int sp, String color, boolean bold) {
        TextView v = new TextView(c); v.setText(s); v.setTextSize(sp); v.setTextColor(Color.parseColor(color)); v.setPadding(0, dp(c, 4), 0, dp(c, 4)); if (bold) v.setTypeface(Typeface.DEFAULT_BOLD); return v;
    }
    private static Button button(Context c, String label, String color) {
        Button b = new Button(c); b.setText(label); b.setAllCaps(false); b.setTextSize(22); b.setTypeface(Typeface.DEFAULT_BOLD); b.setTextColor(Color.parseColor("#0B1020"));
        GradientDrawable d = new GradientDrawable(); d.setColor(Color.parseColor(color)); d.setCornerRadius(dp(c, 20)); b.setBackground(d); b.setMinHeight(dp(c, 120)); return b;
    }
    private static int dp(Context c, int v) { return Math.round(v * c.getResources().getDisplayMetrics().density); }
}
