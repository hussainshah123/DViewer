package com.viewer.drs

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Path
import android.os.Build
import android.os.Bundle
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

// Carries out the desktop's input on this phone: gestures, Back/Home/Recents, and typing into the
// focused field. It acts ONLY when the core injects — which happens only inside a session the person
// accepted with control allowed — and it observes nothing on its own.
class DrsAccessibilityService : AccessibilityService() {
  override fun onServiceConnected() {
    instance = this
  }

  override fun onDestroy() {
    if (instance === this) instance = null
    super.onDestroy()
  }

  override fun onUnbind(intent: android.content.Intent?): Boolean {
    if (instance === this) instance = null
    return super.onUnbind(intent)
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {}
  override fun onInterrupt() {}

  fun gesture(xs: FloatArray, ys: FloatArray, durationMs: Int) {
    if (xs.isEmpty()) return
    val path = Path().apply {
      moveTo(xs[0], ys[0])
      if (xs.size == 1) lineTo(xs[0], ys[0]) else for (i in 1 until xs.size) lineTo(xs[i], ys[i])
    }
    val stroke = GestureDescription.StrokeDescription(path, 0, durationMs.coerceIn(1, 10_000).toLong())
    dispatchGesture(GestureDescription.Builder().addStroke(stroke).build(), null, null)
  }

  private fun focusedField(): AccessibilityNodeInfo? =
    rootInActiveWindow?.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)?.takeIf { it.isEditable }

  private fun currentText(node: AccessibilityNodeInfo): String {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && node.isShowingHintText) return ""
    return node.text?.toString() ?: ""
  }

  private fun setText(node: AccessibilityNodeInfo, text: String) {
    val args = Bundle().apply {
      putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text)
    }
    node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
    val sel = Bundle().apply {
      putInt(AccessibilityNodeInfo.ACTION_ARGUMENT_SELECTION_START_INT, text.length)
      putInt(AccessibilityNodeInfo.ACTION_ARGUMENT_SELECTION_END_INT, text.length)
    }
    node.performAction(AccessibilityNodeInfo.ACTION_SET_SELECTION, sel)
  }

  fun typeChar(codepoint: Int) {
    val node = focusedField() ?: return
    setText(node, currentText(node) + String(Character.toChars(codepoint)))
  }

  fun textEdit(code: Int) {
    val node = focusedField() ?: return
    when (code) {
      1 -> { // backspace
        val t = currentText(node)
        if (t.isNotEmpty()) setText(node, t.substring(0, t.offsetByCodePoints(t.length, -1)))
      }
      2 -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        node.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.id)
      }
    }
  }

  companion object {
    @Volatile var instance: DrsAccessibilityService? = null
  }
}
