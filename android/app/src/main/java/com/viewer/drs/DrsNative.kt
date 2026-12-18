package com.viewer.drs

import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.view.Surface
import java.nio.ByteBuffer

// The JNI surface of libdrsviewer.so (platform/android/drs_jni.cpp in the desktop repo).
// Every call here is non-blocking except nativeDisconnect, which waits for the session's render
// thread to finish. Events from the core arrive on core threads through onEvent().
object DrsNative {
  init {
    System.loadLibrary("drsviewer")
  }

  // Receives every core event. Set by DrsModule; null while no React context is alive.
  @Volatile var sink: ((handle: Long, type: String, json: String) -> Unit)? = null

  @JvmStatic
  fun onEvent(handle: Long, type: String, json: String) {
    // The host session is the background service's; viewer sessions belong to the UI.
    if (!HostController.onEvent(handle, type, json)) sink?.invoke(handle, type, json)
  }

  // ---- called BY native code while hosting (core threads) ------------------------------------

  @Volatile var appContext: Context? = null
  private val main = Handler(Looper.getMainLooper())

  // The core's capturer is starting: ask the person (system dialog) and start the projection.
  @JvmStatic
  fun requestProjection(width: Int, height: Int) {
    val ctx = appContext ?: return nativeProjectionResult(false)
    // Normally ConsentActivity already collected Android's capture grant before saying yes.
    HostController.takeProjectionToken()?.let { (code, data) ->
      main.post { DrsHostService.start(ctx, code, data, width, height) }
      return
    }
    main.post {
      ctx.startActivity(
        Intent(ctx, ProjectionActivity::class.java)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          .putExtra(ProjectionActivity.EXTRA_WIDTH, width)
          .putExtra(ProjectionActivity.EXTRA_HEIGHT, height),
      )
    }
  }

  @JvmStatic
  fun stopProjection() {
    val ctx = appContext ?: return
    main.post { DrsHostService.stop(ctx) }
  }

  @JvmStatic fun accessibilityAvailable(): Boolean = DrsAccessibilityService.instance != null

  @JvmStatic
  fun gesture(xs: FloatArray, ys: FloatArray, durationMs: Int) {
    main.post { DrsAccessibilityService.instance?.gesture(xs, ys, durationMs) }
  }

  @JvmStatic
  fun globalAction(action: Int) {
    main.post { DrsAccessibilityService.instance?.performGlobalAction(action) }
  }

  @JvmStatic fun textEdit(code: Int) { main.post { DrsAccessibilityService.instance?.textEdit(code) } }
  @JvmStatic fun typeChar(codepoint: Int) { main.post { DrsAccessibilityService.instance?.typeChar(codepoint) } }

  @JvmStatic external fun nativeInit(filesDir: String, caBundle: String): String

  @JvmStatic
  external fun nativeConnect(
    target: String,
    requestControl: Boolean,
    server: String,
    serverName: String,
    ice: Array<String>,
    allowRelay: Boolean,
  ): Long

  @JvmStatic external fun nativeDisconnect(handle: Long)
  @JvmStatic external fun nativeSetSurface(handle: Long, surface: Surface?)
  @JvmStatic external fun nativeFrameSize(handle: Long): IntArray
  @JvmStatic external fun nativePointerMove(handle: Long, x: Double, y: Double)
  @JvmStatic external fun nativePointerButton(handle: Long, button: Int, down: Boolean)
  @JvmStatic external fun nativeScroll(handle: Long, dx: Double, dy: Double)
  @JvmStatic external fun nativeKey(handle: Long, usage: Int, down: Boolean)
  @JvmStatic external fun nativeTypeText(handle: Long, text: String)

  // hosting
  @JvmStatic external fun nativeSetDisplay(width: Int, height: Int, dpi: Int)
  @JvmStatic external fun nativeProjectionResult(granted: Boolean)
  @JvmStatic external fun nativeProjectionStopped()
  @JvmStatic external fun nativePushFrame(buffer: ByteBuffer, width: Int, height: Int, rowStride: Int)

  @JvmStatic
  external fun nativeHostStart(
    offerControl: Boolean,
    server: String,
    serverName: String,
    ice: Array<String>,
    allowRelay: Boolean,
  ): Long

  @JvmStatic external fun nativeHostAnswer(handle: Long, allow: Boolean, allowControl: Boolean)
  @JvmStatic external fun nativeHostStop()
}
