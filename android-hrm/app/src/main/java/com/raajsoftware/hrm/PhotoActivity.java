package com.raajsoftware.hrm;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;

import org.json.JSONObject;

import java.io.File;

/** 📷 on a task over the screen: the camera, then the photo goes with "done". Back without a photo → the task comes back over the screen. */
public class PhotoActivity extends Activity {
    private static final int REQ_CAM = 1, REQ_PERM = 2;
    private long task;
    private Uri uri;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        task = getIntent().getLongExtra("task", 0);
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_PERM);
        else shoot();
    }
    @Override public void onRequestPermissionsResult(int r, String[] p, int[] g) {
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) shoot(); else back();
    }
    private void shoot() {
        uri = PhotoProvider.newPhoto(this, "task" + task);
        Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, uri)
                .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try { startActivityForResult(cam, REQ_CAM); } catch (Exception e) { Overlay.toast(this, "❌ " + Hrm.t(this, "nocamera")); back(); }
    }
    @Override protected void onActivityResult(int req, int res, Intent data) {
        File f = PhotoProvider.file(this, "task" + task);
        if (res != RESULT_OK || !f.exists() || f.length() == 0) { back(); return; }
        Overlay.toast(this, "⏳ " + Hrm.t(this, "sending"));
        new Thread(() -> {
            try {
                String photo = Hrm.photoDataUrl(f);
                Hrm.post(this, "/api/public/hr/app/task", new JSONObject().put("task_id", task).put("action", "done").put("photo", photo));
                runOnUiThread(() -> { Overlay.toast(this, "✅✅  " + Hrm.t(this, "donephoto")); f.delete(); TaskService.now(this); finish(); });
            } catch (Exception e) {
                runOnUiThread(() -> { Overlay.toast(this, "❌ " + e.getMessage()); back(); });
            }
        }).start();
    }
    /** no photo: forget that it was shown, so the watcher puts the task over the screen again at its next look (a minute) */
    private void back() {
        Hrm.prefs(this).edit().remove("shown").apply();
        TaskService.now(this);
        finish();
    }
}
