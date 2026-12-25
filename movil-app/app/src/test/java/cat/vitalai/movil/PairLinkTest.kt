package cat.vitalai.movil

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PairLinkTest {
    @Test
    fun `saca el codigo del enlace de la web`() {
        assertEquals("K7MQ-3XPD", PairLink.code("vitalai://pair?code=K7MQ-3XPD"))
    }

    @Test
    fun `no hace caso de otros enlaces ni de codigos raros`() {
        listOf(null, "", "https://pair?code=K7MQ", "vitalai://otra?code=K7MQ", "vitalai://pair", "vitalai://pair?code=a%20b", "vitalai://pair?code=" + "A".repeat(21))
            .forEach { assertNull(it, PairLink.code(it)) }
    }
}
