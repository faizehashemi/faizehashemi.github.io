package com.raajsoftware.hrm;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** After the phone restarts (or the app is updated) the task watcher starts again by itself */
public class BootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) { TaskService.start(c); }
}
