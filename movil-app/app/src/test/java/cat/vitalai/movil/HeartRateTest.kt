package cat.vitalai.movil

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Los mismos casos que heart-rate.test.ts de la web y test_monitor.py de la base. */
class HeartRateTest {
    private fun bytes(vararg values: Int) = ByteArray(values.size) { values[it].toByte() }

    @Test
    fun formats() {
        assertEquals(Reading(72, null), HeartRate.parse(bytes(0x00, 72)))
        assertEquals(Reading(80, true), HeartRate.parse(bytes(0x06, 80)))
        assertEquals(Reading(80, false), HeartRate.parse(bytes(0x04, 80)))
        assertEquals(Reading(300, null), HeartRate.parse(bytes(0x01, 0x2C, 0x01)))
        assertEquals(Reading(200, null), HeartRate.parse(bytes(0x00, 200)))
        assertNull(HeartRate.parse(bytes(0x00)))
        assertNull(HeartRate.parse(bytes(0x01, 0x2C)))
    }

    @Test
    fun usable() {
        assertTrue(HeartRate.isUsable(Reading(72, null)))
        assertTrue(HeartRate.isUsable(Reading(72, true)))
        assertFalse(HeartRate.isUsable(Reading(72, false)))
        assertFalse(HeartRate.isUsable(Reading(0, true)))
        assertFalse(HeartRate.isUsable(Reading(300, true)))
    }
}
