plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.cbt.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.cbt.app"
        minSdk = 23
        targetSdk = 35
        versionCode = 3
        versionName = "3.0.0"
        buildConfigField(
            "String",
            "CBT_START_URL",
            "\"https://bbzmn-203-33-35-84.run.pinggy-free.link\""
        )
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}
