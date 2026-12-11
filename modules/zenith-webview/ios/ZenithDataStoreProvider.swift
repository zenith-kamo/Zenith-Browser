import Foundation
import WebKit

/// One `WKWebsiteDataStore` per browser profile.
///
/// Normal profiles use a persistent store keyed by the profile UUID (iOS 17+).
/// The private profile, and any legacy non-UUID profile, use a non-persistent store.
/// Tabs in different profiles therefore never share cookies, localStorage, IndexedDB or caches.
final class ZenithDataStoreProvider {
  static let shared = ZenithDataStoreProvider()

  private var identifierStores: [UUID: WKWebsiteDataStore] = [:]
  private var ephemeralStore: WKWebsiteDataStore?

  private init() {}

  static func identifier(for profileId: String) -> UUID? {
    guard profileId != "private" else {
      return nil
    }
    return UUID(uuidString: profileId)
  }

  func store(for profileId: String) -> WKWebsiteDataStore {
    if let identifier = Self.identifier(for: profileId) {
      if let existing = identifierStores[identifier] {
        return existing
      }
      let store = WKWebsiteDataStore(forIdentifier: identifier)
      identifierStores[identifier] = store
      return store
    }
    if let ephemeralStore {
      return ephemeralStore
    }
    let store = WKWebsiteDataStore.nonPersistent()
    ephemeralStore = store
    return store
  }

  func allDataTypes() -> Set<String> {
    WKWebsiteDataStore.allWebsiteDataTypes()
  }

  /// Deletes every piece of browsing data that belongs to the profile.
  func purge(profileId: String, completion: @escaping (Bool) -> Void) {
    let store = store(for: profileId)
    store.removeData(ofTypes: allDataTypes(), modifiedSince: .distantPast) {
      DispatchQueue.main.async {
        completion(true)
      }
    }
  }

  func clearCache(profileId: String, completion: @escaping () -> Void) {
    let types: Set<String> = [
      WKWebsiteDataTypeDiskCache,
      WKWebsiteDataTypeMemoryCache,
      WKWebsiteDataTypeOfflineWebApplicationCache,
    ]
    store(for: profileId).removeData(ofTypes: types, modifiedSince: .distantPast) {
      DispatchQueue.main.async {
        completion()
      }
    }
  }

  func siteDataRecords(profileId: String, completion: @escaping ([ZenithSiteDataRecord]) -> Void) {
    store(for: profileId).fetchDataRecords(ofTypes: allDataTypes()) { records in
      let mapped = records
        .map { record in
          ZenithSiteDataRecord(
            displayName: record.displayName,
            types: record.dataTypes.sorted()
          )
        }
        .sorted { $0.displayName.localizedCaseInsensitiveCompare($1.displayName) == .orderedAscending }
      DispatchQueue.main.async {
        completion(mapped)
      }
    }
  }

  func clearSiteData(profileId: String, displayName: String, completion: @escaping (Bool) -> Void) {
    let store = store(for: profileId)
    store.fetchDataRecords(ofTypes: allDataTypes()) { records in
      let matching = records.filter {
        $0.displayName.caseInsensitiveCompare(displayName) == .orderedSame
      }
      guard !matching.isEmpty else {
        DispatchQueue.main.async { completion(true) }
        return
      }
      store.removeData(ofTypes: self.allDataTypes(), for: matching) {
        DispatchQueue.main.async { completion(true) }
      }
    }
  }

  func cookies(profileId: String, host: String?, completion: @escaping ([ZenithCookie]) -> Void) {
    store(for: profileId).httpCookieStore.getAllCookies { cookies in
      let filtered = cookies.filter { cookie in
        guard let host, !host.isEmpty else {
          return true
        }
        let domain = cookie.domain.hasPrefix(".") ? String(cookie.domain.dropFirst()) : cookie.domain
        return host == domain || host.hasSuffix(".\(domain)")
      }
      let mapped = filtered.map { cookie in
        ZenithCookie(
          name: cookie.name,
          domain: cookie.domain,
          path: cookie.path,
          secure: cookie.isSecure,
          session: cookie.isSessionOnly
        )
      }
      DispatchQueue.main.async { completion(mapped) }
    }
  }

  func clearCookies(profileId: String, host: String?, completion: @escaping (Bool) -> Void) {
    let cookieStore = store(for: profileId).httpCookieStore
    cookieStore.getAllCookies { cookies in
      let targets = cookies.filter { cookie in
        guard let host, !host.isEmpty else {
          return true
        }
        let domain = cookie.domain.hasPrefix(".") ? String(cookie.domain.dropFirst()) : cookie.domain
        return host == domain || host.hasSuffix(".\(domain)")
      }
      guard !targets.isEmpty else {
        DispatchQueue.main.async { completion(true) }
        return
      }
      let group = DispatchGroup()
      for cookie in targets {
        group.enter()
        cookieStore.delete(cookie) { group.leave() }
      }
      group.notify(queue: .main) { completion(true) }
    }
  }
}
