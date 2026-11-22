package com.crescentcafe.app.web

import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.crescentcafe.app.core.PaymentFlow
import com.crescentcafe.app.core.UrlDecision
import com.crescentcafe.app.core.UrlPolicy
import com.crescentcafe.app.data.AppState

class CafeWebViewClient(
    private val activity: AppCompatActivity,
    private val policy: UrlPolicy,
    private val paymentFlow: PaymentFlow,
    private val onLoading: (Boolean) -> Unit,
    private val onMainFrameError: () -> Unit,
    private val onMainFrameOk: () -> Unit,
    private val onNativeGoogle: () -> Unit,
) : WebViewClient() {
    private var failed = false

    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
        val url = request.url.toString()
        val mainFrame = request.isForMainFrame
        if (mainFrame) paymentFlow.observe(url)
        return when (policy.decide(url, paymentFlow.active)) {
            UrlDecision.LOAD_IN_APP -> false
            // A page inside an iframe (Razorpay's checkout frame going to a bank page, for example) must stay where it is.
            // Only a top-level navigation may leave the app for the browser.
            UrlDecision.OPEN_EXTERNAL -> if (!mainFrame && url.startsWith("https://")) false else if (mainFrame) { openExternal(Intent(Intent.ACTION_VIEW, request.url)); true } else true
            UrlDecision.OPEN_PAYMENT_APP -> { PaymentIntents.open(activity, url); true }
            // Only a top-level navigation from our own page may start native Google sign-in (never an iframe).
            UrlDecision.NATIVE_GOOGLE_SIGNIN -> { if (mainFrame) onNativeGoogle(); true }
            // A link into another app's area (e.g. /admin inside the customer app): go to this app's own home instead.
            UrlDecision.WRONG_APP -> { if (mainFrame) view.loadUrl(policy.homeUrl); true }
            UrlDecision.BLOCK -> true
        }
    }

    private fun openExternal(i: Intent) { try { activity.startActivity(i) } catch (_: ActivityNotFoundException) { Toast.makeText(activity, "No app can open this link.", Toast.LENGTH_SHORT).show() } }

    override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) { failed = false; onLoading(true); if (url != null) paymentFlow.observe(url) }
    override fun onPageFinished(view: WebView, url: String?) {
        onLoading(false)
        if (url != null) { val u = Uri.parse(url); if (policy.isFirstPartyOrigin("${u.scheme}://${u.host}")) AppState.currentPath = u.path ?: "/" }
        if (!failed) onMainFrameOk()
    }
    override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
        if (request.isForMainFrame) { failed = true; onMainFrameError() }   // never leave a blank page
    }
    // SSL errors use the default behaviour (cancel). We never call handler.proceed().

    override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean { activity.recreate(); return true }
}
