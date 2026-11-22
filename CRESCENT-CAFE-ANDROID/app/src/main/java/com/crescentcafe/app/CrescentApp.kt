package com.crescentcafe.app

import android.app.Application
import com.crescentcafe.app.notifications.NotificationChannels

class CrescentApp : Application() {
    override fun onCreate() {
        super.onCreate()
        NotificationChannels.ensure(this)   // idempotent: never overrides what the user changed in system settings
    }
}
