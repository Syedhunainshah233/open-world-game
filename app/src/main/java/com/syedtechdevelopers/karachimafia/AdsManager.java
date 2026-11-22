package com.syedtechdevelopers.karachimafia;

import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.LayoutInflater;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.lifecycle.DefaultLifecycleObserver;
import androidx.lifecycle.LifecycleOwner;
import androidx.lifecycle.ProcessLifecycleOwner;

import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdListener;
import com.google.android.gms.ads.AdLoader;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.appopen.AppOpenAd;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.gms.ads.nativead.MediaView;
import com.google.android.gms.ads.nativead.NativeAd;
import com.google.android.gms.ads.nativead.NativeAdOptions;
import com.google.android.gms.ads.nativead.NativeAdView;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.gms.ads.rewardedinterstitial.RewardedInterstitialAd;
import com.google.android.gms.ads.rewardedinterstitial.RewardedInterstitialAdLoadCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

import java.util.concurrent.atomic.AtomicBoolean;

/**
 * All six AdMob formats: banner, interstitial, rewarded, rewarded interstitial, native advanced and app open.
 * Consent (UMP) is gathered first, then the Mobile Ads SDK is started.
 */
class AdsManager implements DefaultLifecycleObserver {

    private static final long APP_OPEN_EXPIRY_MS = 4 * 60 * 60 * 1000L;
    private static final long NATIVE_REFRESH_MS = 60 * 1000L;
    private static final long APP_OPEN_MIN_GAP_MS = 30 * 1000L;
    private static final long COLD_START_WINDOW_MS = 8 * 1000L;

    private final MainActivity act;
    private final FrameLayout root;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final AtomicBoolean initCalled = new AtomicBoolean(false);
    private final long launchTime = SystemClock.elapsedRealtime();

    private ConsentInformation consent;
    private boolean ready;
    private boolean destroyed;

    private AdView banner;
    private boolean bannerWanted;

    private FrameLayout nativeHolder;
    private NativeAd nativeAd;
    private long nativeLoadedAt;
    private boolean nativeWanted;
    private boolean nativeLoading;
    private int nativeRetry;

    private volatile InterstitialAd interstitial;
    private boolean interstitialLoading;
    private int interstitialRetry;

    private volatile RewardedAd rewarded;
    private boolean rewardedLoading;
    private int rewardedRetry;

    private volatile RewardedInterstitialAd rewardedInterstitial;
    private boolean rewardedInterstitialLoading;
    private int rewardedInterstitialRetry;

    private AppOpenAd appOpen;
    private long appOpenLoadedAt;
    private boolean appOpenLoading;
    private boolean coldStartPending = true;
    private boolean firstForeground = true;
    private boolean skipAppOpen;

    private volatile boolean showingFullscreen;
    private long lastFullscreenClosed;

    AdsManager(MainActivity act, FrameLayout root) {
        this.act = act;
        this.root = root;
    }

    // ---------------- consent + init ----------------

    void start() {
        ProcessLifecycleOwner.get().getLifecycle().addObserver(this);
        consent = UserMessagingPlatform.getConsentInformation(act);
        ConsentRequestParameters params = new ConsentRequestParameters.Builder().build();
        consent.requestConsentInfoUpdate(act, params,
                () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(act, formError -> {
                    if (consent.canRequestAds()) initSdk();
                }),
                requestError -> {
                    if (consent.canRequestAds()) initSdk();
                });
        if (consent.canRequestAds()) initSdk();
    }

    private void initSdk() {
        if (initCalled.getAndSet(true)) return;
        new Thread(() -> MobileAds.initialize(act, status -> handler.post(this::onSdkReady))).start();
    }

    private void onSdkReady() {
        if (destroyed) return;
        ready = true;
        if (bannerWanted) setBannerVisible(true);
        if (nativeWanted) setNativeVisible(true);
        loadInterstitial();
        loadRewarded();
        loadRewardedInterstitial();
        loadAppOpen();
    }

