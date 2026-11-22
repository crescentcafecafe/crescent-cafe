package com.crescentcafe.app.notifications

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.ContentResolver
import android.content.Context
import android.media.AudioAttributes
import android.net.Uri
import com.crescentcafe.app.R

/**
 * Channel ids. `new_orders` and `general` MUST equal the backend env FCM_ANDROID_CHANNEL_NEW_ORDER / FCM_ANDROID_CHANNEL_DEFAULT.
 * Android never lets an app change a channel's sound/importance after creation, so these are created once and
 * createNotificationChannel() is a no-op afterwards (user choices are preserved). To change a sound later, add a NEW channel id.
 */
object NotificationChannels {
    const val NEW_ORDERS = "new_orders"
    const val ORDER_UPDATES = "order_updates"
    const val MESSAGES = "messages"
    const val DELIVERY = "delivery_updates"
    const val PAYMENTS = "payments"
    const val GENERAL = "general"
    const val PROMOTIONS = "promotions"
    const val ALARM_SERVICE = "alarm_service"

    private fun sound(ctx: Context, res: Int): Uri = Uri.Builder().scheme(ContentResolver.SCHEME_ANDROID_RESOURCE).authority(ctx.packageName).appendPath(res.toString()).build()

    fun ensure(ctx: Context) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        val attrs = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
        fun loud(id: String, name: Int, imp: Int, snd: Int, vib: LongArray) = NotificationChannel(id, ctx.getString(name), imp).apply {
            setSound(sound(ctx, snd), attrs); enableVibration(true); vibrationPattern = vib; lockscreenVisibility = android.app.Notification.VISIBILITY_PRIVATE
        }
        nm.createNotificationChannels(listOf(
            loud(NEW_ORDERS, R.string.ch_new_orders, NotificationManager.IMPORTANCE_HIGH, R.raw.new_order, longArrayOf(0, 500, 250, 500, 250, 500)),
            loud(ORDER_UPDATES, R.string.ch_order_updates, NotificationManager.IMPORTANCE_HIGH, R.raw.notification_tone, longArrayOf(0, 200, 100, 200)),
            loud(MESSAGES, R.string.ch_messages, NotificationManager.IMPORTANCE_HIGH, R.raw.notification_tone, longArrayOf(0, 150, 100, 150)),
            loud(DELIVERY, R.string.ch_delivery, NotificationManager.IMPORTANCE_HIGH, R.raw.notification_tone, longArrayOf(0, 200, 100, 200)),
            loud(PAYMENTS, R.string.ch_payments, NotificationManager.IMPORTANCE_DEFAULT, R.raw.notification_tone, longArrayOf(0, 200, 100, 200)),
            loud(GENERAL, R.string.ch_general, NotificationManager.IMPORTANCE_DEFAULT, R.raw.notification_tone, longArrayOf(0, 200, 100, 200)),
            NotificationChannel(PROMOTIONS, ctx.getString(R.string.ch_promotions), NotificationManager.IMPORTANCE_LOW),
            NotificationChannel(ALARM_SERVICE, ctx.getString(R.string.ch_alarm_service), NotificationManager.IMPORTANCE_LOW).apply { setSound(null, null) },
        ))
    }

    /** Channel for a backend event type (used when the app builds the notification itself, e.g. foreground). */
    fun forType(type: String?): String = when {
        type == "order.new" || type == "order.reminder" || type == "assignment.offered" || type == "assignment.reminder" -> NEW_ORDERS
        type == "chat.message" -> MESSAGES
        type == "promotion" -> PROMOTIONS
        type != null && (type.startsWith("payment.") || type.startsWith("refund.")) -> PAYMENTS
        type != null && (type.startsWith("assignment.") || type.startsWith("delivery.") || type.startsWith("cash.")) -> DELIVERY
        type != null && type.startsWith("order.") -> ORDER_UPDATES
        else -> GENERAL
    }
}
