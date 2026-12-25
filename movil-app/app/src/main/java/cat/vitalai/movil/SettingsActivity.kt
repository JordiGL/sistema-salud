package cat.vitalai.movil

import android.app.Activity
import android.app.UiModeManager
import android.content.Context
import android.os.Bundle
import android.view.View

class SettingsActivity : Activity() {
    override fun attachBaseContext(base: Context) = super.attachBaseContext(Appearance.localized(base))

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_settings)
        findViewById<View>(R.id.back).setOnClickListener { finish() }

        choices(
            listOf(R.id.lang_auto to null, R.id.lang_ca to "ca", R.id.lang_es to "es"),
            Appearance.language(this),
        ) {
            Appearance.setLanguage(this, it)
            // La notificación fija, también en el idioma nuevo.
            if (Prefs(this).running) BandService.start(this, "apertura")
            recreate()
        }
        choices(
            listOf(
                R.id.theme_auto to UiModeManager.MODE_NIGHT_AUTO,
                R.id.theme_light to UiModeManager.MODE_NIGHT_NO,
                R.id.theme_dark to UiModeManager.MODE_NIGHT_YES,
            ),
            Appearance.theme(this),
        ) { Appearance.setTheme(this, it) }
    }

    /** Un selector: marca la opción elegida y avisa al tocar otra. */
    private fun <T> choices(options: List<Pair<Int, T>>, chosen: T, choose: (T) -> Unit) {
        for ((id, value) in options) {
            findViewById<View>(id).apply {
                isSelected = value == chosen
                setOnClickListener { if (value != chosen) choose(value) }
            }
        }
    }
}
