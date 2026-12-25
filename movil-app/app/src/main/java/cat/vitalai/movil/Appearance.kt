package cat.vitalai.movil

import android.app.UiModeManager
import android.content.Context
import android.content.res.Configuration
import android.os.LocaleList
import java.util.Locale

/**
 * Idioma y tema elegidos en «Opciones»; sin elegir, los del móvil. Van aparte de Prefs, que se
 * borra al desvincular.
 */
object Appearance {
    private fun values(context: Context) = context.getSharedPreferences("apariencia", Context.MODE_PRIVATE)

    /** `ca`, `es` o null (el del móvil). */
    fun language(context: Context): String? = values(context).getString("language", null)

    fun setLanguage(context: Context, language: String?) = values(context).edit().putString("language", language).apply()

    fun theme(context: Context) = values(context).getInt("theme", UiModeManager.MODE_NIGHT_AUTO)

    /** Android lo recuerda y redibuja las pantallas. */
    fun setTheme(context: Context, mode: Int) {
        values(context).edit().putInt("theme", mode).apply()
        context.getSystemService(UiModeManager::class.java).setApplicationNightMode(mode)
    }

    /** El contexto con los textos en el idioma elegido. */
    fun localized(context: Context): Context {
        val language = language(context) ?: return context
        val configuration = Configuration(context.resources.configuration)
        configuration.setLocales(LocaleList(Locale.forLanguageTag(language)))
        return context.createConfigurationContext(configuration)
    }
}
