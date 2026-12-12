import ExpoModulesCore
import UIKit
import WebKit

/// Imperative API consumed by the JavaScript layer.
public final class ZenithWebviewModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ZenithWebview")

    Events(
      "onState",
      "onDownload",
      "onOpenTab",
      "onPopupBlocked",
      "onExternalScheme",
      "onPermissionRequest",
      "onToast",
      "onOpenUrl"
    )

    OnCreate {
      ZenithHub.shared.eventSink = { [weak self] event, payload in
        guard let self else { return }
        self.sendEvent(event, payload)
      }
      ZenithAppDelegate.shared.openURLHandler = { [weak self] url in
        self?.sendEvent("onOpenUrl", ["url": url])
      }
    }

    OnDestroy {
      ZenithHub.shared.eventSink = nil
    }

    View(ZenithWebView.self) {
      Prop("tabId") { (view: ZenithWebView, value: String) in
        view.tabId = value
      }
      Prop("profileId") { (view: ZenithWebView, value: String) in
        view.profileId = value
      }
      Prop("viewportBottomInset") { (view: ZenithWebView, value: Double) in
        view.viewportBottomInset = value
      }
      Prop("viewportTopInset") { (view: ZenithWebView, value: Double) in
        view.viewportTopInset = value
      }
      Prop("active") { (view: ZenithWebView, value: Bool) in
        view.isActive = value
      }
      Prop("bottomSwipeBarHeight") { (view: ZenithWebView, value: Double) in
        view.bottomSwipeBarHeight = value
      }
      Prop("options") { (view: ZenithWebView, value: ZenithTabOptionsRecord) in
        view.options = ZenithTabOptions(record: value)
      }
    }

    // MARK: - Navigation

    AsyncFunction("goBack") { (tabId: String) in
      await MainActor.run { ZenithHub.shared.tab(id: tabId)?.goBack() }
    }
    AsyncFunction("goForward") { (tabId: String) in
      await MainActor.run { ZenithHub.shared.tab(id: tabId)?.goForward() }
    }
    AsyncFunction("reload") { (tabId: String) in
      await MainActor.run { ZenithHub.shared.tab(id: tabId)?.reload() }
    }
    AsyncFunction("stopLoading") { (tabId: String) in
      await MainActor.run { ZenithHub.shared.tab(id: tabId)?.stopLoading() }
    }
    AsyncFunction("loadUrl") { (tabId: String, url: String) in
      await MainActor.run { ZenithHub.shared.tab(id: tabId)?.load(url: url) }
    }
    AsyncFunction("setDesktopMode") { (tabId: String, enabled: Bool) in
      await MainActor.run { ZenithHub.shared.tab(id: tabId)?.reloadWithContentMode(desktop: enabled) }
    }

    // MARK: - Content

    AsyncFunction("getPageSource") { (tabId: String) -> [String: Any] in
      let tab = await MainActor.run { ZenithHub.shared.tab(id: tabId) }
      guard let tab else { throw ZenithError.tabUnavailable }
      return try await ZenithPageTools.pageSource(webView: tab.webView)
    }
    AsyncFunction("getReaderArticle") { (tabId: String) -> [String: Any] in
      let tab = await MainActor.run { ZenithHub.shared.tab(id: tabId) }
      guard let tab else { throw ZenithError.tabUnavailable }
      return try await ZenithPageTools.readerArticle(webView: tab.webView)
    }
    AsyncFunction("createPDF") { (tabId: String, filename: String) -> [String: Any] in
      let tab = await MainActor.run { ZenithHub.shared.tab(id: tabId) }
      guard let tab else { throw ZenithError.tabUnavailable }
      let title = await MainActor.run { filename.isEmpty ? (tab.webView.title ?? "page") : filename }
      return try await ZenithPageTools.createPDF(webView: tab.webView, filename: title)
    }
    AsyncFunction("captureScreenshot") { (tabId: String) -> String in
      let tab = await MainActor.run { ZenithHub.shared.tab(id: tabId) }
      guard let tab else { throw ZenithError.tabUnavailable }
      guard let data = await ZenithPageTools.screenshotData(webView: tab.webView) else {
        throw ZenithError.operationFailed
      }
      return try ZenithFiles.writeDownload(
        data: data,
        filename: "zenith-\(Int(Date().timeIntervalSince1970)).png"
      )
    }
    AsyncFunction("captureThumbnail") { (tabId: String) in
      await ZenithThumbnailCache.shared.refresh(tabId: tabId)
    }
    AsyncFunction("isPageBlank") { (tabId: String) -> Bool in
      let tab = await MainActor.run { ZenithHub.shared.tab(id: tabId) }
      guard let tab else { return true }
      return await tab.isBlankSnapshot()
    }
    AsyncFunction("inspectCertificate") { (host: String) -> [String: Any] in
      let certificate = try await ZenithPageTools.certificateInfo(host: host)
      return certificate.toDictionary(appContext: nil)
    }

    // MARK: - Sharing and system hand-off

    AsyncFunction("shareText") { (text: String) in
      await MainActor.run {
        guard !text.isEmpty else { return }
        ZenithPresenter.share(items: [text])
      }
    }
    AsyncFunction("shareURL") { (url: String, title: String) in
      await MainActor.run {
        guard url.zenithIsWebURL(), let parsed = URL(string: url) else { return }
        ZenithPresenter.share(items: title.isEmpty ? [parsed] : [title, parsed])
      }
    }
    AsyncFunction("shareFile") { (path: String) in
      try await MainActor.run {
        guard ZenithFiles.isManaged(path: path) else { throw ZenithError.operationFailed }
        ZenithPresenter.share(items: [URL(fileURLWithPath: path)])
      }
    }
    AsyncFunction("openInSafari") { (url: String) in
      try await MainActor.run {
        guard url.zenithIsWebURL(), let parsed = URL(string: url) else { throw ZenithError.invalidURL }
        UIApplication.shared.open(parsed)
      }
    }
    AsyncFunction("copyToClipboard") { (text: String) in
      await MainActor.run {
        UIPasteboard.general.string = text
      }
    }
    AsyncFunction("readClipboard") { () -> String in
      return await MainActor.run { UIPasteboard.general.string ?? "" }
    }
    AsyncFunction("setInspectable") { (tabId: String, enabled: Bool) in
      await MainActor.run {
        guard let tab = ZenithHub.shared.tab(id: tabId) else { return }
        if #available(iOS 16.4, *) {
          tab.webView.isInspectable = enabled
        }
      }
    }

    // MARK: - Find

    AsyncFunction("find") { (tabId: String, query: String, caseSensitive: Bool, backwards: Bool) -> [String: Any] in
      return await ZenithHub.shared.find(
        tabId: tabId,
        query: query,
        caseSensitive: caseSensitive,
        backwards: backwards
      )
    }
    AsyncFunction("clearFind") { (tabId: String) in
      await MainActor.run { ZenithHub.shared.clearFind(tabId: tabId) }
    }

    // MARK: - Permissions and lifecycle

    AsyncFunction("respondToPermission") { (requestId: String, allow: Bool) in
      await MainActor.run { ZenithHub.shared.respondToPermission(requestId: requestId, allow: allow) }
    }
    AsyncFunction("setActiveTab") { (tabId: String) in
      await MainActor.run { ZenithHub.shared.setActive(tabId: tabId) }
    }
    AsyncFunction("wipeTab") { (tabId: String) in
      await MainActor.run {
        guard let tab = ZenithHub.shared.tab(id: tabId) else { return }
        tab.wipeSession()
      }
    }
    AsyncFunction("releaseTab") { (tabId: String) in
      await MainActor.run { ZenithHub.shared.releaseTab(id: tabId) }
    }
    AsyncFunction("releaseProfileTabs") { (profileId: String) in
      await MainActor.run { ZenithHub.shared.releaseTabs(inProfile: profileId) }
    }
    Function("supportsProfileIsolation") { () -> Bool in
      return true
    }

    // MARK: - Profile data

    AsyncFunction("getSiteDataRecords") { (profileId: String) -> [[String: Any]] in
      return await ZenithDatabase.siteDataRecords(profileId: profileId)
    }
    AsyncFunction("clearSiteData") { (profileId: String, displayName: String) -> Bool in
      return await ZenithDatabase.clearSiteData(profileId: profileId, displayName: displayName)
    }
    AsyncFunction("clearProfileData") { (profileId: String) -> Bool in
      return await ZenithDatabase.clearProfileData(profileId: profileId)
    }
    AsyncFunction("clearCache") { (profileId: String) -> Bool in
      return await ZenithDatabase.clearCache(profileId: profileId)
    }
    AsyncFunction("getCookies") { (profileId: String, host: String) -> [[String: Any]] in
      return await ZenithDatabase.cookies(profileId: profileId, host: host)
    }
    AsyncFunction("clearCookies") { (profileId: String, host: String) -> Bool in
      return await ZenithDatabase.clearCookies(profileId: profileId, host: host)
    }
  }
}
