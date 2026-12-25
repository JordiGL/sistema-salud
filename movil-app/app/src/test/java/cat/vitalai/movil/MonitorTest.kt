package cat.vitalai.movil

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

/** Los ejemplos de la base (test_monitor.py): el móvil tiene que enviar lo mismo. */
class MonitorTest {
    private val data = JSONObject(File(System.getProperty("vigilancia")!!).readText())

    private fun limits(values: JSONArray) =
        Limits(values.opt(0) as? Int, values.opt(1) as? Int)

    private fun run(scenario: JSONObject): List<Triple<Long, Int, Boolean>> {
        val raw = data.getJSONObject("settings")
        val monitor = Monitor(
            Settings(
                raw.getInt("history_minutes"),
                raw.getInt("sustained_minutes"),
                limits(raw.getJSONArray("warning")),
                limits(raw.getJSONArray("danger")),
            ),
        )
        val sent = mutableListOf<Measurement>()
        var second = 0L
        val segments = scenario.getJSONArray("segments")
        for (i in 0 until segments.length()) {
            val segment = segments.getJSONObject(i)
            repeat(segment.getInt("minutes") * 60) {
                sent += if (segment.isNull("bpm")) {
                    monitor.tick(second)
                } else {
                    monitor.add(segment.getInt("bpm"), segment.optBoolean("contact", true), second)
                }
                second++
            }
        }
        sent += monitor.tick(second)
        return sent.map { Triple(it.at / 60, it.pulse, it.alert) }
    }

    @Test
    fun sharedScenarios() {
        val scenarios = data.getJSONArray("scenarios")
        for (i in 0 until scenarios.length()) {
            val scenario = scenarios.getJSONObject(i)
            val list = scenario.getJSONArray("expected")
            val expected = (0 until list.length()).map { list.getJSONObject(it) }
                .map { Triple(it.getLong("minute"), it.getInt("pulse"), it.getBoolean("alert")) }
            assertEquals(scenario.getString("name"), expected, run(scenario))
        }
    }
}
