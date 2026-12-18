package com.viewer.drs

import android.content.Context
import android.view.SurfaceHolder
import android.view.SurfaceView
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp

// The remote desktop's picture: a SurfaceView whose window the native session draws into
// directly (ANativeWindow), so decoded frames never pass through Java or JavaScript. JS sizes the
// view to the remote aspect ratio; the buffer is the remote's own size and is scaled by the
// compositor.
class DrsVideoView(context: Context) : SurfaceView(context), SurfaceHolder.Callback {
  private var handle = 0L
  private var hasSurface = false

  init {
    holder.addCallback(this)
  }

  fun setSession(h: Long) {
    if (h == handle) return
    if (handle != 0L) DrsNative.nativeSetSurface(handle, null)
    handle = h
    if (handle != 0L && hasSurface) DrsNative.nativeSetSurface(handle, holder.surface)
  }

  override fun surfaceCreated(holder: SurfaceHolder) {
    hasSurface = true
    if (handle != 0L) DrsNative.nativeSetSurface(handle, holder.surface)
  }

  override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {}

  override fun surfaceDestroyed(holder: SurfaceHolder) {
    hasSurface = false
    if (handle != 0L) DrsNative.nativeSetSurface(handle, null)
  }

  override fun onDetachedFromWindow() {
    if (handle != 0L) DrsNative.nativeSetSurface(handle, null)
    super.onDetachedFromWindow()
  }
}

class DrsVideoViewManager : SimpleViewManager<DrsVideoView>() {
  override fun getName() = "DrsVideoView"

  override fun createViewInstance(ctx: ThemedReactContext) = DrsVideoView(ctx)

  @ReactProp(name = "session")
  fun setSession(view: DrsVideoView, session: String?) {
    view.setSession(session?.toLongOrNull() ?: 0L)
  }
}
