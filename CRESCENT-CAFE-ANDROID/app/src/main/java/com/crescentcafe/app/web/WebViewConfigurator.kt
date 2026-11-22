package com.crescentcafe.app.web

import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.Context
import android.net.Uri
import android.os.Environment
import android.webkit.CookieManager
import android.webkit.URLUtil
import android.webkit.WebSettings
import android.webkit.WebView
import android.widget.Toast
import com.crescentcafe.app.BuildConfig
import com.crescentcafe.app.core.UrlDecision
import com.crescentcafe.app.core.UrlPolicy

object WebViewConfigurator {
    @SuppressLint("SetJavaScriptEnabled")
    fun apply(ctx: Context, wv: WebView, policy: UrlPolicy) {
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)       // debug builds only
        with(wv.settings) {
            javaScriptEnabled = true; domStorageEnabled = true           // the Next.js app and its session need both
            allowFileAccess = false; allowContentAccess = false
            @Suppress("DEPRECATION") run { allowFileAccessFromFileURLs = false; allowUniversalAccessFromFileURLs = false }
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            // Razorpay opens wallet / bank windows with window.open. They are created only for the cafe site or a payment page (see CafeWebChromeClient.onCreateWindow).
            setSupportMultipleWindows(true); javaScriptCanOpenWindowsAutomatically = true
            mediaPlaybackRequiresUserGesture = true
            userAgentString = userAgentString + " CrescentCafeApp/" + BuildConfig.VERSION_NAME   // lets the website detect the app
        }
        CookieManager.getInstance().apply { setAcceptCookie(true); setAcceptThirdPartyCookies(wv, true) }   // payment iframes (Razorpay/Cashfree) need 3rd-party cookies
        // NOTE: no addJavascriptInterface anywhere. The only page-to-app channel is FileSaver (origin-restricted message listener, files only).
        FileSaver.install(ctx, wv, BuildConfig.FRONTEND_URL)
        wv.setDownloadListener { url, ua, cd, mime, _ ->
            if (policy.decide(url) != UrlDecision.LOAD_IN_APP || !url.startsWith("https://")) { Toast.makeText(ctx, "This download is not supported in the app.", Toast.LENGTH_SHORT).show(); return@setDownloadListener }
            try {
                val name = URLUtil.guessFileName(url, cd, mime)
                val req = DownloadManager.Request(Uri.parse(url)).setMimeType(mime).addRequestHeader("User-Agent", ua)
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .setDestinationInExternalFilesDir(ctx, Environment.DIRECTORY_DOWNLOADS, name)   // app-scoped: no storage permission needed
                (ctx.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(req)
                Toast.makeText(ctx, "Downloading $name", Toast.LENGTH_SHORT).show()
            } catch (_: Exception) { Toast.makeText(ctx, "Download failed.", Toast.LENGTH_SHORT).show() }
        }
    }
}
