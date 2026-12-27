package cat.vitalai.movil

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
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

enum class Status(val text: Int) {
    STOPPED(R.string.status_stopped),
    SEARCHING(R.string.status_searching),
    CONNECTED(R.string.status_connected),
    /** Solo quedan dispositivos que se conectan al medir. */
    WAITING(R.string.status_waiting),
    PAUSED(R.string.status_paused),
    NO_BAND(R.string.status_no_band),
    BLUETOOTH_OFF(R.string.status_bluetooth_off),
    NO_PERMISSION(R.string.status_no_permission),
}

enum class DeviceState { CONNECTED, MEASURING, SEARCHING, WAITING }

/** Un dispositivo añadido en la web, como se ve ahora. */
data class DeviceView(
    val name: String,
    val kind: Kind?,
    val state: DeviceState,
    val battery: Int? = null,
    val bpm: Int? = null,
    val contactLost: Boolean = false,
    /** La última medición suelta y cuándo fue. */
    val last: Values? = null,
    val lastAt: Long? = null,
)

/** Lo que la pantalla enseña. Las mediciones solo se ven aquí mientras la app vive. */
object Live {
    @Volatile var status = Status.STOPPED
    @Volatile var devices = emptyList<DeviceView>()
    /** Última vez que la API ha respondido. */
    @Volatile var syncedAt: Long? = null
    @Volatile var apiDown = false
}

private const val TAG = "vitalai"
private const val CHANNEL = "band"
private const val NOTIFICATION_ID = 1
private const val TICK_MS = 15_000L
/** Lo mínimo entre dos intentos de conexión con la banda. */
private const val RETRY_MS = 5_000L
/** Tras medir, un rato sin volver a conectar (como la base). */
private const val COOLDOWN_MS = 60_000L
/** Sin fecha, un paquete idéntico dentro de este tiempo es la misma medición. */
private const val REPEAT_MS = 10 * 60_000L
/** Cuántas conexiones a la vez, contando las pendientes: Android admite pocas. */
private const val MAX_LINKS = 6
/** Si falta la banda, se busca: a menudo al principio y luego menos, por la batería. */
private const val SCAN_SOON_MS = 60_000L
private const val SCAN_LATE_MS = 5 * 60_000L
private const val SCAN_SOON_FOR_MS = 30 * 60_000L
private const val SCAN_MS = 10_000L
/** Android degrada una búsqueda que dura más de 30 minutos: antes se vuelve a empezar. */
private const val SCAN_RENEW_MS = 25 * 60_000L
/** Envío de la cola, y aviso de «sigo viva» (cada menos si falta la banda, como la base). */
private const val SEND_MS = 20_000L
private const val HEARTBEAT_MS = 2 * 60_000L
private const val SEARCHING_MS = 60_000L
/** Lo que se recuerda un aparato visto, para la lista de la web. */
private const val SEEN_MS = 5 * 60_000L
private const val UPDATE_CHANNEL = "actualizaciones"
private const val UPDATE_NOTIFICATION_ID = 2

private data class Seen(val kind: Kind, val name: String, val at: Long)
private data class Last(val values: Values, val at: Long)
private class Pulse(val monitor: Monitor, var bpm: Int? = null, var contactLost: Boolean = false)

/**
 * El servicio en primer plano que hace de base: lee los dispositivos añadidos en la web, vigila
 * el pulso y lo envía todo, también con la pantalla apagada.
 * Todo pasa en el hilo principal: las respuestas del Bluetooth llegan en otros y se reenvían.
 */
