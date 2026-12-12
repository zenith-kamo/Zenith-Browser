import Foundation
import UIKit
import WebKit

/// Snapshot of a live tab, forwarded to JavaScript as `onState`.
extension ZenithBrowserTab {
  @MainActor
  func publishState() {
    let url = webView.url?.absoluteString ?? lastURL
    let scheme = webView.url?.scheme?.lowercased() ?? ""
    let title = (webView.title?.isEmpty == false) ? (webView.title ?? lastTitle) : lastTitle
    let state = ZenithTabState(
      tabId: tabId,
      title: title,
      url: url,
      faviconUrl: faviconURL,
      canGoBack: webView.canGoBack,
      canGoForward: webView.canGoForward,
      isLoading: webView.isLoading,
      progress: webView.isLoading ? max(0.02, min(1, webView.estimatedProgress)) : 0,
      secure: scheme == "https" || scheme == "wss",
      host: webView.url?.host?.lowercased() ?? "",
      httpStatusCode: httpStatusCode,
      stallWatch: stallWatchRound
    )
    let signature = [
      state.title,
      state.url,
      state.faviconUrl,
      "\(state.isLoading)",
      "\(Int(state.progress * 100))",
      "\(state.canGoBack)",
      "\(state.canGoForward)",
      "\(state.httpStatusCode)",
      "\(state.stallWatch)",
    ].joined(separator: "|")
    guard signature != lastStateSignature else { return }
    lastStateSignature = signature
    logger?.emitState(state)
  }
}
