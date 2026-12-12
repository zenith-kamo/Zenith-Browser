import Foundation
import UIKit
import UniformTypeIdentifiers
import WebKit

/// Delegate target shared by the hub and the module layer.
protocol ZenithBrowserTabHost: AnyObject {
  func handlePopup(tab: ZenithBrowserTab, url: URL)
  func requestCapturePermission(for tab: ZenithBrowserTab, kind: String, decision: @escaping (Bool) -> Void)
  func evaluateMetadata(tab: ZenithBrowserTab)
  func scheduleState(for tab: ZenithBrowserTab?)
  func emitExternalScheme(tab: ZenithBrowserTab, url: URL)
  func emitToast(_ message: String)
  func registerDownload(_ download: WKDownload, tab: ZenithBrowserTab)
  func handleDownload(
    _ download: WKDownload,
    tab: ZenithBrowserTab,
    response: URLResponse,
    suggestedFilename: String
  ) -> URL
  func finishDownload(_ download: WKDownload)
  func failDownload(_ download: WKDownload, error: String)
  func openNewTab(url: String)
  /// Opens a link without switching focus (long-press "open in background").
  func openNewTabInBackground(url: String)
  /// Hands a link download to the tab so progress is reported like a normal download.
  func startDownload(url: URL, in tab: ZenithBrowserTab)
  /// Copies the link's visible text (not the href) to the pasteboard.
  func copyLinkText(in tab: ZenithBrowserTab)
  /// Marks "rendered but not finished"; if nothing moves for 20s JS offers a retry.
  func armStallWatchdog(for tab: ZenithBrowserTab)
}

