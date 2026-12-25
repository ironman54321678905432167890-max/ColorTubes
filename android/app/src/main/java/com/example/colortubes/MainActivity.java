package com.example.colortubes;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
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
        settings.setAllowFileAccess(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);

        webView.addJavascriptInterface(new HapticsBridge(this), "AndroidHaptics");
        webView.setWebViewClient(new WebViewClient());
        webView.loadUrl("file:///android_asset/index.html");
        setContentView(webView);
    }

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
}
