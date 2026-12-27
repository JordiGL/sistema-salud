package cat.vitalai.movil

import android.content.Context
import org.json.JSONException
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/** La app no está en Google Play: ella misma mira una vez al día si hay otra versión. */
object Updates {
    const val APK_URL = "${BuildConfig.WEB_URL}/movil/vitalai.apk"
    private const val EVERY_MS = 24 * 60 * 60_000L

    fun due(prefs: Prefs) = System.currentTimeMillis() - prefs.updateCheckedAt >= EVERY_MS

    /** Bloquea: fuera del hilo principal. */
    fun check(prefs: Prefs) {
        prefs.updateCheckedAt = System.currentTimeMillis()
        try {
            val connection = URL("${BuildConfig.WEB_URL}/movil/version.json").openConnection() as HttpURLConnection
            try {
                connection.connectTimeout = 20_000
                connection.readTimeout = 20_000
                if (connection.responseCode != 200) return
                val latest = JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
                prefs.latestCode = latest.getInt("versionCode")
                prefs.latestName = latest.getString("versionName")
            } finally {
                connection.disconnect()
            }
        } catch (error: IOException) {
            // Se vuelve a mirar mañana.
        } catch (error: JSONException) {
        }
    }

    /** La versión instalada, según Android: la de `BuildConfig` se copia al compilar y puede quedarse vieja. */
    fun installed(context: Context) = context.packageManager.getPackageInfo(context.packageName, 0)

    /** La versión nueva, si la hay. */
    fun available(context: Context, prefs: Prefs) =
        prefs.latestName?.takeIf { prefs.latestCode > installed(context).longVersionCode }
}
