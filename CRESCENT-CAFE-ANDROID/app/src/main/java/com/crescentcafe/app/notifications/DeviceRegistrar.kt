package com.crescentcafe.app.notifications

import android.content.Context
import android.os.Build
import com.crescentcafe.app.BuildConfig
import com.crescentcafe.app.auth.WebSession
import com.crescentcafe.app.core.Role
import com.crescentcafe.app.data.AppPrefs
import com.crescentcafe.app.net.Backend
import com.google.firebase.messaging.FirebaseMessaging
import org.json.JSONObject
import java.util.Locale
import java.util.concurrent.Executors

/**
 * Registers this install for push using the EXISTING backend endpoints (see app/api/v1/notifications.py):
 *   POST   /notifications/devices                 (DeviceIn)
 *   DELETE /notifications/devices/{install_id}
 * The device is always registered to the account that owns the bearer token. The app never sends a user id.
 * Re-registers when the account (JWT sub + role) changes or when FCM issues a new token (the backend moves the token).
 */
class DeviceRegistrar(private val ctx: Context) {
    private val prefs = AppPrefs(ctx)
    private val io = Executors.newSingleThreadExecutor()
    @Volatile private var nextAttemptAt = 0L
    @Volatile private var inFlight = false

    /** Called with whatever session the WebView currently holds. Cheap to call repeatedly. */
    fun onSession(s: WebSession, notificationsEnabled: Boolean) {
        val role = s.role; val token = s.accessToken
        if (role == null || token == null) { onSignedOut(); return }
        val identity = "${role.name}:${s.subject ?: "?"}:n${if (notificationsEnabled) 1 else 0}"
        if (prefs.role != role) { prefs.role = role }
        val fcm = prefs.fcmToken
        if (fcm == null) { fetchFcmToken(); return }
        if (prefs.registeredKey == identity && prefs.registeredToken == fcm) return
        if (inFlight || System.currentTimeMillis() < nextAttemptAt) return
        inFlight = true
        io.execute {
            try {
                val body = JSONObject().put("install_id", prefs.installId).put("fcm_token", fcm).put("platform", "android")
                    .put("device_model", "${Build.MANUFACTURER} ${Build.MODEL}".take(120)).put("os_version", "Android ${Build.VERSION.RELEASE}".take(40))
                    .put("app_version", BuildConfig.VERSION_NAME.take(40)).put("locale", Locale.getDefault().toLanguageTag().take(20))
                    .put("notifications_enabled", notificationsEnabled).toString()
                val r = Backend.request("POST", "/notifications/devices", token, body)
                if (r.ok) { prefs.registeredKey = identity; prefs.registeredToken = fcm; nextAttemptAt = 0 }
                else nextAttemptAt = System.currentTimeMillis() + if (r.code == 401) 5_000 else 30_000   // 401: web will refresh its token; retry soon
            } finally { inFlight = false }
        }
    }

    private fun fetchFcmToken() {
        try { FirebaseMessaging.getInstance().token.addOnSuccessListener { t -> if (!t.isNullOrBlank()) prefs.fcmToken = t } } catch (_: Exception) { /* Firebase not configured */ }
    }

    /** FirebaseMessagingService.onNewToken. Registration is retried on the next app foreground (needs the web session's access token). */
    fun onNewToken(token: String) { prefs.fcmToken = token; prefs.registeredToken = null }

    /** The website cleared its session. Best-effort unregister with the last known token, then stop acting on pushes. */
    fun onSignedOut() {
        if (prefs.role == null && prefs.registeredKey == null) return
        val oldToken = com.crescentcafe.app.data.AppState.lastAccessToken
        val installId = prefs.installId
        prefs.role = null; prefs.registeredKey = null; prefs.registeredToken = null
        com.crescentcafe.app.alarm.OrderAlarmManager.get(ctx).clearAll()
        com.crescentcafe.app.alarm.DeliveryAlarmManager.get(ctx).clearAll()
        if (oldToken != null) io.execute { Backend.request("DELETE", "/notifications/devices/$installId", oldToken) }   // may 401 if expired; native drops pushes anyway
    }
}
