package com.crescentcafe.app.notifications

import androidx.core.app.NotificationCompat
import com.crescentcafe.app.alarm.DeliveryAlarmManager
import com.crescentcafe.app.alarm.OrderAlarmManager
import com.crescentcafe.app.core.AlarmEvent
import com.crescentcafe.app.core.DedupeCache
import com.crescentcafe.app.core.DeliveryOfferParser
import com.crescentcafe.app.core.DeepLink
import com.crescentcafe.app.core.OrderEventParser
import com.crescentcafe.app.core.Role
import com.crescentcafe.app.data.AppPrefs
import com.crescentcafe.app.data.AppState
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/**
 * Receives pushes from the existing backend (Firebase Admin SDK). The backend sends:
 *  - DATA-ONLY high-priority messages for order.new / order.alarm_stop / order.reminder (-> OrderAlarmManager)
 *    and for assignment.offered / assignment.reminder / assignment.alarm_stop (-> DeliveryAlarmManager, rider app)
 *  - NOTIFICATION messages for everything else. While the app is in the background the system shows these itself
 *    (onMessageReceived is not called); in the foreground we build the notification here.
 * Payloads are untrusted input: every field is validated, URLs from the payload are never used.
 */
class CafeMessagingService : FirebaseMessagingService() {

    override fun onNewToken(token: String) { DeviceRegistrar(this).onNewToken(token) }

    override fun onMessageReceived(msg: RemoteMessage) {
        val prefs = AppPrefs(this)
        val role = prefs.role ?: return                       // signed out on this phone: drop everything
        val data = msg.data
        val type = data["type"]

        val eventId = data["event_id"]
        if (!eventId.isNullOrBlank()) {                       // FCM can redeliver: handle each backend event once
            val cache = synchronized(DEDUPE_LOCK) { DedupeCache(200, prefs.dedupeBlob) }
            val first = synchronized(DEDUPE_LOCK) { cache.firstTime("ev:$eventId").also { if (it) prefs.dedupeBlob = cache.serialize() } }
            if (!first) return
        }

        if (type == "order.new" || type == "order.reminder" || type == "order.alarm_stop") {
            if (role == Role.ADMIN) OrderAlarmManager.get(this).handle(OrderEventParser.parse(type, data, System.currentTimeMillis()))
            return
        }
        if (type != null && type in DeliveryOfferParser.TYPES) {       // rider delivery-offer alarm
            if (role == Role.RIDER) DeliveryAlarmManager.get(this).handle(DeliveryOfferParser.parse(type, data, System.currentTimeMillis()))
            if (type != "assignment.cancelled") return                 // a cancellation also stops the alarm, then shows below
        }
        if (!allowedFor(role, type)) return
        showGeneric(prefs, role, type, data, msg)
    }

    /** Defence in depth: the backend only targets the right account, but never show admin-only events to other roles. */
    private fun allowedFor(role: Role, type: String?): Boolean = when {
        type == null -> true
        type in ADMIN_ONLY -> role == Role.ADMIN
        type.startsWith("assignment.") -> role == Role.RIDER || role == Role.ADMIN
        else -> true
    }

    private fun showGeneric(prefs: AppPrefs, role: Role, type: String?, data: Map<String, String>, msg: RemoteMessage) {
        val title = (msg.notification?.title ?: data["title"] ?: "Crescent Cafe").take(80)
        val body = (msg.notification?.body ?: data["body"] ?: "You have an update.").take(200)
        val isChat = type == "chat.message"
        val onChatPage = AppState.currentPath.contains("chat", true) || AppState.currentPath.startsWith("/support")
        if (isChat && AppState.foreground && onChatPage) return   // user is already looking at the chat
        val path = DeepLink.pathFor(role, type, data)
        val channel = NotificationChannels.forType(type)
        val key = data["event_id"] ?: (type + ":" + (data["order_id"] ?: data["conversation_id"] ?: System.currentTimeMillis()))
        val id = NotificationFactory.idFor("n:$key")
        var b = NotificationFactory.builder(this, channel, title, body).setContentIntent(NotificationFactory.openIntent(this, path, id))
        if (isChat) {
            val conv = data["conversation_id"]?.takeIf { DeepLink.isUuid(it) }
            if (conv != null) b.setGroup("conv:$conv")           // one stack per conversation
            b = NotificationFactory.withPrivacy(this, b, channel, "New message", "Open Crescent Cafe to read it.", prefs.showPreviews)
        }
        NotificationFactory.post(this, id, b.setPriority(NotificationCompat.PRIORITY_HIGH).build())
    }

    companion object {
        private val DEDUPE_LOCK = Any()
        private val ADMIN_ONLY = setOf("order.cancelled_by_customer", "payment.mismatch", "payment.late", "refund.failed", "payment.reversed")
    }
}
