package cat.vitalai.movil

import org.junit.Assert.assertEquals
import org.junit.Test

/** Los mismos casos que base-app/tests/test_stream.py. */
class StreamTest {
    private data class Reading(val second: Long, val spo2: Int, val sending: Boolean = true)

    /** Los segundos en que se guarda. */
    private fun saved(vararg readings: Reading): List<Long> {
        val stream = Stream()
        return readings.filter { stream.keep(it.second * 1000, it.sending, it.spo2, 15 * 60_000L) }.map { it.second }
    }

    @Test
    fun leftOnItSavesOneEveryHistoryPeriod() {
        val readings = (0L..3600L step 90).map { Reading(it, 97) }
        assertEquals(listOf(0L, 900L, 1800L, 2700L, 3600L), saved(*readings.toTypedArray()))
    }

    @Test
    fun aDropIsSavedAtOnceAndOnlyOnce() {
        assertEquals(
            listOf(0L, 180L),
            saved(Reading(0, 97), Reading(90, 95), Reading(180, 94), Reading(270, 93), Reading(360, 94)),
        )
    }

    @Test
    fun separateMeasurementsAreAllSaved() {
        assertEquals(
            listOf(0L, 120L, 240L, 700L),
            saved(Reading(0, 97, false), Reading(120, 97, false), Reading(240, 97), Reading(700, 97)),
        )
    }
}
