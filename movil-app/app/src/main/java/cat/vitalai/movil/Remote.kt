package cat.vitalai.movil

import org.json.JSONObject

/** Un aparato añadido a esta base en la web. */
data class Entry(val address: String, val name: String) {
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
data class RemoteConfig(val settings: Settings, val bands: List<Entry>) {
    fun wants(address: String, name: String) = bands.any { it.matches(address, name) }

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
            val bands = (0 until (list?.length() ?: 0))
                .map { list!!.getJSONObject(it) }
                // Escrito a mano puede no tener tipo todavía.
                .filter { it.isNull("type") || it.getString("type") == "heart" }
                .map { Entry(it.optString("address"), it.getString("name")) }

            return RemoteConfig(
                Settings(
                    options.getInt("historyMinutes"),
                    options.getInt("sustainedMinutes"),
                    limits("warning"),
                    limits("danger"),
                ),
                bands,
            )
        }
    }
}
