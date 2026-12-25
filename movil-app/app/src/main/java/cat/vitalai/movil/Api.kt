package cat.vitalai.movil

import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

sealed interface Reply {
    data class Ok(val body: JSONObject) : Reply
    /** El token ya no vale: la base se ha revocado. */
    data object Unauthorized : Reply
    /** `status` null: sin conexión. */
    data class Failed(val status: Int?) : Reply
}

/** Las llamadas que puede hacer una base. Bloquean: fuera del hilo principal. */
class Api(private val token: String?, private val url: String = BuildConfig.API_URL) {
    fun pair(code: String) = request("POST", "/devices/pair", JSONObject().put("code", code))
    fun config() = request("GET", "/devices/config", null)
    fun heartbeat(body: JSONObject) = request("POST", "/devices/heartbeat", body)
    fun metrics(body: JSONObject) = request("POST", "/devices/metrics", body)

    private fun request(method: String, path: String, body: JSONObject?): Reply = try {
        val connection = URL(url + path).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = method
            connection.connectTimeout = TIMEOUT_MS
            connection.readTimeout = TIMEOUT_MS
            token?.let { connection.setRequestProperty("Authorization", "Bearer $it") }
            if (body != null) {
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json")
                connection.outputStream.use { it.write(body.toString().toByteArray()) }
            }
            val status = connection.responseCode
            when {
                status == 401 -> Reply.Unauthorized
                status >= 300 -> Reply.Failed(status)
                else -> {
                    val text = connection.inputStream.bufferedReader().use { it.readText() }
                    Reply.Ok(JSONObject(text.ifBlank { "{}" }))
                }
            }
        } finally {
            connection.disconnect()
        }
    } catch (error: IOException) {
        Reply.Failed(null)
    } catch (error: org.json.JSONException) {
        Reply.Failed(null)
    }

    private companion object {
        const val TIMEOUT_MS = 20_000
    }
}
