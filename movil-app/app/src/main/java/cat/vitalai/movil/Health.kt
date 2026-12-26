package cat.vitalai.movil

import java.util.UUID
import kotlin.math.pow
import kotlin.math.round

/*
 * Los dispositivos que sabe leer y sus formatos Bluetooth estándar. Es base-app/vitalai_base/health.py
 * en Kotlin, con las mismas reglas de cuándo dar una medición por terminada que `__main__.py`.
 */

fun uuid16(short: Int): UUID = UUID.fromString("0000%04x-0000-1000-8000-00805f9b34fb".format(short))

/** `key` es el tipo que entiende la API. De `characteristics` se usa la primera que tenga. */
enum class Kind(val key: String, val label: Int, val service: UUID, val characteristics: List<UUID>) {
    HEART("heart", R.string.kind_heart, uuid16(0x180D), listOf(uuid16(0x2A37))),
    BLOOD_PRESSURE("blood_pressure", R.string.kind_blood_pressure, uuid16(0x1810), listOf(uuid16(0x2A35))),
    // Medición suelta o, si no la tiene, la continua: empiezan igual.
    OXIMETER("oximeter", R.string.kind_oximeter, uuid16(0x1822), listOf(uuid16(0x2A5E), uuid16(0x2A5F))),
    SCALE("scale", R.string.kind_scale, uuid16(0x181D), listOf(uuid16(0x2A9D))),
    GLUCOSE("glucose", R.string.kind_glucose, uuid16(0x1808), listOf(uuid16(0x2A18))),
    THERMOMETER("thermometer", R.string.kind_thermometer, uuid16(0x1809), listOf(uuid16(0x2A1C)));

    companion object {
        fun of(key: String?) = entries.firstOrNull { it.key == key }
        fun among(services: Collection<UUID>) = entries.firstOrNull { it.service in services }
    }
}

/** Lo que trae una medición suelta. `extra` son las medidas que van en `values`. */
data class Values(
    val bloodPressure: String? = null,
    val pulse: Int? = null,
    val spo2: Int? = null,
    val weight: Double? = null,
    val extra: Map<String, Double> = emptyMap(),
) {
    val isEmpty get() = bloodPressure == null && pulse == null && spo2 == null && weight == null && extra.isEmpty()

    /** La API rechaza entera una medición con algo que el perfil no apunta. null: sin restricción. */
    fun only(measures: Set<String>?): Values = if (measures == null) this else Values(
        bloodPressure.takeIf { "bloodPressure" in measures },
        pulse.takeIf { "pulse" in measures },
        spo2.takeIf { "spo2" in measures },
        weight.takeIf { "weight" in measures },
        extra.filterKeys { it in measures },
    )
}

object Health {
    /** Sin ninguna notificación de la banda: se vuelve a conectar. */
    const val SILENCE_MS = 60_000L
    /** Da la medición por terminada tras este silencio... */
    private const val SETTLED_MS = 5_000L
    /** ...o, si no calla (pulsioxímetro), tras este rato de lectura. */
    private const val STABLE_MS = 30_000L
    /** Sin ninguna medición, se suelta. */
    const val IDLE_MS = 5 * 60_000L

    /** Si ya toca soltar un dispositivo conectado. */
    fun finished(kind: Kind, hasData: Boolean, quietMs: Long, elapsedMs: Long): Boolean = when {
        kind == Kind.HEART -> quietMs >= SILENCE_MS
        quietMs >= IDLE_MS -> true
        else -> hasData && (quietMs >= SETTLED_MS || elapsedMs >= STABLE_MS)
    }

    /** Se suelta cuando aún enviaba: un pulsioxímetro que se deja puesto. */
    fun sending(kind: Kind, quietMs: Long) = kind == Kind.OXIMETER && quietMs < SETTLED_MS

    private fun u8(data: ByteArray, at: Int) = data[at].toInt() and 0xFF
    private fun u16(data: ByteArray, at: Int) = u8(data, at) or (u8(data, at + 1) shl 8)

