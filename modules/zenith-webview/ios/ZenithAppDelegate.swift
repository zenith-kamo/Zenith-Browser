import Foundation
import UIKit

/// Receives URLs opened through the app's URL scheme or external links.
final class ZenithAppDelegate: NSObject {
  static let shared = ZenithAppDelegate()
  var openURLHandler: ((String) -> Void)?
  private override init() { super.init() }

  func handle(url: URL) {
    let value = url.absoluteString
    DispatchQueue.main.async { [weak self] in
      self?.openURLHandler?(value)
    }
  }
}