@SuppressLint("MissingPermission") // Se comprueban antes de arrancar (Permissions.bluetooth).
class BandService : Service() {
    companion object {
        private const val EXTRA_REASON = "reason"

        /** Los tests ponen aquí un servidor suyo. */
        internal var apiUrl = BuildConfig.API_URL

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
    private var remote: RemoteConfig? = null
    private var api: Api? = null
    private val io = Executors.newSingleThreadExecutor()
    private var syncing = false
    private var configured = false
    private var lastSync = 0L
    private var lastBeat = 0L
    private var lastCheck = 0L
    private var lastReading: Long? = null
    private val seen = HashMap<String, Seen>()

    private var started = false
    /** Las conexiones, hechas o pendientes, por dirección. */
    private val links = HashMap<String, Link>()
    /** Vigilancia del pulso, una por banda. */
    private val pulses = HashMap<String, Pulse>()
    private val batteries = HashMap<String, Pair<String, Int>>()
    private val results = HashMap<String, Last>()
    /** Pulsioxímetros, por si se dejan puestos. */
    private val streams = HashMap<String, Stream>()
    /** Hasta cuándo no se vuelve a conectar con cada uno. */
    private val cooling = HashMap<String, Long>()
    private var lostSince = 0L
    private var lastScan = 0L
    private var scanStarted = 0L
    private var scanning = false
    /** La búsqueda sigue mientras falte algo que solo aparece al medir. */
    private var scanningAlways = false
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
    private val endScan = Runnable { stopScan() }
    private val again = Runnable { if (started) check() }

    private val bluetoothChanges = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (intent.action == BluetoothDevice.ACTION_BOND_STATE_CHANGED) {
                val device = intent.getParcelableExtra<BluetoothDevice>(BluetoothDevice.EXTRA_DEVICE) ?: return
                when (intent.getIntExtra(BluetoothDevice.EXTRA_BOND_STATE, BluetoothDevice.ERROR)) {
                    BluetoothDevice.BOND_BONDED -> links[device.address]?.bonded(true)
                    BluetoothDevice.BOND_NONE -> links[device.address]?.bonded(false)
                }
                return
            }
            when (intent.getIntExtra(BluetoothAdapter.EXTRA_STATE, BluetoothAdapter.ERROR)) {
                BluetoothAdapter.STATE_OFF -> {
                    stopScan()
                    dropAll()
                    publish()
                }
                BluetoothAdapter.STATE_ON -> check()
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
            api = Api(token, apiUrl)
            // Con la última configuración se vigila aunque no haya internet.
            prefs.config?.let { apply(it) }
            val changes = IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED)
            changes.addAction(BluetoothDevice.ACTION_BOND_STATE_CHANGED)
            registerReceiver(bluetoothChanges, changes, bluetoothFlags())
            lostSince = SystemClock.elapsedRealtime()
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
        dropAll()
        io.shutdown()
        Live.status = Status.STOPPED
        Live.devices = emptyList()
        super.onDestroy()
    }

    private fun bluetoothFlags() = if (Build.VERSION.SDK_INT >= 33) Context.RECEIVER_NOT_EXPORTED else 0

    /**
     * Lo que se revisa cada poco. Con el móvil dormido lo mueven los datos de los dispositivos
     * y, sin ellos, la alarma.
     */
    private fun check() {
        val now = SystemClock.elapsedRealtime()
        lastCheck = now
        for ((address, pulse) in pulses) {
            save(address, pulse.monitor.tick(System.currentTimeMillis() / 1000))
        }
        if (prefs.paused) {
            stopScan()
            dropAll()
            // Al reanudar, se busca enseguida.
            lostSince = now
            lastScan = 0
        } else if (adapter?.isEnabled == true) {
            links.values.toList().forEach {
                if (it.expired(now)) it.close() else it.refreshBattery(now)
            }
            keepLinks(now)
            keepScanning(now)
        }
        publish()
        sync()
    }

    /** Lo añadido en la web con lo que aún no hay conexión. */
    private fun missing(): List<Entry> {
        val connected = links.values.filter { it.ready }
        return remote?.devices.orEmpty().filter { entry -> connected.none { entry.matches(it.address, it.name) } }
    }

