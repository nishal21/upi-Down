package dev.nishal.upidown;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.util.Iterator;
import org.json.JSONObject;

@CapacitorPlugin(name = "UpiDownDevice")
public class UpiDownDevicePlugin extends Plugin {
  private String pendingAction = null;

  @Override
  public void load() {
    remember(getActivity().getIntent());
  }

  private synchronized void remember(Intent intent) {
    if (intent == null) return;
    String action = intent.getStringExtra("upidown_action");
    Uri data = intent.getData();
    if ((action == null || action.isEmpty()) && data != null && "upidown".equals(data.getScheme())) {
      action = data.getLastPathSegment();
      if ("bank".equals(data.getHost()) && action != null) action = "bank:" + action;
    }
    if (action != null && !action.isEmpty()) {
      pendingAction = action;
      intent.removeExtra("upidown_action");
      if (data != null && "upidown".equals(data.getScheme())) intent.setData(null);
      notifyListeners("action", new JSObject());
    }
  }

  @Override
  protected void handleOnNewIntent(Intent intent) {
    remember(intent);
  }

  @Override
  protected void handleOnResume() {
    StatusStore.foreground = true;
  }

  @Override
  protected void handleOnPause() {
    StatusStore.foreground = false;
  }

  @PluginMethod
  public synchronized void takeAction(PluginCall call) {
    JSObject result = new JSObject();
    if (pendingAction != null) result.put("action", pendingAction);
    pendingAction = null;
    call.resolve(result);
  }

  @PluginMethod
  public void sync(PluginCall call) {
    String raw = call.getString("state");
    if (raw == null) {
      call.reject("Missing state");
      return;
    }
    Context c = getContext();
    try {
      JSObject result = new JSObject();
      synchronized (StatusStore.LOCK) {
        JSONObject next = new JSONObject(raw);
        JSONObject pending = StatusStore.read(c, "pending");
        JSONObject watched = next.optJSONObject("watched");
        if (watched != null) {
          Iterator<String> it = pending.keys();
          while (it.hasNext()) {
            String id = it.next();
            JSONObject w = watched.optJSONObject(id);
            JSONObject event = pending.optJSONObject(id);
            if (w != null && event != null && w.optLong("since") == event.optLong("since")) watched.remove(id);
          }
        }
        JSONObject old = StatusStore.read(c, "state");
        // Keep changes made by the background job until the web app has read them.
        if (old.optBoolean("backgroundChanged") && old.has("pinnedBaseline")) {
          next.put("pinnedBaseline", old.optJSONObject("pinnedBaseline"));
          next.put("backgroundChanged", true);
        }
        StatusStore.write(c, "state", next);
        String snapshot = call.getString("snapshot");
        if (snapshot != null) StatusStore.write(c, "snapshot", new JSONObject(snapshot));
        result.put("pending", pending.toString());
        JSONObject baseline = next.optJSONObject("pinnedBaseline");
        result.put("pinnedBaseline", baseline == null ? "{}" : baseline.toString());
      }
      StatusStore.schedule(c);
      StatusWidget.updateAll(c);
      call.resolve(result);
    } catch (Exception e) {
      call.reject("Could not sync status", e);
    }
  }

  @PluginMethod
  public void pull(PluginCall call) {
    Context c = getContext();
    JSObject result = new JSObject();
    synchronized (StatusStore.LOCK) {
      JSONObject pending = StatusStore.read(c, "pending");
      JSONObject state = StatusStore.read(c, "state");
      result.put("pending", pending.toString());
      result.put("backgroundChanged", state.optBoolean("backgroundChanged"));
      JSONObject baseline = state.optJSONObject("pinnedBaseline");
      result.put("pinnedBaseline", baseline == null ? "{}" : baseline.toString());
    }
    call.resolve(result);
  }

  @PluginMethod
  public void acknowledge(PluginCall call) {
    Context c = getContext();
    try {
      String raw = call.getString("pending", "{}");
      JSONObject ack = new JSONObject(raw);
      synchronized (StatusStore.LOCK) {
        JSONObject pending = StatusStore.read(c, "pending");
        Iterator<String> it = ack.keys();
        while (it.hasNext()) {
          String id = it.next();
          JSONObject a = ack.optJSONObject(id);
          JSONObject p = pending.optJSONObject(id);
          if (a != null && p != null && a.optLong("since") == p.optLong("since")) pending.remove(id);
        }
        StatusStore.write(c, "pending", pending);
        JSONObject state = StatusStore.read(c, "state");
        state.put("backgroundChanged", false);
        StatusStore.write(c, "state", state);
      }
      call.resolve();
    } catch (Exception e) {
      call.reject("Could not acknowledge alerts", e);
    }
  }

  @PluginMethod
  public void saveShareImage(PluginCall call) {
    String data = call.getString("data");
    if (data == null || data.length() > 8 * 1024 * 1024) {
      call.reject("Invalid image");
      return;
    }
    try {
      File dir = new File(getContext().getCacheDir(), "shared");
      if (!dir.exists() && !dir.mkdirs()) throw new Exception("Could not create cache directory");
      File file = new File(dir, "upi-down-status.png");
      try (FileOutputStream out = new FileOutputStream(file)) {
        out.write(Base64.decode(data, Base64.DEFAULT));
      }
      JSObject result = new JSObject();
      result.put("uri", Uri.fromFile(file).toString());
      call.resolve(result);
    } catch (Exception e) {
      call.reject("Could not save image", e);
    }
  }
}
