package cat.vitalai.movil

import android.app.Application
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [31, 35])
class UpdatesTest {
    private val app: Application = RuntimeEnvironment.getApplication()
    private val prefs = Prefs(app)

    /** Otra que la de `BuildConfig`: manda la que dice Android. */
    @Before
    fun install() {
        val info = Updates.installed(app)
        info.longVersionCode = 50
        shadowOf(app.packageManager).installPackage(info)
    }

    private fun published(code: Int): String? {
        prefs.latestCode = code
        prefs.latestName = "nueva"
        return Updates.available(app, prefs)
    }

    @Test
    fun `solo avisa si la publicada es posterior a la instalada`() {
        assertEquals("nueva", published(51))
        assertNull(published(50))
        assertNull(published(49))
    }

    @Test
    fun `sin haber mirado todavia no avisa`() = assertNull(Updates.available(app, prefs))
}
