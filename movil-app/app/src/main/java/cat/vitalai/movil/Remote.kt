package cat.vitalai.movil

import org.json.JSONObject

/** Un aparato añadido a esta base en la web. */
data class Entry(val address: String, val name: String, val kind: Kind? = null) {
    /** La misma regla que la base y que `isSame` en la API. */
    fun matches(address: String, name: String): Boolean {
        val text = this.name.lowercase()
        return if (this.address.isNotEmpty()) {
            address == this.address || name.lowercase() == text
        } else {
            name.lowercase().contains(text) || text == address.lowercase()
        }
    }
}

/** Lo que responden GET /devices/config y cada aviso de «sigo viva». */
data class RemoteConfig(
    val settings: Settings,
    val devices: List<Entry>,
    /** Lo que la web permite apuntar del perfil. */
    val measures: Set<String>,
) {
    fun entry(address: String, name: String) = devices.firstOrNull { it.matches(address, name) }

    /** Solo se lee lo que se haya añadido en la web. */
    fun wants(address: String, name: String) = entry(address, name) != null

    companion object {
        fun parse(json: JSONObject): RemoteConfig {
            val options = json.getJSONObject("options")
            val pulse = json.getJSONObject("thresholds").getJSONObject("pulse")
            val measures = json.getJSONArray("measures")
            val watched = (0 until measures.length()).any { measures.getString(it) == "pulse" }

            fun limits(level: String): Limits {
                if (!watched) return Limits()
                val range = pulse.getJSONObject(level)
                fun side(key: String) = if (range.isNull(key)) null else range.getInt(key)
                return Limits(side("min"), side("max"))
            }

            val list = json.optJSONArray("peripherals")
            val devices = (0 until (list?.length() ?: 0))
                .map { list!!.getJSONObject(it) }
                // Escrito a mano puede no tener tipo todavía. Un tipo que esta versión no conoce se ignora.
                .filter { it.isNull("type") || Kind.of(it.getString("type")) != null }
                .map {
                    val kind = if (it.isNull("type")) null else Kind.of(it.getString("type"))
                    Entry(it.optString("address"), it.getString("name"), kind)
                }

            return RemoteConfig(
                Settings(
                    options.getInt("historyMinutes"),
                    options.getInt("sustainedMinutes"),
                    limits("warning"),
                    limits("danger"),
                ),
                devices,
                (0 until measures.length()).map { measures.getString(it) }.toSet(),
            )
        }
    }
}
