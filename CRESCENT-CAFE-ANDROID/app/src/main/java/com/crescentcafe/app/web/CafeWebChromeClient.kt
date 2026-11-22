package com.crescentcafe.app.web

import android.Manifest
import android.app.Activity
import android.annotation.SuppressLint
import android.app.Dialog
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Environment
import android.os.Message
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.crescentcafe.app.core.PaymentFlow
import com.crescentcafe.app.util.PermissionGate
import com.crescentcafe.app.core.UrlDecision
import com.crescentcafe.app.core.UrlPolicy
import java.io.File

/** Camera (QR), geolocation (rider tracking) and file upload, granted ONLY to the cafe's own https origin. Must be constructed in onCreate. */
class CafeWebChromeClient(
    private val activity: AppCompatActivity,
    private val policy: UrlPolicy,
    private val paymentFlow: PaymentFlow,
    private val onProgress: (Int) -> Unit,
) : WebChromeClient() {

    private var pendingWebPermission: PermissionRequest? = null
    private var pendingGeo: Pair<String, GeolocationPermissions.Callback>? = null
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var cameraUri: Uri? = null

    private val cameraPerm = activity.registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        val req = pendingWebPermission; pendingWebPermission = null
        if (req != null) { if (granted) req.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) else req.deny() }
    }
    private val locationPerm = activity.registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { r ->
        val g = pendingGeo; pendingGeo = null
        if (g != null) g.second.invoke(g.first, r.values.any { it }, false)
        if (r.values.any { it }) PermissionGate.ensureLocationOn(activity)
    }
    private val chooser = activity.registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { res ->
        val cb = fileCallback; fileCallback = null
        if (cb == null) return@registerForActivityResult
        val picked: Array<Uri>? = if (res.resultCode != Activity.RESULT_OK) null
            else FileChooserParams.parseResult(res.resultCode, res.data) ?: cameraUri?.let { arrayOf(it) }
        cb.onReceiveValue(picked?.filter { acceptable(it) }?.toTypedArray()?.takeIf { it.isNotEmpty() })
        cameraUri = null
    }

    override fun onProgressChanged(view: WebView, newProgress: Int) = onProgress(newProgress)

    // ---- popup windows (Razorpay wallet / bank / 3-D Secure windows opened with window.open) ----
    /** Shown in a full-screen dialog on top of the app. Only the cafe website or a payment page may open one; the popup is https-only,
     *  has no JavaScript bridge to the app, and closes itself when the page calls window.close(). */
    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreateWindow(view: WebView, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message): Boolean {
        if (!policy.mayOpenPopupFrom(view.url)) return false
        val transport = resultMsg.obj as? WebView.WebViewTransport ?: return false
        val popup = WebView(activity)
        with(popup.settings) {
            javaScriptEnabled = true; domStorageEnabled = true
            allowFileAccess = false; allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setSupportMultipleWindows(false); javaScriptCanOpenWindowsAutomatically = false
            userAgentString = userAgentString + " CrescentCafeApp/popup"
        }
        CookieManager.getInstance().setAcceptThirdPartyCookies(popup, true)
        val dialog = Dialog(activity, android.R.style.Theme_DeviceDefault_NoActionBar)
        dialog.setContentView(popup, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        popup.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView, request: WebResourceRequest): Boolean {
                val url = request.url.toString()
                return when (policy.decide(url, inPaymentFlow = true)) {
                    UrlDecision.LOAD_IN_APP -> false
                    UrlDecision.OPEN_PAYMENT_APP -> { PaymentIntents.open(activity, url); true }
                    else -> true            // no browser, no sign-in, no other app areas from inside a popup
                }
            }
            override fun onPageStarted(v: WebView, url: String?, favicon: android.graphics.Bitmap?) {
                // The very first load of a popup is not passed to shouldOverrideUrlLoading, so check it here: https only.
                if (url != null && !url.startsWith("https://") && !url.startsWith("about:")) { v.stopLoading(); dialog.dismiss() }
            }
        }
        popup.webChromeClient = object : WebChromeClient() {
            override fun onCloseWindow(window: WebView) { dialog.dismiss() }
            override fun onCreateWindow(v: WebView, d: Boolean, g: Boolean, m: Message): Boolean = false
        }
        dialog.setOnDismissListener { popup.stopLoading(); popup.webViewClient = WebViewClient(); (popup.parent as? ViewGroup)?.removeView(popup); popup.destroy() }
        paymentFlow.startFromPopup()
        transport.webView = popup
        resultMsg.sendToTarget()
        dialog.show()
        return true
    }

    // ---- camera (ZXing QR scanner uses getUserMedia video) ----
    override fun onPermissionRequest(request: PermissionRequest) {
        val origin = request.origin.toString()
        val wantsVideo = PermissionRequest.RESOURCE_VIDEO_CAPTURE in request.resources
        if (!policy.isFirstPartyOrigin(origin) || !wantsVideo) { request.deny(); return }   // no mic, no third-party origins
        if (ContextCompat.checkSelfPermission(activity, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) request.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))
        else { pendingWebPermission?.deny(); pendingWebPermission = request; cameraPerm.launch(Manifest.permission.CAMERA) }
    }

    // ---- geolocation (rider live location, delivery address picker) ----
    override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
        if (!policy.isFirstPartyOrigin(origin)) { callback.invoke(origin, false, false); return }
        val fine = ContextCompat.checkSelfPermission(activity, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(activity, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (fine || coarse) { callback.invoke(origin, true, false); PermissionGate.ensureLocationOn(activity) }    // not retained: Android permission is the persistent consent
        else { pendingGeo = origin to callback; locationPerm.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) }
    }

    // ---- file upload: gallery / files / camera photo ----
    override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
        fileCallback?.onReceiveValue(null); fileCallback = callback
        val content = params.createIntent()
        val extra = mutableListOf<Intent>()
        val wantsImage = params.acceptTypes.isEmpty() || params.acceptTypes.any { it.isBlank() || it.startsWith("image") }
        if (wantsImage && ContextCompat.checkSelfPermission(activity, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            try {
                val dir = File(activity.cacheDir, "camera").apply { mkdirs() }
                val f = File.createTempFile("photo_", ".jpg", dir)
                cameraUri = FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", f)
                extra += Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, cameraUri).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
            } catch (_: Exception) { cameraUri = null }
        }
        val pick = Intent.createChooser(content, "Choose a file").putExtra(Intent.EXTRA_INITIAL_INTENTS, extra.toTypedArray())
        return try { chooser.launch(pick); true } catch (_: Exception) { fileCallback = null; callback.onReceiveValue(null); false }
    }

    /** Only images and PDFs up to 15 MB are handed to the website; anything else is dropped. */
    private fun acceptable(uri: Uri): Boolean {
        val type = activity.contentResolver.getType(uri)?.lowercase() ?: return false
        val okType = type.startsWith("image/") && type != "image/svg+xml" || type == "application/pdf"
        if (!okType) { Toast.makeText(activity, "Only images and PDF files can be uploaded.", Toast.LENGTH_SHORT).show(); return false }
        val size = try { activity.contentResolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)?.use { if (it.moveToFirst()) it.getLong(0) else -1L } ?: -1L } catch (_: Exception) { -1L }
        if (size > 15L * 1024 * 1024) { Toast.makeText(activity, "File is larger than 15 MB.", Toast.LENGTH_SHORT).show(); return false }
        return true
    }
}
