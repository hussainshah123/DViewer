package com.viewer

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.facebook.react.common.assets.ReactFontManager

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // The desktop C++ core, viewer half (libdrsviewer.so).
          add(com.viewer.drs.DrsPackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    // Work Sans from res/font/work_sans.xml; fontWeight 400/500/600/700 select the bundled faces.
    ReactFontManager.getInstance().addCustomFont(this, "Work Sans", R.font.work_sans)
    loadReactNative(this)
  }
}
