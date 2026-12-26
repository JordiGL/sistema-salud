package cat.vitalai.movil

import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothGattService
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowBluetoothGatt
import java.time.Duration

/** La conexión con un dispositivo, contra el Bluetooth simulado de Robolectric. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [31, 35])
class LinkTest {
    private val context: Context = RuntimeEnvironment.getApplication()
    private val adapter: BluetoothAdapter = context.getSystemService(BluetoothManager::class.java).adapter
    private val device: BluetoothDevice = adapter.getRemoteDevice("C0:00:00:00:00:01")

    private val events = mutableListOf<String>()
    private val listener = object : Link.Listener {
        override fun ready(link: Link) { events += "lista" }
        override fun heart(link: Link, data: ByteArray) { events += "pulso ${data[1]}" }
        override fun battery(link: Link, level: Int) { events += "batería $level" }
        override fun closed(link: Link) { events += "cerrada" }
    }

    private lateinit var gatt: BluetoothGatt
    private val shadow: ShadowBluetoothGatt get() = shadowOf(gatt)
    private val callback: BluetoothGattCallback get() = shadow.gattCallback

    private fun bytes(vararg values: Int) = ByteArray(values.size) { values[it].toByte() }
    private fun idle() = shadowOf(Looper.getMainLooper()).idle()
    private fun after(seconds: Long) = shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(seconds))

    private fun service(uuid: Int, vararg characteristics: Pair<Int, Int>) =
        BluetoothGattService(uuid16(uuid), BluetoothGattService.SERVICE_TYPE_PRIMARY).apply {
            for ((id, properties) in characteristics) {
                val item = BluetoothGattCharacteristic(uuid16(id), properties, BluetoothGattCharacteristic.PERMISSION_READ)
                item.addDescriptor(BluetoothGattDescriptor(uuid16(0x2902), BluetoothGattDescriptor.PERMISSION_WRITE))
                addCharacteristic(item)
            }
        }

    private val notify = BluetoothGattCharacteristic.PROPERTY_NOTIFY
    private val indicate = BluetoothGattCharacteristic.PROPERTY_INDICATE
    private val read = BluetoothGattCharacteristic.PROPERTY_READ
    private val heart get() = service(0x180D, 0x2A37 to notify)
    private val battery get() = service(0x180F, 0x2A19 to read)

    /** Abre la conexión y contesta a lo que el móvil pide, como haría el dispositivo. */
    private fun connect(kind: Kind?, vararg services: BluetoothGattService, needsBond: Boolean = false): Link {
        val link = Link(context, Handler(Looper.getMainLooper()), device, "Prueba", kind, true, listener)
        link.open()
        gatt = shadowOf(device).bluetoothGatts.last()
        if (needsBond) shadow.gattCallback = RefusesFirstWrite(callback)
        services.forEach { service ->
            service.characteristics.forEach { shadow.allowCharacteristicNotification(it) }
            shadow.addDiscoverableService(service)
        }
        callback.onConnectionStateChange(gatt, BluetoothGatt.GATT_SUCCESS, BluetoothProfile.STATE_CONNECTED)
        idle()
        return link
    }

    /** Un dispositivo que no deja suscribirse hasta estar emparejado. */
    private class RefusesFirstWrite(private val real: BluetoothGattCallback) : BluetoothGattCallback() {
        private var refused = false
        override fun onConnectionStateChange(gatt: BluetoothGatt, status: Int, newState: Int) =
            real.onConnectionStateChange(gatt, status, newState)
        override fun onServicesDiscovered(gatt: BluetoothGatt, status: Int) = real.onServicesDiscovered(gatt, status)
        override fun onDescriptorWrite(gatt: BluetoothGatt, descriptor: BluetoothGattDescriptor, status: Int) {
            real.onDescriptorWrite(gatt, descriptor, if (refused) status else BluetoothGatt.GATT_INSUFFICIENT_AUTHENTICATION)
            refused = true
        }
    }

    private fun receive(service: Int, characteristic: Int, vararg data: Int) {
        val item = gatt.getService(uuid16(service)).getCharacteristic(uuid16(characteristic))
        if (Build.VERSION.SDK_INT >= 33) {
            callback.onCharacteristicChanged(gatt, item, bytes(*data))
        } else {
            @Suppress("DEPRECATION")
            run {
                item.value = bytes(*data)
                callback.onCharacteristicChanged(gatt, item)
            }
        }
        idle()
    }

    private fun batteryRead(level: Int) {
        val item = gatt.getService(uuid16(0x180F)).getCharacteristic(uuid16(0x2A19))
        if (Build.VERSION.SDK_INT >= 33) {
            callback.onCharacteristicRead(gatt, item, bytes(level), BluetoothGatt.GATT_SUCCESS)
        } else {
            @Suppress("DEPRECATION")
            run {
                item.value = bytes(level)
                callback.onCharacteristicRead(gatt, item, BluetoothGatt.GATT_SUCCESS)
            }
        }
        idle()
    }

    @Test
    fun `la banda queda lista, da el pulso y no se suelta mientras lleguen datos`() {
        val link = connect(Kind.HEART, heart)
        assertTrue(link.ready)
        repeat(3) {
            receive(0x180D, 0x2A37, 0x06, 70 + it)
            after(50)
        }
        assertEquals(listOf("lista", "pulso 70", "pulso 71", "pulso 72"), events)
        assertTrue(link.ready)
    }

    @Test
    fun `una banda que calla un minuto se suelta, y solo se avisa una vez`() {
        val link = connect(Kind.HEART, heart)
        after(59)
        assertTrue(link.ready)
        after(3)
        assertEquals(listOf("lista", "cerrada"), events)
        assertTrue(shadow.isClosed)
        link.close()
        assertEquals(1, events.count { it == "cerrada" })
    }

    @Test
    fun `la bateria se lee al conectar y los valores imposibles se ignoran`() {
        val link = connect(Kind.HEART, heart, battery)
        batteryRead(79)
        batteryRead(200)
        assertEquals(79, link.battery)
        assertEquals(1, events.count { it.startsWith("batería") })
    }

    @Test
    fun `un tensiometro se suelta al terminar y se queda con la ultima medicion`() {
        val link = connect(Kind.BLOOD_PRESSURE, service(0x1810, 0x2A35 to indicate))
        assertArrayEquals(BluetoothGattDescriptor.ENABLE_INDICATION_VALUE, shadow.latestWrittenBytes)
        receive(0x1810, 0x2A35, 0x00, 130, 0, 85, 0, 99, 0)
        receive(0x1810, 0x2A35, 0x00, 118, 0, 76, 0, 90, 0)
        after(4)
        assertTrue(link.ready)
        after(3)
        assertEquals(listOf("lista", "cerrada"), events)
        assertEquals("118/76", Health.parse(Kind.BLOOD_PRESSURE, link.data!!)?.bloodPressure)
        assertFalse(link.sending)
    }

    @Test
    fun `un pulsioximetro que no calla se suelta a los 30 segundos y dice que aun enviaba`() {
        val link = connect(Kind.OXIMETER, service(0x1822, 0x2A5F to notify))
        repeat(32) {
            if (link.ready) receive(0x1822, 0x2A5F, 0, 97, 0, 71, 0)
            after(1)
        }
        assertEquals("cerrada", events.last())
        assertTrue(link.sending)
    }

    @Test
    fun `una bascula da el peso y la composicion corporal, que va en otro servicio`() {
        val link = connect(Kind.SCALE, service(0x181D, 0x2A9D to indicate), service(0x181B, 0x2A9C to indicate))
        receive(0x181D, 0x2A9D, 0x00, 0xF4, 0x36)
        receive(0x181B, 0x2A9C, 0, 0, 0xC8, 0)
        assertEquals(70.3, Health.parse(Kind.SCALE, link.data!!)?.weight!!, 0.0)
        assertEquals(20.0, Health.bodyComposition(link.body!!)?.extra?.get("bodyFat")!!, 0.0)
    }

    @Test
    fun `a un glucometro se le pide su ultima lectura`() {
        val write = BluetoothGattCharacteristic.PROPERTY_WRITE or indicate
        connect(Kind.GLUCOSE, service(0x1808, 0x2A18 to notify, 0x2A52 to write))
        assertArrayEquals(bytes(0x01, 0x06), shadow.latestWrittenBytes)
    }

    @Test
    fun `escrito a mano, el tipo se sabe al ver sus servicios`() {
        assertEquals(Kind.HEART, connect(null, heart).kind)
    }

    @Test
    fun `lo que no es un dispositivo de salud se suelta`() {
        assertNull(connect(null, battery).kind)
        assertEquals(listOf("cerrada"), events)
    }

    @Test
    fun `si pide emparejarse, se empareja y se repite la suscripcion`() {
        val link = connect(Kind.BLOOD_PRESSURE, service(0x1810, 0x2A35 to indicate), needsBond = true)
        assertFalse(link.ready)
        assertEquals(emptyList<String>(), events)
        link.bonded(true)
        idle()
        assertEquals(listOf("lista"), events)
    }

    @Test
    fun `si no se empareja, se suelta`() {
        val link = connect(Kind.BLOOD_PRESSURE, service(0x1810, 0x2A35 to indicate), needsBond = true)
        link.bonded(false)
        idle()
        assertEquals(listOf("cerrada"), events)
        assertFalse(link.linkUp)
    }

    @Test
    fun `una conexion que falla o se corta se cierra`() {
        val link = connect(Kind.HEART, heart)
        callback.onConnectionStateChange(gatt, 8, BluetoothProfile.STATE_DISCONNECTED)
        idle()
        assertEquals(listOf("lista", "cerrada"), events)
        assertFalse(link.linkUp)
        assertTrue(link.linkUpOnce)
    }

    @Test
    fun `en pausa se suelta sin contarlo, y lo que llegue tarde no cuenta`() {
        val link = connect(Kind.HEART, heart)
        val old = callback
        link.close(notify = false)
        old.onConnectionStateChange(gatt, BluetoothGatt.GATT_SUCCESS, BluetoothProfile.STATE_DISCONNECTED)
        after(120)
        assertEquals(listOf("lista"), events)
    }
}
