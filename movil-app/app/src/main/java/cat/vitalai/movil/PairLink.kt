package cat.vitalai.movil

import java.net.URI
import java.net.URISyntaxException

/**
 * El enlace de la web para abrir la app con el código puesto: `vitalai://pair?code=ABCD-EFGH`.
 * Cualquier página puede mandar uno: solo rellena el código, emparejar lo decide quien lo mira.
 */
object PairLink {
    private val CODE = Regex("[A-Za-z0-9-]{1,20}")

    fun code(link: String?): String? {
        val uri = try {
            URI(link ?: return null)
        } catch (error: URISyntaxException) {
            return null
        }
        if (uri.scheme != "vitalai" || uri.host != "pair") return null
        val value = uri.rawQuery?.split('&')?.firstOrNull { it.startsWith("code=") }?.removePrefix("code=")
        return value?.takeIf { CODE.matches(it) }?.uppercase()
    }
}
