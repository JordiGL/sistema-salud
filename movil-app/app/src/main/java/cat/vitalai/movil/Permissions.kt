package cat.vitalai.movil

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.PowerManager

object Permissions {
    private val BLUETOOTH = listOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT)

    /** Todo lo que se pide al usuario. Sin las notificaciones se lee igual, pero no se ve que sigue en marcha. */
    val asked: List<String> =
        BLUETOOTH + if (Build.VERSION.SDK_INT >= 33) listOf(Manifest.permission.POST_NOTIFICATIONS) else emptyList()

    private fun granted(context: Context, permission: String) =
        context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

    fun bluetooth(context: Context) = BLUETOOTH.all { granted(context, it) }

    fun all(context: Context) = asked.all { granted(context, it) }

    /** Sin esto, con el móvil quieto y la pantalla apagada, Android la duerme. */
    fun unrestricted(context: Context) =
        context.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(context.packageName)
}
