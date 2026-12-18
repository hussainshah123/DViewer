package com.viewer.drs

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder

// The phone's sharing service. Two jobs, one ongoing notification:
//   * LISTENING — keeps this phone registered and waiting for a computer to ask, for as long as the
//     person has sharing switched on: after the app is swiped away (stopWithTask is false), and
//     again after a reboot (BootReceiver). START_STICKY brings it back if the system reclaims it.
//   * SHARING — owns the MediaProjection once a request has been accepted twice (DViewer's prompt,
//     then Android's), and feeds frames to the core.
// The notification is there the whole time and says which of the two it is, with a way to stop.
class DrsHostService : Service() {
  private var projection: MediaProjection? = null
  private var display: VirtualDisplay? = null
  private var reader: ImageReader? = null
  private var thread: HandlerThread? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    running = this
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_STOP_SHARE -> {
        stopProjection(notifyNative = true)
        return START_STICKY
      }
      ACTION_TURN_OFF -> {
        HostController.disable(this)
        return START_NOT_STICKY
      }
      ACTION_PROJECT -> {
        startProjection(intent)
        return START_STICKY
      }
    }
    // ACTION_LISTEN, or a sticky restart (null intent).
    if (!HostController.enabled(this)) {
      stopSelf()
      return START_NOT_STICKY
    }
    goForeground(sharing = projection != null)
    HostController.listen(this)
    return START_STICKY
  }

  override fun onDestroy() {
    stopProjection(notifyNative = true)
    running = null
    super.onDestroy()
  }

  // ---- foreground ------------------------------------------------------------------------------

  private fun goForeground(sharing: Boolean) {
    val n = notification(sharing)
    when {
      Build.VERSION.SDK_INT >= 34 -> {
        var type = ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
        if (sharing) type = type or ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
        startForeground(NOTIFICATION_ID, n, type)
      }
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && sharing ->
        startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
      else -> startForeground(NOTIFICATION_ID, n)
    }
  }

  // ---- projection ------------------------------------------------------------------------------

  private fun startProjection(intent: Intent) {
    val code = intent.getIntExtra(EXTRA_CODE, 0)
    @Suppress("DEPRECATION")
    val data: Intent? = intent.getParcelableExtra(EXTRA_DATA)
    val w = intent.getIntExtra(ProjectionActivity.EXTRA_WIDTH, 0)
    val h = intent.getIntExtra(ProjectionActivity.EXTRA_HEIGHT, 0)
    if (data == null || w <= 0 || h <= 0) {
      DrsNative.nativeProjectionResult(false)
      return
    }
    stopProjection(notifyNative = false)
    try {
      // Foreground in the mediaProjection type BEFORE getMediaProjection(), as Android 14 requires.
      goForeground(sharing = true)
      val mpm = getSystemService(MediaProjectionManager::class.java)
      val mp = mpm.getMediaProjection(code, data) ?: throw IllegalStateException("no projection")
      val t = HandlerThread("drs-capture").apply { start() }
      val handler = Handler(t.looper)
      mp.registerCallback(object : MediaProjection.Callback() {
        override fun onStop() {
          stopProjection(notifyNative = true) // the system, or the status-bar chip
        }
      }, handler)
      val ir = ImageReader.newInstance(w, h, PixelFormat.RGBA_8888, 2)
      ir.setOnImageAvailableListener({ r ->
        val image = try { r.acquireLatestImage() } catch (_: Exception) { null } ?: return@setOnImageAvailableListener
        try {
          val plane = image.planes[0]
          DrsNative.nativePushFrame(plane.buffer, image.width, image.height, plane.rowStride)
        } finally {
          image.close()
        }
      }, handler)
      display = mp.createVirtualDisplay(
        "DViewer", w, h, resources.displayMetrics.densityDpi,
        DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, ir.surface, null, handler,
      )
      projection = mp
      reader = ir
      thread = t
      DrsNative.nativeProjectionResult(true)
    } catch (e: Exception) {
      DrsNative.nativeProjectionResult(false)
      stopProjection(notifyNative = false)
    }
  }

  private fun stopProjection(notifyNative: Boolean) {
    val had = projection != null
    display?.release(); display = null
    reader?.close(); reader = null
    projection?.let { p -> projection = null; try { p.stop() } catch (_: Exception) {} }
    thread?.quitSafely(); thread = null
    if (had && notifyNative) DrsNative.nativeProjectionStopped()
    if (had) {
      if (HostController.enabled(this)) goForeground(sharing = false) else stopSelf()
    }
  }

  // ---- notification ----------------------------------------------------------------------------

  private fun notification(sharing: Boolean): Notification {
    val nm = getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      nm.createNotificationChannel(NotificationChannel(CHANNEL, "Screen sharing", NotificationManager.IMPORTANCE_LOW))
    }
    val open = packageManager.getLaunchIntentForPackage(packageName)?.let {
      PendingIntent.getActivity(this, 2, it, PendingIntent.FLAG_IMMUTABLE)
    }
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(this, CHANNEL)
    else @Suppress("DEPRECATION") Notification.Builder(this)
    builder.setSmallIcon(android.R.drawable.ic_menu_view).setOngoing(true).setContentIntent(open)
    val with = HostController.sharingWith
    if (sharing) {
      builder.setContentTitle("Your screen is being shared")
        .setContentText(if (with != null) "With $with${if (HostController.control) " · can control" else ""}" else "Starting…")
        .addAction(Notification.Action.Builder(null, "Stop sharing", service(ACTION_STOP_SHARE, 1)).build())
    } else {
      builder.setContentTitle("Ready for connections")
        .setContentText("Computers can ask to see this phone. You approve each one.")
    }
    builder.addAction(Notification.Action.Builder(null, "Turn off", service(ACTION_TURN_OFF, 4)).build())
    return builder.build()
  }

  private fun service(action: String, code: Int) = PendingIntent.getService(
    this, code, Intent(this, DrsHostService::class.java).setAction(action), PendingIntent.FLAG_IMMUTABLE,
  )

  companion object {
    private const val CHANNEL = "drs-sharing"
    private const val NOTIFICATION_ID = 7
    private const val EXTRA_CODE = "code"
    private const val EXTRA_DATA = "data"
    private const val ACTION_LISTEN = "com.viewer.drs.LISTEN"
    private const val ACTION_PROJECT = "com.viewer.drs.PROJECT"
    private const val ACTION_STOP_SHARE = "com.viewer.drs.STOP"
    private const val ACTION_TURN_OFF = "com.viewer.drs.OFF"
    @Volatile var running: DrsHostService? = null

    private fun send(ctx: Context, i: Intent) {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) ctx.startForegroundService(i) else ctx.startService(i)
    }

    fun startListening(ctx: Context) = send(ctx, Intent(ctx, DrsHostService::class.java).setAction(ACTION_LISTEN))

    fun start(ctx: Context, code: Int, data: Intent, w: Int, h: Int) = send(
      ctx,
      Intent(ctx, DrsHostService::class.java).setAction(ACTION_PROJECT)
        .putExtra(EXTRA_CODE, code).putExtra(EXTRA_DATA, data)
        .putExtra(ProjectionActivity.EXTRA_WIDTH, w).putExtra(ProjectionActivity.EXTRA_HEIGHT, h),
    )

    // Ends the share but keeps listening.
    fun stop(ctx: Context) {
      if (running != null) ctx.startService(Intent(ctx, DrsHostService::class.java).setAction(ACTION_STOP_SHARE))
    }

    fun stopAll(ctx: Context) {
      running?.let { it.stopProjection(notifyNative = true); it.stopForeground(STOP_FOREGROUND_REMOVE); it.stopSelf() }
    }

    fun refreshNotification(ctx: Context) {
      val s = running ?: return
      s.getSystemService(NotificationManager::class.java).notify(NOTIFICATION_ID, s.notification(s.projection != null))
    }
  }
}
