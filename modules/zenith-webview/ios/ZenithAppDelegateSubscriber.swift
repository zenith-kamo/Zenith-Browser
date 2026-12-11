import ExpoModulesCore
import UIKit

/// Forwards external URLs (`zenith://…`, shared links) to the module as `onOpenUrl`.
public class ZenithAppDelegateSubscriber: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    open url: URL,
    options: [UIApplication.OpenURLOptionsKey: Any] = [:]
  ) -> Bool {
    ZenithAppDelegate.shared.handle(url: url)
    return true
  }
}
