package cat.vitalai.movil

import android.Manifest
import android.app.Application
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothGattService
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.content.Intent
import android.os.Looper
import com.sun.net.httpserver.HttpServer
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ServiceController
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowSystemClock
import java.net.InetSocketAddress
import java.time.Duration
import java.util.concurrent.ConcurrentLinkedQueue

private const val BAND = "C0:00:00:00:00:01"

/** El servicio entero: Bluetooth simulado y una API de mentira en este ordenador. */
@RunWith(RobolectricTestRunner::class)
// En la simulación, desde Android 13 no se puede llegar a la conexión de cada dispositivo.
@Config(sdk = [31])
class BandServiceTest {
    private val app: Application = RuntimeEnvironment.getApplication()
    private val adapter: BluetoothAdapter = app.getSystemService(BluetoothManager::class.java).adapter
    private lateinit var prefs: Prefs
    private lateinit var server: HttpServer
    private lateinit var service: ServiceController<BandService>

    /** Lo recibido por la API: ruta y cuerpo. */
    private val requests = ConcurrentLinkedQueue<Pair<String, JSONObject>>()
    @Volatile private var status = 200
    @Volatile private var devices = JSONArray().put(device("TICKR 1", BAND, "heart"))

    private fun device(name: String, address: String, type: String) =
        JSONObject().put("name", name).put("address", address).put("type", type)

    private fun config(): JSONObject {
        val limits = JSONObject().put("min", 50).put("max", 120)
        return JSONObject()
            .put("options", JSONObject().put("historyMinutes", 5).put("sustainedMinutes", 1))
            .put("thresholds", JSONObject().put("pulse", JSONObject().put("warning", limits).put("danger", limits)))
            .put("measures", JSONArray().put("pulse").put("bloodPressure"))
            .put("peripherals", devices)
    }

    private fun reply(path: String, body: JSONObject): JSONObject {
        if (path != "/devices/metrics") return config()
        val sent = body.getJSONArray("measurements")
        val ids = (0 until sent.length()).map { sent.getJSONObject(it).getString("clientId") }
        return JSONObject().put("accepted", JSONArray(ids)).put("rejected", JSONArray())
    }

    @Before
    fun setUp() {
        FakeKeyStore.install()
        server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        server.createContext("/") { exchange ->
            val text = exchange.requestBody.readBytes().decodeToString()
            val body = JSONObject(text.ifBlank { "{}" })
            requests += exchange.requestURI.path to body
            val answer = reply(exchange.requestURI.path, body).toString().toByteArray()
            exchange.sendResponseHeaders(status, answer.size.toLong())
            exchange.responseBody.use { it.write(answer) }
        }
        server.start()
        BandService.apiUrl = "http://127.0.0.1:${server.address.port}"

        shadowOf(app).grantPermissions(
            Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.POST_NOTIFICATIONS,
        )
        shadowOf(adapter).setEnabled(true)
        prefs = Prefs(app)
        prefs.token = "token-de-prueba"
        prefs.running = true
        // Ya se ha mirado hoy si hay versión nueva: los tests no salen a internet.
        prefs.updateCheckedAt = System.currentTimeMillis()
        prefs.known = mapOf(BAND to Known("TICKR 1", Kind.HEART, BluetoothDevice.ADDRESS_TYPE_RANDOM))
        Queue.of(app).clear()
    }

    @After
    fun tearDown() {
        service.destroy()
        server.stop(0)
        BandService.apiUrl = BuildConfig.API_URL
    }

    private fun start() {
        // Un móvil encendido hace rato: el reloj simulado empieza en cero.
        ShadowSystemClock.advanceBy(Duration.ofHours(1))
        service = Robolectric.buildService(BandService::class.java, Intent(app, BandService::class.java))
        service.create().startCommand(0, 1)
    }

