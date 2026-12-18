package com.viewer.drs

import android.app.Activity
import android.content.Intent
import android.media.projection.MediaProjectionManager
import android.os.Bundle

// Shows Android's own "Start recording or casting with DViewer?" dialog — the OS-level consent for
// screen capture — and hands the answer to DrsHostService. It is only ever started after the person
// has already accepted the session inside DViewer, so this is the second of two yeses.
class ProjectionActivity : Activity() {
  private var width = 0
  private var height = 0

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    width = intent.getIntExtra(EXTRA_WIDTH, 0)
    height = intent.getIntExtra(EXTRA_HEIGHT, 0)
    if (savedInstanceState == null) {
      val mpm = getSystemService(MediaProjectionManager::class.java)
      @Suppress("DEPRECATION")
      startActivityForResult(mpm.createScreenCaptureIntent(), REQUEST)
    }
  }

  @Deprecated("Activity result API is not used for a one-shot translucent activity")
  override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
    @Suppress("DEPRECATION")
    super.onActivityResult(requestCode, resultCode, data)
    if (requestCode == REQUEST) {
      if (resultCode == RESULT_OK && data != null) {
        DrsHostService.start(this, resultCode, data, width, height)
      } else {
        DrsNative.nativeProjectionResult(false)
      }
    }
    finish()
  }

  companion object {
    private const val REQUEST = 4242
    const val EXTRA_WIDTH = "w"
    const val EXTRA_HEIGHT = "h"
  }
}
