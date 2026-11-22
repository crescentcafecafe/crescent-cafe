package com.crescentcafe.app.core

/**
 * Tracks whether the customer is in the middle of paying, so bank pages (3-D Secure / OTP / net banking) can open inside the app.
 * A payment starts when the WebView reaches a Razorpay / Cashfree page (or opens their popup) and ends when it is back on the cafe website
 * (Razorpay's redirect lands on the API and then on the website). It also ends by itself after [maxAgeMs] so a forgotten payment page
 * cannot keep the relaxed rule on forever. Pure Kotlin, unit-tested on the JVM.
 */
class PaymentFlow(private val policy: UrlPolicy, private val maxAgeMs: Long = 20 * 60 * 1000L, private val clock: () -> Long = System::currentTimeMillis) {
    private var startedAt: Long = -1L

    /** True while a payment is in progress. */
    val active: Boolean get() = startedAt >= 0 && clock() - startedAt <= maxAgeMs

    /** Call for every top-level page the WebView loads. */
    fun observe(url: String) {
        when {
            policy.isPaymentProviderUrl(url) -> if (!active) startedAt = clock()
            policy.isFrontendUrl(url) -> startedAt = -1L
        }
    }

    /** A popup opened by checkout.js counts as a payment even if the main page never navigated. */
    fun startFromPopup() { startedAt = clock() }

    fun reset() { startedAt = -1L }
}
