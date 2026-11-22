package com.syedtechdevelopers.karachimafia;

import android.annotation.SuppressLint;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import org.json.JSONObject;

public class MainActivity extends ComponentActivity {

    private static final String GAME_URL = "file:///android_asset/game/index.html";

    private FrameLayout root;
    private WebView web;
    AdsManager ads;
    private SignInHelper signIn;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);

        root = new FrameLayout(this);
        root.setBackgroundColor(0xFF120A24);
        signIn = new SignInHelper(this);
        ads = new AdsManager(this, root);
        createWebView();
        setContentView(root);
        hideSystemUi();
        ads.start();

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                callJs("KM.onBack()");
            }
        });
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void createWebView() {
        web = new WebView(this);
        web.setBackgroundColor(0xFF120A24);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setTextZoom(100);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (url.startsWith("http://") || url.startsWith("https://")) {
                    openExternal(url);
                    return true;
                }
                return false;
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                // The WebView renderer crashed (low memory). Rebuild it instead of crashing the app.
                root.removeView(web);
                web.destroy();
                createWebView();
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        root.addView(web, 0, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        web.loadUrl(GAME_URL);
    }

    private void hideSystemUi() {
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.hide(WindowInsetsCompat.Type.systemBars());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    }

    /** Runs a call on window.KM in the game, e.g. callJs("KM.onBack()"). Safe from any thread. */
    void callJs(String code) {
        runOnUiThread(() -> {
            if (web != null) web.evaluateJavascript("window.KM && " + code, null);
        });
    }

    static String q(String s) {
        return JSONObject.quote(s == null ? "" : s);
    }

    void openExternal(String url) {
        try {
            ads.skipNextAppOpen();
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Exception ignored) {
            // no browser installed
        }
    }

    @Override
    protected void onPause() {
        if (!ads.isShowingFullscreen()) callJs("KM.onPause()");
        ads.onActivityPause();
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        ads.onActivityResume();
        hideSystemUi();
        callJs("KM.onResume()");
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUi();
    }

    @Override
    protected void onDestroy() {
        ads.destroy();
        if (web != null) {
            web.removeJavascriptInterface("Android");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    /** Methods the game (JavaScript) can call as window.Android.xxx(). They run on a background thread. */
    private class Bridge {
        @JavascriptInterface
        public void showBanner(boolean show) {
            runOnUiThread(() -> ads.setBannerVisible(show));
        }

        @JavascriptInterface
        public void showNative(boolean show) {
            runOnUiThread(() -> ads.setNativeVisible(show));
        }

        @JavascriptInterface
        public boolean canShowInterstitial() {
            return ads.hasInterstitial();
        }

        @JavascriptInterface
        public boolean showInterstitial() {
            if (!ads.hasInterstitial()) return false;
            runOnUiThread(() -> ads.showInterstitial());
            return true;
        }

        @JavascriptInterface
        public boolean isRewardedReady() {
            return ads.hasRewarded();
        }

        @JavascriptInterface
        public boolean showRewarded(String tag) {
            if (!ads.hasRewarded()) return false;
            runOnUiThread(() -> ads.showRewarded(tag));
            return true;
        }

        @JavascriptInterface
        public boolean isRewardedInterstitialReady() {
            return ads.hasRewardedInterstitial();
        }

        @JavascriptInterface
        public boolean showRewardedInterstitial(String tag) {
            if (!ads.hasRewardedInterstitial()) return false;
            runOnUiThread(() -> ads.showRewardedInterstitial(tag));
            return true;
        }

        @JavascriptInterface
        public void signIn() {
            runOnUiThread(() -> signIn.signIn());
        }

        @JavascriptInterface
        public void signOut() {
            runOnUiThread(() -> signIn.signOut());
        }

        @JavascriptInterface
        public boolean isPrivacyOptionsRequired() {
            return ads.isPrivacyOptionsRequired();
        }

        @JavascriptInterface
        public void showPrivacyOptions() {
            runOnUiThread(() -> ads.showPrivacyOptions());
        }

        @JavascriptInterface
        public void openUrl(String url) {
            if (url != null && (url.startsWith("https://") || url.startsWith("http://"))) {
                runOnUiThread(() -> openExternal(url));
            }
        }

        @JavascriptInterface
        public void exitApp() {
            runOnUiThread(MainActivity.this::finish);
        }

        @JavascriptInterface
        public void vibrate(int ms) {
            try {
                Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
                if (v != null && v.hasVibrator()) {
                    v.vibrate(VibrationEffect.createOneShot(Math.max(10, Math.min(ms, 300)), VibrationEffect.DEFAULT_AMPLITUDE));
                }
            } catch (Exception ignored) {
                // vibration not available
            }
        }
    }
}
