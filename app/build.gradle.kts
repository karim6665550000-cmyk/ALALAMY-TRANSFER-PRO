plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}
val configuredVoiceApiUrl = (System.getenv("VOICE_API_BASE_URL")
    ?: providers.gradleProperty("VOICE_API_BASE_URL").orNull
    ?: "").replace("\\", "\\\\").replace("\"", "\\\"")

android {
    buildFeatures { buildConfig = true }
    namespace = "com.alalamy.transfer"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.alalamy.transfer"
        minSdk = 29
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
        buildConfigField("String", "VOICE_API_BASE_URL", "\"$configuredVoiceApiUrl\"")
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}
dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.zxing:core:3.5.3")
    implementation("com.journeyapps:zxing-android-embedded:4.3.0")
}
