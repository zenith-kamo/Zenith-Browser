import UIKit

/// Finds the front-most view controller for presenting system UI.
enum ZenithPresenter {
  static func topViewController() -> UIViewController? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    let scene = scenes.first { $0.activationState == .foregroundActive } ?? scenes.first
    var controller = scene?.keyWindow?.rootViewController
    while let presented = controller?.presentedViewController {
      if presented is UIAlertController || presented is UIActivityViewController {
        return nil
      }
      controller = presented
    }
    return controller
  }

  /// Presents a share sheet for files or text.
  static func share(items: [Any], from sourceView: UIView? = nil) {
    guard let presenter = topViewController() else { return }
    let controller = UIActivityViewController(activityItems: items, applicationActivities: nil)
    if let popover = controller.popoverPresentationController {
      popover.sourceView = sourceView ?? presenter.view
      popover.sourceRect = sourceView?.bounds ?? CGRect(x: presenter.view.bounds.midX, y: presenter.view.bounds.midY, width: 1, height: 1)
      popover.permittedArrowDirections = []
    }
    presenter.present(controller, animated: true)
  }
}