    /** Deja pendiente la conexión con cada dispositivo del que se sabe la dirección. */
    private fun keepLinks(now: Long) {
        val adapter = adapter ?: return
        val known = prefs.known
        for (entry in missing()) {
            if (links.size >= MAX_LINKS) return
            if (links.values.any { entry.matches(it.address, it.name) }) continue
            val (address, past) = known.entries.firstOrNull { entry.matches(it.key, it.value.name) }?.toPair()
                ?: (entry.address to null)
            // Sin haberlo visto ni saber el tipo, solo se puede encontrar buscando.
            val kind = past?.kind ?: entry.kind ?: continue
            if (!BluetoothAdapter.checkBluetoothAddress(address) || now < (cooling[address] ?: 0)) continue
            val type = past?.addressType ?: guessType(address)
            val device = if (Build.VERSION.SDK_INT >= 33) {
                adapter.getRemoteLeDevice(address, type)
            } else {
                adapter.getRemoteDevice(address)
            }
            open(device, past?.name ?: entry.name, kind, direct = false)
        }
    }

    /** Las direcciones aleatorias fijas empiezan por los bits 11. */
    private fun guessType(address: String) =
        if (address.take(2).toInt(16) >= 0xC0) BluetoothDevice.ADDRESS_TYPE_RANDOM else BluetoothDevice.ADDRESS_TYPE_PUBLIC

    private fun open(device: BluetoothDevice, name: String, kind: Kind?, direct: Boolean) {
        val link = Link(this, handler, device, name, kind, direct, listener)
        links[device.address] = link
        link.open()
    }

    private fun dropAll() {
        links.values.toList().forEach { it.close(notify = false) }
        links.clear()
        pulses.values.forEach {
            it.bpm = null
            it.contactLost = false
        }
    }

    /**
     * Un tensiómetro o una báscula se anuncian poco rato: mientras falte alguno se busca sin
     * parar, gastando poco. Si no, a ratos: para la banda y para la lista de la web.
     */
    private fun keepScanning(now: Long) {
        val missing = missing()
        val always = missing.any { it.kind != Kind.HEART }
        if (always) {
            if (scanning && scanningAlways && now - scanStarted < SCAN_RENEW_MS) return
            // Android corta a quien empieza a buscar demasiadas veces seguidas.
            if (now - scanStarted < SCAN_MS) return
            stopScan()
            scan(always = true)
            return
        }
        if (scanning && scanningAlways) stopScan()
        val every = when {
            missing.isEmpty() -> HEARTBEAT_MS
            now - lostSince < SCAN_SOON_FOR_MS -> SCAN_SOON_MS
            else -> SCAN_LATE_MS
        }
        if (!scanning && now - lastScan >= every) scan(always = false)
    }

    private fun scan(always: Boolean) {
        val scanner = adapter?.bluetoothLeScanner ?: return
        scanning = true
        scanningAlways = always
        scanStarted = SystemClock.elapsedRealtime()
        lastScan = scanStarted
        // Con la pantalla apagada, Android solo busca si se filtra por algo.
        val filters = Kind.entries.map { ScanFilter.Builder().setServiceUuid(ParcelUuid(it.service)).build() }
        val mode = if (always) ScanSettings.SCAN_MODE_LOW_POWER else ScanSettings.SCAN_MODE_LOW_LATENCY
        scanner.startScan(filters, ScanSettings.Builder().setScanMode(mode).build(), scanCallback)
        if (!always) handler.postDelayed(endScan, SCAN_MS)
    }

    private fun stopScan() {
        if (!scanning) return
        scanning = false
        handler.removeCallbacks(endScan)
        if (adapter?.isEnabled == true) adapter?.bluetoothLeScanner?.stopScan(scanCallback)
    }

    private val scanCallback = object : ScanCallback() {
        override fun onScanResult(callbackType: Int, result: ScanResult) {
            handler.post { found(result) }
        }

        override fun onScanFailed(errorCode: Int) {
            Log.w(TAG, "No se puede buscar ($errorCode)")
            handler.post { scanning = false }
        }
    }

