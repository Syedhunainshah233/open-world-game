// Bridge to the Android app (window.Android, see MainActivity.java).
// In a normal browser a mock is used so the game can be played and tested on a PC.

function mockAd(label, ms, done) {
  const el = document.createElement('div');
  el.className = 'mock-ad';
  el.textContent = label;
  document.body.appendChild(el);
  setTimeout(() => {
    el.remove();
    done();
  }, ms);
}

function createMock() {
  const state = { banner: null, native: null, rewardedAt: 0, riAt: 0, user: null };
  const call = (fn, ...a) => setTimeout(() => window.KM && window.KM[fn] && window.KM[fn](...a), 0);
  const mock = {
    isMock: true,
    showBanner(v) {
      if (v && !state.banner) {
        state.banner = document.createElement('div');
        state.banner.className = 'mock-banner';
        state.banner.textContent = 'Banner ad (test)';
        document.body.appendChild(state.banner);
      } else if (!v && state.banner) {
        state.banner.remove();
        state.banner = null;
      }
    },
    showNative(v) {
      if (v && !state.native) {
        state.native = document.createElement('div');
        state.native.className = 'mock-native';
        state.native.innerHTML = '<b>Ad</b><br>Native ad (test)';
        document.body.appendChild(state.native);
      } else if (!v && state.native) {
        state.native.remove();
        state.native = null;
      }
    },
    canShowInterstitial: () => true,
    showInterstitial() {
      mockAd('Interstitial ad (test)', 900, () => call('onAdClosed', 'interstitial'));
      return true;
    },
    isRewardedReady: () => Date.now() - state.rewardedAt > 3000,
    showRewarded(tag) {
      state.rewardedAt = Date.now();
      mockAd('Rewarded ad (test)', 1200, () => call('onReward', tag, true));
      return true;
    },
    isRewardedInterstitialReady: () => Date.now() - state.riAt > 3000,
    showRewardedInterstitial(tag) {
      state.riAt = Date.now();
      mockAd('Rewarded interstitial (test)', 1200, () => call('onReward', tag, true));
      return true;
    },
    signIn() {
      state.user = { name: 'Test Player', email: 'test@example.com', photo: '' };
      call('onSignIn', JSON.stringify(state.user), '');
    },
    signOut() {
      state.user = null;
    },
    isPrivacyOptionsRequired: () => false,
    showPrivacyOptions() {},
    openUrl(u) {
      window.open(u, '_blank');
    },
    exitApp() {
      document.body.innerHTML = '<p style="color:#fff;padding:20px">App band (test)</p>';
    },
    vibrate() {},
  };
  window.__mock = state;
  return mock;
}

function createNative(A) {
  const safe = (fn, fallback) => {
    try {
      return fn();
    } catch (e) {
      return fallback;
    }
  };
  return {
    isMock: false,
    showBanner: (v) => safe(() => A.showBanner(!!v)),
    showNative: (v) => safe(() => A.showNative(!!v)),
    canShowInterstitial: () => safe(() => A.canShowInterstitial(), false),
    showInterstitial: () => safe(() => A.showInterstitial(), false),
    isRewardedReady: () => safe(() => A.isRewardedReady(), false),
    showRewarded: (tag) => safe(() => A.showRewarded(String(tag)), false),
    isRewardedInterstitialReady: () => safe(() => A.isRewardedInterstitialReady(), false),
    showRewardedInterstitial: (tag) => safe(() => A.showRewardedInterstitial(String(tag)), false),
    signIn: () => safe(() => A.signIn()),
    signOut: () => safe(() => A.signOut()),
    isPrivacyOptionsRequired: () => safe(() => A.isPrivacyOptionsRequired(), false),
    showPrivacyOptions: () => safe(() => A.showPrivacyOptions()),
    openUrl: (u) => safe(() => A.openUrl(String(u))),
    exitApp: () => safe(() => A.exitApp()),
    vibrate: (ms) => safe(() => A.vibrate(ms | 0)),
  };
}

export const native = window.Android ? createNative(window.Android) : createMock();
