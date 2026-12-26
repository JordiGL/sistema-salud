package cat.vitalai.movil

/**
 * Qué guardar de un pulsioxímetro que se deja puesto. Es base-app/vitalai_base/stream.py en Kotlin:
 * la primera lectura siempre; mientras siga puesto, una cada «Historial» (lo elegido en la web para
 * el pulso) o antes si el oxígeno baja. Sin Bluetooth ni reloj propio.
 */
class Stream {
    private companion object {
        /** Si vuelve antes de esto, es que sigue puesto. */
        const val GAP_MS = 5 * 60_000L
        /** Bajada del oxígeno, en puntos, que se guarda sin esperar. */
        const val DROP = 3
    }

    /** Hasta cuándo se le vio enviando sin parar. */
    private var seen: Long? = null
    private var savedAt = 0L
    private var spo2: Int? = null

    /** Si se guarda esta lectura. `sending`: se cortó cuando aún enviaba. */
    fun keep(now: Long, sending: Boolean, spo2: Int?, everyMs: Long): Boolean {
        val worn = sending && seen?.let { now - it <= GAP_MS } == true
        seen = if (sending) now else null
        val before = this.spo2
        val dropped = spo2 != null && before != null && spo2 <= before - DROP
        if (worn && !dropped && now - savedAt < everyMs) return false
        savedAt = now
        this.spo2 = spo2
        return true
    }
}
