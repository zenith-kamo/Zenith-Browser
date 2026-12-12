import Foundation
import UIKit
import WebKit
import ExpoModulesCore

/// Owns live tabs, bridges WebKit events to JavaScript and implements browsing commands.
final class ZenithHub: NSObject, ZenithLogSink, WKScriptMessageHandler, ZenithBrowserTabHost {
  static let shared = ZenithHub()

  private(set) var tabs: [String: ZenithBrowserTab] = [:]
  private(set) var activeTabId: String = ""
  var eventSink: ((String, [String: Any]) -> Void)?

  private var scheduledTabs: Set<String> = []
  private var tabOptions: [String: ZenithTabOptions] = [:]
  private var permissionTabs: [String: String] = [:]
  private var downloadOwners: [ObjectIdentifier: (tabId: String, profileId: String)] = [:]
  private var downloadRecords: [ObjectIdentifier: ZenithDownloadRecord] = [:]
  private var downloadCounter = 0
  private var snapshots: Set<String> = []
  let metadataHandler = "zenithMeta"

  /// The private profile never survives a session, so it skips thumbnail capture.
  private let privateProfileId = "private"

  private override init() {
    super.init()
  }

  // MARK: - Tabs

  func makeTab(tabId: String, profileId: String, options: ZenithTabOptions) -> ZenithBrowserTab {
    if let existing = tabs[tabId] {
      return existing
    }
    let configuration = ZenithBrowserTab.configuration(
      profileId: profileId,
      javascriptEnabled: options.javascriptEnabled,
      popupsEnabled: options.popupsEnabled
    )
    if options.desktopMode {
      configuration.defaultWebpagePreferences.preferredContentMode = .desktop
    }
    let controller = configuration.userContentController
    controller.addUserScript(
      WKUserScript(
        source: ZenithInjectedScripts.metadata,
        injectionTime: .atDocumentEnd,
        forMainFrameOnly: true
      )
    )
    let denied = options.geolocationDeniedHosts
    if !denied.isEmpty {
      controller.addUserScript(
        WKUserScript(
          source: ZenithInjectedScripts.geolocationDeniedHosts(denied),
          injectionTime: .atDocumentStart,
          forMainFrameOnly: false
        )
      )
    }
    controller.add(self, name: metadataHandler)

    let webView = WKWebView(frame: .zero, configuration: configuration)
    webView.allowsBackForwardNavigationGestures = true
    webView.allowsLinkPreview = true
    webView.scrollView.contentInsetAdjustmentBehavior = .never
    webView.isOpaque = false
    webView.backgroundColor = .clear
    if #available(iOS 16.4, *) {
      webView.isInspectable = options.inspectable
    }

    let tab = ZenithBrowserTab(tabId: tabId, profileId: profileId, webView: webView)
    tab.logger = self
    tab.javascriptEnabled = options.javascriptEnabled
    tab.javascriptExceptions = options.javascriptExceptions
    tab.popupsEnabled = options.popupsEnabled
    tab.popupPolicy = options.popupPolicy
    tab.permissionPolicy = options.geolocationPolicy
    tab.contentBlocking = options.contentBlocking
    let delegate = ZenithNavigationDelegate(tab: tab)
    delegate.host = self
    tab.navigationDelegate = delegate
    webView.navigationDelegate = delegate
    webView.uiDelegate = delegate

