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

/** Un dispositivo ya visto: su tipo de dirección hace falta para volver a conectar. */
data class Known(val name: String, val kind: Kind, val addressType: Int)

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

    /** Los dispositivos con los que se ha conectado, por dirección, para dejar la conexión pendiente. */
    var known: Map<String, Known>
        get() {
            val json = JSONObject(text("known") ?: "{}")
            return json.keys().asSequence().associateWith {
                val item = json.getJSONObject(it)
                Known(item.getString("name"), Kind.of(item.getString("kind")) ?: Kind.HEART, item.getInt("addressType"))
            }
        }
        set(value) {
            val json = JSONObject()
            value.forEach { (address, it) ->
                json.put(address, JSONObject().put("name", it.name).put("kind", it.kind.key).put("addressType", it.addressType))
            }
            put("known", json.toString())
        }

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
class Queue private constructor(context: Context) : SQLiteOpenHelper(context, "cola.db", null, 2) {
    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL("CREATE TABLE queue (id TEXT PRIMARY KEY, body TEXT NOT NULL)")
        onUpgrade(db, 1, 2)
    }

    override fun onUpgrade(db: SQLiteDatabase, from: Int, to: Int) {
        db.execSQL("CREATE TABLE received (key TEXT PRIMARY KEY, at INTEGER NOT NULL)")
    }

    /** Una lectura de la banda, que solo avisa con `alert`. */
    fun add(measurement: Measurement, name: String, address: String) = insert(
        measurement.at * 1000,
        JSONObject().put("pulse", measurement.pulse).put("continuous", true).put("alert", measurement.alert),
        name,
        address,
    )

    /** Una medición suelta (tensión, peso...): avisa como una hecha a mano. */
    fun add(at: Long, values: Values, name: String, address: String) {
        val body = JSONObject()
        values.bloodPressure?.let { body.put("bloodPressure", it) }
        values.pulse?.let { body.put("pulse", it) }
        values.spo2?.let { body.put("spo2", it) }
        values.weight?.let { body.put("weight", it) }
        if (values.extra.isNotEmpty()) body.put("values", JSONObject(values.extra as Map<*, *>))
        insert(at, body, name, address)
    }

    private fun insert(at: Long, body: JSONObject, name: String, address: String) {
        val id = UUID.randomUUID().toString()
        body.put("clientId", id)
            .put("createdAt", Instant.ofEpochMilli(at).toString())
            .put("sourceName", name.take(60))
            .put("address", address.take(64))
        writableDatabase.insert("queue", null, ContentValues().apply {
            put("id", id)
            put("body", body.toString())
        })
    }

    /** Si `key` ya se recibió hace menos de `withinMs`; si no, queda apuntada. */
    fun isRepeated(key: String, at: Long, withinMs: Long): Boolean {
        val last = readableDatabase.rawQuery("SELECT at FROM received WHERE key = ?", arrayOf(key)).use {
            if (it.moveToFirst()) it.getLong(0) else null
        }
        if (last != null && at - last < withinMs) return true
        writableDatabase.insertWithOnConflict("received", null, ContentValues().apply {
            put("key", key)
            put("at", at)
        }, SQLiteDatabase.CONFLICT_REPLACE)
        return false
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
        writableDatabase.delete("received", null, null)
    }

    companion object {
        @Volatile private var instance: Queue? = null

        fun of(context: Context): Queue = instance ?: synchronized(this) {
            instance ?: Queue(context.applicationContext).also { instance = it }
        }
    }
}
