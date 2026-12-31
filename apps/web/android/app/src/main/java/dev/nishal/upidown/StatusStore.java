package dev.nishal.upidown;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Iterator;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

/** Shared preferences used by the web app, background checks and the home-screen widget. */
final class StatusStore {
  static final Object LOCK = new Object();
  static final int JOB_ID = 4107;
  static final String CHANNEL = "bank-alerts";
  static volatile boolean foreground = false;

  private StatusStore() {}

  static SharedPreferences prefs(Context c) {
    return c.getSharedPreferences("upidown-native", Context.MODE_PRIVATE);
  }

  static JSONObject read(Context c, String key) {
    try {
      return new JSONObject(prefs(c).getString(key, "{}"));
    } catch (Exception e) {
      return new JSONObject();
    }
  }

  static void write(Context c, String key, JSONObject value) {
    prefs(c).edit().putString(key, value.toString()).apply();
  }

  static boolean hasWidgets(Context c) {
    int[] ids = AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, StatusWidget.class));
    return ids != null && ids.length > 0;
  }

  static void schedule(Context c) {
    JobScheduler scheduler = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
    if (scheduler == null) return;
    JSONObject state = read(c, "state");
    JSONObject watched = state.optJSONObject("watched");
    JSONArray pinned = state.optJSONArray("pinned");
    boolean alerts =
        (watched != null && watched.length() > 0) ||
        (state.optBoolean("pinnedAlerts") && pinned != null && pinned.length() > 0);
    if (!alerts && !hasWidgets(c)) {
      scheduler.cancel(JOB_ID);
      return;
    }
    for (JobInfo job : scheduler.getAllPendingJobs()) {
      if (job.getId() == JOB_ID) return;
    }
    JobInfo job =
        new JobInfo.Builder(JOB_ID, new ComponentName(c, StatusJobService.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPeriodic(15 * 60 * 1000L)
            .setPersisted(true)
            .build();
    try {
      scheduler.schedule(job);
    } catch (Exception ignored) {
      // The system may limit scheduled jobs; the next app launch tries again.
    }
  }

  static JSONObject fetch(String api) throws Exception {
    URL url = new URL(api + "/api/status");
    if (!"https".equals(url.getProtocol())) throw new Exception("HTTPS required");
    HttpURLConnection conn = (HttpURLConnection) url.openConnection();
    conn.setConnectTimeout(10000);
    conn.setReadTimeout(10000);
    conn.setRequestProperty("Accept", "application/json");
    try {
      if (conn.getResponseCode() != 200) throw new Exception("HTTP " + conn.getResponseCode());
      try (InputStream in = conn.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) != -1) {
          out.write(buf, 0, n);
          if (out.size() > 4 * 1024 * 1024) throw new Exception("Response too large");
        }
        JSONObject full = new JSONObject(out.toString("UTF-8"));
        JSONArray banks = full.getJSONArray("banks");
        JSONObject statuses = new JSONObject();
        for (int i = 0; i < banks.length(); i++) {
          JSONObject b = banks.optJSONObject(i);
          if (b != null) statuses.put(b.optString("id"), b.optString("status", "unknown"));
        }
        JSONObject compact = new JSONObject();
        compact.put("updatedAt", full.optString("updatedAt"));
        compact.put("statuses", statuses);
        return compact;
      }
    } finally {
      conn.disconnect();
    }
  }

  static String transition(String before, String now) {
    if (before == null) return null;
    if (!"down".equals(before) && "down".equals(now)) return "down";
    if (("down".equals(before) || "slow".equals(before)) && "ok".equals(now)) return "recovered";
    return null;
  }

  static boolean refresh(Context c) {
    try {
      JSONObject initial;
      synchronized (LOCK) {
        initial = read(c, "state");
      }
      String api = initial.optString("api", "https://upidown.page");
      JSONObject snapshot = fetch(api);
      synchronized (LOCK) {
        write(c, "snapshot", snapshot);
        JSONObject state = read(c, "state");
        if (!foreground) check(c, state, snapshot.optJSONObject("statuses"));
      }
      StatusWidget.updateAll(c);
      schedule(c);
      return true;
    } catch (Exception e) {
      StatusWidget.updateAll(c);
      return false;
    }
  }

  private static void check(Context c, JSONObject state, JSONObject statuses) {
    if (statuses == null) return;
    try {
      JSONObject watched = state.optJSONObject("watched");
      if (watched == null) watched = new JSONObject();
      JSONObject pending = read(c, "pending");
      JSONObject notified = new JSONObject();

      java.util.ArrayList<String> finished = new java.util.ArrayList<>();
      Iterator<String> it = watched.keys();
      while (it.hasNext()) {
        String id = it.next();
        JSONObject w = watched.optJSONObject(id);
        if (w == null) continue;
        String now = statuses.optString(id, "unknown");
        if (w.isNull("startStatus")) {
          w.put("startStatus", now);
          continue;
        }
        String kind = transition(w.optString("startStatus"), now);
        if (kind != null) {
          JSONObject event = new JSONObject();
          event.put("kind", kind);
          event.put("since", w.optLong("since"));
          pending.put(id, event);
          finished.add(id);
          notified.put(id, kind);
        }
      }
      for (String id : finished) watched.remove(id);

      JSONObject baseline = state.optJSONObject("pinnedBaseline");
      if (baseline == null) baseline = new JSONObject();
      JSONArray pinned = state.optJSONArray("pinned");
      if (state.optBoolean("pinnedAlerts") && pinned != null) {
        for (int i = 0; i < pinned.length(); i++) {
          String id = pinned.optString(i);
          String now = statuses.optString(id, "unknown");
          String before = baseline.has(id) ? baseline.optString(id) : null;
          String kind = transition(before, now);
          if (kind != null) notified.put(id, kind);
          baseline.put(id, nextBaseline(before, now));
        }
      }
      Iterator<String> alerts = notified.keys();
      while (alerts.hasNext()) {
        String id = alerts.next();
        notify(c, state, id, notified.optString(id));
      }
      state.put("watched", watched);
      state.put("pinnedBaseline", baseline);
      state.put("backgroundChanged", true);
      write(c, "state", state);
      write(c, "pending", pending);
    } catch (Exception ignored) {
    }
  }

  /** Keep a down/slow baseline through a period with no reports, matching the web app. */
  static String nextBaseline(String before, String now) {
    if ((("down".equals(before)) || "slow".equals(before)) && "unknown".equals(now)) return before;
    return now;
  }

  static void notify(Context c, JSONObject state, String id, String kind) {
    try {
      if (Build.VERSION.SDK_INT >= 33 &&
          ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return;
      NotificationManager manager = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
      JSONObject labels = state.optJSONObject("labels");
      JSONObject banks = state.optJSONObject("banks");
      JSONObject bank = banks == null ? null : banks.optJSONObject(id);
      String shortName = bank == null ? id.toUpperCase(Locale.ROOT) : bank.optString("short", id);
      boolean up = "recovered".equals(kind);
      String title = label(labels, up ? "upTitle" : "downTitle", up ? shortName + " UPI looks back up" : shortName + " UPI looks down").replace("{bank}", shortName);
      String body = label(labels, up ? "upBody" : "downBody", "").replace("{bank}", shortName);
      if (Build.VERSION.SDK_INT >= 26 && manager != null) {
        manager.createNotificationChannel(
            new NotificationChannel(CHANNEL, label(labels, "channel", "Bank alerts"), NotificationManager.IMPORTANCE_DEFAULT));
      }
      Intent intent = new Intent(c, MainActivity.class);
      intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
      intent.putExtra("upidown_action", "bank:" + id);
      PendingIntent open = PendingIntent.getActivity(
          c, id.hashCode(), intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
      NotificationCompat.Builder b =
          new NotificationCompat.Builder(c, CHANNEL)
              .setSmallIcon(R.drawable.ic_notification)
              .setContentTitle(title)
              .setContentText(body)
              .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
              .setAutoCancel(true)
              .setContentIntent(open);
      NotificationManagerCompat.from(c).notify("bank", id.hashCode(), b.build());
    } catch (Exception ignored) {
    }
  }

  static String label(JSONObject labels, String key, String fallback) {
    if (labels == null) return fallback;
    String v = labels.optString(key, fallback);
    return v.isEmpty() ? fallback : v;
  }

  static String time(String iso) {
    try {
      SimpleDateFormat in = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US);
      in.setTimeZone(TimeZone.getTimeZone("UTC"));
      Date d = in.parse(iso);
      SimpleDateFormat out = new SimpleDateFormat("d MMM, h:mm a", Locale.ENGLISH);
      out.setTimeZone(TimeZone.getTimeZone("Asia/Kolkata"));
      return d == null ? "" : out.format(d) + " IST";
    } catch (Exception e) {
      return "";
    }
  }
}
