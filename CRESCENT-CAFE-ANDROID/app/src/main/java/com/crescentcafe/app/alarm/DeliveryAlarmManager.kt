package com.crescentcafe.app.alarm

import android.content.Context
import androidx.core.app.NotificationCompat
import com.crescentcafe.app.R
import com.crescentcafe.app.core.OfferEvent
import com.crescentcafe.app.core.PendingOrder
import com.crescentcafe.app.core.PendingOrders
import com.crescentcafe.app.core.Role
import com.crescentcafe.app.data.AppPrefs
import com.crescentcafe.app.notifications.NotificationChannels
import com.crescentcafe.app.notifications.NotificationFactory

/**
 * Rider new-delivery alarm. Mirrors the backend's `assignment.offered` / `assignment.reminder` (start) and
 * `assignment.alarm_stop` / `assignment.cancelled` (stop) pushes, keyed by assignment id, and reuses the same bounded
 * ring service as the admin alarm. The notification has Accept and Reject buttons: they open the app on the offer with the
 * answer pre-selected, and the rider confirms with one tap. The app never answers by itself, because the login token lives
 * only in the website session and is never stored natively.
 */
class DeliveryAlarmManager private constructor(private val ctx: Context) {
    private val prefs = AppPrefs(ctx)
    private val pending = PendingOrders(prefs.pendingOffersBlob)

    private fun persist() { prefs.pendingOffersBlob = pending.serialize() }
    private fun notifId(assignmentId: String) = NotificationFactory.idFor("offer:$assignmentId")
    private fun sync(restart: Boolean = true) = OrderAlarmService.sync(ctx, pending.size(), restart, OrderAlarmService.KIND_RIDER)

    /** Offers older than this are forgotten locally (the backend re-sends reminders for 10 minutes only). */
    private fun prune(now: Long) {
        pending.all().filter { now - it.since > MAX_AGE_MS }.forEach { pending.remove(it.orderId); NotificationFactory.cancel(ctx, notifId(it.orderId)) }
    }

    @Synchronized fun handle(ev: OfferEvent) {
        if (prefs.role != Role.RIDER) return            // never ring for a non-rider session, whatever the payload says
        prune(System.currentTimeMillis())
        when (ev) {
            is OfferEvent.Start -> {
                val isNew = pending.add(ev.offer)
                if (isNew || ev.isReminder) { persist(); show(pending.all().firstOrNull { it.orderId == ev.offer.orderId } ?: ev.offer); sync() }
            }
            is OfferEvent.Stop -> {
                if (pending.remove(ev.assignmentId)) persist()
                NotificationFactory.cancel(ctx, notifId(ev.assignmentId))
                sync()
            }
            OfferEvent.Invalid -> Unit
        }
    }

    @Synchronized fun clearAll() {   // logout / role change
        pending.all().forEach { NotificationFactory.cancel(ctx, notifId(it.orderId)) }
        pending.reconcile(emptyList()); persist(); OrderAlarmService.sync(ctx, 0, true, OrderAlarmService.KIND_RIDER)
    }

    private fun show(o: PendingOrder) {
        val aid = o.orderId
        val text = (if (o.orderNumber.isNotBlank()) "Order ${o.orderNumber}\n" else "") + "Accept or reject this delivery."
        fun act(label: Int, path: String, key: String) = NotificationCompat.Action.Builder(0, ctx.getString(label),
            NotificationFactory.openIntent(ctx, path, NotificationFactory.idFor("$key:$aid"))).build()
        val b = NotificationFactory.builder(ctx, NotificationChannels.NEW_ORDERS, "NEW DELIVERY", text)
            .setPriority(NotificationCompat.PRIORITY_HIGH).setCategory(NotificationCompat.CATEGORY_CALL).setAutoCancel(false).setOnlyAlertOnce(false)
            .setTimeoutAfter(MAX_AGE_MS)
            .setContentIntent(NotificationFactory.openIntent(ctx, "/rider/assignments?offer=$aid", notifId(aid)))
            .addAction(act(R.string.alarm_accept, "/rider/assignments?offer=$aid&do=accept", "offer-accept"))
            .addAction(act(R.string.alarm_reject, "/rider/assignments?offer=$aid&do=reject", "offer-reject"))
            .addAction(NotificationCompat.Action.Builder(0, ctx.getString(R.string.alarm_silence), AlarmActionReceiver.silenceIntent(ctx)).build())
            .setGroup("pending_offers")
        NotificationFactory.post(ctx, notifId(aid), b.build())
    }

    companion object {
        private const val MAX_AGE_MS = 20 * 60 * 1000L
        @Volatile private var inst: DeliveryAlarmManager? = null
        fun get(ctx: Context): DeliveryAlarmManager = inst ?: synchronized(this) { inst ?: DeliveryAlarmManager(ctx.applicationContext).also { inst = it } }
    }
}
