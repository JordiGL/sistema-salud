package cat.vitalai.movil

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.ParcelUuid
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.time.Instant
import java.util.concurrent.Executors
import java.util.UUID

enum class Status(val text: Int) {
    STOPPED(R.string.status_stopped),
    SEARCHING(R.string.status_searching),
    CONNECTED(R.string.status_connected),
    PAUSED(R.string.status_paused),
    NO_BAND(R.string.status_no_band),
    BLUETOOTH_OFF(R.string.status_bluetooth_off),
    NO_PERMISSION(R.string.status_no_permission),
}

/** Lo que la pantalla enseña. El pulso en directo solo se ve aquí. */
object Live {
    @Volatile var status = Status.STOPPED
    @Volatile var bpm: Int? = null
    @Volatile var contactLost = false
    @Volatile var band: String? = null
    /** Última vez que la API ha respondido. */
    @Volatile var syncedAt: Long? = null
    @Volatile var apiDown = false
}

val HEART_SERVICE: UUID = UUID.fromString("0000180d-0000-1000-8000-00805f9b34fb")
private val HEART_MEASUREMENT: UUID = UUID.fromString("00002a37-0000-1000-8000-00805f9b34fb")
private val NOTIFY_CONFIG: UUID = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")
private val BAND_BATTERY_SERVICE: UUID = UUID.fromString("0000180f-0000-1000-8000-00805f9b34fb")
private val BATTERY_LEVEL: UUID = UUID.fromString("00002a19-0000-1000-8000-00805f9b34fb")

private const val TAG = "vitalai"
private const val CHANNEL = "band"
private const val NOTIFICATION_ID = 1
private const val TICK_MS = 15_000L
/** Banda conectada pero sin ningún dato: se vuelve a conectar (como la base). */
private const val SILENCE_MS = 60_000L
/** Lo mínimo entre dos intentos de conexión. */
private const val RETRY_MS = 5_000L
/** Sin banda, además de esperarla, se busca: a menudo al principio y luego menos, por la batería. */
private const val SCAN_SOON_MS = 60_000L
private const val SCAN_LATE_MS = 5 * 60_000L
private const val SCAN_SOON_FOR_MS = 30 * 60_000L
private const val SCAN_MS = 10_000L
private const val BATTERY_MS = 30 * 60_000L
/** Envío de la cola, y aviso de «sigo viva» (cada menos si falta la banda, como la base). */
private const val SEND_MS = 20_000L
private const val HEARTBEAT_MS = 2 * 60_000L
private const val SEARCHING_MS = 60_000L
/** Lo que se recuerda un aparato visto, para la lista de la web. */
private const val SEEN_MS = 5 * 60_000L
private const val UPDATE_CHANNEL = "actualizaciones"
private const val UPDATE_NOTIFICATION_ID = 2

private data class Seen(val name: String, val at: Long)

/**
 * El servicio en primer plano que hace de base: lee la banda añadida en la web, vigila el pulso
 * y lo envía, también con la pantalla apagada.
 * Todo pasa en el hilo principal: las respuestas del Bluetooth llegan en otros y se reenvían.
 */
@SuppressLint("MissingPermission") // Se comprueban antes de arrancar (Permissions.bluetooth).
class BandService : Service() {
    companion object {
        private const val EXTRA_REASON = "reason"

        /** `reason`: usuario, apertura, arranque o alarma. */
        fun start(context: Context, reason: String) {
            if (!Permissions.bluetooth(context)) return
            try {
                context.startForegroundService(Intent(context, BandService::class.java).putExtra(EXTRA_REASON, reason))
            } catch (error: RuntimeException) {
                // Sin la exención de batería, Android no deja arrancarlo desde segundo plano.
                Log.w(TAG, "No se puede arrancar: ${error.javaClass.simpleName}")
            }
        }
    }

