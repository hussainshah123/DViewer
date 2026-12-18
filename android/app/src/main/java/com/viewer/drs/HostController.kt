package com.viewer.drs

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors

// Sharing this phone, independent of the React Native UI.
//
// The listener lives in DrsHostService so it keeps running after the app is swiped away and starts
// again after a reboot. Everything a person must decide still goes through a screen they see:
// ConsentActivity for each request (raised over other apps, or from a notification when Android
// will not let it open by itself), then Android's own capture dialog. Nothing here answers a
// request on its own.
object HostController {
  data class Config(
    val server: String,
    val serverName: String,
    val ice: List<String>,
    val allowRelay: Boolean,
    val offerControl: Boolean,
  )

  data class Request(val address: String, val fingerprint: String, val control: Boolean)

  // ---- state, read by the UI and the notification ---------------------------------------------
  @Volatile var listening = false; private set
  @Volatile var sharingWith: String? = null; private set
  @Volatile var control = false; private set
  @Volatile var pointerActive = false; private set
  @Volatile var keyboardActive = false; private set
  @Volatile var error: String? = null; private set
  @Volatile var request: Request? = null; private set

  // Receives the state as JSON whenever it changes; set by DrsModule while JavaScript is alive.
  @Volatile var listener: ((String) -> Unit)? = null

  private val main = Handler(Looper.getMainLooper())
  private val worker = Executors.newSingleThreadExecutor()
  @Volatile private var handle = 0L
  private var app: Context? = null

  // A MediaProjection grant the person gave in ConsentActivity, used once when the core's capturer
  // starts a moment later. Held for seconds at most.
  @Volatile private var projectionToken: Pair<Int, Intent>? = null

  private const val PREFS = "drs-host"
  private const val CHANNEL_REQUEST = "drs-requests"
  const val REQUEST_NOTIFICATION_ID = 8

  // ---- persisted switch ------------------------------------------------------------------------

  fun enabled(ctx: Context): Boolean = ctx.getSharedPreferences(PREFS, 0).getBoolean("enabled", false)

  fun savedConfig(ctx: Context): Config? {
    val raw = ctx.getSharedPreferences(PREFS, 0).getString("config", null) ?: return null
    return try {
      val o = JSONObject(raw)
      val ice = o.getJSONArray("ice")
      Config(
        o.getString("server"),
        o.optString("serverName"),
        List(ice.length()) { ice.getString(it) },
        o.optBoolean("allowRelay", true),
        o.optBoolean("offerControl", false),
      )
    } catch (_: Exception) {
      null
    }
  }

  // The person turned sharing on (or changed its settings) in the app.
  fun enable(ctx: Context, cfg: Config) {
    app = ctx.applicationContext
    val previous = savedConfig(ctx)
    val o = JSONObject()
      .put("server", cfg.server)
      .put("serverName", cfg.serverName)
      .put("ice", JSONArray(cfg.ice))
      .put("allowRelay", cfg.allowRelay)
      .put("offerControl", cfg.offerControl)
    ctx.getSharedPreferences(PREFS, 0).edit().putBoolean("enabled", true).putString("config", o.toString()).apply()
    if (previous != null && previous != cfg && handle != 0L && sharingWith == null) {
      // New settings take effect by listening again — never in the middle of a share.
      worker.execute { stopNative() }
    }
    DrsHostService.startListening(ctx)
  }

  fun disable(ctx: Context) {
    app = ctx.applicationContext
    ctx.getSharedPreferences(PREFS, 0).edit().putBoolean("enabled", false).apply()
    worker.execute { stopNative() }
    DrsHostService.stopAll(ctx)
    clearRequest(ctx)
    error = null
    publish()
  }

  // ---- the listener (called by DrsHostService) ---------------------------------------------------

  fun listen(ctx: Context) {
    app = ctx.applicationContext
    worker.execute {
      if (handle != 0L) return@execute
      val cfg = savedConfig(ctx)
      if (cfg == null || cfg.server.isBlank()) {
        error = "Fill in a rendezvous server in Settings to be reachable."
        publish()
        return@execute
      }
      try {
        DrsEngine.ensureInit(ctx)
        DrsEngine.pushDisplay(ctx)
        val h = DrsNative.nativeHostStart(cfg.offerControl, cfg.server, cfg.serverName, cfg.ice.toTypedArray(), cfg.allowRelay)
        handle = h
        listening = h != 0L
        error = if (h == 0L) "This phone could not start sharing." else null
      } catch (t: Throwable) {
        listening = false
        error = t.message
      }
      publish()
    }
  }

  private fun stopNative() {
    if (handle != 0L) {
      DrsNative.nativeHostStop()
      handle = 0L
    }
    listening = false
    sharingWith = null
    control = false
    pointerActive = false
    keyboardActive = false
    publish()
  }

