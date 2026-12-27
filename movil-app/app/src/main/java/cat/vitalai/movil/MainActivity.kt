package cat.vitalai.movil

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings as AndroidSettings
import android.text.format.DateUtils
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.concurrent.thread

/** La única pantalla: emparejar y ver que todo va (MEJORAS-31). */
class MainActivity : Activity() {
    private val handler = Handler(Looper.getMainLooper())
    private val prefs by lazy { Prefs(this) }
    private var pairing = false
    private var pairingError: Int? = null
    private var paired = false

    private val refresh = object : Runnable {
        override fun run() {
            render()
            handler.postDelayed(this, 1000)
        }
    }

    /** El idioma con el que se ha dibujado: si cambia en «Opciones», se vuelve a dibujar. */
    private var language: String? = null

    override fun attachBaseContext(base: Context) = super.attachBaseContext(Appearance.localized(base))

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        language = Appearance.language(this)
        findViewById<View>(R.id.settings).setOnClickListener { startActivity(Intent(this, SettingsActivity::class.java)) }
        button(R.id.permissions) { requestPermissions(Permissions.asked.toTypedArray(), 1) }
        button(R.id.battery) { askUnrestricted() }
        button(R.id.pair) { pair() }
        button(R.id.pause) { togglePause() }
        button(R.id.unpair) { confirmUnpair() }
        button(R.id.update) { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(Updates.APK_URL))) }
        // Al girar la pantalla no se vuelve a leer el enlace.
        if (savedInstanceState == null) {
            fromLink(intent)
            SplashView.show(this)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        fromLink(intent)
    }

    private fun fromLink(intent: Intent?) {
        val code = PairLink.code(intent?.dataString) ?: return
        if (prefs.token != null) {
            Toast.makeText(this, R.string.already_paired, Toast.LENGTH_LONG).show()
        } else {
            pairingError = null
            findViewById<EditText>(R.id.code).setText(code)
        }
    }

    override fun onResume() {
        super.onResume()
        if (language != Appearance.language(this)) recreate()
        paired = prefs.token != null
        // Abrir la app la levanta si Android la había cerrado, y revisa al momento.
        startService()
        if (Updates.due(prefs)) thread { Updates.check(prefs) }
        refresh.run()
    }

    override fun onPause() {
        handler.removeCallbacks(refresh)
        super.onPause()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        // Negados dos veces, Android ya no vuelve a preguntar: solo desde los ajustes.
        if (!Permissions.all(this) && permissions.isNotEmpty() && permissions.none { shouldShowRequestPermissionRationale(it) }) {
            startActivity(Intent(AndroidSettings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
        }
        startService()
    }

    private fun startService() {
        if (prefs.running) BandService.start(this, "apertura")
    }

    private fun button(id: Int, action: () -> Unit) = findViewById<Button>(id).setOnClickListener { action() }

    private fun text(id: Int, value: CharSequence?) {
        val view = findViewById<TextView>(id)
        view.text = value
        view.visibility = if (value.isNullOrEmpty()) View.GONE else View.VISIBLE
    }

    private fun show(id: Int, visible: Boolean) {
        findViewById<View>(id).visibility = if (visible) View.VISIBLE else View.GONE
    }

    private fun render() {
        // La web ha podido quitar la base mientras se miraba.
        if (paired && prefs.revoked) paired = false
        val permitted = Permissions.all(this)
        val unrestricted = Permissions.unrestricted(this)
        show(R.id.permissions, !permitted)
        show(R.id.battery, !unrestricted)
        show(R.id.setupCard, !permitted || !unrestricted)
        text(R.id.setup, getString(R.string.setup_missing))

        val version = Updates.available(this, prefs)
        text(R.id.updateText, version?.let { getString(R.string.update_available, it) })
        show(R.id.updateCard, version != null)

        show(R.id.unpaired, !paired)
        show(R.id.paired, paired)
        if (!paired) {
            findViewById<Button>(R.id.pair).isEnabled = !pairing
            text(R.id.pairError, pairingError?.let(::getString) ?: if (prefs.revoked) getString(R.string.revoked) else null)
            return
        }
        text(R.id.status, getString(Live.status.text))
        findViewById<TextView>(R.id.status).setTextColor(
            getColor(
                when (Live.status) {
                    Status.CONNECTED -> R.color.stable
                    Status.PAUSED -> R.color.warning
                    Status.BLUETOOTH_OFF, Status.NO_PERMISSION -> R.color.alert
                    else -> R.color.muted_foreground
                },
            ),
        )
        renderDevices()
        val at = Live.syncedAt?.let(::moment)
        text(
            R.id.sync,
            when {
                Live.apiDown -> getString(R.string.sync_down)
                at != null -> getString(R.string.sync_ok, at)
                else -> getString(R.string.sync_waiting)
            },
        )
        val pending = Queue.of(this).size()
        text(R.id.pending, if (pending > 0) resources.getQuantityString(R.plurals.pending, pending, pending) else null)
        findViewById<Button>(R.id.pause).setText(if (prefs.paused) R.string.resume else R.string.pause)
    }

    /** «09:30» si es de hoy; si no, con el día: «ayer 09:30», «24 dic 09:30». */
    private fun moment(at: Long): String {
        val time = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date(at))
        return when {
            DateUtils.isToday(at) -> time
            DateUtils.isToday(at + DateUtils.DAY_IN_MILLIS) -> getString(R.string.yesterday_at, time)
            else -> SimpleDateFormat("d MMM", Locale.getDefault()).format(Date(at)) + " " + time
        }
    }

    /** Un recuadro por cada dispositivo añadido en la web. */
    private fun renderDevices() {
        val list = findViewById<LinearLayout>(R.id.devices)
        val devices = Live.devices
        while (list.childCount > devices.size) list.removeViewAt(list.childCount - 1)
        while (list.childCount < devices.size) layoutInflater.inflate(R.layout.item_device, list)
        devices.forEachIndexed { index, device -> bind(list.getChildAt(index), device) }
        text(R.id.count, if (devices.isEmpty()) null else devices.size.toString())
        show(R.id.status, devices.isEmpty() || Live.status in listOf(Status.PAUSED, Status.BLUETOOTH_OFF, Status.NO_PERMISSION))
    }

    private fun bind(row: View, device: DeviceView) {
        fun line(id: Int, value: CharSequence?) {
            val view = row.findViewById<TextView>(id)
            view.text = value
            view.visibility = if (value.isNullOrEmpty()) View.GONE else View.VISIBLE
        }
        line(R.id.name, device.name)
        val time = device.lastAt?.let { getString(R.string.last_at, moment(it)) }
        line(
            R.id.detail,
            listOfNotNull(
                device.kind?.let { getString(it.label) },
                device.battery?.let { getString(R.string.battery_level, it) },
                time,
            ).joinToString(" · "),
        )
        val running = Live.status !in listOf(Status.PAUSED, Status.BLUETOOTH_OFF, Status.NO_PERMISSION, Status.STOPPED)
        line(
            R.id.state,
            if (!running) null else getString(
                when {
                    device.contactLost -> R.string.no_contact
                    device.state == DeviceState.CONNECTED -> R.string.device_connected
                    device.state == DeviceState.MEASURING -> R.string.device_measuring
                    device.state == DeviceState.SEARCHING -> R.string.status_searching
                    else -> R.string.device_waiting
                },
            ),
        )
        row.findViewById<TextView>(R.id.state).setTextColor(
            getColor(
                when {
                    device.contactLost -> R.color.warning
                    device.state == DeviceState.CONNECTED || device.state == DeviceState.MEASURING -> R.color.stable
                    else -> R.color.muted_foreground
                },
            ),
        )
        line(R.id.value, value(device))
    }

    private fun value(device: DeviceView): String? {
        device.bpm?.let { return getString(R.string.bpm, it) }
        val last = device.last ?: return null
        fun number(value: Double) = NumberFormat.getNumberInstance().apply { maximumFractionDigits = 1 }.format(value)
        return last.bloodPressure
            ?: last.spo2?.let { "$it %" }
            ?: last.weight?.let { "${number(it)} kg" }
            ?: last.extra["glucose"]?.let { "${number(it)} mg/dL" }
            ?: last.extra["temperature"]?.let { "${number(it)} °C" }
            ?: last.extra["bodyFat"]?.let { "${number(it)} %" }
    }

    private fun askUnrestricted() {
        @SuppressLint("BatteryLife") // Es para lo que existe la app: leer con el móvil quieto.
        val intent = Intent(AndroidSettings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName"))
        startActivity(intent)
    }

    private fun pair() {
        val code = findViewById<EditText>(R.id.code).text.toString().trim()
        if (code.isEmpty()) return
        pairing = true
        pairingError = null
        render()
        thread {
            val reply = Api(null).pair(code)
            val token = (reply as? Reply.Ok)?.body?.optString("token")?.takeIf { it.isNotEmpty() }
            if (token != null) {
                Queue.of(this).clear()
                prefs.forget()
                prefs.token = token
                prefs.running = true
            }
            handler.post {
                pairing = false
                if (token != null) {
                    paired = true
                    findViewById<EditText>(R.id.code).setText("")
                    Live.syncedAt = null
                    startService()
                    // Sin los permisos no arranca: se piden ahora.
                    if (!Permissions.all(this)) requestPermissions(Permissions.asked.toTypedArray(), 1)
                } else {
                    pairingError = when ((reply as? Reply.Failed)?.status) {
                        null -> R.string.pair_offline
                        400 -> R.string.pair_invalid
                        429 -> R.string.pair_wait
                        else -> R.string.pair_failed
                    }
                }
                render()
            }
        }
    }

    private fun togglePause() {
        prefs.paused = !prefs.paused
        startService()
        render()
    }

    private fun confirmUnpair() {
        AlertDialog.Builder(this)
            .setTitle(R.string.unpair)
            .setMessage(R.string.unpair_message)
            .setNegativeButton(android.R.string.cancel, null)
            .setPositiveButton(R.string.unpair) { _, _ -> unpair() }
            .show()
    }

    private fun unpair() {
        prefs.running = false
        Alarm.cancel(this)
        stopService(Intent(this, BandService::class.java))
        prefs.forget()
        Queue.of(this).clear()
        paired = false
        render()
    }
}
