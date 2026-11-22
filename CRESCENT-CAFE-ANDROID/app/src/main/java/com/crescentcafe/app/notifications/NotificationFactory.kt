package com.crescentcafe.app.notifications

import android.Manifest
import android.app.Notification
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.crescentcafe.app.MainActivity
import com.crescentcafe.app.R
import com.crescentcafe.app.core.DeepLink

object NotificationFactory {
    const val EXTRA_PATH = "cc_path"

    fun canPost(ctx: Context): Boolean =
        NotificationManagerCompat.from(ctx).areNotificationsEnabled() &&
            (android.os.Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)

    /** Tap target. Only a validated, app-built path is ever passed; MainActivity re-validates it. */
    fun openIntent(ctx: Context, path: String, requestCode: Int): PendingIntent {
        val safe = if (DeepLink.isSafePath(path)) path else "/"
        val i = Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra(EXTRA_PATH, safe)
        return PendingIntent.getActivity(ctx, requestCode, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    fun builder(ctx: Context, channel: String, title: String, text: String): NotificationCompat.Builder =
        NotificationCompat.Builder(ctx, channel).setSmallIcon(R.drawable.ic_stat_notify).setContentTitle(title).setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text)).setAutoCancel(true).setColor(0xFFC9A24B.toInt())

    /** Lock-screen safe: the full text only shows once unlocked, unless the user enabled previews. */
    fun withPrivacy(ctx: Context, b: NotificationCompat.Builder, channel: String, genericTitle: String, genericText: String, showPreview: Boolean): NotificationCompat.Builder {
        if (showPreview) return b.setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        val pub = builder(ctx, channel, genericTitle, genericText).build()
        return b.setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setPublicVersion(pub)
    }

    @Suppress("MissingPermission")
    fun post(ctx: Context, id: Int, n: Notification) { if (canPost(ctx)) NotificationManagerCompat.from(ctx).notify(id, n) }
    fun cancel(ctx: Context, id: Int) = NotificationManagerCompat.from(ctx).cancel(id)
    fun idFor(key: String): Int = key.hashCode() and 0x7fffffff
}