    tabs[tabId] = tab
    tabOptions[tabId] = options
    if activeTabId.isEmpty {
      activeTabId = tabId
    }
    configureUserAgent(webView: webView, options: options)
    if options.contentBlocking {
      ZenithContentRules.ruleList { [weak tab] list in
        guard let tab, let list else { return }
        tab.attachContentRuleList(list)
      }
    }
    return tab
  }

  /// Applies the user agent derived from the profile's desktop / custom UA choice.
  private func configureUserAgent(webView: WKWebView, options: ZenithTabOptions) {
    let agent = options.effectiveUserAgent
    webView.customUserAgent = agent.isEmpty ? nil : agent
  }

  func applyOptions(tabId: String, options: ZenithTabOptions) {
    guard let tab = tabs[tabId] else { return }
    let previous = tabOptions[tabId] ?? ZenithTabOptions()
    guard previous != options else { return }
    tabOptions[tabId] = options
    tab.javascriptEnabled = options.javascriptEnabled
    tab.javascriptExceptions = options.javascriptExceptions
    tab.popupsEnabled = options.popupsEnabled
    tab.popupPolicy = options.popupPolicy
    tab.permissionPolicy = options.geolocationPolicy
    tab.webView.configuration.preferences.javaScriptCanOpenWindowsAutomatically = options.popupsEnabled
    if #available(iOS 16.4, *) {
      tab.webView.isInspectable = options.inspectable
    }
    let userAgentChanged = previous.customUserAgent != options.customUserAgent
    let contentModeChanged = previous.desktopMode != options.desktopMode
    let javascriptChanged =
      previous.javascriptEnabled != options.javascriptEnabled
      || previous.javascriptExceptions != options.javascriptExceptions
    if userAgentChanged {
      let agent = options.effectiveUserAgent
      tab.webView.customUserAgent = agent.isEmpty ? nil : agent
    }
    if contentModeChanged {
      let mode: WKWebpagePreferences.ContentMode = options.desktopMode ? .desktop : .recommended
      tab.webView.configuration.defaultWebpagePreferences.preferredContentMode = mode
    }
    var reloadReason: String?
    if userAgentChanged {
      reloadReason = "ユーザーエージェントを変更しました。ページを再読み込みします。"
    } else if contentModeChanged {
      reloadReason = "表示モードを変更しました。ページを再読み込みします。"
    } else if javascriptChanged {
      reloadReason = "JavaScript の設定を変更しました。ページを再読み込みします。"
    }
    tab.applyJavascriptPolicy(for: tab.webView.url?.host ?? "")
    if let reloadReason, let current = tab.webView.url?.absoluteString,
      !current.lowercased().hasPrefix("about:") {
      // Explicit reload rather than `reload()`: WebKit keeps the old webpage preferences
      // for a reload, and the JavaScript decision may have just flipped.
      tab.load(url: current)
      emitToast(reloadReason)
    }
    if previous.contentBlocking != options.contentBlocking {
      tab.contentBlocking = options.contentBlocking
      if options.contentBlocking {
        ZenithContentRules.ruleList { [weak tab] list in
          guard let tab, let list else { return }
          tab.attachContentRuleList(list)
        }
      } else {
        tab.detachContentRuleList()
      }
    }
  }

  func tab(id: String) -> ZenithBrowserTab? {
    tabs[id]
  }

  func tab(for webView: WKWebView) -> ZenithBrowserTab? {
    tabs.values.first { $0.webView === webView }
  }

  func setActive(tabId: String) {
    if tabs[tabId] != nil {
      activeTabId = tabId
    }
  }

  @MainActor
  func releaseTab(id: String) {
    guard let tab = tabs[id] else { return }
    if tab.profileId != privateProfileId {
      tab.captureThumbnail()
    }
    tabs.removeValue(forKey: id)
    tabOptions.removeValue(forKey: id)
    tab.teardown()
    if activeTabId == id {
      activeTabId = tabs.keys.first ?? ""
    }
  }


  @MainActor
  func releaseTabs(inProfile profileId: String) {
    let ids = tabs.values.filter { $0.profileId == profileId }.map(\.tabId)
    for id in ids {
      releaseTab(id: id)
    }
  }

  // MARK: - Live state

  func scheduleState(for tab: ZenithBrowserTab?) {
    guard let tab, !scheduledTabs.contains(tab.tabId) else { return }
    scheduledTabs.insert(tab.tabId)
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) { [weak self, weak tab] in
      guard let self else { return }
      self.scheduledTabs.remove(tab?.tabId ?? "")
      tab?.publishState()
    }
  }

  /// Publishes right away and once more after the current run loop, so the moment a
  /// response starts rendering always reaches JavaScript even if a snapshot was taken
  /// just before it.
  func scheduleSnapshots(for tab: ZenithBrowserTab) {
    tab.publishState()
    DispatchQueue.main.async { [weak tab] in
      tab?.publishState()
    }
  }

  func emitState(_ state: ZenithTabState) {
    var payload: [String: Any] = state.toDictionary(appContext: nil)
    payload["activeTabId"] = activeTabId
    send("onState", payload)
  }

  func requestPermission(requestId: String, kind: String, host: String, tabId: String) {
    permissionTabs[requestId] = tabId
    send("onPermissionRequest", ["requestId": requestId, "tabId": tabId, "kind": kind, "host": host])
  }

  func respondToPermission(requestId: String, allow: Bool) {
    guard let tabId = permissionTabs.removeValue(forKey: requestId), let tab = tabs[tabId] else { return }
    tab.resolvePermission(requestId: requestId, allow: allow)
  }

  func send(_ event: String, _ payload: [String: Any]) {
    eventSink?(event, payload)
  }

  func userContentController(
    _ userContentController: WKUserContentController,
    didReceive message: WKScriptMessage
  ) {
    guard message.name == metadataHandler,
      message.frameInfo.isMainFrame,
      let webView = message.webView,
      let payload = message.body as? [String: Any]
    else {
      return
    }
    let favicon = payload["favicon"] as? String ?? ""
    let title = payload["title"] as? String ?? ""
    DispatchQueue.main.async { [weak self, weak webView] in
      guard let self, let webView, let tab = self.tab(for: webView) else { return }
      if !favicon.isEmpty {
        tab.faviconURL = favicon
      }
      if !title.isEmpty {
        tab.lastTitle = title
      }
      self.scheduleState(for: tab)
    }
  }

  // MARK: - Commands

  /// Highlights the next occurrence and lets WebKit own the match state.
  @MainActor
  func find(tabId: String, query: String, caseSensitive: Bool, backwards: Bool) async -> [String: Any] {
    guard let tab = tabs[tabId] else {
      return ["matches": 0, "index": 0, "found": false]
    }
    guard !query.isEmpty else {
      tab.webView.find("") { _ in }
      return ["matches": 0, "index": 0, "found": false]
    }
    let configuration = WKFindConfiguration()
    configuration.caseSensitive = caseSensitive
    configuration.backwards = backwards
    configuration.wraps = true
    // WebKit only reports whether a match was found, so the bar shows a match/no-match
    // state instead of a fake "3 of 12" counter.
    let found: Bool = await withCheckedContinuation { continuation in
      tab.webView.find(query, configuration: configuration) { result in
        continuation.resume(returning: result.matchFound)
      }
    }
    return ["matches": found ? 1 : 0, "index": found ? 1 : 0, "found": found]
  }

  func clearFind(tabId: String) {
    tabs[tabId]?.webView.find("") { _ in }
  }
}

