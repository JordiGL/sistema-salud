package cat.vitalai.movil

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Los mismos datos de ejemplo que base-app/tests/test_health.py. */
class HealthTest {
    private fun bytes(vararg values: Int) = ByteArray(values.size) { values[it].toByte() }
    private fun words(vararg values: Int) = bytes(*values.flatMap { listOf(it and 0xFF, it shr 8) }.toIntArray())
    private val date = intArrayOf(0xEA, 0x07, 12, 15, 9, 30, 0)

    @Test
    fun numbers() {
        assertEquals(120.0, Health.sfloat(bytes(120, 0))!!, 0.0)
        assertEquals(120.0, Health.sfloat(bytes(0xB0, 0xF4))!!, 0.0)
        assertNull(Health.sfloat(bytes(0xFF, 0x07)))
        assertEquals(36.6, Health.float32(bytes(110, 1, 0, 0xFF))!!, 0.0)
    }

    @Test
    fun bloodPressure() {
        assertEquals(
            Values(bloodPressure = "118/76", pulse = 64),
            Health.parse(Kind.BLOOD_PRESSURE, bytes(0x06, 118, 0, 76, 0, 90, 0, *date, 64, 0)),
        )
        // 16,0 / 10,7 kPa
        assertEquals(
            Values(bloodPressure = "120/80"),
            Health.parse(Kind.BLOOD_PRESSURE, bytes(0x01, 160, 0xF0, 107, 0xF0, 120, 0xF0)),
        )
    }

    @Test
    fun oximeter() {
        assertEquals(Values(spo2 = 97, pulse = 71), Health.parse(Kind.OXIMETER, bytes(0, 97, 0, 71, 0)))
        assertNull(Health.parse(Kind.OXIMETER, bytes(0, 0xFF, 0x07, 71, 0)))
    }

    @Test
    fun weight() {
        assertEquals(Values(weight = 70.3), Health.parse(Kind.SCALE, bytes(0x00, 0xF4, 0x36)))
        assertEquals(Values(weight = 69.9), Health.parse(Kind.SCALE, bytes(0x01, 0x30, 0x3C)))
        assertNull(Health.parse(Kind.SCALE, bytes(0x00, 0xFF, 0xFF)))
    }

    @Test
    fun bodyComposition() {
        val full = Health.bodyComposition(words(0x0528, 215, 7000, 8000, 10000, 14000))
        assertEquals(
            Values(
                weight = 70.0,
                extra = mapOf("bodyFat" to 21.5, "muscleMass" to 40.0, "bodyWater" to 50.0, "basalMetabolism" to 1673.0),
            ),
            full,
        )
        assertEquals(Values(extra = mapOf("bodyFat" to 20.0)), Health.bodyComposition(bytes(0, 0, 0xC8, 0)))
        assertNull(Health.bodyComposition(bytes(0, 0, 0xFF, 0xFF)))
        assertEquals(71.0, Health.merge(Values(weight = 71.0), full)!!.weight!!, 0.0)
    }

    @Test
    fun glucose() {
        val kg = bytes(0x02, 1, 0, *date, 100, 0xB0, 0x11)
        assertEquals(Values(extra = mapOf("glucose" to 100.0)), Health.parse(Kind.GLUCOSE, kg))
        val mol = bytes(0x06, 1, 0, *date, 55, 0xC0, 0x11)
        assertEquals(Values(extra = mapOf("glucose" to 99.0)), Health.parse(Kind.GLUCOSE, mol))
        assertNull(Health.parse(Kind.GLUCOSE, bytes(0x00, 1, 0, *date)))
        assertNull(Health.parse(Kind.GLUCOSE, bytes(0x02, 1, 0, *date, 1, 0xB0, 0x11)))
    }

    @Test
    fun temperature() {
        val celsius = Values(extra = mapOf("temperature" to 36.6))
        assertEquals(celsius, Health.parse(Kind.THERMOMETER, bytes(0x00, 110, 1, 0, 0xFF)))
        assertEquals(
            Values(extra = mapOf("temperature" to 37.0)),
            Health.parse(Kind.THERMOMETER, bytes(0x01, 0xDA, 0x03, 0, 0xFF)),
        )
        assertNull(Health.parse(Kind.THERMOMETER, bytes(0x00, 0xFF, 0xFF, 0x7F, 0x00)))
        assertNull(Health.parse(Kind.THERMOMETER, bytes(0x00, 0x64, 0, 0, 0x00)))
    }

    @Test
    fun onlyWhatTheProfileRecords() {
        val values = Values(bloodPressure = "120/80", pulse = 60, extra = mapOf("glucose" to 90.0))
        assertEquals(Values(pulse = 60), values.only(setOf("pulse")))
        assertTrue(values.only(setOf("weight")).isEmpty)
        assertEquals(values, values.only(null))
    }

    @Test
    fun whenAMeasurementIsOver() {
        assertFalse(Health.finished(Kind.SCALE, hasData = true, quietMs = 1_000, elapsedMs = 10_000))
        assertTrue(Health.finished(Kind.SCALE, hasData = true, quietMs = 5_000, elapsedMs = 10_000))
        assertTrue(Health.finished(Kind.OXIMETER, hasData = true, quietMs = 0, elapsedMs = 30_000))
        assertFalse(Health.finished(Kind.BLOOD_PRESSURE, hasData = false, quietMs = 60_000, elapsedMs = 60_000))
        assertTrue(Health.finished(Kind.BLOOD_PRESSURE, hasData = false, quietMs = 300_000, elapsedMs = 300_000))
        assertTrue(Health.sending(Kind.OXIMETER, quietMs = 1_000))
        assertFalse(Health.sending(Kind.OXIMETER, quietMs = 5_000))
        assertTrue(Health.finished(Kind.HEART, hasData = false, quietMs = 60_000, elapsedMs = 60_000))
    }

    @Test
    fun dates() {
        assertTrue(Health.hasTimestamp(Kind.GLUCOSE, bytes(0)))
        assertFalse(Health.hasTimestamp(Kind.THERMOMETER, bytes(0)))
        assertTrue(Health.hasTimestamp(Kind.THERMOMETER, bytes(2)))
    }
}
