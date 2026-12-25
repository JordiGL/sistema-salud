package cat.vitalai.movil


/*
 * Qué enviar de lo que lee la banda (MEJORAS-11, puntos 5 y 6). Es base-app/vitalai_base/monitor.py
 * en Kotlin: los tests de los dos usan base-app/tests/data/vigilancia.json. Sin Bluetooth, red ni
 * reloj propio: recibe lecturas con su hora (en segundos) y devuelve lo que hay que enviar.
 */

/** Lecturas válidas que hacen falta para dar por bueno un minuto. */
private const val MIN_SAMPLES = 20
/** Sin contacto más de estos minutos: no la lleva puesta. */
private const val OFF_MINUTES = 5

/** Límites del pulso; null en un lado = sin límite. */
data class Limits(val min: Int? = null, val max: Int? = null) {
    fun excludes(value: Double) = (min != null && value < min) || (max != null && value > max)
}

data class Settings(
    val historyMinutes: Int = 15,
    val sustainedMinutes: Int = 5,
    val warning: Limits = Limits(),
    val danger: Limits = Limits(),
)

/** `alert`: el pulso lleva fuera de rango el tiempo elegido. */
data class Measurement(val at: Long, val pulse: Int, val alert: Boolean)

/** Como `statistics.median` y `round` de Python (al par), para que las dos den el mismo número. */
private fun median(values: List<Double>): Double {
    val sorted = values.sorted()
    val half = sorted.size / 2
    return if (sorted.size % 2 == 1) sorted[half] else (sorted[half - 1] + sorted[half]) / 2
}

private fun round(value: Double) = Math.rint(value).toInt()

class Monitor(var settings: Settings = Settings()) {
    private var minute: Long? = null
    private var samples = mutableListOf<Double>()

    /** Medianas desde la última del historial. */
    private var period = mutableListOf<Double>()
    private var periodStart: Long? = null
    /** Medianas seguidas fuera de rango. */
    private var out = listOf<Double>()
    private var outDanger = listOf<Double>()
    private var sustained = false
    private var lastGood: Long? = null

    private fun reset() {
        period = mutableListOf()
        periodStart = null
        out = emptyList()
        outDanger = emptyList()
        sustained = false
        lastGood = null
    }

    fun add(bpm: Int, usable: Boolean, now: Long): List<Measurement> {
        val sent = tick(now)
        if (usable) samples.add(bpm.toDouble())
        return sent
    }

    /** Cierra los minutos que hayan pasado (también si no llega ninguna lectura). */
    fun tick(now: Long): List<Measurement> {
        val current = now / 60
        var open = minute ?: current
        val sent = mutableListOf<Measurement>()
        while (open < current) {
            sent += close(open)
            open++
        }
        minute = open
        return sent
    }

    private fun close(minute: Long): List<Measurement> {
        val closed = samples
        samples = mutableListOf()
        if (closed.size < MIN_SAMPLES) {
            // Un hueco corta la racha fuera de rango.
            out = emptyList()
            outDanger = emptyList()
            sustained = false
            lastGood?.let { if (minute - it > OFF_MINUTES) reset() }
            return emptyList()
        }

        val value = median(closed)
        val end = (minute + 1) * 60
        lastGood = minute
        val start = periodStart ?: minute.also { periodStart = it }
        period.add(value)

        val outside = settings.warning.excludes(value) || settings.danger.excludes(value)
        out = if (outside) out + value else emptyList()
        outDanger = if (settings.danger.excludes(value)) outDanger + value else emptyList()
        if (!outside) sustained = false

        val sent = mutableListOf<Measurement>()
        val needed = settings.sustainedMinutes
        // Al momento: al cumplir el tiempo fuera de rango, y otra vez si pasa a peligro.
        val crossed = out.size == needed || outDanger.size == needed
        if (crossed) {
            sustained = true
            val recent = if (outDanger.size == needed) outDanger else out
            sent += Measurement(end, round(median(recent.takeLast(needed))), true)
        }

        if (minute - start + 1 >= settings.historyMinutes) {
            // La del historial también lleva `alert` mientras siga fuera: la API decide la pausa.
            if (!crossed) sent += Measurement(end, round(median(period)), sustained)
            period = mutableListOf()
            periodStart = null
        }
        return sent
    }
}
