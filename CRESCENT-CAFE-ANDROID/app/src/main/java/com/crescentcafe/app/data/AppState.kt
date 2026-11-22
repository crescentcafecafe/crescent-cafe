package com.crescentcafe.app.data

/** In-memory UI state shared with the push service (same process). */
object AppState {
    @Volatile var foreground = false
    @Volatile var currentPath = "/"
    /** Last access token seen in the WebView. Memory only; used for a best-effort device unregister at logout. */
    @Volatile var lastAccessToken: String? = null
}
