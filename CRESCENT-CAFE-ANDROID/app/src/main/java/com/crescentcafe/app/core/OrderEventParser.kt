package com.crescentcafe.app.core

sealed class AlarmEvent {
    data class Start(val order: PendingOrder, val isReminder: Boolean) : AlarmEvent()
    data class Stop(val orderId: String) : AlarmEvent()
    object Invalid : AlarmEvent()
}

/** Validates backend FCM data (all values arrive as strings: the backend does str(v) on every field). */
object OrderEventParser {
    fun parse(type: String?, data: Map<String, String>, nowMs: Long): AlarmEvent {
        val id = data["order_id"]
        if (!DeepLink.isUuid(id)) return AlarmEvent.Invalid
        return when (type) {
            "order.new", "order.reminder" -> {
                if (data["alarm"] != "start") return AlarmEvent.Invalid
                val number = data["order_number"].orEmpty().take(40)   // order.reminder carries no number: filled in on reconcile
                AlarmEvent.Start(
                    PendingOrder(id!!, number, data["total_paise"]?.toLongOrNull()?.takeIf { it >= 0 }, data["order_type"].orEmpty().take(30),
                        data["table_label"]?.takeIf { it != "None" && it.isNotBlank() }?.take(40),
                        data["customer_name"]?.takeIf { it != "None" && it.isNotBlank() }?.take(80), nowMs),
                    isReminder = type == "order.reminder")
            }
            "order.alarm_stop" -> if (data["alarm"] == "stop") AlarmEvent.Stop(id!!) else AlarmEvent.Invalid
            else -> AlarmEvent.Invalid
        }
    }
}
