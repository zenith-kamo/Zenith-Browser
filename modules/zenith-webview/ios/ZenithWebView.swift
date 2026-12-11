import ExpoModulesCore
import UIKit
import WebKit

/// Snapshot of view props pushed from JavaScript.
struct ZenithTabOptions: Equatable {
  var javascriptEnabled: Bool = true
  var javascriptExceptions: [String: Bool] = [:]
  var contentBlocking: Bool = true
  var popupsEnabled: Bool = false
  var desktopMode: Bool = false
  var customUserAgent: String = ""
  var inspectable: Bool = false
  var geolocationPolicy: [String: String] = [:]
  var popupPolicy: [String: String] = [:]
  var initialUrl: String = ""

  init() {}

  init(record: ZenithTabOptionsRecord) {
    javascriptEnabled = record.javascriptEnabled
    javascriptExceptions = record.javascriptExceptions
    contentBlocking = record.contentBlocking
    popupsEnabled = record.popupsEnabled
    desktopMode = record.desktopMode
    customUserAgent = record.customUserAgent
    inspectable = record.inspectable
    geolocationPolicy = record.geolocationPolicy
    popupPolicy = record.popupPolicy
    initialUrl = record.initialUrl
  }

  /// Empty string means "let WebKit choose its default user agent".
  var effectiveUserAgent: String {
    customUserAgent
  }

  var geolocationDeniedHosts: Set<String> {
    Set(geolocationPolicy.filter { $0.value == "deny" }.keys)
  }
}

/// Mounts a live tab's `WKWebView` inside the React tree.
public final class ZenithWebView: ExpoView {
  private var tabIdValue: String = ""
  private var profileIdValue: String = ""
  private var mountedTab: ZenithBrowserTab?
  private var didLoadInitialUrl = false
  private var hasPendingLayout = false

  private let hub = ZenithHub.shared

  var options = ZenithTabOptions() {
    didSet { sync() }
  }

  var viewportBottomInset: Double = 0 {
    didSet { updateInsets() }
  }

  var viewportTopInset: Double = 0 {
    didSet { setNeedsLayout() }
  }

  /// Height of the translucent bar drawn over the page footer (iPhone style).
  var bottomSwipeBarHeight: Double = 0 {
    didSet { updateInsets() }
  }

  /// Only the selected tab receives touches; hidden tabs stay out of the way.
  var isActive: Bool = true {
    didSet { applyActive() }
  }

  private func applyActive() {
    isHidden = !isActive
    mountedTab?.webView.isUserInteractionEnabled = isActive
  }

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    backgroundColor = .clear
    clipsToBounds = true
  }

  var tabId: String {
    get { tabIdValue }
    set {
      guard newValue != tabIdValue else { return }
      tabIdValue = newValue
      sync()
    }
  }

  var profileId: String {
    get { profileIdValue }
    set {
      guard newValue != profileIdValue else { return }
      profileIdValue = newValue
      sync()
    }
  }

  // The browser UI is drawn by React Native above the web content, so this
  // container only forwards touches that land on the page itself.
  public override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
    let result = super.hitTest(point, with: event)
    guard result === self else { return result }
    guard let webView = mountedTab?.webView, webView.superview === self else { return nil }
    return webView.hitTest(convert(point, to: webView), with: event)
  }

  private func sync() {
    guard !tabIdValue.isEmpty, !profileIdValue.isEmpty else { return }
    let tab = hub.makeTab(tabId: tabIdValue, profileId: profileIdValue, options: options)
    if mountedTab !== tab {
      mountedTab?.webView.removeFromSuperview()
      mountedTab = tab
      didLoadInitialUrl = false
      attach(webView: tab.webView)
    }
    hub.applyOptions(tabId: tabIdValue, options: options)
    if !didLoadInitialUrl, options.initialUrl.zenithIsWebURL() {
      didLoadInitialUrl = true
      if tab.webView.url == nil {
        tab.load(url: options.initialUrl)
      }
    }
  }

  private func attach(webView: WKWebView) {
    webView.removeFromSuperview()
    webView.translatesAutoresizingMaskIntoConstraints = true
    webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    insertSubview(webView, at: 0)
    webView.frame = bounds.inset(by: UIEdgeInsets(
      top: CGFloat(viewportTopInset),
      left: 0,
      bottom: CGFloat(viewportBottomInset),
      right: 0
    ))
    updateInsets()
    applyActive()
  }

  public override func layoutSubviews() {
    super.layoutSubviews()
    let pageFrame = bounds.inset(by: UIEdgeInsets(
      top: CGFloat(viewportTopInset),
      left: 0,
      bottom: CGFloat(viewportBottomInset),
      right: 0
    ))
    if let webView = mountedTab?.webView, webView.superview === self, webView.frame != pageFrame {
      webView.frame = pageFrame
    }
    // Props can arrive one at a time; finishing the setup on the next run loop keeps
    // the initial load ordered after tabId, profileId and options are all applied.
    guard !hasPendingLayout else { return }
    hasPendingLayout = true
    DispatchQueue.main.async { [weak self] in
      self?.hasPendingLayout = false
      self?.sync()
    }
  }

  // MARK: - Hardware keyboard

  /// Hardware keyboard commands, mirroring Safari on iPadOS.
  public override var keyCommands: [UIKeyCommand]? {
    let commands: [UIKeyCommand] = [
      Self.key("t", "新規タブを開く"),
      Self.key("t", "閉じたタブを開き直す", shift: true),
      Self.key("w", "タブを閉じる"),
      Self.key("l", "アドレスバーを選択"),
      Self.key("r", "再読み込み"),
      Self.key("f", "ページ内を検索"),
      UIKeyCommand(
        input: "[",
        modifierFlags: [.command],
        action: #selector(handleShortcut(_:)),
        discoverabilityTitle: "戻る"
      ),
      UIKeyCommand(
        input: "]",
        modifierFlags: [.command],
        action: #selector(handleShortcut(_:)),
        discoverabilityTitle: "進む"
      ),
    ]
    + (1...9).map { index in
      // Priority over the system's ⌘1…⌘9 window shortcuts, which other scenes claim.
      Self.key(String(index), "タブ \(index) に切り替え")
    }
    return commands
  }

  private static func key(
    _ input: String,
    _ title: String,
    shift: Bool = false
  ) -> UIKeyCommand {
    var flags: UIKeyModifierFlags = [.command]
    if shift { flags.insert(.shift) }
    let command = UIKeyCommand(
      input: input,
      modifierFlags: flags,
      action: #selector(handleShortcut(_:)),
      discoverabilityTitle: title
    )
    command.wantsPriorityOverSystemBehavior = true
    return command
  }

  @objc private func handleShortcut(_ command: UIKeyCommand) {
    let modifiers = command.modifierFlags
    var payload: [String: Any] = [
      "key": command.input ?? "",
      "command": modifiers.contains(.command),
      "shift": modifiers.contains(.shift),
      "alt": modifiers.contains(.alternate),
      "control": modifiers.contains(.control),
    ]
    if isActive {
      payload["tabId"] = tabIdValue
    }
    hub.send("onShortcut", payload)
  }

  public override func canPerformAction(_ action: Selector, withSender sender: Any?) -> Bool {
    if action == #selector(handleShortcut(_:)) {
      return isActive
    }
    return super.canPerformAction(action, withSender: sender)
  }

  private func updateInsets() {
    guard let webView = mountedTab?.webView else { return }
    webView.scrollView.contentInset = .zero
    webView.scrollView.verticalScrollIndicatorInsets = .zero
    setNeedsLayout()
  }
}
