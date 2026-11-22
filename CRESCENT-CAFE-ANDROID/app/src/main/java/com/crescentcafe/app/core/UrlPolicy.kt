package com.crescentcafe.app.core

import java.net.URI

/** Decides what the WebView may do with a URL. Pure Kotlin so it can be unit-tested on the JVM. */
enum class UrlDecision { LOAD_IN_APP, OPEN_EXTERNAL, OPEN_PAYMENT_APP, NATIVE_GOOGLE_SIGNIN, WRONG_APP, BLOCK }

/**
 * One codebase builds three apps (customer, admin, rider). [appRole] decides which part of the website each app may show:
 * the customer app never opens /admin or /rider, the admin app only /admin (and the table kiosk), the rider app only /rider.
 * Anything else on the cafe's own website is [UrlDecision.WRONG_APP] and the app sends the user back to its own home page.
 */
class UrlPolicy(frontendUrl: String, apiUrl: String, appRole: String = "customer") {
    private val frontendBase = frontendUrl.trim().trimEnd('/')
    private val role = appRole.lowercase()
    /** Where this app starts and where wrong-app links are sent. */
    val homePath: String = when (role) { "admin" -> "/admin"; "rider" -> "/rider"; else -> "/" }
    val homeUrl: String get() = frontendBase + homePath
    private val allowedPrefixes: List<String>? = when (role) { "admin" -> listOf("/admin", "/kiosk"); "rider" -> listOf("/rider"); else -> null }
    private val deniedPrefixes: List<String> = if (role == "customer") listOf("/admin", "/rider") else emptyList()
    private val frontendHost = hostOf(frontendUrl)
    private val apiHost = hostOf(apiUrl)

    /** Providers whose hosted checkout/sign-in pages must render inside the WebView (https only). */
    private val inAppProviderSuffixes = listOf("razorpay.com", "cashfree.com", "accounts.google.com")
    private val externalSchemes = setOf("tel", "mailto", "sms", "geo", "whatsapp")
    private val paymentSchemes = setOf("upi", "intent", "phonepe", "paytmmp", "tez", "gpay", "credpay")
    private val externalHttpsHosts = setOf("wa.me", "api.whatsapp.com", "maps.google.com", "www.google.com", "maps.app.goo.gl", "goo.gl")

    /**
     * @param inPaymentFlow true while the customer is paying (see [PaymentFlow]). Card OTP / net-banking pages live on the BANK's own domain,
     * which this app cannot know in advance, so during a payment any other https page stays inside the app instead of being thrown to Chrome
     * (Chrome has no login and no way back to the app, so the payment would never finish).
     */
    fun decide(url: String, inPaymentFlow: Boolean = false): UrlDecision {
        val uri = try { URI(url.trim()) } catch (_: Exception) { return UrlDecision.BLOCK }
        val scheme = uri.scheme?.lowercase() ?: return UrlDecision.BLOCK
        // The login page navigates here to ask the app for native Google sign-in. Anything else on this scheme is blocked.
        if (scheme == NATIVE_SCHEME) return if (uri.host?.lowercase() == NATIVE_GOOGLE_HOST && (uri.path.isNullOrEmpty() || uri.path == "/")) UrlDecision.NATIVE_GOOGLE_SIGNIN else UrlDecision.BLOCK
        if (scheme in externalSchemes) return UrlDecision.OPEN_EXTERNAL
        if (scheme in paymentSchemes) return UrlDecision.OPEN_PAYMENT_APP
        if (scheme != "https") return UrlDecision.BLOCK          // http, file, content, javascript, data ... never loaded
        val host = uri.host?.lowercase() ?: return UrlDecision.BLOCK
        if (host == frontendHost) return if (allowsPath(uri.rawPath)) UrlDecision.LOAD_IN_APP else UrlDecision.WRONG_APP
        if (host == apiHost) return UrlDecision.LOAD_IN_APP        // e.g. media/uploads served by the API
        if (inAppProviderSuffixes.any { host == it || host.endsWith(".$it") }) return UrlDecision.LOAD_IN_APP
        if (host in externalHttpsHosts) return UrlDecision.OPEN_EXTERNAL
        if (inPaymentFlow) return UrlDecision.LOAD_IN_APP           // bank 3-D Secure / OTP / net-banking page, https only (checked above)
        return UrlDecision.OPEN_EXTERNAL                            // any other site opens in the user's browser, never in our WebView
    }

    private fun under(path: String, prefix: String) = path == prefix || path.startsWith("$prefix/")

    /** True when this app is allowed to show [path] of the cafe website. */
    fun allowsPath(path: String?): Boolean {
        val p = (path ?: "").substringBefore('?').ifEmpty { "/" }.lowercase()
        if (deniedPrefixes.any { under(p, it) }) return false
        val allowed = allowedPrefixes ?: return true
        return allowed.any { under(p, it) }
    }

    /** True for Razorpay / Cashfree hosted pages (the start of a payment). */
    fun isPaymentProviderUrl(url: String): Boolean { val h = hostOf(url); return h.isNotEmpty() && inAppProviderSuffixes.filter { it != "accounts.google.com" }.any { h == it || h.endsWith(".$it") } }

    /** True for the cafe website itself (where a payment ends). */
    fun isFrontendUrl(url: String): Boolean = hostOf(url) == frontendHost && frontendHost.isNotEmpty()

    /** A page may open a popup window (Razorpay wallet / bank windows) only when it is the cafe website or a payment provider page. */
    fun mayOpenPopupFrom(openerUrl: String?): Boolean = openerUrl != null && openerUrl.startsWith("https://") && (isFrontendUrl(openerUrl) || isPaymentProviderUrl(openerUrl))

    /** Camera / geolocation may only be granted to the cafe's own origin. */
    fun isFirstPartyOrigin(origin: String): Boolean = hostOf(origin) == frontendHost && origin.startsWith("https://")

    companion object {
        const val NATIVE_SCHEME = "crescentcafe"
        const val NATIVE_GOOGLE_HOST = "google-signin"
        fun hostOf(url: String): String = try { URI(url.trim()).host?.lowercase() ?: "" } catch (_: Exception) { "" }
    }
}