  // ---- events from the core -----------------------------------------------------------------------

  // Returns true when the event belonged to the host session.
  fun onEvent(h: Long, type: String, json: String): Boolean {
    if (h == 0L || h != handle) return false
    val d = try { JSONObject(json) } catch (_: Exception) { JSONObject() }
    main.post {
      val ctx = app
      when (type) {
        "consent" -> {
          request = Request(d.optString("address"), d.optString("fingerprint"), d.optBoolean("control"))
          if (ctx != null) showConsent(ctx)
        }
        "indicator" -> {
          if (d.optBoolean("active")) {
            sharingWith = d.optString("address")
            request = null
          } else {
            sharingWith = null
            control = false
            pointerActive = false
            keyboardActive = false
            // The session is over, so the screen stops being captured now — not when the core's
            // capturer gets round to it. The capturer deliberately keeps the projection through a
            // brief mid-session restart; this is what guarantees that grace never outlives the
            // session itself.
            ctx?.let { DrsHostService.stop(it) }
          }
          ctx?.let { DrsHostService.refreshNotification(it) }
        }
        "permissions" -> control = d.optBoolean("control")
        "activity" -> {
          pointerActive = d.optBoolean("pointer")
          keyboardActive = d.optBoolean("keyboard")
        }
        "error" -> error = d.optString("message").ifBlank { null }
        "state" -> {
          val phase = d.optString("phase")
          if (phase == "ended" || phase == "failed") {
            // The core goes round again by itself; a request that was never answered is void.
            if (request != null && ctx != null) clearRequest(ctx)
          }
        }
      }
      publish()
    }
    return true
  }

  // ---- consent ---------------------------------------------------------------------------------

  private fun consentIntent(ctx: Context) =
    Intent(ctx, ConsentActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)

  private fun showConsent(ctx: Context) {
    // Always post the notification: it is how a request reaches someone whose phone will not let an
    // app open a screen from the background, and tapping it opens the same ConsentActivity.
    val nm = ctx.getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      nm.createNotificationChannel(
        NotificationChannel(CHANNEL_REQUEST, "Connection requests", NotificationManager.IMPORTANCE_HIGH),
      )
    }
    val pi = PendingIntent.getActivity(ctx, 3, consentIntent(ctx), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    val r = request
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(ctx, CHANNEL_REQUEST)
    else @Suppress("DEPRECATION") Notification.Builder(ctx)
    val n = builder
      .setSmallIcon(android.R.drawable.ic_menu_view)
      .setContentTitle(if (r?.control == true) "A computer wants to see and control this phone" else "A computer wants to see this phone")
      .setContentText("From ${r?.address ?: "unknown"} — tap to answer")
      .setCategory(Notification.CATEGORY_CALL)
      .setAutoCancel(true)
      .setContentIntent(pi)
      .setFullScreenIntent(pi, true)
      .build()
    try { nm.notify(REQUEST_NOTIFICATION_ID, n) } catch (_: SecurityException) {}
    // And open it directly where Android allows (the app is in front, or "display over other
    // apps" is granted).
    try { ctx.startActivity(consentIntent(ctx)) } catch (_: Exception) {}
  }

  private fun clearRequest(ctx: Context) {
    request = null
    ctx.getSystemService(NotificationManager::class.java).cancel(REQUEST_NOTIFICATION_ID)
  }

  // The person's answer, from ConsentActivity. `token` is Android's screen-capture grant, which the
  // activity collects BEFORE answering yes, so the capture can start without another screen.
  fun answer(ctx: Context, allow: Boolean, allowControl: Boolean, token: Pair<Int, Intent>?) {
    val h = handle
    val r = request
    clearRequest(ctx)
    publish()
    if (h == 0L || r == null) return
    projectionToken = if (allow) token else null
    worker.execute { DrsNative.nativeHostAnswer(h, allow, allow && allowControl && r.control) }
  }

  fun takeProjectionToken(): Pair<Int, Intent>? {
    val t = projectionToken
    projectionToken = null
    return t
  }

  // ---- publishing --------------------------------------------------------------------------------

  fun stateJson(ctx: Context): String = JSONObject()
    .put("enabled", enabled(ctx))
    .put("listening", listening)
    .put("sharingWith", sharingWith ?: JSONObject.NULL)
    .put("control", control)
    .put("pointerActive", pointerActive)
    .put("keyboardActive", keyboardActive)
    .put("error", error ?: JSONObject.NULL)
    .put("pendingRequest", request != null)
    .toString()

  private fun publish() {
    val ctx = app ?: return
    listener?.invoke(stateJson(ctx))
  }
}
