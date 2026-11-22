package com.crescentcafe.app.alarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.app.PendingIntent

/** "Silence" button: stops the repeating sound only. The order stays pending until it is accepted/rejected on the backend. */
class AlarmActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) { if (intent.action == OrderAlarmService.ACTION_SILENCE) OrderAlarmService.silence(context) }
    companion object {
        fun silenceIntent(ctx: Context): PendingIntent = PendingIntent.getBroadcast(ctx, 7002,
            Intent(ctx, AlarmActionReceiver::class.java).setAction(OrderAlarmService.ACTION_SILENCE), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
}
