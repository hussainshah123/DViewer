import UIKit

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
  func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    // The broadcast extension's consent answers arrive as notification responses; the handler
    // (Drs/DrsBroadcastConsent.mm) must be the delegate before launch ends.
    if let consent = NSClassFromString("DrsBroadcastConsent") as AnyObject? {
      _ = consent.perform(NSSelectorFromString("install"))
    }
    return true
  }
}
