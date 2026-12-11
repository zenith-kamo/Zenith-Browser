import Foundation
import UIKit
import WebKit

/// Filesystem helpers shared by the native module.
enum ZenithFiles {
  static var documentsDirectory: URL {
    FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
  }

  static var downloadsDirectory: URL {
    let url = documentsDirectory.appendingPathComponent("ZenithDownloads", isDirectory: true)
    if !FileManager.default.fileExists(atPath: url.path) {
      try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    }
    return url
  }

  static var stateDirectory: URL {
    let url = documentsDirectory.appendingPathComponent("zenith", isDirectory: true)
    if !FileManager.default.fileExists(atPath: url.path) {
      try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    }
    return url
  }

  static func size(of path: String) -> Int64 {
    let attributes = try? FileManager.default.attributesOfItem(atPath: path)
    return (attributes?[.size] as? NSNumber)?.int64Value ?? 0
  }

  static func readText(at path: String, limit: Int) -> String? {
    guard let handle = FileHandle(forReadingAtPath: path) else {
      return nil
    }
    defer { try? handle.close() }
    let data = handle.readData(ofLength: limit)
    return String(data: data, encoding: .utf8)
  }

  /// Sanitises a suggested filename and finds a free name inside the downloads folder.
  static func uniqueDestination(for suggested: String) -> URL {
    let trimmed = suggested.trimmingCharacters(in: .whitespacesAndNewlines)
    let illegal = CharacterSet(charactersIn: "/\\:*?\"<>|\n\r\t")
    let cleaned = trimmed.components(separatedBy: illegal).joined(separator: "-")
    let base = cleaned.isEmpty ? "download" : String(cleaned.prefix(90))
    let directory = downloadsDirectory
    var candidate = directory.appendingPathComponent(base)
    let stem = (base as NSString).deletingPathExtension
    let ext = (base as NSString).pathExtension
    var index = 1
    while FileManager.default.fileExists(atPath: candidate.path) {
      let name = ext.isEmpty ? "\(stem)-\(index)" : "\(stem)-\(index).\(ext)"
      candidate = directory.appendingPathComponent(name)
      index += 1
    }
    return candidate
  }

  /// Writes arbitrary data (screenshots, exports) into the downloads folder.
  static func writeDownload(data: Data, filename: String) throws -> String {
    let destination = uniqueDestination(for: filename)
    try data.write(to: destination, options: .atomic)
    return destination.path
  }

  /// Files already owned by the app can be shared directly; anything else is ignored.
  static func isManaged(path: String) -> Bool {
    let root = downloadsDirectory.path
    let standardised = URL(fileURLWithPath: path).standardizedFileURL.path
    return standardised.hasPrefix(root) && FileManager.default.fileExists(atPath: standardised)
  }

  static func stableHash(_ value: String) -> String {
    var hash: UInt64 = 5381
    for byte in value.utf8 {
      hash = (hash &* 33) &+ UInt64(byte)
    }
    return String(hash, radix: 16)
  }
}
