package com.crescentcafe.app.util

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities

class NetworkMonitor(ctx: Context, private val onAvailable: () -> Unit) {
    private val cm = ctx.getSystemService(ConnectivityManager::class.java)
    private val cb = object : ConnectivityManager.NetworkCallback() { override fun onAvailable(network: Network) { onAvailable() } }
    private var registered = false
    fun start() { if (!registered) { try { cm.registerDefaultNetworkCallback(cb); registered = true } catch (_: Exception) {} } }
    fun stop() { if (registered) { try { cm.unregisterNetworkCallback(cb) } catch (_: Exception) {}; registered = false } }
    fun isOnline(): Boolean = cm.getNetworkCapabilities(cm.activeNetwork)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true
}