    boolean isPrivacyOptionsRequired() {
        return consent != null && consent.getPrivacyOptionsRequirementStatus()
                == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
    }

    void showPrivacyOptions() {
        UserMessagingPlatform.showPrivacyOptionsForm(act, formError -> { });
    }

    private AdRequest request() {
        return new AdRequest.Builder().build();
    }

    private int dp(float v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, act.getResources().getDisplayMetrics()));
    }

    private void retry(Runnable r, int attempt) {
        long delay = Math.min(60_000L, 5_000L * (1L << Math.min(attempt, 4)));
        handler.postDelayed(() -> {
            if (!destroyed) r.run();
        }, delay);
    }

    boolean isShowingFullscreen() {
        return showingFullscreen;
    }

    void skipNextAppOpen() {
        skipAppOpen = true;
    }

    // ---------------- banner ----------------

    void setBannerVisible(boolean show) {
        bannerWanted = show;
        if (!ready || destroyed) return;
        if (banner == null) {
            if (!show) return;
            banner = new AdView(act);
            banner.setAdUnitId(BuildConfig.AD_BANNER);
            banner.setAdSize(AdSize.BANNER);
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT,
                    Gravity.TOP | Gravity.CENTER_HORIZONTAL);
            root.addView(banner, lp);
            banner.loadAd(request());
        }
        banner.setVisibility(show ? View.VISIBLE : View.GONE);
    }

    // ---------------- native advanced ----------------

    void setNativeVisible(boolean show) {
        nativeWanted = show;
        if (destroyed) return;
        if (nativeHolder != null) nativeHolder.setVisibility(show && nativeAd != null ? View.VISIBLE : View.GONE);
        if (!show || !ready) return;
        boolean stale = nativeAd == null || SystemClock.elapsedRealtime() - nativeLoadedAt > NATIVE_REFRESH_MS;
        if (stale) loadNative();
    }

    private void loadNative() {
        if (nativeLoading || destroyed) return;
        nativeLoading = true;
        AdLoader loader = new AdLoader.Builder(act, BuildConfig.AD_NATIVE)
                .forNativeAd(ad -> {
                    nativeLoading = false;
                    nativeRetry = 0;
                    if (destroyed || act.isFinishing()) {
                        ad.destroy();
                        return;
                    }
                    if (nativeAd != null) nativeAd.destroy();
                    nativeAd = ad;
                    nativeLoadedAt = SystemClock.elapsedRealtime();
                    showNativeAd(ad);
                })
                .withAdListener(new AdListener() {
                    @Override
                    public void onAdFailedToLoad(@NonNull LoadAdError error) {
                        nativeLoading = false;
                        if (nativeAd == null) retry(() -> {
                            if (nativeWanted) loadNative();
                        }, ++nativeRetry);
                    }
                })
                .withNativeAdOptions(new NativeAdOptions.Builder()
                        .setAdChoicesPlacement(NativeAdOptions.ADCHOICES_TOP_RIGHT)
                        .build())
                .build();
        loader.loadAd(request());
    }

    private void showNativeAd(NativeAd ad) {
        if (nativeHolder == null) {
            nativeHolder = new FrameLayout(act);
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT,
                    Gravity.BOTTOM | Gravity.END);
            lp.setMargins(0, 0, dp(16), dp(12));
            root.addView(nativeHolder, lp);
        }
        NativeAdView view = (NativeAdView) LayoutInflater.from(act).inflate(R.layout.native_ad, nativeHolder, false);
        TextView headline = view.findViewById(R.id.ad_headline);
        headline.setText(ad.getHeadline());
        view.setHeadlineView(headline);

        TextView body = view.findViewById(R.id.ad_body);
        if (ad.getBody() == null) body.setVisibility(View.GONE);
        else body.setText(ad.getBody());
        view.setBodyView(body);

        Button cta = view.findViewById(R.id.ad_cta);
        if (ad.getCallToAction() == null) cta.setVisibility(View.GONE);
        else cta.setText(ad.getCallToAction());
        view.setCallToActionView(cta);

        ImageView icon = view.findViewById(R.id.ad_icon);
        if (ad.getIcon() == null) icon.setVisibility(View.GONE);
        else icon.setImageDrawable(ad.getIcon().getDrawable());
        view.setIconView(icon);

        MediaView media = view.findViewById(R.id.ad_media);
        view.setMediaView(media);

        view.setNativeAd(ad);
        nativeHolder.removeAllViews();
        nativeHolder.addView(view);
        nativeHolder.setVisibility(nativeWanted ? View.VISIBLE : View.GONE);
    }

    // ---------------- full-screen helpers ----------------

    private FullScreenContentCallback fullscreenCallback(Runnable onDone) {
        return new FullScreenContentCallback() {
            @Override
            public void onAdShowedFullScreenContent() {
                showingFullscreen = true;
            }

            @Override
            public void onAdDismissedFullScreenContent() {
                showingFullscreen = false;
                lastFullscreenClosed = SystemClock.elapsedRealtime();
                onDone.run();
            }

            @Override
            public void onAdFailedToShowFullScreenContent(@NonNull AdError adError) {
                showingFullscreen = false;
                onDone.run();
            }
        };
    }

    // ---------------- interstitial ----------------

    boolean hasInterstitial() {
        return interstitial != null && !showingFullscreen;
    }

    private void loadInterstitial() {
        if (!ready || destroyed || interstitialLoading || interstitial != null) return;
        interstitialLoading = true;
        InterstitialAd.load(act, BuildConfig.AD_INTERSTITIAL, request(), new InterstitialAdLoadCallback() {
            @Override
            public void onAdLoaded(@NonNull InterstitialAd ad) {
                interstitial = ad;
                interstitialLoading = false;
                interstitialRetry = 0;
            }

            @Override
            public void onAdFailedToLoad(@NonNull LoadAdError error) {
                interstitialLoading = false;
                retry(AdsManager.this::loadInterstitial, ++interstitialRetry);
            }
        });
    }

    void showInterstitial() {
        InterstitialAd ad = interstitial;
        if (ad == null || showingFullscreen) {
            act.callJs("KM.onAdClosed('interstitial')");
            return;
        }
        interstitial = null;
        ad.setFullScreenContentCallback(fullscreenCallback(() -> {
            act.callJs("KM.onAdClosed('interstitial')");
            loadInterstitial();
        }));
        showingFullscreen = true;
        ad.show(act);
    }

    // ---------------- rewarded ----------------

    boolean hasRewarded() {
        return rewarded != null && !showingFullscreen;
    }

    private void loadRewarded() {
        if (!ready || destroyed || rewardedLoading || rewarded != null) return;
        rewardedLoading = true;
        RewardedAd.load(act, BuildConfig.AD_REWARDED, request(), new RewardedAdLoadCallback() {
            @Override
            public void onAdLoaded(@NonNull RewardedAd ad) {
                rewarded = ad;
                rewardedLoading = false;
                rewardedRetry = 0;
            }

            @Override
            public void onAdFailedToLoad(@NonNull LoadAdError error) {
                rewardedLoading = false;
                retry(AdsManager.this::loadRewarded, ++rewardedRetry);
            }
        });
    }

    void showRewarded(String tag) {
        RewardedAd ad = rewarded;
        if (ad == null || showingFullscreen) {
            act.callJs("KM.onReward(" + MainActivity.q(tag) + ",false)");
            return;
        }
        rewarded = null;
        final boolean[] earned = {false};
        ad.setFullScreenContentCallback(fullscreenCallback(() -> {
            act.callJs("KM.onReward(" + MainActivity.q(tag) + "," + earned[0] + ")");
            loadRewarded();
        }));
        showingFullscreen = true;
        ad.show(act, rewardItem -> earned[0] = true);
    }

    // ---------------- rewarded interstitial ----------------

    boolean hasRewardedInterstitial() {
        return rewardedInterstitial != null && !showingFullscreen;
    }

    private void loadRewardedInterstitial() {
        if (!ready || destroyed || rewardedInterstitialLoading || rewardedInterstitial != null) return;
        rewardedInterstitialLoading = true;
        RewardedInterstitialAd.load(act, BuildConfig.AD_REWARDED_INTERSTITIAL, request(), new RewardedInterstitialAdLoadCallback() {
            @Override
            public void onAdLoaded(@NonNull RewardedInterstitialAd ad) {
                rewardedInterstitial = ad;
                rewardedInterstitialLoading = false;
                rewardedInterstitialRetry = 0;
            }

            @Override
            public void onAdFailedToLoad(@NonNull LoadAdError error) {
                rewardedInterstitialLoading = false;
                retry(AdsManager.this::loadRewardedInterstitial, ++rewardedInterstitialRetry);
            }
        });
    }

    void showRewardedInterstitial(String tag) {
        RewardedInterstitialAd ad = rewardedInterstitial;
        if (ad == null || showingFullscreen) {
            act.callJs("KM.onReward(" + MainActivity.q(tag) + ",false)");
            return;
        }
        rewardedInterstitial = null;
        final boolean[] earned = {false};
        ad.setFullScreenContentCallback(fullscreenCallback(() -> {
            act.callJs("KM.onReward(" + MainActivity.q(tag) + "," + earned[0] + ")");
            loadRewardedInterstitial();
        }));
        showingFullscreen = true;
        ad.show(act, rewardItem -> earned[0] = true);
    }

    // ---------------- app open ----------------

    private boolean appOpenValid() {
        return appOpen != null && SystemClock.elapsedRealtime() - appOpenLoadedAt < APP_OPEN_EXPIRY_MS;
    }

    private void loadAppOpen() {
        if (!ready || destroyed || appOpenLoading || appOpenValid()) return;
        appOpenLoading = true;
        AppOpenAd.load(act, BuildConfig.AD_APP_OPEN, request(), new AppOpenAd.AppOpenAdLoadCallback() {
            @Override
            public void onAdLoaded(@NonNull AppOpenAd ad) {
                appOpen = ad;
                appOpenLoadedAt = SystemClock.elapsedRealtime();
                appOpenLoading = false;
                if (coldStartPending) {
                    coldStartPending = false;
                    if (SystemClock.elapsedRealtime() - launchTime < COLD_START_WINDOW_MS) showAppOpenIfReady();
                }
            }

            @Override
            public void onAdFailedToLoad(@NonNull LoadAdError error) {
                appOpenLoading = false;
                coldStartPending = false;
            }
        });
    }

    private void showAppOpenIfReady() {
        if (destroyed || showingFullscreen || !appOpenValid()) {
            loadAppOpen();
            return;
        }
        if (SystemClock.elapsedRealtime() - lastFullscreenClosed < APP_OPEN_MIN_GAP_MS) return;
        AppOpenAd ad = appOpen;
        appOpen = null;
        ad.setFullScreenContentCallback(fullscreenCallback(() -> {
            act.callJs("KM.onAdClosed('appopen')");
            loadAppOpen();
        }));
        showingFullscreen = true;
        ad.show(act);
    }

    /** App came back to the foreground (from home screen or recent apps). */
    @Override
    public void onStart(@NonNull LifecycleOwner owner) {
        if (firstForeground) {
            firstForeground = false;
            return;
        }
        if (skipAppOpen) {
            skipAppOpen = false;
            return;
        }
        showAppOpenIfReady();
    }

    // ---------------- lifecycle ----------------

    void onActivityPause() {
        if (banner != null) banner.pause();
    }

    void onActivityResume() {
        if (banner != null) banner.resume();
    }

    void destroy() {
        destroyed = true;
        handler.removeCallbacksAndMessages(null);
        ProcessLifecycleOwner.get().getLifecycle().removeObserver(this);
        if (banner != null) banner.destroy();
        if (nativeAd != null) nativeAd.destroy();
    }
}
