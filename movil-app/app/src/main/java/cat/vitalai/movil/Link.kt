package cat.vitalai.movil

import android.annotation.SuppressLint
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothProfile
import android.bluetooth.BluetoothStatusCodes
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log

private const val TAG = "vitalai"
private val NOTIFY_CONFIG = uuid16(0x2902)
private val BATTERY_SERVICE = uuid16(0x180F)
private val BATTERY_LEVEL = uuid16(0x2A19)
private val BODY_COMPOSITION = uuid16(0x2A9C)
private val BODY_SERVICE = uuid16(0x181B)
private val RECORD_ACCESS = uuid16(0x2A52)
/** Errores de GATT que se arreglan emparejando: algunos tensiómetros lo exigen. */
private val NEEDS_BOND = listOf(
    BluetoothGatt.GATT_INSUFFICIENT_AUTHENTICATION,
    BluetoothGatt.GATT_INSUFFICIENT_ENCRYPTION,
    137,
)
private const val TICK_MS = 1_000L
private const val BATTERY_MS = 30 * 60_000L

/**
 * La conexión con un dispositivo: se suscribe a lo suyo y guarda lo que llega.
 * Todo pasa en el hilo principal. `direct` false: conexión pendiente, el móvil conecta solo
 * cuando el dispositivo vuelve a anunciarse.
 */
