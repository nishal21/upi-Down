package dev.nishal.upidown;

import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import java.util.concurrent.atomic.AtomicBoolean;

public class MainActivity extends BridgeActivity {
  private final AtomicBoolean keepSplash = new AtomicBoolean(true);

  public static class SplashBridge {
    private final AtomicBoolean keep;

    SplashBridge(AtomicBoolean keep) {
      this.keep = keep;
    }

    @JavascriptInterface
    public void dismissSplash() {
      keep.set(false);
    }
  }

  @Override
  public void onCreate(Bundle savedInstanceState) {
    SplashScreen splash = SplashScreen.installSplashScreen(this);
    splash.setKeepOnScreenCondition(keepSplash::get);
    EdgeToEdge.enable(this);
    registerPlugin(UpiDownDevicePlugin.class);
    registerPlugin(com.capacitorjs.plugins.localnotifications.LocalNotificationsPlugin.class);
    super.onCreate(savedInstanceState);

    // Fallback so we never stick on the system splash forever.
    new Handler(Looper.getMainLooper()).postDelayed(() -> keepSplash.set(false), 5000);

    // JS: window.UpiDownNative.dismissSplash() when Lottie is ready.
    new Handler(Looper.getMainLooper()).post(() -> {
      if (this.bridge != null && this.bridge.getWebView() != null) {
        android.webkit.WebView webView = this.bridge.getWebView();
        webView.addJavascriptInterface(new SplashBridge(keepSplash), "UpiDownNative");
        // Respect the phone's font size while keeping the layout usable.
        int fontScale = Math.round(getResources().getConfiguration().fontScale * 100);
        webView.getSettings().setTextZoom(Math.max(85, Math.min(fontScale, 200)));
      }
    });
  }

  @Override
  public void onResume() {
    super.onResume();
    StatusStore.foreground = true;
  }

  @Override
  public void onPause() {
    StatusStore.foreground = false;
    super.onPause();
  }
}
