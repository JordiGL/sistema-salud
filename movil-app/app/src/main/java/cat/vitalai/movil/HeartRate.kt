package cat.vitalai.movil

/** Una lectura de la banda. `contact` es null si el aparato no informa del contacto. */
data class Reading(val bpm: Int, val contact: Boolean?)

/** Heart Rate Measurement (0x2A37). Igual que base-app/vitalai_base/heart_rate.py. */
object HeartRate {
    fun parse(data: ByteArray): Reading? {
        if (data.size < 2) return null
        val flags = data[0].toInt()
        val wide = flags and 0x01 != 0
        if (wide && data.size < 3) return null
        val low = data[1].toInt() and 0xFF
        val bpm = if (wide) low or ((data[2].toInt() and 0xFF) shl 8) else low
        val contact = if (flags and 0x04 != 0) flags and 0x02 != 0 else null
        return Reading(bpm, contact)
    }

    fun isUsable(reading: Reading): Boolean = reading.contact != false && reading.bpm in 1..250
}
