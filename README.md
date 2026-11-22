# Karachi Mafia

Open-world action game for Android by SyedTechdevelopers.

- `web/`: the game (Three.js). `cd web && npm install && npm run build` bundles it into `app/src/main/assets/game/`.
- `app/`: the Android app (Java). A WebView runs the game. AdMob (banner, interstitial, rewarded, rewarded interstitial, native advanced, app open), UMP consent and Google Sign-In are native.
- Every push to `main` builds on GitHub Actions. Download from **Releases → latest**:
  - `KarachiMafia-test.apk`: test ads, for testing on your phone.
  - `KarachiMafia-release.apk`: real ads. Do not click your own ads.
  - `KarachiMafia-playstore.aab`: upload to Google Play Console.

Signing uses the GitHub secrets `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD` and `KEY_ALIAS`. The keystore file is never committed.

Package: `com.syedtechdevelopers.karachimafia`