    private fun oneDecimal(value: Double) = round(value * 10) / 10

    /** `mantissa × 10^exponent`, dividiendo si es negativo para no arrastrar decimales. */
    private fun scaled(mantissa: Int, exponent: Int) =
        if (exponent < 0) mantissa / 10.0.pow(-exponent) else mantissa * 10.0.pow(exponent)

    /** Número de 16 bits de IEEE 11073: 4 de exponente y 12 de mantisa. null: sin valor. */
    fun sfloat(data: ByteArray, at: Int = 0): Double? {
        val raw = u16(data, at)
        var mantissa = raw and 0x0FFF
        var exponent = raw shr 12
        if (mantissa in listOf(0x07FE, 0x07FF, 0x0800, 0x0801, 0x0802)) return null
        if (mantissa >= 0x0800) mantissa -= 0x1000
        if (exponent >= 8) exponent -= 16
        return scaled(mantissa, exponent)
    }

    /** Número de 32 bits de IEEE 11073: 8 de exponente y 24 de mantisa. null: sin valor. */
    fun float32(data: ByteArray, at: Int = 0): Double? {
        var mantissa = u16(data, at) or (u8(data, at + 2) shl 16)
        if (mantissa in listOf(0x7FFFFF, 0x800000, 0x800001, 0x7FFFFE, 0x800002)) return null
        if (mantissa >= 0x800000) mantissa -= 0x1000000
        return scaled(mantissa, data[at + 3].toInt())
    }

    private fun pulse(value: Double?): Int? =
        if (value != null && value > 0 && value <= 250) round(value).toInt() else null

    /** La medición de un dispositivo que no es la banda. */
    fun parse(kind: Kind, data: ByteArray): Values? = when (kind) {
        Kind.HEART -> null
        Kind.BLOOD_PRESSURE -> bloodPressure(data)
        Kind.OXIMETER -> oximeter(data)
        Kind.SCALE -> weight(data)
        Kind.GLUCOSE -> glucose(data)
        Kind.THERMOMETER -> temperature(data)
    }

    /** Blood Pressure Measurement (0x2A35): sistólica, diastólica, media y, quizá, pulso. */
    private fun bloodPressure(data: ByteArray): Values? {
        if (data.size < 7) return null
        val flags = u8(data, 0)
        var systolic = sfloat(data, 1) ?: return null
        var diastolic = sfloat(data, 3) ?: return null
        if (flags and 0x01 != 0) { // en kPa
            systolic *= 7.50062
            diastolic *= 7.50062
        }
        if (!(diastolic > 0 && diastolic <= systolic && systolic < 400)) return null
        val at = 7 + (if (flags and 0x02 != 0) 7 else 0) // tras la fecha, si la lleva
        val beats = if (flags and 0x04 != 0 && data.size >= at + 2) pulse(sfloat(data, at)) else null
        return Values(bloodPressure = "${round(systolic).toInt()}/${round(diastolic).toInt()}", pulse = beats)
    }

    /** PLX (0x2A5E y 0x2A5F): oxígeno y pulso. */
    private fun oximeter(data: ByteArray): Values? {
        if (data.size < 5) return null
        val spo2 = sfloat(data, 1) ?: return null
        if (!(spo2 > 0 && spo2 <= 100)) return null
        return Values(spo2 = round(spo2).toInt(), pulse = pulse(sfloat(data, 3)))
    }

    /** Weight Measurement (0x2A9D). 0xFFFF: la pesada ha fallado. */
    private fun weight(data: ByteArray): Values? {
        if (data.size < 3) return null
        val raw = u16(data, 1)
        if (raw == 0 || raw == 0xFFFF) return null
        // Libras de 0,01 en 0,01, o kilos de 0,005 en 0,005.
        val kilos = if (u8(data, 0) and 0x01 != 0) raw * 0.01 * 0.45359237 else raw * 0.005
        return if (kilos <= 500) Values(weight = oneDecimal(kilos)) else null
    }

