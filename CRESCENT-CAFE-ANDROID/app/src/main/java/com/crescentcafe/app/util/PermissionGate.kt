package com.crescentcafe.app.util

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.location.LocationManager
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import androidx.appcompat.app.AlertDialog
import androidx.core.location.LocationManagerCompat

/** Explains a phone switch that is OFF (location, notifications, battery limits) and opens the right Settings screen. One dialog at a time. */
object PermissionGate {
    private var dialog: AlertDialog? = null
    private var lastLocationAt = 0L
    private var lastNotifAt = 0L

    fun locationServicesOn(ctx: Context): Boolean {
        val lm = ctx.getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return true
        return try { LocationManagerCompat.isLocationEnabled(lm) } catch (_: Exception) { true }
    }

    fun batteryRestricted(ctx: Context): Boolean {
        val pm = ctx.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return false
        return try { !pm.isIgnoringBatteryOptimizations(ctx.packageName) } catch (_: Exception) { false }
    }

    private fun show(activity: Activity, title: String, message: String, action: String, onAction: () -> Unit) {
        if (activity.isFinishing || activity.isDestroyed) return
        if (dialog?.isShowing == true) return
        dialog = AlertDialog.Builder(activity)
            .setTitle(title)
            .setMessage(message)
            .setPositiveButton(action) { _, _ -> try { onAction() } catch (_: Exception) { } }
            .setNegativeButton("Not now", null)
            .setOnDismissListener { dialog = null }
            .create()
        dialog?.show()
    }

    /** Location permission is granted but the phone's Location switch is OFF: say so, instead of waiting silently. */
    fun ensureLocationOn(activity: Activity) {
        if (locationServicesOn(activity)) return
        val now = System.currentTimeMillis()
        if (now - lastLocationAt < 20_000L) return
        lastLocationAt = now
        show(activity, "Turn on location",
            "Your phone's location (GPS) is switched off, so we cannot find your exact spot. Tap Turn on, switch Location on, then come back to the app.",
            "Turn on") { activity.startActivity(Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)) }
    }

    fun promptNotificationsOff(activity: Activity) {
        val now = System.currentTimeMillis()
        if (now - lastNotifAt < 60_000L) return
        lastNotifAt = now
        show(activity, "Notifications are off",
            "You will not hear new orders or delivery alarms. Tap Open settings and allow notifications for this app.",
            "Open settings") {
            activity.startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, activity.packageName))
        }
    }

    fun askBatteryFree(activity: Activity) {
        show(activity, "Keep the alarm working",
            "So the alarm still rings when the phone is locked, allow this app to run without battery limits.",
            "Allow") {
            try { activity.startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + activity.packageName))) }
            catch (_: Exception) { activity.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) }
        }
    }
}