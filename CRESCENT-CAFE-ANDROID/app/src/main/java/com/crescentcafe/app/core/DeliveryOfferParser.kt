package com.crescentcafe.app.core

sealed class OfferEvent {
    /** A delivery offer is waiting for the rider's answer. [offer] reuses PendingOrder: orderId holds the ASSIGNMENT id. */
    data class Start(val offer: PendingOrder, val isReminder: Boolean) : OfferEvent()
    data class Stop(val assignmentId: String) : OfferEvent()
    object Invalid : OfferEvent()
}

/** Validates the backend's rider-alarm push data (all values are strings). Same defensive style as [OrderEventParser]. */
object DeliveryOfferParser {
    /** Events that start, re-arm or stop the rider alarm. assignment.cancelled also stops it (and is shown as a normal notification). */
    val TYPES = setOf("assignment.offered", "assignment.reminder", "assignment.alarm_stop", "assignment.cancelled")

    fun parse(type: String?, data: Map<String, String>, nowMs: Long): OfferEvent {
        val aid = data["assignment_id"]
        if (!DeepLink.isUuid(aid)) return OfferEvent.Invalid
        return when (type) {
            "assignment.offered", "assignment.reminder" -> {
                if (data["alarm"] != "start") return OfferEvent.Invalid
                OfferEvent.Start(PendingOrder(aid!!, data["order_number"].orEmpty().take(40), null, "delivery", null, null, nowMs), isReminder = type == "assignment.reminder")
            }
            "assignment.alarm_stop", "assignment.cancelled" -> if (data["alarm"] == "stop") OfferEvent.Stop(aid!!) else OfferEvent.Invalid
            else -> OfferEvent.Invalid
        }
    }
}
