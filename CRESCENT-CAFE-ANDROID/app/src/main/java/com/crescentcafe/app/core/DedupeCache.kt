package com.crescentcafe.app.core

/** Bounded, insertion-ordered "have I already handled this event" set. Serialises to a plain string for SharedPreferences. */
class DedupeCache(private val capacity: Int = 200, initial: String = "") {
    private val keys = LinkedHashSet<String>()
    init { initial.split('\n').filter { it.isNotBlank() }.takeLast(capacity).forEach { keys.add(it) } }

    /** @return true if the key is new (caller should handle the event), false if it is a duplicate. */
    @Synchronized fun firstTime(key: String): Boolean {
        if (key.isBlank()) return true
        if (!keys.add(key)) return false
        while (keys.size > capacity) keys.remove(keys.first())
        return true
    }
    @Synchronized fun serialize(): String = keys.joinToString("\n")
}
