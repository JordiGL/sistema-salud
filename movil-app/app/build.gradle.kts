import java.util.Properties

plugins {
    id("com.android.application")
}

// La clave de firma y su contraseña no van al repositorio. Sin el archivo, la versión final sale sin firmar.
val keystore = rootProject.file("keystore.properties").takeIf { it.exists() }
    ?.let { file -> Properties().apply { file.inputStream().use(::load) } }

android {
    namespace = "cat.vitalai.movil"
    compileSdk = 35

    defaultConfig {
        applicationId = "cat.vitalai.movil"
        // Desde Android 12, buscar aparatos Bluetooth no pide permiso de ubicación.
        minSdk = 31
        targetSdk = 35
        versionCode = 5
        versionName = "0.5"
        // La dirección va dentro de la app: nunca llega en un enlace.
        buildConfigField("String", "API_URL", "\"https://sistema-salud-api-app.vercel.app\"")
        buildConfigField("String", "WEB_URL", "\"https://vitalai.cat\"")
    }

    signingConfigs {
        if (keystore != null) create("release") {
            storeFile = file(keystore.getProperty("storeFile"))
            storePassword = keystore.getProperty("storePassword")
            keyAlias = keystore.getProperty("keyAlias")
            keyPassword = keystore.getProperty("keyPassword")
        }
    }
    buildTypes {
        release {
            signingConfig = signingConfigs.findByName("release")
        }
    }

    testOptions {
        unitTests.isIncludeAndroidResources = true
    }
    buildFeatures {
        buildConfig = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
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
    // Android simulado, con su Bluetooth: sin móvil ni emulador.
    testImplementation("org.robolectric:robolectric:4.18.1")
    // En los tests, el org.json de Android está vacío.
    testImplementation("org.json:json:20261213")
}
