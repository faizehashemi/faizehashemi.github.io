package com.raajsoftware.hrm;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.AudioAttributes;
import android.media.ExifInterface;
import android.media.RingtoneManager;
import android.os.Build;
import android.speech.tts.TextToSpeech;
import android.util.Base64;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Shared bits: the saved link (key, site, name), the PMS API, the notification channels, photos, and speaking a task aloud. */
final class Hrm {
    static final String PAGE = "https://pms.raajsoftware.com/hr/";
    static final String API = "https://pms-api.tkamlapur.workers.dev";
    static final String VERSION_URL = "https://pms.raajsoftware.com/hrm/downloads/version.json";
    static final String CH_TASK = "tasks", CH_LEAVE = "leave", CH_WATCH = "watch", CH_REQ = "requests2";

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("hrm", Context.MODE_PRIVATE); }
    static String key(Context c) { return prefs(c).getString("key", ""); }
    static String site(Context c) { return prefs(c).getString("site", ""); }
    static String name(Context c) { return prefs(c).getString("name", ""); }
    static String lang(Context c) { return prefs(c).getString("lang", "bn"); }

    /** The few words the app shows itself (the pop-up, notifications), in the person's language: Bangla / Urdu / Arabic with English after it */
    private static final java.util.Map<String, String[]> W = new java.util.HashMap<>();
    private static void w(String k, String bn, String en, String ur, String ar) { W.put(k, new String[]{bn, en, ur, ar}); }
    static {
        w("new", "নতুন কাজ", "New task", "نیا کام", "مهمة جديدة");
        w("listen", "শুনুন", "Listen", "سنیں", "استمع");
        w("photo", "ছবি", "Photo", "تصویر", "صورة");
        w("done", "শেষ", "Done", "مکمل", "تم");
        w("later", "পরে", "Later", "بعد میں", "لاحقاً");
        w("takephoto", "কাজ শেষে ছবি তুলুন", "take a photo when done", "کام کے بعد تصویر لیں", "التقط صورة بعد الانتهاء");
        w("sending", "পাঠানো হচ্ছে…", "Sending…", "بھیجا جا رہا ہے…", "جارٍ الإرسال…");
        w("donephoto", "ছবি সহ শেষ", "Done with photo", "تصویر کے ساتھ مکمل", "تم مع صورة");
        w("nocamera", "ক্যামেরা নেই", "No camera", "کیمرہ نہیں", "لا توجد كاميرا");
        w("running", "কাজ এলে জানানো হবে", "You will be told of new tasks", "نیا کام آنے پر بتایا جائے گا", "سيتم إعلامك بالمهام الجديدة");
        w("leaveok", "ছুটি মঞ্জুর", "Leave approved", "چھٹی منظور", "تمت الموافقة على الإجازة");
        w("leaveno", "ছুটি মঞ্জুর হয়নি", "Leave refused", "چھٹی نامنظور", "رُفضت الإجازة");
        w("newreq", "নতুন অনুরোধ!", "NEW REQUEST!", "نئی درخواست!", "طلب جديد!");
        w("going", "আমি যাচ্ছি", "I'm going", "میں جا رہا ہوں", "أنا ذاهب");
        w("silence", "চুপ", "Quiet", "خاموش", "صامت");
        w("yours", "আপনার দায়িত্ব", "It's yours", "آپ کی ذمہ داری", "إنه لك");
        w("takenby", "নিয়েছে", "Taken by", "لے لیا", "أخذه");
        w("bio", "আপনার তথ্য দিন", "Add your details", "اپنی معلومات دیں", "أضف بياناتك");
        w("biotext", "ফোন, ইকামা, তারিখ — অ্যাপ খুলুন", "Phone, Iqama, dates — open the app", "فون، اقامہ، تاریخیں — ایپ کھولیں", "الهاتف، الإقامة، التواريخ — افتح التطبيق");
    }
    static String t(Context c, String k) {
        String[] v = W.get(k); if (v == null) return k;
        String l = lang(c);
        int i = "en".equals(l) ? 1 : "ur".equals(l) ? 2 : "ar".equals(l) ? 3 : 0;
        return i == 1 ? v[1] : v[i] + " · " + v[1];
    }

    static String version(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Exception e) { return "?"; }
    }
    static long versionCode(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).getLongVersionCode(); } catch (Exception e) { return 0; }
    }

    /** POST a JSON body (site and key added) to the PMS API; the reply as JSON, or an exception with the server's message */
    static JSONObject post(Context c, String path, JSONObject body) throws Exception {
        body.put("site", site(c));
        if (!body.has("key")) body.put("key", key(c));
        body.put("v", version(c));
        HttpURLConnection h = (HttpURLConnection) new URL(API + path).openConnection();
        h.setConnectTimeout(15000); h.setReadTimeout(30000);
        h.setRequestMethod("POST"); h.setDoOutput(true);
        h.setRequestProperty("Content-Type", "application/json");
        try (OutputStream o = h.getOutputStream()) { o.write(body.toString().getBytes(StandardCharsets.UTF_8)); }
        int code = h.getResponseCode();
        String text = read(code >= 400 ? h.getErrorStream() : h.getInputStream());
        JSONObject j = text.isEmpty() ? new JSONObject() : new JSONObject(text);
        if (code >= 400) throw new ApiError(code, j.optString("error", "Error " + code));
        return j;
    }
    static String get(String url) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        h.setConnectTimeout(10000); h.setReadTimeout(15000); h.setUseCaches(false);
        return read(h.getInputStream());
    }
    static String read(InputStream in) throws Exception {
        if (in == null) return "";
        ByteArrayOutputStream b = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int n;
        while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
        in.close();
        return b.toString("UTF-8");
    }
    static final class ApiError extends Exception {
        final int code;
        ApiError(int code, String msg) { super(msg); this.code = code; }
    }

    static void channels(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        AudioAttributes aa = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
        NotificationChannel t = new NotificationChannel(CH_TASK, "কাজ · Tasks", NotificationManager.IMPORTANCE_HIGH);
        t.enableVibration(true); t.setVibrationPattern(new long[]{0, 400, 200, 400, 200, 600});
        t.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), aa);
        nm.createNotificationChannel(t);
        NotificationChannel l = new NotificationChannel(CH_LEAVE, "ছুটি · Leave", NotificationManager.IMPORTANCE_HIGH);
        l.enableVibration(true);
        nm.createNotificationChannel(l);
        // guest / staff requests: the ALARM sound, so it is heard over everything
        NotificationChannel q = new NotificationChannel(CH_REQ, "অনুরোধ · Requests (ringing)", NotificationManager.IMPORTANCE_HIGH);
        q.enableVibration(true); q.setVibrationPattern(new long[]{0, 900, 400, 900, 400, 1500});
        q.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        q.setBypassDnd(true);
        nm.createNotificationChannel(q);
        NotificationChannel w = new NotificationChannel(CH_WATCH, "HRM চালু · HRM running", NotificationManager.IMPORTANCE_MIN);
        w.setShowBadge(false);
        nm.createNotificationChannel(w);
    }

    /** A photo file (the camera wrote it) → a JPEG data: URL the server takes (at most ~190 000 characters) */
    static String photoDataUrl(File f) throws Exception {
        BitmapFactory.Options o = new BitmapFactory.Options(); o.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(f.getAbsolutePath(), o);
        int max = Math.max(o.outWidth, o.outHeight), sample = 1;
        while (max / (sample * 2) >= 900) sample *= 2;
        BitmapFactory.Options d = new BitmapFactory.Options(); d.inSampleSize = sample;
        Bitmap b = BitmapFactory.decodeFile(f.getAbsolutePath(), d);
        if (b == null) throw new Exception("No photo");
        float k = Math.min(1f, 900f / Math.max(b.getWidth(), b.getHeight()));
        Matrix m = new Matrix(); m.postScale(k, k);
        try {   // cameras save portrait photos sideways with an EXIF note — turn them upright
            int r = new ExifInterface(f.getAbsolutePath()).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
            if (r == ExifInterface.ORIENTATION_ROTATE_90) m.postRotate(90); else if (r == ExifInterface.ORIENTATION_ROTATE_180) m.postRotate(180); else if (r == ExifInterface.ORIENTATION_ROTATE_270) m.postRotate(270);
        } catch (Exception ignored) { }
        Bitmap s = Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true);
        String url = "";
        for (int round = 0; round < 4; round++) {   // lower the quality, then the size, until it fits
            for (int q : new int[]{72, 60, 48, 36}) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                s.compress(Bitmap.CompressFormat.JPEG, q, out);
                url = "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
                if (url.length() < 190000) return url;
            }
            s = Bitmap.createScaledBitmap(s, Math.max(1, s.getWidth() * 3 / 4), Math.max(1, s.getHeight() * 3 / 4), true);
        }
        return url;
    }

    /** Speak a task aloud — in Bangla where the phone has the voice, else in English */
    private static TextToSpeech tts; private static boolean ttsReady;
    static void say(Context c, String banglaText, String english) {
        final String bangla = "bn".equals(lang(c)) ? banglaText : "";
        if (tts == null) {
            tts = new TextToSpeech(c.getApplicationContext(), s -> { ttsReady = s == TextToSpeech.SUCCESS; speakNow(bangla, english); });
            return;
        }
        speakNow(bangla, english);
    }
    private static void speakNow(String bangla, String english) {
        if (!ttsReady || tts == null) return;
        boolean bn = bangla != null && !bangla.isEmpty() && tts.isLanguageAvailable(new Locale("bn", "BD")) >= TextToSpeech.LANG_AVAILABLE;
        tts.setLanguage(bn ? new Locale("bn", "BD") : Locale.ENGLISH);
        tts.setSpeechRate(0.85f);
        tts.speak(bn ? bangla : english, TextToSpeech.QUEUE_FLUSH, null, "task");
    }
    static boolean newer(int sdk) { return Build.VERSION.SDK_INT >= sdk; }
}
