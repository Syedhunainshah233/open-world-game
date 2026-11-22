plugins {
    id("com.android.application")
}

// Signing key comes from GitHub secrets (see .github/workflows/build.yml). Never commit the .jks file.
val keystorePath: String? = System.getenv("KM_KEYSTORE")
val keystorePass: String? = System.getenv("KM_KEYSTORE_PASSWORD")
val keyAliasEnv: String? = System.getenv("KM_KEY_ALIAS")
val hasKey = !keystorePath.isNullOrEmpty() && file(keystorePath!!).exists()

fun str(v: String) = "\"" + v + "\""

android {
    namespace = "com.syedtechdevelopers.karachimafia"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.syedtechdevelopers.karachimafia"
        minSdk = 26
        targetSdk = 35
        versionCode = 2
        versionName = "1.1.0"
        buildConfigField("String", "WEB_CLIENT_ID", str("512927901576-bs9om179s8c3e6kt88g2cd25ojdfkrjj.apps.googleusercontent.com"))
    }

    signingConfigs {
        if (hasKey) {
            create("upload") {
                storeFile = file(keystorePath!!)
                storePassword = keystorePass
                keyAlias = if (keyAliasEnv.isNullOrEmpty()) "karachimafia" else keyAliasEnv
                keyPassword = keystorePass
            }
        }
    }

    buildTypes {
        getByName("debug") {
            // Same key as release so Google Sign-In works in the test build too.
            if (hasKey) signingConfig = signingConfigs.getByName("upload")
            // Google's official TEST ad IDs: safe to click while testing.
            manifestPlaceholders["admobAppId"] = "ca-app-pub-3940256099942544~3347511713"
            buildConfigField("String", "AD_BANNER", str("ca-app-pub-3940256099942544/6300978111"))
            buildConfigField("String", "AD_INTERSTITIAL", str("ca-app-pub-3940256099942544/1033173712"))
            buildConfigField("String", "AD_REWARDED", str("ca-app-pub-3940256099942544/5224354917"))
            buildConfigField("String", "AD_REWARDED_INTERSTITIAL", str("ca-app-pub-3940256099942544/5354046379"))
            buildConfigField("String", "AD_NATIVE", str("ca-app-pub-3940256099942544/2247696110"))
            buildConfigField("String", "AD_APP_OPEN", str("ca-app-pub-3940256099942544/9257395921"))
        }
        getByName("release") {
            isMinifyEnabled = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (hasKey) signingConfig = signingConfigs.getByName("upload")
            // Real AdMob IDs (Karachi Mafia).
            manifestPlaceholders["admobAppId"] = "ca-app-pub-8064134362670148~5454270448"
            buildConfigField("String", "AD_BANNER", str("ca-app-pub-8064134362670148/2640404843"))
            buildConfigField("String", "AD_INTERSTITIAL", str("ca-app-pub-8064134362670148/1515025432"))
            buildConfigField("String", "AD_REWARDED", str("ca-app-pub-8064134362670148/2486607587"))
            buildConfigField("String", "AD_REWARDED_INTERSTITIAL", str("ca-app-pub-8064134362670148/3458662497"))
            buildConfigField("String", "AD_NATIVE", str("ca-app-pub-8064134362670148/7505718714"))
            buildConfigField("String", "AD_APP_OPEN", str("ca-app-pub-8064134362670148/5701682455"))
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation(platform("org.jetbrains.kotlin:kotlin-bom:1.9.24"))
    implementation("androidx.activity:activity:1.9.3")
    implementation("androidx.core:core:1.13.1")
    implementation("androidx.lifecycle:lifecycle-process:2.8.7")
    implementation("com.google.android.gms:play-services-ads:23.5.0")
    implementation("com.google.android.ump:user-messaging-platform:3.1.0")
    implementation("androidx.credentials:credentials:1.3.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.3.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
}