    private fun after(seconds: Long) = shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(seconds))

    /** La red va en otro hilo, de verdad: se le da tiempo real. */
    private fun until(what: String, condition: () -> Boolean) {
        repeat(200) {
            shadowOf(Looper.getMainLooper()).idle()
            if (condition()) return
            Thread.sleep(25)
        }
        throw AssertionError("No ha pasado: $what")
    }

    private fun gatts(address: String = BAND) = shadowOf(adapter.getRemoteDevice(address)).bluetoothGatts

    /** El dispositivo aparece y contesta. */
    private fun answer(service: Int, characteristic: Int, address: String = BAND): BluetoothGatt {
        until("se pide la conexión con $address") { gatts(address).any { !shadowOf(it).isClosed } }
        val gatt = gatts(address).last()
        val item = BluetoothGattCharacteristic(
            uuid16(characteristic), BluetoothGattCharacteristic.PROPERTY_NOTIFY, BluetoothGattCharacteristic.PERMISSION_READ,
        )
        item.addDescriptor(BluetoothGattDescriptor(uuid16(0x2902), BluetoothGattDescriptor.PERMISSION_WRITE))
        shadowOf(gatt).allowCharacteristicNotification(item)
        shadowOf(gatt).addDiscoverableService(
            BluetoothGattService(uuid16(service), BluetoothGattService.SERVICE_TYPE_PRIMARY).apply { addCharacteristic(item) },
        )
        shadowOf(gatt).gattCallback.onConnectionStateChange(gatt, BluetoothGatt.GATT_SUCCESS, BluetoothProfile.STATE_CONNECTED)
        shadowOf(Looper.getMainLooper()).idle()
        return gatt
    }

    private fun BluetoothGatt.send(service: Int, characteristic: Int, vararg data: Int) {
        val item = getService(uuid16(service)).getCharacteristic(uuid16(characteristic))
        @Suppress("DEPRECATION")
        run {
            item.value = ByteArray(data.size) { data[it].toByte() }
            shadowOf(this).gattCallback.onCharacteristicChanged(this, item)
        }
        shadowOf(Looper.getMainLooper()).idle()
    }

    private fun sent() = requests.filter { it.first == "/devices/metrics" }
        .flatMap { (_, body) -> body.getJSONArray("measurements").let { list -> (0 until list.length()).map(list::getJSONObject) } }

    @Test
    fun `pide la configuracion, conecta con la banda y la enseña`() {
        start()
        val gatt = answer(0x180D, 0x2A37)
        gatt.send(0x180D, 0x2A37, 0x06, 72)
        assertEquals(Status.CONNECTED, Live.status)
        assertEquals(DeviceState.CONNECTED, Live.devices.single().state)
        assertEquals(72, Live.devices.single().bpm)
        assertEquals("/devices/config", requests.first().first)
    }

    @Test
    fun `si se corta, vuelve a pedir la conexion`() {
        start()
        val gatt = answer(0x180D, 0x2A37)
        after(10)
        shadowOf(gatt).gattCallback.onConnectionStateChange(gatt, 8, BluetoothProfile.STATE_DISCONNECTED)
        until("otra conexión") { gatts().size > 1 && !shadowOf(gatts().last()).isClosed }
        assertTrue(shadowOf(gatt).isClosed)
        assertEquals(DeviceState.SEARCHING, Live.devices.single().state)
    }

    @Test
    fun `la medicion de un tensiometro se envia una sola vez aunque la repita`() {
        val address = "C0:00:00:00:00:02"
        devices = JSONArray().put(device("Tensio", address, "blood_pressure"))
        prefs.known = mapOf(address to Known("Tensio", Kind.BLOOD_PRESSURE, BluetoothDevice.ADDRESS_TYPE_RANDOM))
        start()
        answer(0x1810, 0x2A35, address).send(0x1810, 0x2A35, 0x00, 118, 0, 76, 0, 90, 0)
        after(7)
        until("se envía") { sent().isNotEmpty() }
        until("sale de la cola") { Queue.of(app).size() == 0 }
        assertEquals("118/76", sent().single().getString("bloodPressure"))
        assertEquals(address, sent().single().getString("address"))

        // Tras el descanso se conecta otra vez y manda la misma, que guardaba.
        after(80)
        answer(0x1810, 0x2A35, address).send(0x1810, 0x2A35, 0x00, 118, 0, 76, 0, 90, 0)
        after(30)
        assertEquals(1, sent().size)
        assertEquals(0, Queue.of(app).size())
    }

    @Test
    fun `sin internet la medicion se guarda y se envia despues`() {
        val address = "C0:00:00:00:00:02"
        devices = JSONArray().put(device("Tensio", address, "blood_pressure"))
        prefs.config = config().toString()
        prefs.known = mapOf(address to Known("Tensio", Kind.BLOOD_PRESSURE, BluetoothDevice.ADDRESS_TYPE_RANDOM))
        status = 503
        start()
        answer(0x1810, 0x2A35, address).send(0x1810, 0x2A35, 0x00, 118, 0, 76, 0, 90, 0)
        after(7)
        until("la API falla") { Live.apiDown }
        assertEquals(1, Queue.of(app).size())
        status = 200
        until("se envía") { after(20); Queue.of(app).size() == 0 }
        // El corte pudo pillar un envío a medias: entonces se nota en el siguiente.
        until("vuelve la conexión") { after(20); !Live.apiDown }
        assertEquals(1, sent().map { it.getString("clientId") }.distinct().size)
    }

    @Test
    fun `en pausa suelta la banda, y al quitarla en la web tambien`() {
        start()
        val gatt = answer(0x180D, 0x2A37)
        prefs.paused = true
        after(16)
        assertTrue(shadowOf(gatt).isClosed)
        assertEquals(Status.PAUSED, Live.status)

        prefs.paused = false
        after(16)
        val again = answer(0x180D, 0x2A37)
        devices = JSONArray()
        until("la web la quita") {
            // Sigue llegando el pulso: si se suelta, no es por silencio.
            if (!shadowOf(again).isClosed) again.send(0x180D, 0x2A37, 0x06, 72)
            after(20)
            Live.status == Status.NO_BAND
        }
        assertTrue(shadowOf(again).isClosed)
    }

    @Test
    fun `si la web revoca la base, se para y olvida el token`() {
        status = 401
        start()
        until("se revoca") { prefs.revoked }
        assertNull(prefs.token)
        assertTrue(shadowOf(service.get()).isStoppedBySelf)
    }
}
