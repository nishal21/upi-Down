package dev.nishal.upidown;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.widget.RemoteViews;
import java.util.ArrayList;
import java.util.Iterator;
import org.json.JSONArray;
import org.json.JSONObject;

public class StatusWidget extends AppWidgetProvider {
  @Override
  public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
    updateAll(context);
    StatusStore.schedule(context);
  }

  @Override
  public void onEnabled(Context context) {
    StatusStore.schedule(context);
  }

  @Override
  public void onDisabled(Context context) {
    StatusStore.schedule(context);
  }

  static void updateAll(Context c) {
    try {
      AppWidgetManager manager = AppWidgetManager.getInstance(c);
      int[] ids = manager.getAppWidgetIds(new ComponentName(c, StatusWidget.class));
      if (ids == null || ids.length == 0) return;
      JSONObject state;
      JSONObject snapshot;
      synchronized (StatusStore.LOCK) {
        state = StatusStore.read(c, "state");
        snapshot = StatusStore.read(c, "snapshot");
      }
      ArrayList<String> banks = new ArrayList<>();
      JSONArray pinned = state.optJSONArray("pinned");
      if (pinned != null) {
        for (int i = 0; i < pinned.length() && banks.size() < 4; i++) {
          String id = pinned.optString(i);
          if (!id.isEmpty() && !banks.contains(id)) banks.add(id);
        }
      }
      JSONObject watched = state.optJSONObject("watched");
      if (watched != null) {
        Iterator<String> it = watched.keys();
        while (it.hasNext() && banks.size() < 4) {
          String id = it.next();
          if (!banks.contains(id)) banks.add(id);
        }
      }
      for (String id : new String[] {"sbi", "hdfc", "icici", "axis"}) {
        if (banks.size() >= 4) break;
        if (!banks.contains(id)) banks.add(id);
      }
      JSONObject statuses = snapshot.optJSONObject("statuses");
      JSONObject info = state.optJSONObject("banks");
      JSONObject labels = state.optJSONObject("labels");
      int[] names = {R.id.widget_name_1, R.id.widget_name_2, R.id.widget_name_3, R.id.widget_name_4};
      int[] values = {R.id.widget_status_1, R.id.widget_status_2, R.id.widget_status_3, R.id.widget_status_4};
      RemoteViews views = new RemoteViews(c.getPackageName(), R.layout.widget_status);
      for (int i = 0; i < 4; i++) {
        String id = banks.get(i);
        JSONObject b = info == null ? null : info.optJSONObject(id);
        views.setTextViewText(names[i], b == null ? id.toUpperCase(java.util.Locale.ROOT) : b.optString("short", id));
        String status = statuses == null ? "unknown" : statuses.optString(id, "unknown");
        String fallback = "down".equals(status) ? "Down" : "slow".equals(status) ? "Slow" : "ok".equals(status) ? "Working" : "No reports";
        views.setTextViewText(values[i], StatusStore.label(labels, status, fallback));
        int color = "down".equals(status) ? Color.rgb(255, 138, 112)
            : "slow".equals(status) ? Color.rgb(240, 196, 96)
            : "ok".equals(status) ? Color.rgb(145, 211, 145) : Color.rgb(220, 216, 201);
        views.setTextColor(values[i], color);
      }
      String updated = snapshot.optString("updatedAt");
      String time = updated.isEmpty() ? StatusStore.label(labels, "noData", c.getString(R.string.widget_no_data))
          : StatusStore.label(labels, "updated", "Updated") + " " + StatusStore.time(updated);
      views.setTextViewText(R.id.widget_updated, time);
      Intent intent = new Intent(c, MainActivity.class);
      intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
      intent.putExtra("upidown_action", pinned != null && pinned.length() > 0 ? "my-banks" : "home");
      views.setOnClickPendingIntent(R.id.widget_root, PendingIntent.getActivity(
          c, 4108, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
      for (int id : ids) manager.updateAppWidget(id, views);
    } catch (Exception ignored) {
    }
  }
}
