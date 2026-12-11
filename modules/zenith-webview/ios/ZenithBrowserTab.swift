import Foundation
import UIKit
import WebKit

enum ZenithFindAction: String {
  case next
  case previous
  case done
}

/// A single live `WKWebView` owned by a browser tab.
final class ZenithBrowserTab: NSObject {
  let tabId: String
  let profileId: String
  let webView: WKWebView

  weak var logger: ZenithLogSink?

  var lastTitle: String = ""
  var lastURL: String = ""
  var faviconURL: String = ""
  var httpStatusCode: Int = 0
  var contentBlocking: Bool = true
  var lastStateSignature: String = ""
  var isStateScheduled = false
  var contentRuleList: WKContentRuleList?
  weak var navigationDelegate: ZenithNavigationDelegate?

  var popupsEnabled: Bool = false
  var popupPolicy: [String: String] = [:]
  var permissionPolicy: [String: String] = [:]
  /// Global switch; per-host overrides live in `javascriptExceptions`.
  var javascriptEnabled: Bool = true
  /// Host (or subdomain) → explicit allow/deny chosen in the site settings screen.
  var javascriptExceptions: [String: Bool] = [:]

  private var observationTokens: [NSKeyValueObservation] = []
  private var pendingPermission: PendingPermission?

  init(tabId: String, profileId: String, webView: WKWebView) {
    self.tabId = tabId
    self.profileId = profileId
    self.webView = webView
    super.init()
    observe()
  }

  static func configuration(
    profileId: String,
    javascriptEnabled: Bool,
    popupsEnabled: Bool
  ) -> WKWebViewConfiguration {
    let configuration = WKWebViewConfiguration()
    configuration.websiteDataStore = ZenithDataStoreProvider.shared.store(for: profileId)
    configuration.defaultWebpagePreferences.allowsContentJavaScript = javascriptEnabled
    configuration.preferences.javaScriptCanOpenWindowsAutomatically = popupsEnabled
    configuration.preferences.isFraudulentWebsiteWarningEnabled = true
    return configuration
  }

  private func observe() {
    let titleToken = webView.observe(\.title, options: [.new]) { [weak self] _, _ in
      self?.logger?.scheduleState(for: self)
    }
    let urlToken = webView.observe(\.url, options: [.new]) { [weak self] _, _ in
      self?.logger?.scheduleState(for: self)
    }
    let progressToken = webView.observe(\.estimatedProgress, options: [.new]) { [weak self] _, _ in
      self?.logger?.scheduleState(for: self)
    }
    let loadingToken = webView.observe(\.isLoading, options: [.new]) { [weak self] _, _ in
      self?.logger?.scheduleState(for: self)
    }
    let backToken = webView.observe(\.canGoBack, options: [.new]) { [weak self] _, _ in
      self?.logger?.scheduleState(for: self)
    }
    let forwardToken = webView.observe(\.canGoForward, options: [.new]) { [weak self] _, _ in
      self?.logger?.scheduleState(for: self)
    }
    observationTokens = [titleToken, urlToken, progressToken, loadingToken, backToken, forwardToken]
  }

  // MARK: - Permissions

  /// Asks JavaScript for a decision and awaits the answer, denying after a timeout.
  func awaitPermission(kind: String, handler: @escaping (WKPendingPermission) -> Void) {
    pendingPermission?.handler(.deny)
    pendingPermission = nil
    let requestId = UUID().uuidString
    pendingPermission = PendingPermission(id: requestId, handler: handler)
    let host = webView.url?.host?.lowercased() ?? ""
    logger?.requestPermission(requestId: requestId, kind: kind, host: host, tabId: tabId)
    // No answer within 45s counts as a denial so WebKit never waits forever.
    DispatchQueue.main.asyncAfter(deadline: .now() + 45) { [weak self] in
      guard let self, let pending = self.pendingPermission, pending.id == requestId else { return }
      self.pendingPermission = nil
      handler(.deny)
    }
  }

  func resolvePermission(requestId: String, allow: Bool) {
    guard let pending = pendingPermission, pending.id == requestId else {
      return
    }
    pendingPermission = nil
    pending.handler(allow ? .allow : .deny)
  }

