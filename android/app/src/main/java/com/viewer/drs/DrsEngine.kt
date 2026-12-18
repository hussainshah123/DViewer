package com.viewer.drs

import android.content.Context
import android.os.Build
import android.util.Base64
import android.view.WindowManager
import java.io.File
import java.security.KeyStore
import java.security.cert.X509Certificate

// One-time setup of the native core, shared by the React Native module and the background service:
// the service can run with no JavaScript at all (after the app was swiped away, or after a reboot),
// so neither may assume the other initialised the library.
object DrsEngine {
  @Volatile private var identity: String? = null

  // Loads (or on first run creates) this phone's address and device key. Returns the identity JSON
  // from nativeInit. Blocking file I/O: call off the main thread.
  @Synchronized
  fun ensureInit(ctx: Context): String {
    identity?.let { return it }
    val app = ctx.applicationContext
    DrsNative.appContext = app
    val ca = exportSystemRoots(File(app.filesDir, "drs-ca.pem"))
    val id = DrsNative.nativeInit(app.filesDir.absolutePath, ca)
    pushDisplay(app)
    identity = id
    return id
  }

  // The real screen size, for capture and for mapping the computer's taps.
  fun pushDisplay(ctx: Context) {
    val wm = ctx.getSystemService(WindowManager::class.java)
    val dpi = ctx.resources.displayMetrics.densityDpi
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      val b = wm.maximumWindowMetrics.bounds
      DrsNative.nativeSetDisplay(b.width(), b.height(), dpi)
    } else {
      val m = android.util.DisplayMetrics()
      @Suppress("DEPRECATION") wm.defaultDisplay.getRealMetrics(m)
      DrsNative.nativeSetDisplay(m.widthPixels, m.heightPixels, dpi)
    }
  }

  // The system's trusted roots ("system:" aliases only — never user-added ones) as one PEM file
  // for the core's wss:// verification. Rewritten each start so an OS update's roots apply.
  private fun exportSystemRoots(out: File): String {
    return try {
      val ks = KeyStore.getInstance("AndroidCAStore").apply { load(null) }
      val sb = StringBuilder()
      for (alias in ks.aliases()) {
        if (!alias.startsWith("system:")) continue
        val cert = ks.getCertificate(alias) as? X509Certificate ?: continue
        sb.append("-----BEGIN CERTIFICATE-----\n")
        sb.append(Base64.encodeToString(cert.encoded, Base64.NO_WRAP).chunked(64).joinToString("\n"))
        sb.append("\n-----END CERTIFICATE-----\n")
      }
      out.writeText(sb.toString())
      out.absolutePath
    } catch (_: Exception) {
      ""
    }
  }
}
