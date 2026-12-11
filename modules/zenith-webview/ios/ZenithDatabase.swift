import ExpoModulesCore
import WebKit

/// Bridges WebKit's callback-only data APIs into `async` functions.
enum ZenithDatabase {
  static func clearProfileData(profileId: String) async -> Bool {
    await MainActor.run {
      ZenithHub.shared.releaseTabs(inProfile: profileId)
    }
    return await withCheckedContinuation { continuation in
      ZenithDataStoreProvider.shared.purge(profileId: profileId) { success in
        continuation.resume(returning: success)
      }
    }
  }

  static func clearCache(profileId: String) async -> Bool {
    return await withCheckedContinuation { continuation in
      ZenithDataStoreProvider.shared.clearCache(profileId: profileId) {
        continuation.resume(returning: true)
      }
    }
  }

  static func siteDataRecords(profileId: String) async -> [[String: Any]] {
    return await withCheckedContinuation { continuation in
      ZenithDataStoreProvider.shared.siteDataRecords(profileId: profileId) { records in
        continuation.resume(returning: records.map { $0.toDictionary(appContext: nil) })
      }
    }
  }

  static func clearSiteData(profileId: String, displayName: String) async -> Bool {
    return await withCheckedContinuation { continuation in
      ZenithDataStoreProvider.shared.clearSiteData(profileId: profileId, displayName: displayName) { success in
        continuation.resume(returning: success)
      }
    }
  }

  static func cookies(profileId: String, host: String) async -> [[String: Any]] {
    let filter: String? = host.isEmpty ? nil : host
    return await withCheckedContinuation { continuation in
      ZenithDataStoreProvider.shared.cookies(profileId: profileId, host: filter) { cookies in
        continuation.resume(returning: cookies.map { $0.toDictionary(appContext: nil) })
      }
    }
  }

  static func clearCookies(profileId: String, host: String) async -> Bool {
    let filter: String? = host.isEmpty ? nil : host
    return await withCheckedContinuation { continuation in
      ZenithDataStoreProvider.shared.clearCookies(profileId: profileId, host: filter) { success in
        continuation.resume(returning: success)
      }
    }
  }
}