    /**
     * Body Composition Measurement (0x2A9C): grasa %, músculo, agua, metabolismo basal y peso.
     * Cada báscula da lo que da: solo sale lo que el paquete trae.
     */
    fun bodyComposition(data: ByteArray): Values? {
        if (data.size < 4) return null
        val flags = u16(data, 0)
        val imperial = flags and 0x0001 != 0
        val fat = u16(data, 2)
        var at = 4

        fun take(bit: Int, size: Int = 2): Int? {
            if (flags and bit == 0 || data.size < at + size) return null
            val value = if (size >= 2) u16(data, at) else u8(data, at)
            at += size
            return value
        }

        fun mass(raw: Int?): Double? =
            if (raw == null || raw == 0 || raw == 0xFFFF) null
            else if (imperial) raw * 0.01 * 0.45359237 else raw * 0.005

        take(0x0002, 7) // fecha
        take(0x0004, 1) // usuario
        val kilojoules = take(0x0008)
        take(0x0010) // músculo en %
        val muscle = take(0x0020)
        take(0x0040) // masa libre de grasa
        take(0x0080) // masa magra blanda
        val water = take(0x0100)
        take(0x0200) // impedancia
        val weight = take(0x0400)

        val extra = LinkedHashMap<String, Double>()
        if (fat != 0 && fat != 0xFFFF && fat / 10.0 in 1.0..80.0) extra["bodyFat"] = fat / 10.0
        for ((key, raw) in listOf("muscleMass" to muscle, "bodyWater" to water)) {
            val kilos = mass(raw)
            if (kilos != null && kilos in 1.0..200.0) extra[key] = oneDecimal(kilos)
        }
        if (kilojoules != null && kilojoules != 0 && kilojoules != 0xFFFF) {
            val kcal = round(kilojoules / 4.184)
            if (kcal in 300.0..5000.0) extra["basalMetabolism"] = kcal
        }
        val kilos = mass(weight)?.takeIf { it <= 500 }?.let(::oneDecimal)
        return Values(weight = kilos, extra = extra).takeUnless { it.isEmpty }
    }

    /** Glucose Measurement (0x2A18): glucosa en mg/dL. */
    private fun glucose(data: ByteArray): Values? {
        if (data.size < 10) return null
        val flags = u8(data, 0)
        val at = 10 + (if (flags and 0x01 != 0) 2 else 0) // tras la fecha y, si la lleva, el desfase
        if (flags and 0x02 == 0 || data.size < at + 3) return null // sin concentración: nada que guardar
        val concentration = sfloat(data, at) ?: return null
        // kg/L (×100 000) o mol/L (×18 016, a mg/dL).
        val mgDl = concentration * (if (flags and 0x04 != 0) 18016 else 100000)
        return if (mgDl in 10.0..1000.0) Values(extra = mapOf("glucose" to round(mgDl))) else null
    }

    /** Temperature Measurement (0x2A1C): temperatura en °C. */
    private fun temperature(data: ByteArray): Values? {
        if (data.size < 5) return null
        var degrees = float32(data, 1) ?: return null
        if (u8(data, 0) and 0x01 != 0) degrees = (degrees - 32) * 5 / 9 // en °F
        return if (degrees in 30.0..45.0) Values(extra = mapOf("temperature" to oneDecimal(degrees))) else null
    }

    /** El peso de la báscula manda; el del paquete de composición, si falta. */
    fun merge(main: Values?, composition: Values?): Values? = when {
        composition == null -> main
        main == null -> composition
        else -> composition.copy(weight = main.weight ?: composition.weight)
    }

    /** Con fecha, dos paquetes iguales son la misma medición guardada en el dispositivo. */
    fun hasTimestamp(kind: Kind, data: ByteArray): Boolean {
        if (kind == Kind.GLUCOSE) return true // la fecha es obligatoria
        val bit = if (kind == Kind.OXIMETER) 0x01 else 0x02
        return data.isNotEmpty() && data[0].toInt() and bit != 0
    }
}
