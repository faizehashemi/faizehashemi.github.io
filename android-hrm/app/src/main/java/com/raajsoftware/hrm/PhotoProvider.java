package com.raajsoftware.hrm;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;

import java.io.File;
import java.io.FileNotFoundException;

/** Where the camera app writes a photo (the app's own cache folder, shared only for that one picture) — the plain-SDK stand-in for a FileProvider */
public class PhotoProvider extends ContentProvider {
    static final String AUTH = "com.raajsoftware.hrm.photos";

    static File file(Context c, String name) {
        File dir = new File(c.getCacheDir(), "photos"); dir.mkdirs();
        return new File(dir, name.replaceAll("[^A-Za-z0-9_-]", "") + ".jpg");
    }
    static Uri newPhoto(Context c, String name) {
        File f = file(c, name); f.delete();
        return Uri.parse("content://" + AUTH + "/" + f.getName());
    }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File f = file(getContext(), uri.getLastPathSegment().replace(".jpg", ""));
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.parseMode(mode.contains("w") ? "rwt" : "r"));
    }
    @Override public String getType(Uri uri) { return "image/jpeg"; }
    @Override public boolean onCreate() { return true; }
    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) { return null; }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
