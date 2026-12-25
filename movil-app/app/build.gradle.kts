plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "cat.vitalai.movil"
    compileSdk = 35

    defaultConfig {
        applicationId = "cat.vitalai.movil"
        // Desde Android 12, buscar aparatos Bluetooth no pide permiso de ubicación.
        minSdk = 31
        targetSdk = 35
        versionCode = 2
        versionName = "0.2"
        // La dirección va dentro de la app: nunca llega en un enlace.
        buildConfigField("String", "API_URL", "\"https://sistema-salud-api-app.vercel.app\"")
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

// Los mismos ejemplos que prueban la base: las dos tienen que vigilar igual.
tasks.withType<Test>().configureEach {
    val scenarios = rootProject.file("../base-app/tests/data/vigilancia.json")
    inputs.file(scenarios)
    systemProperty("vigilancia", scenarios.absolutePath)
}

dependencies {
    testImplementation("junit:junit:4.13.2")
    // En los tests, el org.json de Android está vacío.
    testImplementation("org.json:json:20240303")
}