// MARK: - ZenithBrowserTabHost

extension ZenithHub {
  func handlePopup(tab: ZenithBrowserTab, url: URL) {
    let host = url.host?.lowercased() ?? ""
    let policy = tab.popupPolicy[host] ?? (tab.popupsEnabled ? "ask" : "deny")
    switch policy {
    case "allow":
      openNewTab(url: url.absoluteString)
    case "ask":
      send("onPopupBlocked", ["tabId": tab.tabId, "profileId": tab.profileId, "url": url.absoluteString, "host": host])
    default:
      send("onPopupBlocked", ["tabId": tab.tabId, "profileId": tab.profileId, "url": url.absoluteString, "host": host, "blocked": true])
    }
  }

  func requestCapturePermission(for tab: ZenithBrowserTab, kind: String, decision: @escaping (Bool) -> Void) {
    let host = tab.webView.url?.host?.lowercased() ?? ""
    let key = kind + "@" + host
    if let policy = tab.permissionPolicy[key] ?? tab.permissionPolicy[kind] {
      decision(policy == "allow")
      return
    }
    tab.awaitPermission(kind: kind) { pending in
      decision(pending == .allow)
    }
  }

  func evaluateMetadata(tab: ZenithBrowserTab) {
    let script = """
    (function () {
      try {
        var icons = document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]');
        var href = '';
        for (var i = 0; i < icons.length; i++) {
          var candidate = icons[i].getAttribute('href');
          if (!candidate) { continue; }
          try { href = new URL(candidate, location.href).href; } catch (e) { href = candidate; }
          break;
        }
        return JSON.stringify({ href: href, title: document.title || '' });
      } catch (error) {
        return '';
      }
    })()
    """
    tab.webView.evaluateJavaScript(script) { [weak tab] result, _ in
      guard let tab, let raw = result as? String, !raw.isEmpty,
        let data = raw.data(using: .utf8),
        let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
      else { return }
      DispatchQueue.main.async {
        if let href = json["href"] as? String, !href.isEmpty {
          tab.faviconURL = href
        }
        if let title = json["title"] as? String, !title.isEmpty {
          tab.lastTitle = title
        }
        ZenithHub.shared.scheduleState(for: tab)
      }
    }
  }

