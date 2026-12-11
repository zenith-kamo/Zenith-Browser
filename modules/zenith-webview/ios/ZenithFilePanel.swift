import UIKit
import UniformTypeIdentifiers

/// Bridges the web view's file input (`<input type="file">`) to the system document picker.
/// WKWebView does not present a picker by itself, so `WKUIDelegate.runOpenPanelWith` is mapped
/// onto `UIDocumentPickerViewController` and the chosen URLs are returned to WebKit.
@MainActor
enum ZenithFilePanel {
  private static var pending: (([URL]?) -> Void)?
  private static var coordinator: AnyObject?

  /// Presents a picker and resolves with the selected URLs, or nil when cancelled.
  static func present(types: [UTType], multiple: Bool) async -> [URL]? {
    // Only one picker may be visible; a second request cancels the first.
    pending?(nil)
    pending = nil

    guard let presenter = ZenithPresenter.topViewController() else {
      return nil
    }
    let safeTypes = types.isEmpty ? [UTType.item] : types
    let picker = UIDocumentPickerViewController(forOpeningContentTypes: safeTypes, asCopy: true)
    picker.allowsMultipleSelection = multiple
    picker.shouldShowFileExtensions = true

    return await withCheckedContinuation { continuation in
      var resumed = false
      let finish: ([URL]?) -> Void = { urls in
        guard !resumed else { return }
        resumed = true
        pending = nil
        coordinator = nil
        continuation.resume(returning: urls)
      }
      let delegate = Coordinator(finish: finish)
      coordinator = delegate
      picker.delegate = delegate
      pending = finish
      presenter.present(picker, animated: true)
    }
  }

  private final class Coordinator: NSObject, UIDocumentPickerDelegate {
    private let finish: ([URL]?) -> Void

    init(finish: @escaping ([URL]?) -> Void) {
      self.finish = finish
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
      finish(urls)
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
      finish(nil)
    }
  }
}
