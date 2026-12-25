package cat.vitalai.movil

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.SystemClock

/** Cada 15 minutos despierta la app y la levanta si Android la ha cerrado. */
object Alarm {
    private const val EVERY_MS = AlarmManager.INTERVAL_FIFTEEN_MINUTES

    private fun intent(context: Context) =
        PendingIntent.getBroadcast(context, 0, Intent(context, AlarmReceiver::class.java), PendingIntent.FLAG_IMMUTABLE)

    fun schedule(context: Context) {
        context.getSystemService(AlarmManager::class.java).setAndAllowWhileIdle(
            AlarmManager.ELAPSED_REALTIME_WAKEUP,
            SystemClock.elapsedRealtime() + EVERY_MS,
            intent(context),
        )
    }

    fun cancel(context: Context) = context.getSystemService(AlarmManager::class.java).cancel(intent(context))
}

class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (!Prefs(context).running) return
        Alarm.schedule(context)
        BandService.start(context, "alarma")
    }
}

/** Vuelve a arrancar al encender el móvil y al actualizar la app. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED && intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        if (!Prefs(context).running) return
        Alarm.schedule(context)
        BandService.start(context, "arranque")
    }
}
