package cat.vitalai.movil

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONObject
import java.security.GeneralSecurityException
import java.security.KeyStore
import java.time.Instant
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Lo que la app recuerda entre arranques. */
class Prefs(context: Context) {
    private val values = context.getSharedPreferences("puente", Context.MODE_PRIVATE)

    private fun text(key: String) = values.getString(key, null)
    private fun put(key: String, value: String?) = values.edit().putString(key, value).apply()

    /** Se guarda al momento: si Android cierra la app, al volver tiene que saber que seguía en marcha. */
    var running: Boolean
        get() = values.getBoolean("running", false)
        set(value) {
            values.edit().putBoolean("running", value).commit()
        }

    var paused: Boolean
        get() = values.getBoolean("paused", false)
        set(value) = values.edit().putBoolean("paused", value).apply()

    /** La API ha dejado de aceptar el token. */
    var revoked: Boolean
        get() = values.getBoolean("revoked", false)
        set(value) = values.edit().putBoolean("revoked", value).apply()

    /** La última configuración, para seguir vigilando sin internet. */
    var config: String?
        get() = text("config")
        set(value) = put("config", value)

    /** La última banda con la que se conectó, para dejar la conexión pendiente. */
    var lastAddress: String?
        get() = text("lastAddress")
        set(value) = put("lastAddress", value)

    var lastName: String?
        get() = text("lastName")
        set(value) = put("lastName", value)

    var lastAddressType: Int
        get() = values.getInt("lastAddressType", 0)
        set(value) = values.edit().putInt("lastAddressType", value).apply()

    var updateCheckedAt: Long
        get() = values.getLong("updateCheckedAt", 0)
        set(value) = values.edit().putLong("updateCheckedAt", value).apply()

    var latestCode: Int
        get() = values.getInt("latestCode", 0)
        set(value) = values.edit().putInt("latestCode", value).apply()

    var latestName: String?
        get() = text("latestName")
        set(value) = put("latestName", value)

    /** La versión de la que ya se ha avisado. */
    var notifiedCode: Int
        get() = values.getInt("notifiedCode", 0)
        set(value) = values.edit().putInt("notifiedCode", value).apply()

    /** El token, cifrado con una clave que no sale del almacén de Android. */
    var token: String?
        get() = text("token")?.let(Vault::open)
        set(value) {
            values.edit().putString("token", value?.let(Vault::seal)).commit()
        }

    fun forget() {
        values.edit().clear().commit()
    }
}

private object Vault {
    private const val ALIAS = "vitalai-token"
    private const val IV = 12

    private fun key(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(ALIAS, null) as SecretKey?)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
            init(
                KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .build(),
            )
            generateKey()
        }
    }

    private fun cipher() = Cipher.getInstance("AES/GCM/NoPadding")

    fun seal(value: String): String {
        val cipher = cipher().apply { init(Cipher.ENCRYPT_MODE, key()) }
        return Base64.encodeToString(cipher.iv + cipher.doFinal(value.toByteArray()), Base64.NO_WRAP)
    }

    fun open(value: String): String? = try {
        val data = Base64.decode(value, Base64.NO_WRAP)
        val cipher = cipher().apply { init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, data, 0, IV)) }
        String(cipher.doFinal(data, IV, data.size - IV))
    } catch (error: GeneralSecurityException) {
        null
    }
}

/** La cola de envío (como store.py): cada medición se guarda antes de enviarla. */
class Queue private constructor(context: Context) : SQLiteOpenHelper(context, "cola.db", null, 1) {
    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL("CREATE TABLE queue (id TEXT PRIMARY KEY, body TEXT NOT NULL)")
    }

    override fun onUpgrade(db: SQLiteDatabase, from: Int, to: Int) = Unit

    fun add(measurement: Measurement, name: String, address: String) {
        val id = UUID.randomUUID().toString()
        val body = JSONObject()
            .put("clientId", id)
            .put("createdAt", Instant.ofEpochSecond(measurement.at).toString())
            .put("sourceName", name.take(60))
            .put("address", address.take(64))
            .put("pulse", measurement.pulse)
            .put("continuous", true)
            .put("alert", measurement.alert)
        writableDatabase.insert("queue", null, ContentValues().apply {
            put("id", id)
            put("body", body.toString())
        })
    }

    fun pending(limit: Int = 100): List<JSONObject> =
        readableDatabase.rawQuery("SELECT body FROM queue ORDER BY rowid LIMIT $limit", null).use { rows ->
            buildList { while (rows.moveToNext()) add(JSONObject(rows.getString(0))) }
        }

    fun size(): Int = readableDatabase.rawQuery("SELECT COUNT(*) FROM queue", null).use {
        it.moveToFirst()
        it.getInt(0)
    }

    fun remove(ids: List<String>) {
        for (id in ids) writableDatabase.delete("queue", "id = ?", arrayOf(id))
    }

    fun clear() {
        writableDatabase.delete("queue", null, null)
    }

    companion object {
        @Volatile private var instance: Queue? = null

        fun of(context: Context): Queue = instance ?: synchronized(this) {
            instance ?: Queue(context.applicationContext).also { instance = it }
        }
    }
}
