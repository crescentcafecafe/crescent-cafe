package com.crescentcafe.app.data

import android.content.Context
import android.content.SharedPreferences
import com.crescentcafe.app.core.Role
import java.util.UUID

/**
 * Non-secret local state. NOTE: no access/refresh token is ever stored natively. The website owns the login session;
 * the app only reads the current access token from the WebView when it needs to call the API (see auth/SessionReader).
 * `role` here is only used to decide how to *display* pushes; the backend still authorises every API call.
 */
class AppPrefs(ctx: Context) {
    private val sp: SharedPreferences = ctx.applicationContext.getSharedPreferences("cc_state", Context.MODE_PRIVATE)

    var role: Role?
        get() = Role.parse(sp.getString("role", null))
        set(v) { sp.edit().putString("role", v?.name?.lowercase()).apply() }
    var fcmToken: String?
        get() = sp.getString("fcm_token", null)
        set(v) { sp.edit().putString("fcm_token", v).apply() }
    /** "role:subject" + token that the backend last accepted; a change in either triggers re-registration. */
    var registeredKey: String?
        get() = sp.getString("registered_key", null)
        set(v) { sp.edit().putString("registered_key", v).apply() }
    var registeredToken: String?
        get() = sp.getString("registered_token", null)
        set(v) { sp.edit().putString("registered_token", v).apply() }
    var lastEventId: Long
        get() = sp.getLong("last_event_id", 0L)
        set(v) { sp.edit().putLong("last_event_id", v).apply() }
    var showPreviews: Boolean
        get() = sp.getBoolean("show_previews", false)   // privacy-first: message text is hidden on the lock screen by default
        set(v) { sp.edit().putBoolean("show_previews", v).apply() }
    var pendingOrdersBlob: String
        get() = sp.getString("pending_orders", "") ?: ""
        set(v) { sp.edit().putString("pending_orders", v).apply() }
    var pendingOffersBlob: String
        get() = sp.getString("pending_offers", "") ?: ""
        set(v) { sp.edit().putString("pending_offers", v).apply() }
    var dedupeBlob: String
        get() = sp.getString("dedupe", "") ?: ""
        set(v) { sp.edit().putString("dedupe", v).apply() }
    var firstRunPermsAsked: Boolean
        get() = sp.getBoolean("first_run_perms_asked", false)
        set(v) { sp.edit().putBoolean("first_run_perms_asked", v).apply() }
    var batteryAsked: Boolean
        get() = sp.getBoolean("battery_asked", false)
        set(v) { sp.edit().putBoolean("battery_asked", v).apply() }
    var notifPermissionAsked: Boolean
        get() = sp.getBoolean("notif_perm_asked", false)
        set(v) { sp.edit().putBoolean("notif_perm_asked", v).apply() }

    /** Stable per-installation id sent as `install_id` (backend requires 6..100 chars). Survives token refresh; reset on reinstall. */
    val installId: String
        get() = sp.getString("install_id", null) ?: ("android-" + UUID.randomUUID().toString()).also { sp.edit().putString("install_id", it).apply() }
}
