package com.crescentcafe.app.alarm

import android.app.Notification
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import com.crescentcafe.app.R
import com.crescentcafe.app.notifications.NotificationChannels
import com.crescentcafe.app.notifications.NotificationFactory

/**
 * Repeats the new-order sound while orders are pending. Deliberately BOUNDED: it self-stops after MAX_RING_MS
 * (below Android's ~3 minute `shortService` limit). The backend re-sends an `order.reminder` (alarm=start) every
 * minute for up to 10 minutes, which re-arms the sound, so there is no unlimited background loop.
 * Plays on the notification-ringtone stream, so it follows the phone's volume / silent / Do Not Disturb settings.
 */
class OrderAlarmService : Service() {
    private var player: MediaPlayer? = null
    private val handler = Handler(Looper.getMainLooper())
    private val stopRunnable = Runnable { stopSelf() }

    override fun onBind(i: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val count = intent?.getIntExtra(EXTRA_COUNT, 1) ?: 1
        val rider = intent?.getStringExtra(EXTRA_KIND) == KIND_RIDER
        when (intent?.action) {
            ACTION_SILENCE -> { stopSound(); handler.removeCallbacks(stopRunnable); stopSelf(); return START_NOT_STICKY }
            ACTION_STOP -> { stopSelf(); return START_NOT_STICKY }
        }
        val n: Notification = NotificationCompat.Builder(this, NotificationChannels.ALARM_SERVICE).setSmallIcon(R.drawable.ic_stat_notify)
            .setContentTitle("Crescent Cafe")
            .setContentText(if (rider) "$count delivery offer(s) waiting for your answer" else "$count order(s) waiting for a decision").setOngoing(true)
            .setContentIntent(NotificationFactory.openIntent(this, if (rider) "/rider/assignments" else "/admin/orders", 7001))
            .addAction(0, getString(R.string.alarm_silence), AlarmActionReceiver.silenceIntent(this)).build()
        ServiceCompat.startForeground(this, FG_ID, n, if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE else 0)
        if (intent?.getBooleanExtra(EXTRA_RESTART_SOUND, true) != false && player == null) startSound()
        handler.removeCallbacks(stopRunnable); handler.postDelayed(stopRunnable, MAX_RING_MS)
        return START_NOT_STICKY
    }

    /** API 34: the system's shortService time limit was hit. */
    override fun onTimeout(startId: Int) { stopSelf() }

    /** API 35+: same callback with the service type. Both must stop the service or the app is killed with an ANR-style crash. */
    override fun onTimeout(startId: Int, fgsType: Int) { stopSelf() }

    private fun startSound() {
        try {
            player = MediaPlayer.create(this, R.raw.new_order, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build(), (getSystemService(AUDIO_SERVICE) as android.media.AudioManager).generateAudioSessionId())
                ?.apply { isLooping = true; start() }
        } catch (_: Exception) { player = null }   // sound failure must never crash; the channel sound/vibration still fire
    }
    private fun stopSound() { try { player?.stop() } catch (_: Exception) {}; player?.release(); player = null }

    override fun onDestroy() { handler.removeCallbacks(stopRunnable); stopSound(); super.onDestroy() }

    companion object {
        const val ACTION_SILENCE = "com.crescentcafe.app.ALARM_SILENCE"
        const val ACTION_STOP = "com.crescentcafe.app.ALARM_STOP"
        private const val EXTRA_COUNT = "count"; private const val EXTRA_RESTART_SOUND = "restart_sound"; private const val EXTRA_KIND = "kind"
        const val KIND_ADMIN = "admin"; const val KIND_RIDER = "rider"
        private const val FG_ID = 7000
        private const val MAX_RING_MS = 150_000L

        /** Start/refresh when orders are pending, stop when none are. Never throws (background-start rules vary by OS version). */
        fun sync(ctx: Context, pendingCount: Int, restartSound: Boolean = true, kind: String = KIND_ADMIN) {
            try {
                val i = Intent(ctx, OrderAlarmService::class.java)
                if (pendingCount <= 0) { i.action = ACTION_STOP; ctx.startService(i); return }
                i.putExtra(EXTRA_COUNT, pendingCount).putExtra(EXTRA_RESTART_SOUND, restartSound).putExtra(EXTRA_KIND, kind)
                androidx.core.content.ContextCompat.startForegroundService(ctx, i)
            } catch (_: Exception) { /* e.g. ForegroundServiceStartNotAllowedException: the notification channel sound still plays */ }
        }
        fun silence(ctx: Context) { try { ctx.startService(Intent(ctx, OrderAlarmService::class.java).setAction(ACTION_SILENCE)) } catch (_: Exception) {} }
    }
}