  func emitExternalScheme(tab: ZenithBrowserTab, url: URL) {
    send("onExternalScheme", ["tabId": tab.tabId, "url": url.absoluteString, "scheme": url.scheme ?? ""])
  }

  func armStallWatchdog(for tab: ZenithBrowserTab) {
    tab.armStallWatchdog()
  }

  func emitToast(_ message: String) {
    send("onToast", ["message": message])
  }

  func openNewTab(url: String) {
    send("onOpenTab", ["url": url])
  }

  func openNewTabInBackground(url: String) {
    send("onOpenTab", ["url": url, "background": true])
  }

  func startDownload(url: URL, in tab: ZenithBrowserTab) {
    let request = URLRequest(url: url)
    tab.webView.startDownload(using: request) { [weak self, weak tab] download in
      guard let self, let tab else { return }
      self.registerDownload(download, tab: tab)
      download.delegate = tab.navigationDelegate
    }
  }

  func copyLinkText(in tab: ZenithBrowserTab) {
    // The context menu does not hand over the anchor's text, so read the anchor's
    // `innerText` (or the current text selection) before copying.
    let script = """
    (function () {
      var node = document.querySelector('a'), selected = window.getSelection();
      if (selected && !selected.isCollapsed) { return String(selected).trim(); }
      return node ? (node.innerText || node.textContent || '').trim() : '';
    })()
    """
    tab.webView.evaluateJavaScript(script) { [weak self] result, _ in
      Task { @MainActor in
        let text = (result as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        guard !text.isEmpty else {
          self?.emitToast("コピーできるテキストがありません")
          return
        }
        UIPasteboard.general.string = text
        self?.emitToast("リンクのテキストをコピーしました")
      }
    }
  }

  // MARK: - Downloads

  func registerDownload(_ download: WKDownload, tab: ZenithBrowserTab) {
    downloadOwners[ObjectIdentifier(download)] = (tab.tabId, tab.profileId)
  }

  func handleDownload(
    _ download: WKDownload,
    tab: ZenithBrowserTab,
    response: URLResponse,
    suggestedFilename: String
  ) -> URL {
    let key = ObjectIdentifier(download)
    let owner = downloadOwners.removeValue(forKey: key) ?? (tabId: tab.tabId, profileId: tab.profileId)
    downloadCounter += 1
    let destination = ZenithFiles.uniqueDestination(for: suggestedFilename)
    let expected = response.expectedContentLength
    let id = "dl-\(Int(Date().timeIntervalSince1970))-\(downloadCounter)"
    let record = ZenithDownloadRecord(
      id: id,
      tabId: owner.tabId,
      profileId: owner.profileId,
      url: response.url?.absoluteString ?? download.originalRequest?.url?.absoluteString ?? "",
      filename: destination.lastPathComponent,
      path: destination.path,
      totalBytes: expected > 0 ? Double(expected) : 0,
      mimeType: response.mimeType ?? "application/octet-stream"
    )
    downloadRecords[key] = record
    send("onDownload", downloadPayload(record, phase: "downloading", received: 0))
    return destination
  }

  func finishDownload(_ download: WKDownload) {
    guard let record = downloadRecords.removeValue(forKey: ObjectIdentifier(download)) else { return }
    let size = Double(ZenithFiles.size(of: record.path))
    send("onDownload", downloadPayload(record, phase: "completed", received: size, path: record.path))
  }

  func failDownload(_ download: WKDownload, error: String) {
    guard let record = downloadRecords.removeValue(forKey: ObjectIdentifier(download)) else { return }
    send("onDownload", downloadPayload(record, phase: "failed", received: 0, error: error))
  }

  private func downloadPayload(
    _ record: ZenithDownloadRecord,
    phase: String,
    received: Double,
    path: String = "",
    error: String = ""
  ) -> [String: Any] {
    [
      "id": record.id,
      "tabId": record.tabId,
      "profileId": record.profileId,
      "url": record.url,
      "filename": record.filename,
      "path": path,
      "mimeType": record.mimeType,
      "receivedBytes": received,
      "totalBytes": record.totalBytes,
      "phase": phase,
      "error": error,
    ]
  }
}
