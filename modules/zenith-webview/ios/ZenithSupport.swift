import ExpoModulesCore
import Foundation

/// Payload describing the state of a tab, emitted as the `onState` event.
struct ZenithTabState: Record {
  @Field var tabId: String = ""
  @Field var title: String = ""
  @Field var url: String = ""
  @Field var faviconUrl: String = ""
  @Field var canGoBack: Bool = false
  @Field var canGoForward: Bool = false
  @Field var isLoading: Bool = false
  @Field var progress: Double = 0
  @Field var secure: Bool = false
  @Field var host: String = ""
  @Field var httpStatusCode: Int = 0
  @Field var activeTabId: String = ""
  /// Increments whenever a response starts rendering; used by the stall watchdog.
  @Field var stallWatch: Int = 0
}

struct ZenithFindResult: Record {
  @Field var tabId: String = ""
  @Field var matches: Int = 0
  @Field var index: Int = 0
}

struct ZenithCookie: Record {
  @Field var name: String = ""
  @Field var domain: String = ""
  @Field var path: String = "/"
  @Field var secure: Bool = false
  @Field var session: Bool = true
}

struct ZenithSiteDataRecord: Record {
  @Field var displayName: String = ""
  @Field var types: [String] = []
}

struct ZenithCertificate: Record {
  @Field var host: String = ""
  @Field var secure: Bool = false
  @Field var trusted: Bool = false
  @Field var subject: String = ""
  @Field var issuer: String = ""
  @Field var tlsVersion: String = ""
  @Field var cipher: String = ""
  @Field var validFrom: String = ""
  @Field var validTo: String = ""
  @Field var error: String = ""
}

struct ZenithDownloadRecord {
  let id: String
  let tabId: String
  let profileId: String
  let url: String
  let filename: String
  let path: String
  let totalBytes: Double
  let mimeType: String
}

struct ZenithReaderParagraph: Record {
  @Field var tag: String = "p"
  @Field var text: String = ""
}

struct ZenithReaderArticle: Record {
  @Field var title: String = ""
  @Field var byline: String = ""
  @Field var site: String = ""
  @Field var paragraphs: [ZenithReaderParagraph] = []
  @Field var wordCount: Int = 0
}

struct ZenithFindOptions: Record {
  @Field var caseSensitive: Bool = false
  @Field var backwards: Bool = false
  @Field var wraps: Bool = true
}

/// Mirrors `ZenithTabOptions` on the JavaScript side.
struct ZenithTabOptionsRecord: Record {
  @Field var javascriptEnabled: Bool = true
  @Field var javascriptExceptions: [String: Bool] = [:]
  @Field var contentBlocking: Bool = true
  @Field var popupsEnabled: Bool = false
  @Field var desktopMode: Bool = false
  @Field var customUserAgent: String = ""
  @Field var inspectable: Bool = false
  @Field var geolocationPolicy: [String: String] = [:]
  @Field var popupPolicy: [String: String] = [:]
}

enum ZenithError: LocalizedError {
  case tabUnavailable
  case profileUnavailable
  case invalidURL
  case operationFailed

  var errorDescription: String? {
    switch self {
    case .tabUnavailable:
      return "タブが見つかりません。"
    case .profileUnavailable:
      return "プロファイルのデータストアを利用できません。"
    case .invalidURL:
      return "URLの形式が正しくありません。"
    case .operationFailed:
      return "この操作を完了できませんでした。"
    }
  }
}

extension String {
  /// Only allows http(s) URLs to be loaded into a web view.
  func zenithIsWebURL() -> Bool {
    let value = trimmingCharacters(in: .whitespacesAndNewlines)
    guard let url = URL(string: value), let scheme = url.scheme?.lowercased() else {
      return false
    }
    return (scheme == "http" || scheme == "https") && (url.host?.isEmpty == false)
  }

  func zenithHost() -> String {
    URL(string: self)?.host?.lowercased() ?? ""
  }
}
