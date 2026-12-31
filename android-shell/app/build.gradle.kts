plugins { id("com.android.application") }

android {
    namespace = "app.paperkite"
    compileSdk = 36
    defaultConfig {
        applicationId = "app.paperkite"
        minSdk = 29
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }
    // a release is signed only when a key is supplied from outside; none is kept in the repository
    val keystore = System.getenv("PAPERKITE_KEYSTORE")
    if (!keystore.isNullOrEmpty()) {
        val release = signingConfigs.create("release") {
            storeFile = file(keystore)
            storePassword = System.getenv("PAPERKITE_STORE_PASSWORD")
            keyAlias = System.getenv("PAPERKITE_KEY_ALIAS")
            keyPassword = System.getenv("PAPERKITE_KEY_PASSWORD")
        }
        buildTypes.getByName("release").signingConfig = release
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

tasks.named("preBuild") {
    doFirst { require(file("src/main/assets/web/index.html").exists()) { "Run android-shell/copy-web.sh first" } }
}

dependencies {
    implementation("androidx.activity:activity-ktx:1.11.0")
    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.webkit:webkit:1.18.0")
    androidTestImplementation("androidx.test:core-ktx:1.7.0")
    androidTestImplementation("androidx.test:runner:1.7.0")
    androidTestImplementation("androidx.test.ext:junit-ktx:1.3.0")
}
