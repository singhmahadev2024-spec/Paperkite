import java.util.zip.GZIPInputStream

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "app.paperkite.nativeapp"
    compileSdk = 37
    defaultConfig {
        // a different id from the app shell, so both can be installed side by side
        applicationId = "app.paperkite.nativeapp"
        minSdk = 29
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }
    buildFeatures { compose = true }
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

/** Unpacks the text reading data, the same files the web app uses (run `npm ci` in web/ first). */
abstract class OcrData : DefaultTask() {
    @get:InputFiles abstract val packed: ConfigurableFileCollection
    @get:OutputDirectory abstract val output: DirectoryProperty

    @TaskAction
    fun unpack() {
        val folder = output.get().dir("tessdata").asFile.apply { mkdirs() }
        for (file in packed.files) {
            require(file.isFile) { "Missing $file: run `npm ci` in web/ first" }
            GZIPInputStream(file.inputStream()).use { from -> folder.resolve(file.name.removeSuffix(".gz")).outputStream().use { from.copyTo(it) } }
        }
    }
}

val ocrData = tasks.register<OcrData>("ocrData") {
    for (language in listOf("eng", "hin", "ben", "guj", "kan", "mal", "mar", "ori", "pan", "tam", "tel", "spa", "fra", "deu")) {
        packed.from(rootProject.file("../web/node_modules/@tesseract.js-data/$language/4.0.0_best_int/$language.traineddata.gz"))
    }
}
androidComponents.onVariants { it.sources.assets?.addGeneratedSourceDirectory(ocrData, OcrData::output) }

dependencies {
    implementation("com.tom-roush:pdfbox-android:2.0.27.0")
    implementation("com.google.zxing:core:3.5.3")
    implementation("cz.adaptech.tesseract4android:tesseract4android:4.9.0")
    val compose = platform("androidx.compose:compose-bom:2026.08.00")
    implementation(compose)
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.activity:activity-compose:1.13.0")
    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.10.0")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.10.0")
    val camera = "1.7.0"
    implementation("androidx.camera:camera-camera2:$camera")
    implementation("androidx.camera:camera-lifecycle:$camera")
    implementation("androidx.camera:camera-view:$camera")
    testImplementation("junit:junit:4.13.2")
    androidTestImplementation(compose)
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
    androidTestImplementation("androidx.compose.ui:ui-test-junit4-accessibility")
    androidTestImplementation("androidx.test:rules:1.7.0")
    androidTestImplementation("androidx.test.ext:junit:1.3.0")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