/// Navigation, UI and download delegate for one tab.
final class ZenithNavigationDelegate: NSObject, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
  weak var tab: ZenithBrowserTab?
  weak var host: ZenithBrowserTabHost?

  init(tab: ZenithBrowserTab) {
    self.tab = tab
    super.init()
  }

  // MARK: - Navigation policy

  func webView(
    _ webView: WKWebView,
    decidePolicyFor navigationAction: WKNavigationAction,
    decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
  ) {
    guard let tab, let url = navigationAction.request.url else {
      decisionHandler(.allow)
      return
    }
    tab.applyJavascriptPolicy(for: url.host ?? "")
    let scheme = url.scheme?.lowercased() ?? ""
    if navigationAction.shouldPerformDownload {
      decisionHandler(.download)
      return
    }
    switch scheme {
    case "http", "https", "about", "blob", "data":
      if navigationAction.targetFrame == nil {
        decisionHandler(.cancel)
        if scheme == "http" || scheme == "https" {
          host?.handlePopup(tab: tab, url: url)
        }
        return
      }
      decisionHandler(.allow)
    case "mailto", "tel", "sms", "facetime", "maps", "itms-apps", "itms", "shoebox":
      decisionHandler(.cancel)
      host?.emitExternalScheme(tab: tab, url: url)
    default:
      decisionHandler(.cancel)
      host?.emitExternalScheme(tab: tab, url: url)
    }
  }

  func webView(
    _ webView: WKWebView,
    decidePolicyFor navigationResponse: WKNavigationResponse,
    decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void
  ) {
    if let http = navigationResponse.response as? HTTPURLResponse {
      tab?.httpStatusCode = http.statusCode
    }
    if navigationResponse.canShowMIMEType {
      decisionHandler(.allow)
    } else {
      decisionHandler(.download)
    }
  }

  func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
    host?.scheduleState(for: tab)
  }

  /// The response was accepted and rendering starts here — the last point of a load that
  /// can still turn into a blank page, so JavaScript's stall watchdog re-arms from it.
  func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
    if let url = webView.url {
      tab?.lastURL = url.absoluteString
    }
    host?.scheduleState(for: tab)
    host?.armStallWatchdog(for: tab)
  }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    guard let tab else { return }
    tab.lastURL = webView.url?.absoluteString ?? tab.lastURL
    if let title = webView.title, !title.isEmpty {
      tab.lastTitle = title
    }
    host?.scheduleState(for: tab)
    host?.evaluateMetadata(tab: tab)
  }

  func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
    reportNavigationFailure(error)
    host?.scheduleState(for: tab)
  }

  func webView(
    _ webView: WKWebView,
    didFailProvisionalNavigation navigation: WKNavigation!,
    withError error: Error
  ) {
    reportNavigationFailure(error)
    host?.scheduleState(for: tab)
  }

  private func reportNavigationFailure(_ error: Error) {
    let failure = error as NSError
    guard failure.domain != NSURLErrorDomain || failure.code != NSURLErrorCancelled else { return }
    host?.emitToast("ページを読み込めませんでした: \(error.localizedDescription)")
  }

  /// WebKit killed the render process (usually memory pressure). The page would
  /// otherwise stay blank, so it is loaded again and the user is told why.
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    host?.emitToast("ページのプロセスが終了したため再読み込みしました。")
    let target = webView.url?.absoluteString ?? tab?.lastURL ?? ""
    guard !target.isEmpty, !target.lowercased().hasPrefix("about:"), let tab else {
      webView.reload()
      return
    }
    tab.load(url: target)
  }

  func webView(
    _ webView: WKWebView,
    navigationAction: WKNavigationAction,
    didBecome download: WKDownload
  ) {
    download.delegate = self
    guard let tab else { return }
    host?.registerDownload(download, tab: tab)
  }

  func webView(
    _ webView: WKWebView,
    navigationResponse: WKNavigationResponse,
    didBecome download: WKDownload
  ) {
    download.delegate = self
    guard let tab else { return }
    host?.registerDownload(download, tab: tab)
  }

  // MARK: - UI delegate

  func webView(
    _ webView: WKWebView,
    createWebViewWith configuration: WKWebViewConfiguration,
    for navigationAction: WKNavigationAction,
    windowFeatures: WKWindowFeatures
  ) -> WKWebView? {
    guard let tab, let host else { return nil }
    var target = navigationAction.request.url
    if target == nil || target?.absoluteString == "about:blank" {
      target = navigationAction.sourceFrame.request.url
    }
    guard let url = target else { return nil }
    host.handlePopup(tab: tab, url: url)
    return nil
  }

  @available(iOS 15.0, *)
  func webView(
    _ webView: WKWebView,
    requestMediaCapturePermissionFor origin: WKSecurityOrigin,
    initiatedByFrame frame: WKFrameInfo,
    type: WKMediaCaptureType,
    decisionHandler: @escaping (WKPermissionDecision) -> Void
  ) {
    guard let tab, let host else {
      decisionHandler(.deny)
      return
    }
    let kind = type == .microphone ? "microphone" : "camera"
    host.requestCapturePermission(for: tab, kind: kind) { allowed in
      decisionHandler(allowed ? .grant : .deny)
    }
  }

  func webView(
    _ webView: WKWebView,
    runJavaScriptAlertPanelWithMessage message: String,
    initiatedByFrame frame: WKFrameInfo,
    completionHandler: @escaping () -> Void
  ) {
    let controller = UIAlertController(title: nil, message: message, preferredStyle: .alert)
    controller.addAction(UIAlertAction(title: "OK", style: .default) { _ in
      completionHandler()
    })
    if !Self.present(controller) {
      completionHandler()
    }
  }

  func webView(
    _ webView: WKWebView,
    runJavaScriptConfirmPanelWithMessage message: String,
    initiatedByFrame frame: WKFrameInfo,
    completionHandler: @escaping (Bool) -> Void
  ) {
    let controller = UIAlertController(title: nil, message: message, preferredStyle: .alert)
    controller.addAction(UIAlertAction(title: "キャンセル", style: .cancel) { _ in
      completionHandler(false)
    })
    controller.addAction(UIAlertAction(title: "OK", style: .default) { _ in
      completionHandler(true)
    })
    if !Self.present(controller) {
      completionHandler(false)
    }
  }

  func webView(
    _ webView: WKWebView,
    runJavaScriptTextInputPanelWithPrompt prompt: String,
    defaultText: String?,
    initiatedByFrame frame: WKFrameInfo,
    completionHandler: @escaping (String?) -> Void
  ) {
    let controller = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
    controller.addTextField { field in
      field.text = defaultText
    }
    controller.addAction(UIAlertAction(title: "キャンセル", style: .cancel) { _ in
      completionHandler(nil)
    })
    controller.addAction(UIAlertAction(title: "OK", style: .default) { _ in
      completionHandler(controller.textFields?.first?.text ?? "")
    })
    if !Self.present(controller) {
      completionHandler(nil)
    }
  }

  @available(iOS 18.4, *)
  func webView(
    _ webView: WKWebView,
    runOpenPanelWith parameters: WKOpenPanelParameters,
    initiatedByFrame frame: WKFrameInfo,
    completionHandler: @escaping ([URL]?) -> Void
  ) {
    _ = frame
    // A plain `.item` type keeps every file selectable; narrowing by `accept` is not
    // exposed by WKOpenPanelParameters, so the picker mirrors Safari's permissive list.
    let types: [UTType] = [.item]
    Task { @MainActor in
      let picked = await ZenithFilePanel.present(types: types, multiple: parameters.allowsMultipleSelection)
      completionHandler(picked)
    }
  }

  // MARK: - Link context menu

  /// Replaces WebKit's default peek UI with an explicit menu so every action is real:
  /// opening the link in a new tab, copying, sharing, downloading or opening in Safari.
  func webView(
    _ webView: WKWebView,
    contextMenuConfigurationForElement elementInfo: WKContextMenuElementInfo,
    completionHandler: @escaping (UIContextMenuConfiguration?) -> Void
  ) {
    guard let tab, let host, let url = elementInfo.linkURL else {
      completionHandler(nil)
      return
    }
    let href = url.absoluteString
    let configuration = UIContextMenuConfiguration(identifier: href as NSString, previewProvider: nil) { _ in
      let openNewTab = UIAction(
        title: "新しいタブで開く",
        image: UIImage(systemName: "plus.square.on.square")
      ) { _ in
        host.openNewTab(url: href)
      }
      let openInBackground = UIAction(
        title: "バックグラウンドで開く",
        image: UIImage(systemName: "square.on.square.dashed")
      ) { _ in
        host.openNewTabInBackground(url: href)
      }
      let copy = UIAction(title: "リンクをコピー", image: UIImage(systemName: "doc.on.doc")) { _ in
        UIPasteboard.general.url = url
        host.emitToast("リンクをコピーしました")
      }
      let copyText = UIAction(title: "リンクのテキストをコピー", image: UIImage(systemName: "character.cursor.ibeam")) { _ in
        Task { @MainActor in
          host.copyLinkText(in: tab)
        }
      }
      let share = UIAction(title: "共有", image: UIImage(systemName: "square.and.arrow.up")) { _ in
        Task { @MainActor in
          ZenithPresenter.share(items: [url], from: webView)
        }
      }
      let download = UIAction(
        title: "リンク先をダウンロード",
        image: UIImage(systemName: "arrow.down.circle")
      ) { _ in
        Task { @MainActor in
          host.startDownload(url: url, in: tab)
        }
      }
      let safari = UIAction(title: "Safari で開く", image: UIImage(systemName: "safari")) { _ in
        UIApplication.shared.open(url)
      }
      return UIMenu(title: "", children: [openNewTab, openInBackground, copy, copyText, share, download, safari])
    }
    completionHandler(configuration)
  }

  func webView(
    _ webView: WKWebView,
    contextMenuWillPresentForElement elementInfo: WKContextMenuElementInfo
  ) {
    hapticTap()
  }

  private func hapticTap() {
    let generator = UIImpactFeedbackGenerator(style: .light)
    generator.impactOccurred()
  }

  @discardableResult
  private static func present(_ controller: UIAlertController) -> Bool {
    guard let presenter = ZenithPresenter.topViewController(),
      presenter.presentedViewController == nil
    else {
      return false
    }
    presenter.present(controller, animated: true)
    return true
  }

  // MARK: - Downloads

  func download(
    _ download: WKDownload,
    decideDestinationUsing response: URLResponse,
    suggestedFilename: String,
    completionHandler: @escaping (URL?) -> Void
  ) {
    guard let tab, let host else {
      completionHandler(nil)
      return
    }
    let destination = host.handleDownload(
      download,
      tab: tab,
      response: response,
      suggestedFilename: suggestedFilename
    )
    completionHandler(destination)
  }

  func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
    host?.failDownload(download, error: error.localizedDescription)
  }

  func downloadDidFinish(_ download: WKDownload) {
    host?.finishDownload(download)
  }
}