  /// Adds the compiled tracking blocker. Rule lists only affect subsequent requests.
  func attachContentRuleList(_ list: WKContentRuleList) {
    let controller = webView.configuration.userContentController
    controller.removeAllContentRuleLists()
    controller.add(list)
    contentRuleList = list
  }

  func detachContentRuleList() {
    webView.configuration.userContentController.removeAllContentRuleLists()
    contentRuleList = nil
  }

  // MARK: - Navigation

  func load(url: String) {
    let value = url.trimmingCharacters(in: .whitespacesAndNewlines)
    if value.lowercased() == "about:blank", let blank = URL(string: "about:blank") {
      httpStatusCode = 0
      webView.load(URLRequest(url: blank))
      return
    }
    guard value.zenithIsWebURL(), let parsed = URL(string: value) else {
      return
    }
    httpStatusCode = 0
    webView.load(URLRequest(url: parsed))
  }

  func goBack() {
    guard webView.canGoBack else { return }
    webView.goBack()
  }

  func goForward() {
    guard webView.canGoForward else { return }
    webView.goForward()
  }

  func reload() {
    guard webView.url != nil else { return }
    webView.reload()
  }

  func stopLoading() {
    webView.stopLoading()
  }

  // MARK: - Per-site JavaScript

  /// Falls back from the exact host to its parent domains, then the profile default.
  func javascriptAllowed(for host: String) -> Bool {
    let value = host.lowercased()
    guard !value.isEmpty else { return javascriptEnabled }
    for (pattern, allowed) in javascriptExceptions {
      let candidate = pattern.lowercased()
      if value == candidate || value.hasSuffix("." + candidate) {
        return allowed
      }
    }
    return javascriptEnabled
  }

  /// Per-site JavaScript cannot be preconfigured for an unknown host with a single web
  /// view, so the decision is applied as soon as WebKit knows which page is loading.
  func applyJavascriptPolicy(for host: String) {
    webView.configuration.defaultWebpagePreferences.allowsContentJavaScript =
      javascriptAllowed(for: host)
  }

  /// Desktop mode is a page-level content mode; WebKit only applies it after a reload.
  func reloadWithContentMode(desktop: Bool) {
    let mode: WKWebpagePreferences.ContentMode = desktop ? .desktop : .recommended
    webView.configuration.defaultWebpagePreferences.preferredContentMode = mode
    if webView.url != nil {
      webView.reload()
    }
  }

  /// Leaves no trace behind: stops loading, clears cookies for the current host and
  /// returns to a blank page (used when a private tab is closed).
  func wipeSession() {
    webView.stopLoading()
    let host = webView.url?.host?.lowercased() ?? ""
    let store = webView.configuration.websiteDataStore
    if !host.isEmpty {
      store.httpCookieStore.getAllCookies { cookies in
        for cookie in cookies where host.hasSuffix(cookie.domain) || cookie.domain.hasSuffix(host) {
          store.httpCookieStore.delete(cookie)
        }
      }
    }
    webView.loadHTMLString("", baseURL: nil)
  }

  /// Remembers the current page as a thumbnail before the view goes away.
  @MainActor
  func captureThumbnail() {
    ZenithThumbnailCache.shared.refresh(tabId: tabId, webView: webView)
  }

  func teardown() {
    pendingPermission?.handler(.deny)
    pendingPermission = nil
    webView.stopLoading()
    webView.navigationDelegate = nil
    webView.uiDelegate = nil
    for token in observationTokens {
      token.invalidate()
    }
    observationTokens = []
    navigationDelegate = nil
    webView.removeFromSuperview()
  }
}

struct PendingPermission {
  let id: String
  let handler: (WKPendingPermission) -> Void
}

enum WKPendingPermission {
  case allow
  case deny
}

enum ZenithPopupPolicy {
  case allow
  case block
  case ask
}

protocol ZenithLogSink: AnyObject {
  func scheduleState(for tab: ZenithBrowserTab?)
  func emitState(_ state: ZenithTabState)
  func requestPermission(requestId: String, kind: String, host: String, tabId: String)
  func openNewTab(url: String)
  func openNewTabInBackground(url: String)
  func startDownload(url: URL, in tab: ZenithBrowserTab)
  func copyLinkText(in tab: ZenithBrowserTab)
  func emitToast(_ message: String)
}