    private fun found(result: ScanResult) {
        if (!scanning || prefs.paused) return
        val device = result.device
        val record = result.scanRecord ?: return
        val kind = Kind.among(record.serviceUuids.orEmpty().map { it.uuid }) ?: return
        val name = (record.deviceName ?: device.name ?: device.address).take(60)
        val now = SystemClock.elapsedRealtime()
        seen[device.address] = Seen(kind, name, now)
        // Con la búsqueda continua no se espera a la siguiente revisión para pedir la conexión.
        if (now - lastCheck >= TICK_MS) check()
        if (remote?.wants(device.address, name) != true || now < (cooling[device.address] ?: 0)) return
        val link = links[device.address]
        // Se está viendo: la conexión pendiente se cambia por una inmediata.
        if (link != null && (link.linkUp || link.direct)) return
        link?.close(notify = false)
        links.remove(device.address)
        open(device, name, kind, direct = true)
    }

    private val listener = object : Link.Listener {
        override fun ready(link: Link) {
            val kind = link.kind ?: return
            link.name = link.device.name?.take(60) ?: link.name
            val type = if (Build.VERSION.SDK_INT >= 35) link.device.addressType else guessType(link.address)
            prefs.known = prefs.known + (link.address to Known(link.name, kind, type))
            Log.i(TAG, "Conectado: ${link.name}")
            publish()
        }

        override fun heart(link: Link, data: ByteArray) {
            val at = System.currentTimeMillis()
            val reading = HeartRate.parse(data) ?: return
            val usable = HeartRate.isUsable(reading)
            val pulse = pulses.getOrPut(link.address) {
                Pulse(Monitor(remote?.settings ?: Settings()))
            }
            pulse.bpm = if (usable) reading.bpm else null
            pulse.contactLost = reading.contact == false
            if (usable) lastReading = at
            save(link.address, pulse.monitor.add(reading.bpm, usable, at / 1000))
            publish()
            // Con la pantalla apagada, los datos de la banda son lo que despierta el móvil.
            if (SystemClock.elapsedRealtime() - lastCheck >= TICK_MS) check()
        }

        override fun battery(link: Link, level: Int) {
            batteries[link.address] = link.name to level
            publish()
        }

        override fun closed(link: Link) {
            if (links[link.address] !== link) return
            links.remove(link.address)
            measured(link)
            val now = SystemClock.elapsedRealtime()
            val heart = link.kind == Kind.HEART
            if (heart) {
                pulses[link.address]?.let {
                    it.bpm = null
                    it.contactLost = false
                }
                if (link.ready) lostSince = now
            }
            // La banda, al momento, salvo que falle sin parar: el móvil puede dormirse antes.
            val wait = when {
                !heart && link.linkUpOnce -> COOLDOWN_MS
                now - link.since > RETRY_MS -> 0
                else -> RETRY_MS
            }
            cooling[link.address] = now + wait
            handler.postDelayed(again, wait)
            publish()
        }
    }

    private fun save(address: String, measurements: List<Measurement>) {
        if (measurements.isEmpty()) return
        val name = prefs.known[address]?.name ?: return
        for (measurement in measurements) queue.add(measurement, name, address)
    }

    /** La medición final de un dispositivo que no es la banda. */
    private fun measured(link: Link) {
        val kind = link.kind ?: return
        val data = link.data
        val body = link.body
        val values = Health.merge(data?.let { Health.parse(kind, it) }, body?.let(Health::bodyComposition))
            ?.only(remote?.measures)
            ?.takeUnless { it.isEmpty }
            ?: return
        val now = System.currentTimeMillis()
        if (kind == Kind.OXIMETER) {
            val every = (remote?.settings ?: Settings()).historyMinutes * 60_000L
            if (!streams.getOrPut(link.address, ::Stream).keep(now, link.sending, values.spo2, every)) return
        }
        // Muchos vuelven a enviar la última que guardan cada vez que se conectan.
        val within = if (data != null && Health.hasTimestamp(kind, data)) Long.MAX_VALUE else REPEAT_MS
        val key = "${link.address} ${data?.toHexString().orEmpty()} ${body?.toHexString().orEmpty()}"
        if (queue.isRepeated(key, now, within)) return
        lastReading = now
        results[link.address] = Last(values, now)
        queue.add(now, values, link.name, link.address)
        // Se envía sin esperar.
        lastSync = 0
        handler.post { sync() }
    }

    private fun ByteArray.toHexString() = joinToString("") { "%02x".format(it) }

