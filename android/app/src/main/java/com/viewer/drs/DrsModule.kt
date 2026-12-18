package com.viewer.drs

import android.content.Intent
import android.os.Build
import android.provider.Settings
import android.content.pm.PackageManager
import android.net.Uri
import android.os.PowerManager
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.util.concurrent.Executors

// "DrsCore" for JavaScript: the desktop C++ core, viewer half. Owns nothing but the plumbing —
// sessions live in native code, keyed by the handle nativeConnect returns.
class DrsModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
  private val worker = Executors.newSingleThreadExecutor()

  override fun getName() = "DrsCore"

  override fun initialize() {
    super.initialize()
    DrsNative.appContext = ctx.applicationContext
    // The person left sharing on, but the listener is gone (the app was force-stopped, or Android
    // killed the service and never restarted it). Opening the app brings it back, exactly as a
    // reboot does through BootReceiver; every request still waits for ConsentActivity.
    if (HostController.enabled(ctx) && DrsHostService.running == null) {
      try {
        DrsHostService.startListening(ctx)
      } catch (_: Exception) {
        // Not allowed to start a foreground service right now; the switch in the app still can.
      }
    }
    HostController.listener = { json ->
      if (ctx.hasActiveReactInstance()) {
        val ev = Arguments.createMap().apply {
          putString("session", "host")
          putString("type", "hosting")
          putString("json", json)
        }
        ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit("drsEvent", ev)
      }
    }
    DrsNative.sink = { handle, type, json ->
      if (ctx.hasActiveReactInstance()) {
        val ev = Arguments.createMap().apply {
          putString("session", handle.toString())
          putString("type", type)
          putString("json", json)
        }
        ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit("drsEvent", ev)
      }
    }
  }

  override fun invalidate() {
    DrsNative.sink = null
    HostController.listener = null
    worker.shutdown()
    super.invalidate()
  }

  // Loads (or on first run, creates) this phone's address and device key, and gives the core the
  // phone's trusted roots for wss://. File I/O, so off the JS thread.
  @ReactMethod
  fun init(promise: Promise) {
    worker.execute {
      try {
        promise.resolve(DrsEngine.ensureInit(ctx))
      } catch (t: Throwable) {
        promise.reject("init", t.message, t)
      }
    }
  }

  // Synchronous because it only creates the session and starts its thread; the dial itself runs
  // in native code and reports through events. Returns "" when no session could be created.
  @ReactMethod(isBlockingSynchronousMethod = true)
  fun connect(
    target: String,
    requestControl: Boolean,
    server: String,
    serverName: String,
    ice: ReadableArray,
    allowRelay: Boolean,
  ): String {
    val flat = Array(ice.size()) { i -> ice.getString(i) ?: "" }
    val h = DrsNative.nativeConnect(target, requestControl, server, serverName, flat, allowRelay)
    return if (h == 0L) "" else h.toString()
  }

  @ReactMethod
  fun disconnect(session: String) {
    val h = session.toLongOrNull() ?: return
    worker.execute { DrsNative.nativeDisconnect(h) }
  }

  @ReactMethod
  fun pointerMove(session: String, x: Double, y: Double) {
    session.toLongOrNull()?.let { DrsNative.nativePointerMove(it, x, y) }
  }

  @ReactMethod
  fun pointerButton(session: String, button: Int, down: Boolean) {
    session.toLongOrNull()?.let { DrsNative.nativePointerButton(it, button, down) }
  }

  @ReactMethod
  fun scroll(session: String, dx: Double, dy: Double) {
    session.toLongOrNull()?.let { DrsNative.nativeScroll(it, dx, dy) }
  }

  @ReactMethod
  fun key(session: String, usage: Int, down: Boolean) {
    session.toLongOrNull()?.let { DrsNative.nativeKey(it, usage, down) }
  }

  @ReactMethod
  fun typeText(session: String, text: String) {
    session.toLongOrNull()?.let { DrsNative.nativeTypeText(it, text) }
  }

  // ---- sharing this phone -------------------------------------------------------------------
  //
  // Sharing runs in DrsHostService, not here, so it survives the app being swiped away. JavaScript
  // only flips the switch and watches the state; it never answers a request (ConsentActivity does).

  @ReactMethod
  fun hostEnable(offerControl: Boolean, server: String, serverName: String, ice: ReadableArray, allowRelay: Boolean) {
    val flat = List(ice.size()) { i -> ice.getString(i) ?: "" }
    HostController.enable(ctx, HostController.Config(server, serverName, flat, allowRelay, offerControl))
  }

  @ReactMethod
  fun hostDisable() = HostController.disable(ctx)

  @ReactMethod(isBlockingSynchronousMethod = true)
  fun hostState(): String = HostController.stateJson(ctx)

  @ReactMethod
  fun hostStopShare() = DrsHostService.stop(ctx)

  @ReactMethod
  fun openConsent() {
    if (HostController.request != null) {
      ctx.startActivity(Intent(ctx, ConsentActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  fun accessibilityEnabled(): Boolean = DrsAccessibilityService.instance != null

  @ReactMethod
  fun openAccessibilitySettings() {
    ctx.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }

  // What keeps sharing alive in the background, each a switch the person grants in system
  // Settings: no battery optimisation (so the service is not frozen), and "display over other
  // apps" (so a request can open its screen by itself instead of waiting in a notification).
  @ReactMethod(isBlockingSynchronousMethod = true)
  fun backgroundStatus(): String {
    val pm = ctx.getSystemService(PowerManager::class.java)
    val battery = pm.isIgnoringBatteryOptimizations(ctx.packageName)
    val overlay = Settings.canDrawOverlays(ctx)
    val notify = Build.VERSION.SDK_INT < 33 ||
      ctx.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    return "{\"battery\":$battery,\"overlay\":$overlay,\"notifications\":$notify}"
  }

  @ReactMethod
  fun requestBatteryExemption() {
    @Suppress("BatteryLife")
    val i = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${ctx.packageName}"))
    ctx.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }

  @ReactMethod
  fun openOverlaySettings() {
    val i = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${ctx.packageName}"))
    ctx.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }

  @ReactMethod
  fun openAppSettings() {
    val i = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${ctx.packageName}"))
    ctx.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }

  // Required by NativeEventEmitter.
  @ReactMethod fun addListener(@Suppress("UNUSED_PARAMETER") name: String) {}
  @ReactMethod fun removeListeners(@Suppress("UNUSED_PARAMETER") count: Double) {}
}
