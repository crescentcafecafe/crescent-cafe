package com.crescentcafe.app

import android.Manifest
import android.content.pm.PackageManager
import androidx.core.content.ContextCompat
import com.crescentcafe.app.util.PermissionGate
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.webkit.WebView
import android.widget.Button
import android.widget.ProgressBar
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.lifecycleScope
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import com.crescentcafe.app.alarm.OrderAlarmManager
import com.crescentcafe.app.auth.GoogleSignInHelper
import com.crescentcafe.app.auth.SessionReader
import com.crescentcafe.app.core.DeepLink
import com.crescentcafe.app.core.GoogleBridge
import com.crescentcafe.app.core.Role
import com.crescentcafe.app.core.PaymentFlow
import com.crescentcafe.app.core.UrlPolicy
import com.crescentcafe.app.data.AppPrefs
import com.crescentcafe.app.data.AppState
import com.crescentcafe.app.net.Backend
import com.crescentcafe.app.notifications.DeviceRegistrar
import com.crescentcafe.app.notifications.NotificationFactory
import com.crescentcafe.app.util.NetworkMonitor
import com.crescentcafe.app.web.CafeWebChromeClient
import com.crescentcafe.app.web.CafeWebViewClient
import com.crescentcafe.app.web.WebViewConfigurator
import java.util.concurrent.Executors
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/** Hosts the existing website in a WebView. Native work (push registration, admin alarm sync) hangs off the web session. */
class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var swipe: SwipeRefreshLayout
    private lateinit var progress: ProgressBar
    private lateinit var offline: View
    private lateinit var prefs: AppPrefs
    private lateinit var registrar: DeviceRegistrar
    private lateinit var network: NetworkMonitor
    private val policy = UrlPolicy(BuildConfig.FRONTEND_URL, BuildConfig.API_URL, BuildConfig.APP_ROLE)
    private val paymentFlow = PaymentFlow(policy)
    private val ui = Handler(Looper.getMainLooper())
    private val io = Executors.newSingleThreadExecutor()
    private var polling = false

    private val notifPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { /* the backend is told the real state on the next sync */ }
    private var permsInFlight = false
    private val firstRunPerms = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { permsInFlight = false; ui.postDelayed({ checkPhoneSettings() }, 600) }

    private val poll = object : Runnable {
        override fun run() { if (!polling) return; syncWithSession(); ui.postDelayed(this, POLL_MS) }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        if (BuildConfig.APP_ROLE == "customer") enableEdgeToEdge(statusBarStyle = androidx.activity.SystemBarStyle.light(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT), navigationBarStyle = androidx.activity.SystemBarStyle.light(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT)) else enableEdgeToEdge(statusBarStyle = androidx.activity.SystemBarStyle.dark(android.graphics.Color.TRANSPARENT), navigationBarStyle = androidx.activity.SystemBarStyle.dark(android.graphics.Color.TRANSPARENT))          // Android 15+ forces this anyway; doing it on every version keeps one behaviour
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        // Keep the page out from under the status bar, the navigation bar and the keyboard, so the sticky cart bar,
        // checkout bar and bottom navigation of the website are never hidden.
        ViewCompat.setOnApplyWindowInsetsListener(findViewById<View>(R.id.root)) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }
        prefs = AppPrefs(this); registrar = DeviceRegistrar(this)
        webView = findViewById(R.id.webview); swipe = findViewById(R.id.swipe); progress = findViewById(R.id.progress); offline = findViewById(R.id.offline)

        WebViewConfigurator.apply(this, webView, policy)
        webView.webViewClient = CafeWebViewClient(this, policy, paymentFlow,
            onLoading = { loading -> if (!loading) { swipe.isRefreshing = false; progress.visibility = View.GONE } },
            onMainFrameError = { offline.visibility = View.VISIBLE }, onMainFrameOk = { offline.visibility = View.GONE },
            onNativeGoogle = { startGoogleSignIn() })
        webView.webChromeClient = CafeWebChromeClient(this, policy, paymentFlow) { p -> progress.progress = p; progress.visibility = if (p in 1..99) View.VISIBLE else View.GONE }

        // Pull-to-refresh only for customers and only when the page is scrolled to the top. Admin/rider screens have
        // scrolling tables and live state that a reload would disrupt.
        swipe.setOnChildScrollUpCallback { _, _ -> webView.scrollY > 0 || prefs.role == Role.ADMIN || prefs.role == Role.RIDER }
        swipe.setOnRefreshListener { webView.reload() }
        findViewById<Button>(R.id.retry).setOnClickListener { offline.visibility = View.GONE; if (webView.url == null) loadStart(intent) else webView.reload() }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // Back first closes an open sheet or menu of the website, and only then goes to the previous page.
                webView.evaluateJavascript(CLOSE_OVERLAY_JS) { closed ->
                    if (closed == "true") return@evaluateJavascript
                    if (webView.canGoBack()) webView.goBack() else { isEnabled = false; onBackPressedDispatcher.onBackPressed() }
                }
            }
        })

        network = NetworkMonitor(this) { runOnUiThread { if (offline.visibility == View.VISIBLE) { offline.visibility = View.GONE; webView.reload() }; syncWithSession() } }

        if (savedInstanceState != null && webView.restoreState(savedInstanceState) != null) Unit else loadStart(intent)
        if (!prefs.firstRunPermsAsked) { prefs.firstRunPermsAsked = true; prefs.notifPermissionAsked = true; askAllPermissions() }
    }

    override fun onSaveInstanceState(outState: Bundle) { super.onSaveInstanceState(outState); webView.saveState(outState) }

    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); setIntent(intent); navigateFromIntent(intent) }

    private fun loadStart(i: Intent?) {
        val path = pathFrom(i)
        webView.loadUrl(if (path != null) BuildConfig.FRONTEND_URL + path else policy.homeUrl)
    }
    private fun navigateFromIntent(i: Intent?) { pathFrom(i)?.let { webView.loadUrl(BuildConfig.FRONTEND_URL + it) } }

    /** Accepts only an app-built, strictly validated path from our own notifications. Never a full URL. */
    private fun pathFrom(i: Intent?): String? {
        val p = i?.getStringExtra(NotificationFactory.EXTRA_PATH)
        i?.removeExtra(NotificationFactory.EXTRA_PATH)
        return p?.takeIf { DeepLink.isSafePath(it) && policy.allowsPath(it) }
    }

    override fun onResume() {
        if (BuildConfig.APP_ROLE == "rider") com.crescentcafe.app.alarm.OrderAlarmService.silence(this)   // rider has seen the offer: stop the ringing, keep the card
        super.onResume(); AppState.foreground = true; network.start(); polling = true; ui.post(poll); ui.postDelayed({ checkPhoneSettings() }, 1200)
    }
    override fun onPause() { polling = false; ui.removeCallbacks(poll); network.stop(); AppState.foreground = false; super.onPause() }
    override fun onDestroy() { webView.stopLoading(); super.onDestroy() }

    private var googleJob: Job? = null

    /** The login page asked for native Google sign-in. Only our own page may ask, and only one flow runs at a time. */
    private fun startGoogleSignIn() {
        if (googleJob?.isActive == true) return
        val current = Uri.parse(webView.url ?: return)
        if (!policy.isFirstPartyOrigin("${current.scheme}://${current.host}")) return
        googleJob = lifecycleScope.launch {
            when (val outcome = GoogleSignInHelper.fetchIdToken(this@MainActivity, BuildConfig.GOOGLE_WEB_CLIENT_ID)) {
                is GoogleSignInHelper.Outcome.Token -> runInPage(GoogleBridge.okScript(outcome.idToken) ?: GoogleBridge.failScript(com.crescentcafe.app.core.GoogleFailure.FAILED))
                is GoogleSignInHelper.Outcome.Failed -> runInPage(GoogleBridge.failScript(outcome.reason))
            }
        }
    }

    /** Runs a script built by [GoogleBridge], and only while the page on screen is still our own site. */
    private fun runInPage(script: String) {
        val u = Uri.parse(webView.url ?: return)
        if (!policy.isFirstPartyOrigin("${u.scheme}://${u.host}")) return
        webView.evaluateJavascript(script, null)
    }

    private var lastAdminSync = 0L

    /** Reads the website's current session, then registers the device / reconciles admin orders. Cheap; runs every few seconds while visible. */
    private fun syncWithSession() {
        val url = webView.url ?: return
        val u = Uri.parse(url)
        if (!policy.isFirstPartyOrigin("${u.scheme}://${u.host}")) return        // never read the session while on a third-party page
        SessionReader.read(webView) { s ->
            s.accessToken?.let { AppState.lastAccessToken = it }
            if (s.role != null) maybeAskNotificationPermission()
            registrar.onSession(s, NotificationFactory.canPost(this))
            if (s.role == Role.ADMIN && s.accessToken != null && System.currentTimeMillis() - lastAdminSync > ADMIN_SYNC_MS) {
                lastAdminSync = System.currentTimeMillis(); reconcileAdmin(s.accessToken)
            }
        }
    }

    /** FCM is not the source of truth: the backend's pending list is. */
    private fun reconcileAdmin(token: String) = io.execute {
        val r = Backend.request("GET", "/admin/orders/pending", token)
        if (r.ok) OrderAlarmManager.get(this).reconcile(r.body)
    }

    private fun maybeAskNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33 && !prefs.notifPermissionAsked) { prefs.notifPermissionAsked = true; notifPermission.launch(Manifest.permission.POST_NOTIFICATIONS) }
    }

    /** First launch: ask for everything the app needs in one go (notifications, location, camera), then check the phone's own switches. */
    private fun askAllPermissions() {
        val wanted = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= 33) wanted.add(Manifest.permission.POST_NOTIFICATIONS)
        if (BuildConfig.APP_ROLE != "admin") { wanted.add(Manifest.permission.ACCESS_FINE_LOCATION); wanted.add(Manifest.permission.ACCESS_COARSE_LOCATION) }
        wanted.add(Manifest.permission.CAMERA)
        val missing = wanted.filter { ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED }
        if (missing.isEmpty()) { checkPhoneSettings(); return }
        permsInFlight = true
        firstRunPerms.launch(missing.toTypedArray())
    }

    private fun hasLocationPermission(): Boolean =
        ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

    /** Explains and opens the phone setting that is missing, one at a time: notifications (admin, rider), then location, then battery (admin, rider). */
    private fun checkPhoneSettings() {
        if (isFinishing || isDestroyed || permsInFlight || !prefs.firstRunPermsAsked) return
        val role = BuildConfig.APP_ROLE
        if (role != "customer" && !NotificationFactory.canPost(this)) { PermissionGate.promptNotificationsOff(this); return }
        if (role != "admin" && hasLocationPermission() && !PermissionGate.locationServicesOn(this)) { PermissionGate.ensureLocationOn(this); return }
        if (role != "customer" && !prefs.batteryAsked && PermissionGate.batteryRestricted(this)) { prefs.batteryAsked = true; PermissionGate.askBatteryFree(this) }
    }

    companion object {
        private const val POLL_MS = 5_000L; private const val ADMIN_SYNC_MS = 30_000L
        /** Closes the top sheet/menu of the website (Escape + a tap on its dark backdrop). Returns true when one was open. */
        private const val CLOSE_OVERLAY_JS = "(function(){var b=document.querySelectorAll('.sheet-backdrop,.dialog-backdrop');if(!b.length)return false;var t=b[b.length-1];document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));['mousedown','click'].forEach(function(n){t.dispatchEvent(new MouseEvent(n,{bubbles:true}))});return true;})()"
    }
}
