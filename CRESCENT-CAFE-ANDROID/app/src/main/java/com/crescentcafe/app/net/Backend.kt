package com.crescentcafe.app.net

import com.crescentcafe.app.BuildConfig
import java.net.HttpURLConnection
import java.net.URL

data class HttpResult(val code: Int, val body: String) { val ok get() = code in 200..299 }

/** Minimal HTTPS client for the few native calls. Always blocking: call from a background thread. */
object Backend {
    private const val TIMEOUT_MS = 15_000
    private fun base() = BuildConfig.API_URL.trimEnd('/') + "/api/v1"

    fun request(method: String, path: String, accessToken: String, jsonBody: String? = null): HttpResult {
        return try {
            val c = URL(base() + path).openConnection() as HttpURLConnection
            if (c.url.protocol != "https") return HttpResult(-1, "non-https blocked")
            c.requestMethod = method; c.connectTimeout = TIMEOUT_MS; c.readTimeout = TIMEOUT_MS
            c.setRequestProperty("Authorization", "Bearer $accessToken"); c.setRequestProperty("Accept", "application/json")
            if (jsonBody != null) { c.doOutput = true; c.setRequestProperty("Content-Type", "application/json"); c.outputStream.use { it.write(jsonBody.toByteArray()) } }
            val code = c.responseCode
            val stream = if (code in 200..299) c.inputStream else c.errorStream
            HttpResult(code, stream?.bufferedReader()?.use { it.readText() }.orEmpty().take(200_000))
        } catch (e: Exception) { HttpResult(-1, e.javaClass.simpleName) }   // never log tokens or bodies
    }
}
