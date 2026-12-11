import UIKit
import WebKit

/// Small in-memory cache of tab thumbnails used by the tab switcher and page transitions.
final class ZenithThumbnailCache {
  static let shared = ZenithThumbnailCache()

  private let cache = NSCache<NSString, UIImage>()

  private init() {
    cache.countLimit = 40
    cache.totalCostLimit = 24 * 1024 * 1024
  }

  func image(for tabId: String) -> UIImage? {
    cache.object(forKey: tabId as NSString)
  }

  func store(_ image: UIImage, for tabId: String) {
    cache.setObject(image, forKey: tabId as NSString, cost: 640 * 360)
  }

  /// Asks WebKit for a fresh snapshot and stores it for instant display later.
  @MainActor
  func refresh(tabId: String, webView: WKWebView? = nil) {
    guard let target = webView ?? ZenithHub.shared.tab(id: tabId)?.webView else { return }
    let configuration = WKSnapshotConfiguration()
    configuration.snapshotWidth = NSNumber(value: 640)
    configuration.afterScreenUpdates = false
    target.takeSnapshot(with: configuration) { [weak self] image, _ in
      guard let image else { return }
      self?.store(image, for: tabId)
    }
  }
}
