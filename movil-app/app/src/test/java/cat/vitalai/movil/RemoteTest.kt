package cat.vitalai.movil

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RemoteTest {
    private fun config(measures: String) = RemoteConfig.parse(
        JSONObject(
            """
            {"options": {"historyMinutes": 10, "sustainedMinutes": 3},
             "thresholds": {"pulse": {"warning": {"min": 50, "max": 110}, "danger": {"min": null, "max": 130}}},
             "measures": $measures,
             "peripherals": [
               {"type": "heart", "address": "F0:13", "name": "TICKR FIT 1"},
               {"type": null, "address": "", "name": "h6m"},
               {"type": "scale", "address": "AA:BB", "name": "Báscula"}
             ]}
            """,
        ),
    )

    @Test
    fun settingsAndDevices() {
        val remote = config("""["pulse"]""")
        assertEquals(Settings(10, 3, Limits(50, 110), Limits(null, 130)), remote.settings)
        assertTrue(remote.wants("F0:13", "otra"))
        assertTrue(remote.wants("00:00", "tickr fit 1"))
        assertTrue(remote.wants("00:00", "H6M 21723"))
        assertEquals(Kind.SCALE, remote.entry("AA:BB", "Báscula")?.kind)
        assertFalse(remote.wants("CC:DD", "otro"))
    }

    @Test
    fun withoutPulseNothingIsWatched() {
        assertEquals(Limits(), config("""["weight"]""").settings.danger)
    }
}
