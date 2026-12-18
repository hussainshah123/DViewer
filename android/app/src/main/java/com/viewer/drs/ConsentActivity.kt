package com.viewer.drs

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.media.projection.MediaProjectionManager
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

// The one place a connection request is answered — whether DViewer is open, in the background, or
// was swiped away. A native screen rather than React Native so it works with no JavaScript running.
//
// Deny is as easy to reach as Allow, nothing is preselected, and nothing answers on a timer. Allow
// goes straight on to Android's own capture dialog; only if that is accepted too is the computer
// told yes, so one tap can never share the screen on its own.
//
// Colours are the app theme's (src/theme/theme.ts); they are repeated here because this screen
// must not depend on the JavaScript bundle.
class ConsentActivity : Activity() {
  private var allowControl = false
  private var answered = false

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val req = HostController.request
    if (req == null) {
      finish()
      return
    }
    setContentView(build(req))
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    HostController.request?.let { setContentView(build(it)) } ?: finish()
  }

  private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

  private fun text(s: String, size: Float, color: Int, bold: Boolean = false, mono: Boolean = false) = TextView(this).apply {
    text = s
    setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
    setTextColor(color)
    gravity = Gravity.CENTER
    typeface = Typeface.create(if (mono) Typeface.MONOSPACE else Typeface.DEFAULT, if (bold) Typeface.BOLD else Typeface.NORMAL)
  }

  private fun button(label: String, fill: Int, ink: Int, stroke: Int, onClick: () -> Unit) = Button(this).apply {
    text = label
    isAllCaps = false
    setTextColor(ink)
    background = GradientDrawable().apply {
      cornerRadius = dp(6).toFloat()
      setColor(fill)
      setStroke(dp(1), stroke)
    }
    setOnClickListener { onClick() }
  }

  private fun build(req: HostController.Request): View {
    val canControl = req.control && DrsAccessibilityService.instance != null
    val card = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(24), dp(24), dp(24), dp(24))
      background = GradientDrawable().apply {
        cornerRadius = dp(14).toFloat()
        setColor(PANEL)
        setStroke(dp(1), BORDER)
      }
    }
    // A spacer needs an explicit height: a bare View measured WRAP_CONTENT takes every pixel left,
    // which pushed the whole request — and its buttons — off the card.
    fun LinearLayout.gap(v: Int) = addView(View(this@ConsentActivity), LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(v)))

    card.addView(text("CONNECTION REQUEST", 12f, MUTED, mono = true))
    card.gap(8)
    card.addView(text(if (req.control) "A computer wants to see and control this phone" else "A computer wants to see this phone", 20f, PRIMARY, bold = true))
    card.gap(16)
    card.addView(text("ADDRESS", 11f, MUTED))
    card.addView(text(groupAddress(req.address), 18f, SIGNAL, mono = true))
    card.gap(8)
    card.addView(text("KEY", 11f, MUTED))
    card.addView(text(groupKey(req.fingerprint), 14f, SIGNAL, mono = true))
    card.gap(16)
    card.addView(text("Only allow a computer you know. Android will ask once more before your screen is shared, and you can stop any time from the notification.", 13f, SECONDARY))
    if (req.control && !canControl) {
      card.gap(8)
      card.addView(text("Control is off until DViewer is switched on in Accessibility settings — this computer can only watch.", 13f, AWAY))
    }
    card.gap(20)

    val row = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    val lp = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(48)).apply { topMargin = dp(8) }
    if (canControl) {
      row.addView(button("Allow control", ACCENT, Color.WHITE, ACCENT) { allow(true) }, lp)
      row.addView(button("View only", RAISED, PRIMARY, BORDER) { allow(false) }, lp)
    } else {
      row.addView(button("Allow viewing", ACCENT, Color.WHITE, ACCENT) { allow(false) }, lp)
    }
    row.addView(button("Deny", Color.TRANSPARENT, PRIMARY, BORDER) { deny() }, lp)
    card.addView(row)

    val column = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setPadding(dp(16), dp(16), dp(16), dp(16))
      addView(card, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
    }
    // Scrolls on a short screen or with large text, so Allow and Deny are always reachable.
    return ScrollView(this).apply {
      isFillViewport = true
      background = GradientDrawable(
        GradientDrawable.Orientation.TOP_BOTTOM,
        intArrayOf(Color.BLACK, CANVAS, Color.parseColor("#0A2C6E")),
      )
      addView(column, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.MATCH_PARENT))
    }
  }

  private fun allow(control: Boolean) {
    allowControl = control
    val mpm = getSystemService(MediaProjectionManager::class.java)
    @Suppress("DEPRECATION")
    startActivityForResult(mpm.createScreenCaptureIntent(), REQUEST_CAPTURE)
  }

  private fun deny() {
    answered = true
    HostController.answer(this, allow = false, allowControl = false, token = null)
    finish()
  }

  @Deprecated("one-shot result")
  override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
    @Suppress("DEPRECATION")
    super.onActivityResult(requestCode, resultCode, data)
    if (requestCode != REQUEST_CAPTURE) return
    answered = true
    if (resultCode == RESULT_OK && data != null) {
      HostController.answer(this, allow = true, allowControl = allowControl, token = resultCode to data)
    } else {
      // Android's dialog was declined: the computer is told no, not left waiting.
      HostController.answer(this, allow = false, allowControl = false, token = null)
    }
    finish()
  }

  // Leaving without answering (Back, Home) leaves the request open and its notification up, so the
  // person can come back to it; the computer's own timeout ends it otherwise.

  companion object {
    private const val REQUEST_CAPTURE = 5151
    private val CANVAS = Color.parseColor("#03060E")
    private val PANEL = Color.parseColor("#0C1A38")
    private val RAISED = Color.parseColor("#0E1A33")
    private val BORDER = Color.parseColor("#1E3566")
    private val PRIMARY = Color.parseColor("#EDF1F6")
    private val SECONDARY = Color.parseColor("#A4AFBF")
    private val MUTED = Color.parseColor("#7A8698")
    private val SIGNAL = Color.parseColor("#39C6EA")
    private val ACCENT = Color.parseColor("#2F80FF")
    private val AWAY = Color.parseColor("#E5AF52")

    fun groupAddress(d: String) = if (d.length == 10) "${d[0]} ${d.substring(1, 4)} ${d.substring(4, 7)} ${d.substring(7)}" else d
    fun groupKey(f: String) = if (f.isBlank()) "not verified" else f.chunked(4).joinToString(" ").uppercase()
  }
}
