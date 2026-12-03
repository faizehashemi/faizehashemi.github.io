package com.raajsoftware.hrm;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.HashSet;
import java.util.Set;

/**
 * The task watcher: a quiet always-on notification ("HRM is on") and a look at the PMS every minute for this person's open tasks and
 * leave answers. A new task rings, shows a notification and appears over the screen (Overlay) with the photo and Done buttons; an
 * open task comes back over the screen every hour until it is done. Leave approved / refused rings with ✅ / ❌.
 */
public class TaskService extends Service {
    static final long EVERY = 60_000, REMIND = 60 * 60_000;
    private Handler bg, ui;
    private HandlerThread thread;

    static void start(Context c) {
        if (Hrm.key(c).isEmpty()) return;
        try { c.startForegroundService(new Intent(c, TaskService.class)); } catch (Exception ignored) { }
    }
    static void stop(Context c) { c.stopService(new Intent(c, TaskService.class)); }
    /** poll at once (after a task was done from the screen) */
    static void now(Context c) { try { c.startForegroundService(new Intent(c, TaskService.class).setAction("now")); } catch (Exception ignored) { } }

    @Override public void onCreate() {
        super.onCreate();
        Hrm.channels(this);
        thread = new HandlerThread("hrm-watch"); thread.start();
        bg = new Handler(thread.getLooper()); ui = new Handler(Looper.getMainLooper());
    }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        Notification n = new Notification.Builder(this, Hrm.CH_WATCH).setSmallIcon(R.drawable.ic_stat)
                .setContentTitle("HRM ✓ " + Hrm.name(this)).setContentText(Hrm.t(this, "running"))
                .setContentIntent(open(0)).setOngoing(true).build();
        if (Hrm.newer(29)) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC); else startForeground(1, n);
        if (Hrm.key(this).isEmpty()) { stopSelf(); return START_NOT_STICKY; }
        bg.removeCallbacksAndMessages(null);
        bg.post(this::loop);
        return START_STICKY;
    }

    private void loop() {
        try { poll(); } catch (Exception ignored) { }
        if (!Hrm.key(this).isEmpty()) bg.postDelayed(this::loop, EVERY);
        else ui.post(this::stopSelf);
    }

    private void poll() throws Exception {
        JSONObject r;
        try { r = Hrm.post(this, "/api/public/hr/app/poll", new JSONObject()); }
        catch (Hrm.ApiError e) {   // the phone was unlinked or the person left: stop watching
            if (e.code == 401) { Hrm.prefs(this).edit().remove("key").apply(); }
            return;
        }
        SharedPreferences p = Hrm.prefs(this);
        if (!r.optString("lang").isEmpty() && !p.contains("lang")) p.edit().putString("lang", r.optString("lang")).apply();
        int bioMissing = r.optInt("bio_missing", 0);
        String today = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(new java.util.Date());
        int hour = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY);
        if (bioMissing > 0 && hour >= 9 && hour < 21 && !today.equals(p.getString("bioDay", ""))) {   // the "add your details" reminder: once a day, in the daytime
            p.edit().putString("bioDay", today).apply();
            getSystemService(NotificationManager.class).notify(3, new Notification.Builder(this, Hrm.CH_LEAVE).setSmallIcon(R.drawable.ic_stat)
                    .setContentTitle("🪪📞 " + Hrm.t(this, "bio")).setContentText(Hrm.t(this, "biotext")).setContentIntent(open(3)).setAutoCancel(true).build());
        }
        Set<String> seen = new HashSet<>(p.getStringSet("seen", new HashSet<>()));
        Set<String> shown = new HashSet<>(p.getStringSet("shown", new HashSet<>()));   // "taskId:when last shown over the screen"
        NotificationManager nm = getSystemService(NotificationManager.class);
        JSONArray tasks = r.optJSONArray("tasks"); if (tasks == null) tasks = new JSONArray();
        Set<String> open = new HashSet<>();
        long t = System.currentTimeMillis();
        JSONObject toShow = null;
        for (int k = 0; k < tasks.length(); k++) {
            JSONObject task = tasks.getJSONObject(k);
            String tid = String.valueOf(task.getLong("id"));
            open.add(tid);
            if (!seen.contains(tid)) { seen.add(tid); notifyTask(nm, task); }
            long last = 0; for (String s : shown) if (s.startsWith(tid + ":")) last = Long.parseLong(s.substring(tid.length() + 1));
            if (toShow == null && t - last > REMIND) toShow = task;
        }
        // tasks done or gone: their notifications go, and they are forgotten
        for (String tid : new HashSet<>(seen)) if (!open.contains(tid)) { seen.remove(tid); nm.cancel(1000 + Integer.parseInt(tid) % 100000); }
        Set<String> keep = new HashSet<>(); for (String s : shown) if (open.contains(s.substring(0, s.indexOf(':')))) keep.add(s);
        if (toShow != null && Settings.canDrawOverlays(this) && !Overlay.isShowing()) {
            final JSONObject task = toShow; String tid = String.valueOf(task.getLong("id"));
            keep.removeIf(s -> s.startsWith(tid + ":")); keep.add(tid + ":" + t);
            ui.post(() -> Overlay.show(this, task));
        }
        p.edit().putStringSet("seen", seen).putStringSet("shown", keep).apply();

        // guest / staff requests: ring for one nobody has taken (again every 5 minutes); stop when it is taken or done
        JSONArray rq = r.optJSONArray("requests"); if (rq == null) rq = new JSONArray();
        Set<String> rung = new HashSet<>(p.getStringSet("rung", new HashSet<>()));   // "id:when it last rang"
        Set<String> openNew = new HashSet<>(); JSONObject ringNow = null;
        for (int k = 0; k < rq.length(); k++) {
            JSONObject q = rq.getJSONObject(k); String id = String.valueOf(q.getLong("id"));
            if (!"new".equals(q.optString("status"))) continue;
            openNew.add(id);
            long last = 0; for (String s : rung) if (s.startsWith(id + ":")) last = Long.parseLong(s.substring(id.length() + 1));
            if (ringNow == null && t - last > 5 * 60_000) ringNow = q;
        }
        long showing = RequestAlarm.showing();
        if (showing != 0 && !openNew.contains(String.valueOf(showing))) ui.post(() -> RequestAlarm.stop(this));   // someone took it
        Set<String> keepR = new HashSet<>(); for (String s : rung) if (openNew.contains(s.substring(0, s.indexOf(':')))) keepR.add(s);
        for (String s : rung) { String id = s.substring(0, s.indexOf(':')); if (!openNew.contains(id)) nm.cancel(7000 + Integer.parseInt(id) % 100000); }
        if (ringNow != null) {
            final JSONObject q = ringNow; String id = String.valueOf(q.getLong("id"));
            keepR.removeIf(s -> s.startsWith(id + ":")); keepR.add(id + ":" + t);
            String where = ("staffbot".equals(q.optString("source")) ? "👷 " : "🚪 ") + q.optString("room") + (q.optString("building").isEmpty() ? "" : " · " + q.optString("building"));
            String what = (q.optString("area") + " " + q.optString("item") + " " + q.optString("slot")).trim();
            Notification nt = new Notification.Builder(this, Hrm.CH_REQ).setSmallIcon(R.drawable.ic_stat)
                    .setContentTitle("🔔 " + Hrm.t(this, "newreq") + "  " + where).setContentText(what.isEmpty() ? q.optString("text") : what)
                    .setStyle(new Notification.BigTextStyle().bigText(where + "\n" + what + "\n" + q.optString("text")))
                    .setCategory(Notification.CATEGORY_ALARM).setContentIntent(open(4)).setAutoCancel(true).build();
            nt.flags |= Notification.FLAG_INSISTENT;   // the sound repeats until the notification is opened or cleared
            nm.notify(7000 + (int) (q.getLong("id") % 100000), nt);
            ui.post(() -> RequestAlarm.ring(this, q));
        }
        p.edit().putStringSet("rung", keepR).apply();

        // leave answers
        JSONArray lv = r.optJSONArray("leaves"); Set<String> told = new HashSet<>(p.getStringSet("leaves", new HashSet<>()));
        if (lv != null) for (int k = 0; k < lv.length(); k++) {
            JSONObject l = lv.getJSONObject(k); String id = l.getLong("id") + ":" + l.optString("status");
            if (told.contains(id)) continue;
            told.add(id);
            boolean ok = "approved".equals(l.optString("status"));
            String dates = dm(l.optString("from_day")) + (l.optString("to_day").equals(l.optString("from_day")) ? "" : " → " + dm(l.optString("to_day")));
            nm.notify(5000 + (int) (l.getLong("id") % 100000), new Notification.Builder(this, Hrm.CH_LEAVE).setSmallIcon(R.drawable.ic_stat)
                    .setContentTitle(ok ? "✅ " + Hrm.t(this, "leaveok") : "❌ " + Hrm.t(this, "leaveno"))
                    .setContentText("📅 " + dates).setStyle(new Notification.BigTextStyle().bigText((ok ? "✅✅✅  " : "❌❌❌  ") + "📅 " + dates))
                    .setContentIntent(open(2)).setAutoCancel(true).build());
        }
        p.edit().putStringSet("leaves", told).apply();
    }

    private void notifyTask(NotificationManager nm, JSONObject task) throws Exception {
        String bn = task.optString("title_local"), en = task.optString("title");
        String where = task.optString("place"), due = task.optString("due");
        String body = (bn.isEmpty() || !"bn".equals(Hrm.lang(this)) ? en : bn + "\n" + en) + (where.isEmpty() ? "" : "\n📍 " + where) + (due.isEmpty() ? "" : "\n⏰ " + due);
        nm.notify(1000 + (int) (task.getLong("id") % 100000), new Notification.Builder(this, Hrm.CH_TASK).setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(("high".equals(task.optString("priority")) ? "⚠️ " : "") + "📋 " + Hrm.t(this, "new"))
                .setContentText("bn".equals(Hrm.lang(this)) && !bn.isEmpty() ? bn : en).setStyle(new Notification.BigTextStyle().bigText(body))
                .setCategory(Notification.CATEGORY_REMINDER).setContentIntent(open(1)).setAutoCancel(true).build());
    }
    private static String dm(String d) { return d.length() >= 10 ? Integer.parseInt(d.substring(8, 10)) + "/" + Integer.parseInt(d.substring(5, 7)) : d; }
    private PendingIntent open(int code) {
        return PendingIntent.getActivity(this, code, new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    @Override public void onDestroy() { bg.removeCallbacksAndMessages(null); thread.quitSafely(); super.onDestroy(); }
    @Override public IBinder onBind(Intent i) { return null; }
}
