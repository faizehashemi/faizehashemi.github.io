package com.raajsoftware.hrm;

import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * A new task, over whatever is on the screen: the task in big Bangla (English under it), where and when, and four big buttons —
 * 🔊 read it aloud · 📷 photo of the finished work (optional, then it is done) · ✅ done · ✖ later (it comes back in an hour).
 */
final class Overlay {
    private static View cur;
    static boolean isShowing() { return cur != null; }

    static void show(Context ctx, JSONObject t) {
        if (cur != null) return;
        Context c = ctx.getApplicationContext();
        WindowManager wm = c.getSystemService(WindowManager.class);
        long id = t.optLong("id");
        String bn = t.optString("title_local"), en = t.optString("title"), place = t.optString("place"), due = t.optString("due");
        boolean urgent = "high".equals(t.optString("priority")), wantPhoto = t.optInt("need_photo", 0) == 1;

        LinearLayout card = new LinearLayout(c); card.setOrientation(LinearLayout.VERTICAL); card.setPadding(dp(c, 20), dp(c, 18), dp(c, 20), dp(c, 18));
        GradientDrawable bg = new GradientDrawable(); bg.setColor(Color.parseColor("#FFFDF7")); bg.setCornerRadius(dp(c, 26));
        bg.setStroke(dp(c, 5), Color.parseColor(urgent ? "#DC2626" : "#F5D78E")); card.setBackground(bg);
        boolean bnL = "bn".equals(Hrm.lang(c));
        card.addView(text(c, (urgent ? "⚠️ " : "") + "📋  " + Hrm.t(c, "new"), 20, "#7A5A10", true));
        card.addView(text(c, bnL && !bn.isEmpty() ? bn : en, 30, "#0B1020", true));
        if (bnL && !bn.isEmpty()) card.addView(text(c, en, 17, "#44403C", false));
        if (!place.isEmpty()) card.addView(text(c, "📍 " + place, 22, "#0B1020", true));
        if (!due.isEmpty()) card.addView(text(c, "⏰ " + due, 22, "#0B1020", true));
        JSONArray steps = t.optJSONArray("checklist");
        if (steps != null) for (int k = 0; k < steps.length() && k < 6; k++) card.addView(text(c, "☐ " + steps.optString(k), 17, "#44403C", false));
        if (wantPhoto) card.addView(text(c, "📷 " + Hrm.t(c, "takephoto"), 17, "#B45309", true));

        LinearLayout row1 = row(c), row2 = row(c);
        row1.addView(button(c, "🔊", Hrm.t(c, "listen").replace(" · ", "\n"), "#93C5FD", v -> Hrm.say(c, bn.isEmpty() ? en : bn, en)), weight());
        row1.addView(button(c, "📷", Hrm.t(c, "photo").replace(" · ", "\n"), "#FDE68A", v -> { hide(c); c.startActivity(new Intent(c, PhotoActivity.class).putExtra("task", id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }), weight());
        row2.addView(button(c, "✅", Hrm.t(c, "done").replace(" · ", "\n"), "#34D399", v -> done(c, id, v)), weight(1.4f));
        row2.addView(button(c, "✖", Hrm.t(c, "later").replace(" · ", "\n"), "#E7E5E4", v -> hide(c)), weight(0.8f));
        card.addView(row1); card.addView(row2);

        ScrollView sv = new ScrollView(c); sv.addView(card);
        LinearLayout wrap = new LinearLayout(c); wrap.setGravity(Gravity.CENTER); wrap.setPadding(dp(c, 14), dp(c, 14), dp(c, 14), dp(c, 14));
        wrap.setBackgroundColor(Color.parseColor("#B30B1020")); wrap.addView(sv, new LinearLayout.LayoutParams(-1, -2));
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(-1, -1, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON, PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.CENTER;
        try { wm.addView(wrap, lp); cur = wrap; } catch (Exception e) { cur = null; return; }
        try { Vibrator vb = c.getSystemService(Vibrator.class); if (vb != null) vb.vibrate(VibrationEffect.createWaveform(new long[]{0, 300, 150, 300}, -1)); } catch (Exception ignored) { }
        Hrm.say(c, bn.isEmpty() ? en : bn, en);
    }

    static void hide(Context c) {
        if (cur == null) return;
        try { c.getApplicationContext().getSystemService(WindowManager.class).removeView(cur); } catch (Exception ignored) { }
        cur = null;
    }

    private static void done(Context c, long id, View btn) {
        btn.setEnabled(false); btn.setAlpha(.5f);
        Handler ui = new Handler(Looper.getMainLooper());
        new Thread(() -> {
            try {
                Hrm.post(c, "/api/public/hr/app/task", new JSONObject().put("task_id", id).put("action", "done"));
                ui.post(() -> { hide(c); toast(c, "✅✅  " + Hrm.t(c, "done")); TaskService.now(c); });
            } catch (Exception e) {
                ui.post(() -> { btn.setEnabled(true); btn.setAlpha(1f); toast(c, "❌ " + e.getMessage()); });
            }
        }).start();
    }

    static void toast(Context c, String s) { Toast t = Toast.makeText(c.getApplicationContext(), s, Toast.LENGTH_LONG); t.show(); }

    private static TextView text(Context c, String s, int sp, String color, boolean bold) {
        TextView v = new TextView(c); v.setText(s); v.setTextSize(sp); v.setTextColor(Color.parseColor(color)); v.setPadding(0, dp(c, 4), 0, dp(c, 4));
        if (bold) v.setTypeface(Typeface.DEFAULT_BOLD);
        return v;
    }
    private static LinearLayout row(Context c) { LinearLayout r = new LinearLayout(c); r.setOrientation(LinearLayout.HORIZONTAL); r.setPadding(0, dp(c, 10), 0, 0); return r; }
    private static LinearLayout.LayoutParams weight() { return weight(1f); }
    private static LinearLayout.LayoutParams weight(float w) { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, -2, w); p.setMargins(6, 6, 6, 6); return p; }
    private static Button button(Context c, String icon, String label, String color, View.OnClickListener on) {
        Button b = new Button(c); b.setText(icon + "\n" + label); b.setAllCaps(false); b.setTextSize(20); b.setTypeface(Typeface.DEFAULT_BOLD); b.setTextColor(Color.parseColor("#0B1020"));
        GradientDrawable d = new GradientDrawable(); d.setColor(Color.parseColor(color)); d.setCornerRadius(dp(c, 18)); b.setBackground(d);
        b.setMinHeight(dp(c, 110)); b.setPadding(4, dp(c, 10), 4, dp(c, 10)); b.setOnClickListener(on);
        return b;
    }
    private static int dp(Context c, int v) { return Math.round(v * c.getResources().getDisplayMetrics().density); }
}
