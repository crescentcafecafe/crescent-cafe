package com.crescentcafe.app.web

import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.util.Base64
import android.webkit.WebView
import android.widget.Toast
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import java.io.File
import java.net.URI

/**
 * Lets the cafe's own website save a file it built in the page (invoice PDF, report CSV).
 * A blob: link cannot be given to the system downloader, so the page sends the bytes here.
 *
 * Safety: the channel exists only for the cafe's own https origin (WebViewCompat.addWebMessageListener with an origin
 * allow-list), so payment iframes and other sites cannot call it. It accepts a short list of file types, a size cap and
 * a cleaned file name, and writes only to Downloads/Crescent Cafe. It cannot read anything.
 */
object FileSaver {
    const val CHANNEL = "CrescentFiles"
    const val MAX_BYTES = 15 * 1024 * 1024
    private val allowedMime = setOf("application/pdf", "text/csv", "text/plain", "application/json", "image/png", "image/jpeg",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")

    fun install(ctx: Context, wv: WebView, frontendUrl: String) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
        val origin = originOf(frontendUrl) ?: return
        WebViewCompat.addWebMessageListener(wv, CHANNEL, setOf(origin)) { _, message: WebMessageCompat, _, isMainFrame, _ ->
            if (!isMainFrame) return@addWebMessageListener
            val text = message.data ?: return@addWebMessageListener
            Thread { save(ctx.applicationContext, text) }.start()
        }
    }

    /** "https://host[:port]" with no path, as addWebMessageListener requires. */
    fun originOf(url: String): String? = try {
        val u = URI(url.trim()); val host = u.host
        if (u.scheme != "https" || host == null) null else "https://" + host.lowercase() + (if (u.port != -1) ":" + u.port else "")
    } catch (_: Exception) { null }

    /** Keeps letters, digits, dot, dash, underscore and space. No paths, no hidden files, at most 80 characters. */
    fun cleanName(raw: String): String {
        val cleaned = raw.substringAfterLast('/').substringAfterLast('\\').replace(Regex("[^A-Za-z0-9._ -]"), "_").trim().trimStart('.')
        return cleaned.take(80).ifBlank { "crescent-file" }
    }

    private fun save(ctx: Context, json: String) {
        val main = Handler(Looper.getMainLooper())
        fun toast(t: String) = main.post { Toast.makeText(ctx, t, Toast.LENGTH_LONG).show() }
        try {
            val o = JSONObject(json)
            val mime = o.optString("mime")
            val data = o.optString("data")
            if (mime !in allowedMime) { toast("This file type cannot be saved."); return }
            if (data.length > MAX_BYTES / 3 * 4 + 8) { toast("This file is too large to save."); return }
            val name = cleanName(o.optString("name"))
            val bytes = Base64.decode(data, Base64.DEFAULT)
            if (bytes.size > MAX_BYTES) { toast("This file is too large to save."); return }
            if (Build.VERSION.SDK_INT >= 29) {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, name)
                    put(MediaStore.Downloads.MIME_TYPE, mime)
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Crescent Cafe")
                    put(MediaStore.Downloads.IS_PENDING, 1)
                }
                val resolver = ctx.contentResolver
                val uri: Uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: run { toast("Could not save the file."); return }
                resolver.openOutputStream(uri)?.use { it.write(bytes) } ?: run { toast("Could not save the file."); return }
                val done = ContentValues().apply { put(MediaStore.Downloads.IS_PENDING, 0) }
                resolver.update(uri, done, null, null)
                toast("Saved to Downloads/Crescent Cafe: $name")
            } else {
                // Android 8 and 9: app-private Downloads folder, no storage permission needed.
                val dir = ctx.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: run { toast("Could not save the file."); return }
                File(dir, name).outputStream().use { it.write(bytes) }
                toast("Saved: $name")
            }
        } catch (_: Exception) { toast("Could not save the file.") }
    }
}
