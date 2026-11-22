package com.crescentcafe.app.auth

import android.util.Base64
import android.webkit.WebView
import com.crescentcafe.app.core.Role
import org.json.JSONObject
import org.json.JSONTokener

data class WebSession(val role: Role?, val accessToken: String?) {
    /** Account identity for change detection only (JWT `sub`, NOT verified here; the backend verifies every call). */
    val subject: String? get() = accessToken?.let { jwtClaim(it, "sub") }
    companion object {
        fun jwtClaim(jwt: String, name: String): String? = try {
            val part = jwt.split('.').getOrNull(1) ?: return null
            JSONObject(String(Base64.decode(part, Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP))).optString(name).ifBlank { null }
        } catch (_: Exception) { null }
    }
}

/**
 * Reads the website's own session keys (src/lib/session.ts: cc_access_token, cc_role) from the WebView.
 * No JavaScript interface is exposed to web content; this is one-way native->web evaluateJavascript.
 * Falls back to sessionStorage so it also works before the frontend patch that moves the session to localStorage in-app.
 */
object SessionReader {
    private const val JS = "(function(){try{var g=function(k){return window.localStorage.getItem(k)||window.sessionStorage.getItem(k)};" +
        "return JSON.stringify({a:g('cc_access_token'),r:g('cc_role')})}catch(e){return null}})()"

    fun read(webView: WebView, onResult: (WebSession) -> Unit) {
        webView.evaluateJavascript(JS) { raw ->
            try {
                if (raw == null || raw == "null") return@evaluateJavascript onResult(WebSession(null, null))
                val inner = JSONTokener(raw).nextValue() as? String ?: return@evaluateJavascript onResult(WebSession(null, null))
                val o = JSONObject(inner)
                val token = o.optString("a").takeIf { it.isNotBlank() && it != "null" }
                onResult(WebSession(if (token == null) null else Role.parse(o.optString("r")), token))
            } catch (_: Exception) { onResult(WebSession(null, null)) }
        }
    }
}