    private val handler = Handler(Looper.getMainLooper())
    private val prefs by lazy { Prefs(this) }
    private val queue by lazy { Queue.of(this) }
    private val monitor = Monitor()
    private var remote: RemoteConfig? = null
    private var api: Api? = null
    private val io = Executors.newSingleThreadExecutor()
    private var syncing = false
    private var configured = false
    private var lastSync = 0L
    private var lastBeat = 0L
    private var lastCheck = 0L
    private var lastReading: Long? = null
    private var battery: Int? = null
    private val seen = HashMap<String, Seen>()
    private var bandName: String? = null
    private var bandAddress: String? = null

    private var started = false
    private var gatt: BluetoothGatt? = null
    /** Hay enlace, aunque aún no lleguen datos. */
    private var linkUp = false
    /** Lleguen datos: suscritos a la medida de pulso. */
    private var connected = false
    private var lastData = 0L
    private var lastAttempt = 0L
    private var lostSince = 0L
    private var lastScan = 0L
    private var lastBattery = 0L
    private var scanning = false
    private val sendLock by lazy {
        getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "vitalai:envio")
            .apply { setReferenceCounted(false) }
    }

    private val adapter: BluetoothAdapter? get() = getSystemService(BluetoothManager::class.java)?.adapter

    private val tick = object : Runnable {
        override fun run() {
            check()
            handler.postDelayed(this, TICK_MS)
        }
    }
    private val reconnect = Runnable { if (gatt == null) connect() }
    private val endScan = Runnable { stopScan() }

    private val bluetoothChanges = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            when (intent.getIntExtra(BluetoothAdapter.EXTRA_STATE, BluetoothAdapter.ERROR)) {
                BluetoothAdapter.STATE_OFF -> {
                    stopScan()
                    drop()
                    show(Status.BLUETOOTH_OFF)
                }
                BluetoothAdapter.STATE_ON -> connect()
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (!Permissions.bluetooth(this)) {
            Live.status = Status.NO_PERMISSION
            stopSelf()
            return START_NOT_STICKY
        }
        startForeground(NOTIFICATION_ID, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE)
        val token = if (prefs.running) prefs.token else null
        if (token == null) {
            stopSelf()
            return START_NOT_STICKY
        }
        if (!started) {
            started = true
            api = Api(token)
            // Con la última configuración se vigila aunque no haya internet.
            prefs.config?.let { apply(it) }
            registerReceiver(bluetoothChanges, IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED), bluetoothFlags())
            lostSince = SystemClock.elapsedRealtime()
            connect(direct = true)
            handler.post(tick)
        } else {
            check()
        }
        Alarm.schedule(this)
        return START_STICKY
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        if (started) {
            unregisterReceiver(bluetoothChanges)
            stopScan()
        }
        drop()
        io.shutdown()
        Live.status = Status.STOPPED
        Live.band = null
        super.onDestroy()
    }

    private fun bluetoothFlags() = if (Build.VERSION.SDK_INT >= 33) Context.RECEIVER_NOT_EXPORTED else 0

    /**
     * Lo que se revisa cada poco. Con el móvil dormido lo mueven los datos de la banda y, sin
     * ella, la alarma.
     */
    private fun check() {
        val now = SystemClock.elapsedRealtime()
        lastCheck = now
        save(monitor.tick(System.currentTimeMillis() / 1000))
        if (prefs.paused) {
            stopScan()
            drop()
            show(Status.PAUSED)
            // Al reanudar, se busca enseguida.
            lostSince = now
            lastScan = 0
        } else {
            keepBand(now)
        }
        sync()
    }

    private fun keepBand(now: Long) {
        if (linkUp && now - lastData > SILENCE_MS) {
            drop()
            connect(direct = true)
            return
        }
        if (linkUp) {
            if (connected && now - lastBattery >= BATTERY_MS) readBattery()
            return
        }
        if (gatt == null) connect()
        val every = when {
            remote?.bands.isNullOrEmpty() -> HEARTBEAT_MS
            now - lostSince < SCAN_SOON_FOR_MS -> SCAN_SOON_MS
            else -> SCAN_LATE_MS
        }
        if (!scanning && now - lastScan >= every) scan()
    }

    private fun save(measurements: List<Measurement>) {
        val name = bandName ?: prefs.lastName ?: return
        val address = bandAddress ?: prefs.lastAddress ?: return
        for (measurement in measurements) queue.add(measurement, name, address)
    }

    /** La banda a la que dejar la conexión pendiente: la última, o la añadida en la web. */
    private fun target(adapter: BluetoothAdapter): Pair<BluetoothDevice, String>? {
        val config = remote ?: return null
        val last = prefs.lastAddress
        val (address, name, type) = if (last != null && config.wants(last, prefs.lastName ?: "")) {
            Triple(last, prefs.lastName ?: last, prefs.lastAddressType)
        } else {
            val entry = config.bands.firstOrNull { BluetoothAdapter.checkBluetoothAddress(it.address) } ?: return null
            Triple(entry.address, entry.name, guessType(entry.address))
        }
        val device = if (Build.VERSION.SDK_INT >= 33) {
            adapter.getRemoteLeDevice(address, type)
        } else {
            adapter.getRemoteDevice(address)
        }
        return device to name
    }

    /** Las direcciones aleatorias fijas empiezan por los bits 11. */
    private fun guessType(address: String) =
        if (address.take(2).toInt(16) >= 0xC0) BluetoothDevice.ADDRESS_TYPE_RANDOM else BluetoothDevice.ADDRESS_TYPE_PUBLIC

    /**
     * Sin `direct` queda una conexión pendiente: el móvil se conecta solo cuando la banda
     * vuelve a anunciarse, gastando menos que buscándola.
     */
    private fun connect(direct: Boolean = false, found: Pair<BluetoothDevice, String>? = null) {
        val adapter = adapter
        if (adapter == null || !adapter.isEnabled) {
            show(Status.BLUETOOTH_OFF)
            return
        }
        if (prefs.paused) return
        drop()
        show(if (remote?.bands.isNullOrEmpty()) Status.NO_BAND else Status.SEARCHING)
        val (device, name) = found ?: target(adapter) ?: return
        bandName = name
        bandAddress = device.address
        lastAttempt = SystemClock.elapsedRealtime()
        gatt = device.connectGatt(this, !direct, callback, BluetoothDevice.TRANSPORT_LE)
    }

    private fun drop() {
        battery = null
        linkUp = false
        connected = false
        Live.bpm = null
        Live.contactLost = false
        gatt?.let {
            it.disconnect()
            it.close()
        }
        gatt = null
    }

    /** Se ha perdido la conexión, o no se ha podido hacer: se vuelve a dejar pendiente. */
    private fun lost(status: Int) {
        if (connected) {
            Log.i(TAG, "Banda desconectada ($status)")
            lostSince = SystemClock.elapsedRealtime()
        }
        drop()
        show(Status.SEARCHING)
        // Al momento, salvo que falle sin parar: el móvil puede dormirse antes de un reintento aplazado.
        if (SystemClock.elapsedRealtime() - lastAttempt > RETRY_MS) connect()
        else handler.postDelayed(reconnect, RETRY_MS)
    }

    private fun scan() {
        val scanner = adapter?.bluetoothLeScanner ?: return
        scanning = true
        lastScan = SystemClock.elapsedRealtime()
        // Con la pantalla apagada, Android solo busca si se filtra por algo.
        val filter = ScanFilter.Builder().setServiceUuid(ParcelUuid(HEART_SERVICE)).build()
        val settings = ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build()
        scanner.startScan(listOf(filter), settings, scanCallback)
        handler.postDelayed(endScan, SCAN_MS)
    }

    private fun stopScan() {
        if (!scanning) return
        scanning = false
        handler.removeCallbacks(endScan)
        if (adapter?.isEnabled == true) adapter?.bluetoothLeScanner?.stopScan(scanCallback)
    }

    private val scanCallback = object : ScanCallback() {
        override fun onScanResult(callbackType: Int, result: ScanResult) {
            handler.post {
                if (!scanning || linkUp) return@post
                val device = result.device
                val name = (result.scanRecord?.deviceName ?: device.name ?: device.address).take(60)
                seen[device.address] = Seen(name, SystemClock.elapsedRealtime())
                if (remote?.wants(device.address, name) != true) return@post
                stopScan()
                connect(direct = true, found = device to name)
            }
        }
    }

    private val callback = object : BluetoothGattCallback() {
        override fun onConnectionStateChange(source: BluetoothGatt, status: Int, newState: Int) {
            handler.post {
                if (source !== gatt) return@post
                if (newState == BluetoothProfile.STATE_CONNECTED && status == BluetoothGatt.GATT_SUCCESS) {
                    stopScan()
                    linkUp = true
                    lastData = SystemClock.elapsedRealtime()
                    source.discoverServices()
                } else if (newState == BluetoothProfile.STATE_DISCONNECTED || status != BluetoothGatt.GATT_SUCCESS) {
                    lost(status)
                }
            }
        }

        override fun onServicesDiscovered(source: BluetoothGatt, status: Int) {
            handler.post {
                if (source !== gatt) return@post
                val measurement = source.getService(HEART_SERVICE)?.getCharacteristic(HEART_MEASUREMENT)
                val config = measurement?.getDescriptor(NOTIFY_CONFIG)
                if (status != BluetoothGatt.GATT_SUCCESS || measurement == null || config == null) {
                    lost(status)
                    return@post
                }
                source.setCharacteristicNotification(measurement, true)
                if (Build.VERSION.SDK_INT >= 33) {
                    source.writeDescriptor(config, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE)
                } else {
                    @Suppress("DEPRECATION")
                    run {
                        config.value = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
                        source.writeDescriptor(config)
                    }
                }
            }
        }

        override fun onDescriptorWrite(source: BluetoothGatt, descriptor: BluetoothGattDescriptor, status: Int) {
            handler.post {
                if (source !== gatt) return@post
                if (status != BluetoothGatt.GATT_SUCCESS) {
                    lost(status)
                    return@post
                }
                connected = true
                lastData = SystemClock.elapsedRealtime()
                val device = source.device
                bandName = device.name?.take(60) ?: bandName
                bandAddress = device.address
                prefs.lastAddress = device.address
                prefs.lastName = bandName
                prefs.lastAddressType =
                    if (Build.VERSION.SDK_INT >= 35) device.addressType else guessType(device.address)
                Live.band = bandName
                show(Status.CONNECTED)
                readBattery()
            }
        }

        override fun onCharacteristicRead(
            source: BluetoothGatt,
            characteristic: BluetoothGattCharacteristic,
            value: ByteArray,
            status: Int,
        ) {
            if (status == BluetoothGatt.GATT_SUCCESS) batteryRead(value.firstOrNull())
        }

        // Antes de Android 13 llega por aquí.
        @Deprecated("Deprecated in Java")
        override fun onCharacteristicRead(source: BluetoothGatt, characteristic: BluetoothGattCharacteristic, status: Int) {
            @Suppress("DEPRECATION")
            if (status == BluetoothGatt.GATT_SUCCESS) batteryRead(characteristic.value?.firstOrNull())
        }

        override fun onCharacteristicChanged(source: BluetoothGatt, characteristic: BluetoothGattCharacteristic, value: ByteArray) {
            received(source, value.copyOf())
        }

        // Antes de Android 13 llega por aquí.
        @Deprecated("Deprecated in Java")
        override fun onCharacteristicChanged(source: BluetoothGatt, characteristic: BluetoothGattCharacteristic) {
            @Suppress("DEPRECATION")
            received(source, characteristic.value?.copyOf() ?: return)
        }
    }

    private fun received(source: BluetoothGatt, data: ByteArray) {
        val at = System.currentTimeMillis()
        handler.post {
            if (source !== gatt) return@post
            lastData = SystemClock.elapsedRealtime()
            val reading = HeartRate.parse(data) ?: return@post
            val usable = HeartRate.isUsable(reading)
            Live.bpm = if (usable) reading.bpm else null
            Live.contactLost = reading.contact == false
            if (usable) lastReading = at
            save(monitor.add(reading.bpm, usable, at / 1000))
            // Con la pantalla apagada, los datos de la banda son lo que despierta el móvil.
            if (SystemClock.elapsedRealtime() - lastCheck >= TICK_MS) check()
        }
    }

    private fun readBattery() {
        lastBattery = SystemClock.elapsedRealtime()
        // No todas la informan.
        gatt?.getService(BAND_BATTERY_SERVICE)?.getCharacteristic(BATTERY_LEVEL)?.let { gatt?.readCharacteristic(it) }
    }

    private fun batteryRead(value: Byte?) {
        val level = value?.toInt() ?: return
        handler.post { if (level in 0..100) battery = level }
    }

    private fun apply(config: String) {
        val parsed = try {
            RemoteConfig.parse(JSONObject(config))
        } catch (error: JSONException) {
            return // Una API antigua no responde nada.
        }
        remote = parsed
        prefs.config = config
        monitor.settings = parsed.settings
        val name = bandName
        val address = bandAddress
        // Quitada en la web: se suelta.
        if (gatt != null && name != null && address != null && !parsed.wants(address, name)) {
            drop()
            Live.band = null
            show(Status.SEARCHING)
        }
        if (gatt == null && started && parsed.bands.isNotEmpty() && Live.status == Status.NO_BAND) connect(direct = true)
    }

    private fun heartbeat(): JSONObject {
        val body = JSONObject().put(
            "software",
            JSONObject().put("platform", "android").put("version", BuildConfig.VERSION_NAME),
        )
        lastReading?.let { body.put("lastReadingAt", Instant.ofEpochMilli(it).toString()) }
        val name = bandName
        val address = bandAddress
        val level = battery
        if (name != null && address != null && level != null) {
            body.put(
                "batteries",
                JSONArray().put(JSONObject().put("address", address).put("name", name).put("level", level)),
            )
        }
        val now = SystemClock.elapsedRealtime()
        seen.values.removeAll { now - it.at > SEEN_MS }
        val nearby = seen.mapValues { it.value.name }.toMutableMap()
        // La conectada deja de anunciarse, pero se está viendo.
        if (connected && name != null && address != null) nearby[address] = name
        val list = JSONArray()
        nearby.entries.take(20).forEach {
            list.put(JSONObject().put("type", "heart").put("address", it.key).put("name", it.value))
        }
        return body.put("nearby", list)
    }

    /** Envía el aviso y la cola, sin parar el hilo principal. */
    private fun sync() {
        checkUpdates()
        val api = api ?: return
        val now = SystemClock.elapsedRealtime()
        if (syncing || now - lastSync < SEND_MS) return
        // Sin banda, más a menudo: así llega antes a la web lo que se ve, y de la web lo que se añade.
        val every = if (connected || prefs.paused) HEARTBEAT_MS else SEARCHING_MS
        val beat = if (lastBeat == 0L || now - lastBeat >= every) heartbeat() else null
        lastSync = now
        if (beat != null) lastBeat = now
        syncing = true
        val needsConfig = !configured
        // El móvil puede dormirse a media petición.
        sendLock.acquire(60_000)
        io.execute {
            val replies = mutableListOf<Reply>()
            var config: JSONObject? = null
            try {
                if (needsConfig) api.config().also { replies += it; config = (it as? Reply.Ok)?.body }
                if (beat != null) api.heartbeat(beat).also { replies += it; config = (it as? Reply.Ok)?.body ?: config }
                flush(api, replies)
            } finally {
                handler.post { synced(replies, config) }
                sendLock.release()
            }
        }
    }

    private fun checkUpdates() {
        if (!Updates.due(prefs) || io.isShutdown) return
        io.execute {
            Updates.check(prefs)
            handler.post { announceUpdate() }
        }
    }

    /** Un aviso por cada versión nueva; al tocarlo se descarga. */
    private fun announceUpdate() {
        val version = Updates.available(prefs) ?: return
        if (prefs.notifiedCode == prefs.latestCode) return
        prefs.notifiedCode = prefs.latestCode
        val text = Appearance.localized(this)
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(
            NotificationChannel(UPDATE_CHANNEL, text.getString(R.string.update_channel), NotificationManager.IMPORTANCE_DEFAULT),
        )
        val download = PendingIntent.getActivity(
            this, 1, Intent(Intent.ACTION_VIEW, Uri.parse(Updates.APK_URL)), PendingIntent.FLAG_IMMUTABLE,
        )
        manager.notify(
            UPDATE_NOTIFICATION_ID,
            Notification.Builder(this, UPDATE_CHANNEL)
                .setSmallIcon(R.drawable.ic_pulse)
                .setContentTitle(text.getString(R.string.update_available, version))
                .setContentText(text.getString(R.string.update_download))
                .setContentIntent(download)
                .setAutoCancel(true)
                .build(),
        )
    }

    /** Vacía la cola por lotes. Lo aceptado y lo rechazado sale de ella. */
    private fun flush(api: Api, replies: MutableList<Reply>) {
        while (replies.none { it == Reply.Unauthorized }) {
            val batch = queue.pending()
            if (batch.isEmpty()) return
            val reply = api.metrics(JSONObject().put("measurements", JSONArray(batch)))
            replies += reply
            val body = (reply as? Reply.Ok)?.body ?: return
            val accepted = body.optJSONArray("accepted") ?: return
            val rejected = body.optJSONArray("rejected") ?: JSONArray()
            val done = (0 until accepted.length()).map { accepted.getString(it) } +
                (0 until rejected.length()).mapNotNull { i ->
                    val item = rejected.getJSONObject(i)
                    Log.w(TAG, "Medición descartada: ${item.optString("reason")}")
                    if (item.isNull("clientId")) null else item.getString("clientId")
                }
            if (done.isEmpty()) return
            queue.remove(done)
        }
    }

    private fun synced(replies: List<Reply>, config: JSONObject?) {
        syncing = false
        if (!started || io.isShutdown) return
        if (Reply.Unauthorized in replies) {
            revoked()
            return
        }
        if (replies.isNotEmpty()) {
            Live.apiDown = replies.any { it is Reply.Failed }
            if (!Live.apiDown) Live.syncedAt = System.currentTimeMillis()
            replies.filterIsInstance<Reply.Failed>().firstOrNull()?.let { Log.w(TAG, "La API no responde (${it.status})") }
        }
        if (config != null && config.has("options")) {
            configured = true
            apply(config.toString())
        }
    }

    /** La web ha quitado esta base: se para y se olvida el token. */
    private fun revoked() {
        prefs.forget()
        prefs.revoked = true
        queue.clear()
        Alarm.cancel(this)
        stopSelf()
    }

    private fun show(status: Status) {
        if (Live.status == status) return
        Live.status = status
        if (started) getSystemService(NotificationManager::class.java).notify(NOTIFICATION_ID, notification())
    }

    /** La notificación fija. Sin el pulso: se ve con el móvil bloqueado. */
    private fun notification(): Notification {
        val text = Appearance.localized(this)
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(
            NotificationChannel(CHANNEL, text.getString(R.string.channel), NotificationManager.IMPORTANCE_LOW),
        )
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        return Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_pulse)
            .setContentTitle(text.getString(R.string.app_name))
            .setContentText(text.getString(Live.status.takeIf { it != Status.STOPPED }?.text ?: R.string.status_searching))
            .setContentIntent(open)
            .setOngoing(true)
            .build()
    }
}
