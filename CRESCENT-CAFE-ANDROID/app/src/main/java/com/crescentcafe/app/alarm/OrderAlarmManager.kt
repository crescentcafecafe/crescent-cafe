package com.crescentcafe.app.alarm

import android.content.Context
import androidx.core.app.NotificationCompat
import com.crescentcafe.app.core.AlarmEvent
import com.crescentcafe.app.core.DeepLink
import com.crescentcafe.app.core.Money
import com.crescentcafe.app.core.PendingOrder
import com.crescentcafe.app.core.PendingOrders
import com.crescentcafe.app.core.Role
import com.crescentcafe.app.data.AppPrefs
import com.crescentcafe.app.notifications.NotificationChannels
import com.crescentcafe.app.notifications.NotificationFactory
import org.json.JSONArray

/**
 * Admin new-order alarm. The backend stays the source of truth: this class only mirrors `order.new` / `order.alarm_stop`
 * pushes and re-syncs from GET /api/v1/admin/orders/pending. State is keyed by order id, so accepting order A
 * removes only A while B keeps alerting.
 */
class OrderAlarmManager private constructor(private val ctx: Context) {
    private val prefs = AppPrefs(ctx)
    private val pending: PendingOrders = PendingOrders(prefs.pendingOrdersBlob)

    private fun persist() { prefs.pendingOrdersBlob = pending.serialize() }
    private fun notifId(orderId: String) = NotificationFactory.idFor("order:$orderId")

    @Synchronized fun handle(ev: AlarmEvent) {
        if (prefs.role != Role.ADMIN) return           // never ring for a non-admin session, whatever the payload says
        when (ev) {
            is AlarmEvent.Start -> {
                val isNew = pending.add(ev.order)
                if (isNew || ev.isReminder) { persist(); show(pending.all().firstOrNull { it.orderId == ev.order.orderId } ?: ev.order); OrderAlarmService.sync(ctx, pending.size()) }
            }
            is AlarmEvent.Stop -> {
                if (pending.remove(ev.orderId)) persist()
                NotificationFactory.cancel(ctx, notifId(ev.orderId))   // only THIS order's notification
                OrderAlarmService.sync(ctx, pending.size())            // service keeps ringing while others remain
            }
            AlarmEvent.Invalid -> Unit
        }
    }

    /** Replace local state with the backend's list of orders awaiting a decision. Call off the main thread. */
    @Synchronized fun reconcile(json: String) {
        if (prefs.role != Role.ADMIN) return
        val list = try {
            val arr = JSONArray(json)
            (0 until arr.length()).mapNotNull { i ->
                val o = arr.optJSONObject(i) ?: return@mapNotNull null
                val id = o.optString("id"); if (!DeepLink.isUuid(id)) return@mapNotNull null
                PendingOrder(id, o.optString("order_number"), if (o.has("total_paise") && !o.isNull("total_paise")) o.optLong("total_paise") else null,
                    o.optString("order_type"), o.optString("table_label").takeIf { it.isNotBlank() && it != "null" }, o.optString("customer_name").takeIf { it.isNotBlank() && it != "null" }, System.currentTimeMillis())
            }
        } catch (_: Exception) { return }   // malformed response: keep current state rather than wipe alarms
        val (removed, added) = pending.reconcile(list)
        persist()
        removed.forEach { NotificationFactory.cancel(ctx, notifId(it)) }
        added.forEach { show(it) }
        OrderAlarmService.sync(ctx, pending.size(), restartSound = added.isNotEmpty())
    }

    @Synchronized fun clearAll() {   // logout / role change
        pending.all().forEach { NotificationFactory.cancel(ctx, notifId(it.orderId)) }
        pending.reconcile(emptyList()); persist(); OrderAlarmService.sync(ctx, 0)
    }

    fun pendingCount() = pending.size()

    private fun show(o: PendingOrder) {
        val lines = buildList {
            add(if (o.orderNumber.isNotBlank()) "Order: ${o.orderNumber}" else "An order is waiting")
            o.totalPaise?.let { add("Amount: ${Money.rupees(it)}") }
            o.table?.let { add("Table: $it") }
            o.customer?.let { add("Customer: $it") }
            add("Tap to view order.")
        }
        val text = lines.joinToString("\n")
        val silence = androidx.core.app.NotificationCompat.Action.Builder(0, ctx.getString(com.crescentcafe.app.R.string.alarm_silence), AlarmActionReceiver.silenceIntent(ctx)).build()
        val b = NotificationFactory.builder(ctx, NotificationChannels.NEW_ORDERS, "NEW ORDER RECEIVED", text)
            .setPriority(NotificationCompat.PRIORITY_HIGH).setCategory(NotificationCompat.CATEGORY_EVENT).setAutoCancel(false).setOnlyAlertOnce(false)
            .setContentIntent(NotificationFactory.openIntent(ctx, "/admin/orders", notifId(o.orderId))).addAction(silence)
            .setGroup("pending_orders")
        NotificationFactory.post(ctx, notifId(o.orderId), b.build())
    }

    companion object {
        @Volatile private var inst: OrderAlarmManager? = null
        fun get(ctx: Context): OrderAlarmManager = inst ?: synchronized(this) { inst ?: OrderAlarmManager(ctx.applicationContext).also { inst = it } }
    }
}