    /** Lo que enseñan la pantalla y la notificación. */
    private fun publish() {
        val entries = remote?.devices.orEmpty()
        val known = prefs.known
        Live.devices = entries.map { entry ->
            val link = links.values.firstOrNull { it.linkUp && entry.matches(it.address, it.name) }
            val past = known.entries.firstOrNull { entry.matches(it.key, it.value.name) }
            val address = link?.address ?: past?.key ?: entry.address
            val kind = link?.kind ?: entry.kind ?: past?.value?.kind
            val state = when {
                link != null && kind == Kind.HEART && link.ready -> DeviceState.CONNECTED
                link != null && kind != Kind.HEART -> DeviceState.MEASURING
                kind == null || kind == Kind.HEART -> DeviceState.SEARCHING
                else -> DeviceState.WAITING
            }
            val pulse = pulses[address]
            val last = results[address]
            DeviceView(
                link?.name ?: entry.name, kind, state, batteries[address]?.second,
                pulse?.bpm, pulse?.contactLost == true, last?.values, last?.at,
            )
        }
        show(
            when {
                adapter?.isEnabled != true -> Status.BLUETOOTH_OFF
                prefs.paused -> Status.PAUSED
                entries.isEmpty() -> Status.NO_BAND
                Live.devices.any { it.state == DeviceState.CONNECTED || it.state == DeviceState.MEASURING } -> Status.CONNECTED
                Live.devices.any { it.state == DeviceState.SEARCHING } -> Status.SEARCHING
                else -> Status.WAITING
            },
        )
    }

    private fun apply(config: String) {
        val parsed = try {
            RemoteConfig.parse(JSONObject(config))
        } catch (error: JSONException) {
            return // Una API antigua no responde nada.
        }
        remote = parsed
        prefs.config = config
        pulses.values.forEach { it.monitor.settings = parsed.settings }
        // Quitado en la web: se suelta.
        links.values.toList()
            .filterNot { parsed.wants(it.address, it.name) }
            .forEach {
                it.close(notify = false)
                links.remove(it.address)
            }
        val known = prefs.known
        pulses.keys.retainAll { address -> known[address]?.let { parsed.wants(address, it.name) } == true }
        publish()
        if (started) handler.post(again)
    }

    private fun heartbeat(): JSONObject {
        val body = JSONObject().put(
            "software",
            JSONObject().put("platform", "android").put("version", Updates.installed(this).versionName),
        )
        lastReading?.let { body.put("lastReadingAt", Instant.ofEpochMilli(it).toString()) }
        if (batteries.isNotEmpty()) {
            val levels = JSONArray()
            batteries.entries.take(20).forEach { (address, it) ->
                levels.put(JSONObject().put("address", address).put("name", it.first).put("level", it.second))
            }
            body.put("batteries", levels)
        }
        val now = SystemClock.elapsedRealtime()
        seen.values.removeAll { now - it.at > SEEN_MS }
        val nearby = seen.mapValues { it.value.kind to it.value.name }.toMutableMap()
        // Los conectados dejan de anunciarse, pero se están viendo.
        links.values.filter { it.ready }.forEach { link -> link.kind?.let { nearby[link.address] = it to link.name } }
        val list = JSONArray()
        nearby.entries.take(20).forEach { (address, it) ->
            list.put(JSONObject().put("type", it.first.key).put("address", address).put("name", it.second))
        }
        return body.put("nearby", list)
    }

    /** Envía el aviso y la cola, sin parar el hilo principal. */
    private fun sync() {
        checkUpdates()
        val api = api ?: return
        val now = SystemClock.elapsedRealtime()
        if (syncing || now - lastSync < SEND_MS) return
        // Sin banda o sin nada añadido, más a menudo: así llega antes a la web lo que se ve, y
        // de la web lo que se añade.
        val waiting = remote?.devices.isNullOrEmpty() || missing().any { it.kind == Kind.HEART }
        val every = if (waiting && !prefs.paused) SEARCHING_MS else HEARTBEAT_MS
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
        val version = Updates.available(this, prefs) ?: return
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
