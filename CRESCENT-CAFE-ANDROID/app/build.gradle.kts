import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

fun prop(name: String): String = (project.findProperty(name) as String?)?.trim().orEmpty()
fun requireHttps(name: String): String {
    val v = prop(name).trimEnd('/')
    if (v.isEmpty()) throw GradleException("$name is blank. Set it in gradle.properties (or ~/.gradle/gradle.properties) to your real deployed URL.")
    if (!v.startsWith("https://")) throw GradleException("$name must start with https:// (got '$v'). Cleartext is not allowed.")
    return v
}

/** Optional. The WEB OAuth client ID (ends with .apps.googleusercontent.com). Blank = native Google sign-in is switched off. */
fun googleWebClientId(): String {
    val v = prop("CC_GOOGLE_WEB_CLIENT_ID")
    if (v.isNotEmpty() && !v.endsWith(".apps.googleusercontent.com")) throw GradleException("CC_GOOGLE_WEB_CLIENT_ID must look like 1234567890-abc.apps.googleusercontent.com (got '$v').")
    return v
}

val keystoreProps = Properties().apply { rootProject.file("keystore.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) } }

android {
    namespace = "com.crescentcafe.app"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.crescentcafe.app"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"
        buildConfigField("String", "FRONTEND_URL", "\"${requireHttps("CC_FRONTEND_URL")}\"")
        buildConfigField("String", "API_URL", "\"${requireHttps("CC_API_URL")}\"")
        buildConfigField("String", "GOOGLE_WEB_CLIENT_ID", "\"${googleWebClientId()}\"")
    }
    // Three apps from one project: customer, admin and rider. Each has its own package name, so all three can be installed together.
    flavorDimensions += "app"
    productFlavors {
        create("customer") {
            dimension = "app"
            buildConfigField("String", "APP_ROLE", "\"customer\"")
            resValue("string", "app_name", "Crescent Cafe")
        }
        create("admin") {
            dimension = "app"
            applicationIdSuffix = ".admin"
            buildConfigField("String", "APP_ROLE", "\"admin\"")
            resValue("string", "app_name", "Crescent Admin")
        }
        create("rider") {
            dimension = "app"
            applicationIdSuffix = ".rider"
            buildConfigField("String", "APP_ROLE", "\"rider\"")
            resValue("string", "app_name", "Crescent Rider")
        }
    }
    signingConfigs {
        if (keystoreProps.isNotEmpty()) create("release") {
            storeFile = rootProject.file(keystoreProps.getProperty("storeFile"))
            storePassword = keystoreProps.getProperty("storePassword")
            keyAlias = keystoreProps.getProperty("keyAlias")
            keyPassword = keystoreProps.getProperty("keyPassword")
        }
    }
    buildTypes {
        debug { applicationIdSuffix = ".debug"; versionNameSuffix = "-debug" }
        release {
            isMinifyEnabled = true; isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfigs.findByName("release")?.let { signingConfig = it }
        }
    }
    buildFeatures { buildConfig = true; viewBinding = false }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.core:core-splashscreen:1.0.1")
    implementation("androidx.appcompat:appcompat:1.7.1")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.webkit:webkit:1.14.0")
    // Native Google sign-in (Credential Manager). Google blocks its own login page inside WebViews.
    implementation("androidx.credentials:credentials:1.5.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.5.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.9.0")
    implementation("androidx.swiperefreshlayout:swiperefreshlayout:1.1.0")
    implementation(platform("com.google.firebase:firebase-bom:34.0.0"))
    implementation("com.google.firebase:firebase-messaging")
}

// google-services.json is YOUR Firebase project's public client config (not a secret). Without it Firebase cannot start.
if (file("google-services.json").exists()) apply(plugin = "com.google.gms.google-services")
else logger.warn("WARNING: app/google-services.json not found - push notifications will be disabled until you add it.")
