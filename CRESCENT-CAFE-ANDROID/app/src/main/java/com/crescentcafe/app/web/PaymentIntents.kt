package com.crescentcafe.app.web

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast

/** Opens `intent:` / `upi:` links from payment pages after stripping anything that could target a non-browsable component. */
object PaymentIntents {
    fun open(ctx: Context, url: String) {
        try {
            val i = if (url.startsWith("intent:")) Intent.parseUri(url, Intent.URI_INTENT_SCHEME) else Intent(Intent.ACTION_VIEW, Uri.parse(url))
            i.addCategory(Intent.CATEGORY_BROWSABLE); i.component = null; i.selector = null
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            ctx.startActivity(i)
        } catch (_: ActivityNotFoundException) { Toast.makeText(ctx, "No UPI app found for this payment option.", Toast.LENGTH_LONG).show() }
        catch (_: Exception) { /* malformed intent URI: ignore */ }
    }
}
