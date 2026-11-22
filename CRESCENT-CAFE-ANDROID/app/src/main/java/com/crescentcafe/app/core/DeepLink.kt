package com.crescentcafe.app.core

enum class Role { CUSTOMER, ADMIN, RIDER;
    companion object { fun parse(v: String?): Role? = when (v?.lowercase()) { "customer" -> CUSTOMER; "admin" -> ADMIN; "rider" -> RIDER; else -> null } }
}

/**
 * Maps a notification to a website path. The server-supplied payload is NEVER used as a URL: we build the path
 * ourselves from the event type + role and only interpolate identifiers that pass a strict UUID check.
 * Routes were taken from the real Next.js app (the pages under src/app).
 */
object DeepLink {
    private val UUID_RE = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
    // A path, optionally followed by the ONLY query the app ever builds: ?offer=<assignment id>[&do=accept|reject]
    private val SAFE_PATH = Regex("^/[A-Za-z0-9/_-]{0,120}(\\?offer=[0-9a-fA-F-]{36}(&do=(accept|reject))?)?$")

    fun isUuid(v: String?): Boolean = v != null && UUID_RE.matches(v)
    fun isSafePath(p: String?): Boolean = p != null && SAFE_PATH.matches(p) && !p.contains("//") &&
        (!p.contains('?') || UUID_RE.matches(p.substringAfter("offer=").substringBefore('&')))

    fun pathFor(role: Role, type: String?, data: Map<String, String>): String {
        val orderId = data["order_id"]?.takeIf { isUuid(it) }
        val assignmentId = data["assignment_id"]?.takeIf { isUuid(it) }
        return when (role) {
            Role.ADMIN -> when {
                type == "chat.message" -> "/admin/chat"
                type != null && type.startsWith("payment.") -> "/admin/payments"
                type != null && (type.startsWith("assignment.") || type == "delivery.completed") -> "/admin/riders"
                type == "promotion" -> "/admin/notifications"
                else -> "/admin/orders"   // order.new, order.reminder, order.status_changed ...
            }
            Role.RIDER -> when {
                type == "chat.message" -> "/rider/chat"
                (type == "assignment.offered" || type == "assignment.reminder") && assignmentId != null -> "/rider/assignments?offer=$assignmentId"
                else -> "/rider/assignments"
            }
            Role.CUSTOMER -> when {
                type == "chat.message" -> "/support"
                type == "promotion" -> "/offers"
                orderId != null -> "/orders/$orderId"
                else -> "/orders"
            }
        }
    }
}
