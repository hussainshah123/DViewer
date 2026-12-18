package com.viewer.drs

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

// Starts listening again after a reboot or an app update — only if the person left sharing on.
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) {
    when (intent.action) {
      Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED ->
        if (HostController.enabled(ctx)) DrsHostService.startListening(ctx)
    }
  }
}
