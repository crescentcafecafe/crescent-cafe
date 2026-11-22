package com.crescentcafe.app.core

/** One admin order that is waiting for an accept/reject decision. All fields come from the backend `order.new` payload. */
data class PendingOrder(val orderId: String, val orderNumber: String, val totalPaise: Long?, val orderType: String, val table: String?, val customer: String?, val since: Long)

/**
 * Registry of pending orders keyed by order id. Accepting order A removes ONLY A; B keeps ringing.
 * The registry is persisted by the caller (serialize/deserialize) so a process restart does not lose or invent alarms.
 */
class PendingOrders(initial: String = "") {
    private val map = LinkedHashMap<String, PendingOrder>()
    init { initial.split('\n').mapNotNull(::decode).forEach { map[it.orderId] = it } }

    @Synchronized fun add(o: PendingOrder): Boolean { val isNew = !map.containsKey(o.orderId); if (isNew) map[o.orderId] = o; return isNew }
    @Synchronized fun remove(orderId: String): Boolean = map.remove(orderId) != null
    @Synchronized fun contains(orderId: String) = map.containsKey(orderId)
    @Synchronized fun all(): List<PendingOrder> = map.values.toList()
    @Synchronized fun isEmpty() = map.isEmpty()
    @Synchronized fun size() = map.size

    /** Reconcile against the backend's authoritative list. Returns (removedIds, addedOrders). */
    @Synchronized fun reconcile(authoritative: List<PendingOrder>): Pair<List<String>, List<PendingOrder>> {
        val ids = authoritative.map { it.orderId }.toSet()
        val removed = map.keys.filter { it !in ids }
        removed.forEach { map.remove(it) }
        val added = authoritative.filter { it.orderId !in map }
        added.forEach { map[it.orderId] = it }
        return removed to added
    }

    @Synchronized fun serialize(): String = map.values.joinToString("\n") { encode(it) }

    private fun clean(s: String?) = (s ?: "").replace(Regex("[\\u0000-\\u001F]"), " ")
    private fun encode(o: PendingOrder) = listOf(o.orderId, o.orderNumber, o.totalPaise?.toString() ?: "", o.orderType, o.table ?: "", o.customer ?: "", o.since.toString()).joinToString("\u001F") { clean(it) }
    private fun decode(line: String): PendingOrder? {
        val p = line.split('\u001F'); if (p.size != 7 || p[0].isBlank()) return null
        return PendingOrder(p[0], p[1], p[2].toLongOrNull(), p[3], p[4].ifBlank { null }, p[5].ifBlank { null }, p[6].toLongOrNull() ?: 0L)
    }
}
