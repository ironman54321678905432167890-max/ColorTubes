package com.example.colortubes;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.net.URLEncoder;

public class MainActivity extends Activity {

    private WebView webView;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        // Assets (file:///android_asset/) still load with file access turned off.
        settings.setAllowFileAccess(false);
        // Pinch zoom is allowed so people can enlarge text. The buttons stay hidden.
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);

        webView.addJavascriptInterface(new HapticsBridge(this), "AndroidHaptics");
        webView.addJavascriptInterface(new WhatsAppBridge(this), "AndroidWhatsApp");
        webView.addJavascriptInterface(new ShareBridge(this), "AndroidShare");
        webView.setWebViewClient(new WebViewClient());
        webView.loadUrl("file:///android_asset/index.html");
        setContentView(webView);
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (webView != null) webView.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    // Kept for all Android versions. The page decides whether a modal or the game
    // should handle the press, and the answer comes back as "handled" or "exit".
    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (webView != null) {
            webView.evaluateJavascript(
                "(function(){ return (window.handleAndroidBack && window.handleAndroidBack()) ? 'handled' : 'exit'; })();",
                value -> {
                    if (!"\"handled\"".equals(value)) {
                        runOnUiThread(MainActivity.super::onBackPressed);
                    }
                }
            );
        } else {
            super.onBackPressed();
        }
    }

    private static class HapticsBridge {
        private final Vibrator vibrator;

        HapticsBridge(Context context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                this.vibrator = vm != null ? vm.getDefaultVibrator() : null;
            } else {
                this.vibrator = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
            }
        }

        @JavascriptInterface
        public void vibrate(String type, String intensity) {
            if (vibrator == null || !vibrator.hasVibrator()) return;
            if ("off".equals(intensity)) return;

            float scale = "strong".equals(intensity) ? 1.0f : 0.55f;
            int amp = Math.max(20, Math.min(255, Math.round(180 * scale)));

            try {
                if ("tick".equals(type)) {
                    oneShot(Math.round(14 * scale + 6), Math.max(20, amp / 2));
                } else if ("click".equals(type)) {
                    oneShot(Math.round(24 * scale + 8), amp);
                } else if ("heavy".equals(type)) {
                    oneShot(Math.round(45 * scale + 15), Math.min(255, Math.round(amp * 1.25f)));
                } else if ("pour".equals(type)) {
                    pattern(new long[]{0, 18, 28, 18}, new int[]{0, amp / 2, 0, amp});
                } else if ("complete".equals(type)) {
                    pattern(new long[]{0, 26, 40, 42}, new int[]{0, amp, 0, Math.min(255, amp + 40)});
                } else if ("error".equals(type)) {
                    pattern(new long[]{0, 35, 40, 35}, new int[]{0, amp, 0, amp});
                } else if ("win".equals(type)) {
                    pattern(new long[]{0, 30, 45, 35, 45, 65}, new int[]{0, amp / 2, 0, amp, 0, 255});
                } else {
                    oneShot(20, amp);
                }
            } catch (Exception ignored) {}
        }

        private void oneShot(long ms, int amplitude) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createOneShot(ms, amplitude));
            } else {
                vibrator.vibrate(ms);
            }
        }

        private void pattern(long[] timings, int[] amplitudes) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createWaveform(timings, amplitudes, -1));
            } else {
                vibrator.vibrate(timings, -1);
            }
        }
    }

    private static class WhatsAppBridge {
        private final Context context;

        WhatsAppBridge(Context context) {
            this.context = context;
        }

        private boolean isInstalled(String pkg) {
            try {
                context.getPackageManager().getPackageInfo(pkg, 0);
                return true;
            } catch (PackageManager.NameNotFoundException e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean openChat(String phoneWithCountryCode, String message) {
            // Normal WhatsApp ONLY (com.whatsapp)
            if (!isInstalled("com.whatsapp")) {
                if (context instanceof Activity) {
                    ((Activity) context).runOnUiThread(() ->
                        Toast.makeText(context, "WhatsApp not installed", Toast.LENGTH_SHORT).show()
                    );
                }
                return false;
            }

            try {
                String encoded = URLEncoder.encode(message != null ? message : "Hi", "UTF-8");
                Uri uri = Uri.parse("whatsapp://send?phone=" + phoneWithCountryCode + "&text=" + encoded);
                Intent intent = new Intent(Intent.ACTION_VIEW, uri);
                intent.setPackage("com.whatsapp");
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(intent);
                return true;
            } catch (Exception e) {
                if (context instanceof Activity) {
                    ((Activity) context).runOnUiThread(() ->
                        Toast.makeText(context, "WhatsApp not installed", Toast.LENGTH_SHORT).show()
                    );
                }
                return false;
            }
        }
    }

    // Opens the Android share sheet with the text the game builds (win result).
    private static class ShareBridge {
        private final Activity activity;

        ShareBridge(Activity activity) {
            this.activity = activity;
        }

        @JavascriptInterface
        public void shareText(String text) {
            activity.runOnUiThread(() -> {
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("text/plain");
                send.putExtra(Intent.EXTRA_TEXT, text != null ? text : "");
                activity.startActivity(Intent.createChooser(send, "Share result"));
            });
        }
    }
}