@SuppressLint("MissingPermission") // Se comprueban antes de arrancar (Permissions.bluetooth).
class Link(
    private val context: Context,
    private val handler: Handler,
    val device: BluetoothDevice,
    var name: String,
    kind: Kind?,
    val direct: Boolean,
    private val listener: Listener,
) {
    interface Listener {
        fun ready(link: Link)
        fun heart(link: Link, data: ByteArray)
        fun battery(link: Link, level: Int)
        /** Ya cerrada: `link.data` y `link.body` tienen lo último que llegó. */
        fun closed(link: Link)
    }

    val address: String = device.address

    /** null: escrito a mano en la web; se sabe al ver sus servicios. */
    var kind = kind
        private set

    /** Hay enlace, aunque aún no lleguen datos. */
    var linkUp = false
        private set

    /** Ha llegado a haber enlace. */
    var linkUpOnce = false
        private set

    /** Suscritos a la medición. */
    var ready = false
        private set

    var data: ByteArray? = null
        private set
    var body: ByteArray? = null
        private set
    /** Se ha soltado cuando aún enviaba. */
    var sending = false
        private set
    var battery: Int? = null
        private set

    val since = SystemClock.elapsedRealtime()
    private var startedAt = 0L
    private var lastData = 0L
    private var lastBattery = 0L
    private var gatt: BluetoothGatt? = null
    private val operations = ArrayDeque<() -> Boolean>()
    /** La operación en curso, para repetirla tras emparejar. */
    private var current: (() -> Boolean)? = null
    private var bonding = false
    /** Los avisos de una medición llegan con el móvil dormido: despierto hasta que termine. */
    private val awake by lazy {
        context.getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "vitalai:medicion")
            .apply { setReferenceCounted(false) }
    }

    private val tick = object : Runnable {
        override fun run() {
            val now = SystemClock.elapsedRealtime()
            if (expired(now)) {
                sending = kind?.let { Health.sending(it, now - lastData) } == true
                close()
            } else {
                handler.postDelayed(this, TICK_MS)
            }
        }
    }

    fun open() {
        gatt = device.connectGatt(context, !direct, callback, BluetoothDevice.TRANSPORT_LE)
        if (gatt == null) handler.post { close() }
    }

    fun expired(now: Long): Boolean {
        val kind = kind ?: return false
        return linkUp && Health.finished(kind, data != null || body != null, now - lastData, now - startedAt)
    }

    /** La batería de la banda se vuelve a leer de vez en cuando. */
    fun refreshBattery(now: Long) {
        if (ready && kind == Kind.HEART && now - lastBattery >= BATTERY_MS) {
            addBattery()
            if (current == null) next()
        }
    }

    /** `notify` false: se suelta sin contarlo (pausa, quitado en la web, Bluetooth apagado). */
    fun close(notify: Boolean = true) {
        val open = gatt ?: return
        gatt = null
        handler.removeCallbacks(tick)
        operations.clear()
        current = null
        linkUp = false
        ready = false
        open.disconnect()
        open.close()
        if (awake.isHeld) awake.release()
        if (notify) listener.closed(this)
    }

    /** Se ha terminado de emparejar (o ha fallado). */
    fun bonded(ok: Boolean) {
        if (!bonding) return
        bonding = false
        if (!ok) close() else if (current?.invoke() != true) next()
    }

    private fun next() {
        while (true) {
            val operation = operations.removeFirstOrNull()
            current = operation
            if (operation == null || operation()) return
        }
    }

    private fun subscribe(characteristic: BluetoothGattCharacteristic): Boolean {
        val source = gatt ?: return false
        val config = characteristic.getDescriptor(NOTIFY_CONFIG) ?: return false
        source.setCharacteristicNotification(characteristic, true)
        val notifies = characteristic.properties and BluetoothGattCharacteristic.PROPERTY_NOTIFY != 0
        val value = if (notifies) {
            BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
        } else {
            BluetoothGattDescriptor.ENABLE_INDICATION_VALUE
        }
        return if (Build.VERSION.SDK_INT >= 33) {
            source.writeDescriptor(config, value) == BluetoothStatusCodes.SUCCESS
        } else {
            @Suppress("DEPRECATION")
            run {
                config.value = value
                source.writeDescriptor(config)
            }
        }
    }

    /** Un glucómetro guarda sus lecturas: se le pide la última. */
    private fun askLastRecord(point: BluetoothGattCharacteristic): Boolean {
        val source = gatt ?: return false
        val command = byteArrayOf(0x01, 0x06)
        return if (Build.VERSION.SDK_INT >= 33) {
            source.writeCharacteristic(point, command, BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT) ==
                BluetoothStatusCodes.SUCCESS
        } else {
            @Suppress("DEPRECATION")
            run {
                point.value = command
                source.writeCharacteristic(point)
            }
        }
    }

    private fun addBattery() {
        lastBattery = SystemClock.elapsedRealtime()
        // No todos la informan.
        val level = gatt?.getService(BATTERY_SERVICE)?.getCharacteristic(BATTERY_LEVEL) ?: return
        operations.add { gatt?.readCharacteristic(level) == true }
    }

    private fun discovered(source: BluetoothGatt) {
        val found = kind ?: Kind.among(source.services.map { it.uuid })
        val service = found?.let { source.getService(it.service) }
        val measurement = found?.characteristics?.firstNotNullOfOrNull { service?.getCharacteristic(it) }
        if (found == null || measurement == null) {
            close()
            return
        }
        kind = found
        operations.add { subscribe(measurement).also { if (!it) close() } }
        if (found == Kind.SCALE) {
            // La composición corporal va en otro servicio (en algunas, en el mismo).
            val composition = source.getService(BODY_SERVICE)?.getCharacteristic(BODY_COMPOSITION)
                ?: service?.getCharacteristic(BODY_COMPOSITION)
            composition?.let { operations.add { subscribe(it) } }
        }
        if (found == Kind.GLUCOSE) {
            service?.getCharacteristic(RECORD_ACCESS)?.let { point ->
                operations.add { subscribe(point) }
                operations.add { askLastRecord(point) }
            }
        }
        addBattery()
        next()
    }

    /** `main`: era la suscripción a la medición. */
    private fun written(main: Boolean, status: Int) {
        if (status in NEEDS_BOND) {
            bonding = true
            // false: ya se está emparejando, se espera igual.
            device.createBond()
            return
        }
        if (main) {
            if (status != BluetoothGatt.GATT_SUCCESS) {
                close()
                return
            }
            ready = true
            startedAt = SystemClock.elapsedRealtime()
            lastData = startedAt
            listener.ready(this)
        }
        next()
    }

    private fun level(value: Byte?) {
        val level = value?.toInt() ?: return
        handler.post {
            if (level in 0..100) {
                battery = level
                listener.battery(this, level)
            }
        }
    }

    private fun received(characteristic: BluetoothGattCharacteristic, value: ByteArray) {
        val uuid = characteristic.uuid
        handler.post {
            val kind = kind ?: return@post
            if (gatt == null) return@post
            lastData = SystemClock.elapsedRealtime()
            when {
                uuid == BODY_COMPOSITION -> if (Health.bodyComposition(value) != null) body = value
                uuid !in kind.characteristics -> Unit
                kind == Kind.HEART -> listener.heart(this, value)
                // De las que lleguen seguidas, la última: antes van las que tenía guardadas
                // o, en el pulsioxímetro, las de mientras se estabiliza.
                Health.parse(kind, value) != null -> data = value
            }
        }
    }

    private val callback = object : BluetoothGattCallback() {
        override fun onConnectionStateChange(source: BluetoothGatt, status: Int, newState: Int) {
            handler.post {
                if (source !== gatt) return@post
                if (newState == BluetoothProfile.STATE_CONNECTED && status == BluetoothGatt.GATT_SUCCESS) {
                    linkUp = true
                    linkUpOnce = true
                    startedAt = SystemClock.elapsedRealtime()
                    lastData = startedAt
                    if (kind != Kind.HEART) awake.acquire(Health.IDLE_MS + 60_000)
                    handler.postDelayed(tick, TICK_MS)
                    source.discoverServices()
                } else if (newState == BluetoothProfile.STATE_DISCONNECTED || status != BluetoothGatt.GATT_SUCCESS) {
                    Log.i(TAG, "$name desconectado ($status)")
                    close()
                }
            }
        }

        override fun onServicesDiscovered(source: BluetoothGatt, status: Int) {
            handler.post {
                if (source !== gatt) return@post
                if (status == BluetoothGatt.GATT_SUCCESS) discovered(source) else close()
            }
        }

        override fun onDescriptorWrite(source: BluetoothGatt, descriptor: BluetoothGattDescriptor, status: Int) {
            val uuid = descriptor.characteristic.uuid
            handler.post {
                if (source !== gatt) return@post
                written(!ready && kind?.characteristics?.contains(uuid) == true, status)
            }
        }

        override fun onCharacteristicWrite(source: BluetoothGatt, characteristic: BluetoothGattCharacteristic, status: Int) {
            handler.post { if (source === gatt) written(false, status) }
        }

        override fun onCharacteristicRead(
            source: BluetoothGatt,
            characteristic: BluetoothGattCharacteristic,
            value: ByteArray,
            status: Int,
        ) {
            if (status == BluetoothGatt.GATT_SUCCESS) level(value.firstOrNull())
            handler.post { if (source === gatt) next() }
        }

        // Antes de Android 13 llega por aquí.
        @Deprecated("Deprecated in Java")
        override fun onCharacteristicRead(source: BluetoothGatt, characteristic: BluetoothGattCharacteristic, status: Int) {
            @Suppress("DEPRECATION")
            if (status == BluetoothGatt.GATT_SUCCESS) level(characteristic.value?.firstOrNull())
            handler.post { if (source === gatt) next() }
        }

        override fun onCharacteristicChanged(source: BluetoothGatt, characteristic: BluetoothGattCharacteristic, value: ByteArray) {
            received(characteristic, value.copyOf())
        }

        // Antes de Android 13 llega por aquí.
        @Deprecated("Deprecated in Java")
        override fun onCharacteristicChanged(source: BluetoothGatt, characteristic: BluetoothGattCharacteristic) {
            @Suppress("DEPRECATION")
            received(characteristic, characteristic.value?.copyOf() ?: return)
        }
    }
}
