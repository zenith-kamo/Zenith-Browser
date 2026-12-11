import Foundation
import Network
import Security
import UIKit
import WebKit

/// Creates PDFs, page snapshots and reader-mode content from live pages.
enum ZenithPageTools {
  enum Failure: LocalizedError {
    case emptySource
    case unreadable
    case writeFailed

    var errorDescription: String? {
      switch self {
      case .emptySource:
        return "ページのソースを取得できませんでした"
      case .unreadable:
        return "本文を抽出できませんでした"
      case .writeFailed:
        return "ファイルを書き込めませんでした"
      }
    }
  }

  /// Evaluates JavaScript without blocking the main thread while WebKit completes it.
  @MainActor
  static func evaluateString(_ webView: WKWebView, script: String) async throws -> String {
    try await withCheckedThrowingContinuation { continuation in
      webView.evaluateJavaScript(script) { result, error in
        if let error {
          continuation.resume(throwing: error)
          return
        }
        if let text = result as? String {
          continuation.resume(returning: text)
        } else if let object = result, !(object is NSNull) {
          continuation.resume(returning: "\(object)")
        } else {
          continuation.resume(returning: "")
        }
      }
    }
  }

  // MARK: - PDF

  static func createPDF(webView: WKWebView, filename: String) async throws -> [String: Any] {
    let data: Data = try await withCheckedThrowingContinuation { continuation in
      DispatchQueue.main.async {
        webView.createPDF(configuration: WKPDFConfiguration()) { result in
          switch result {
          case .success(let data): continuation.resume(returning: data)
          case .failure(let error): continuation.resume(throwing: error)
          }
        }
      }
    }
    guard let path = write(data: data, filename: filename) else {
      throw Failure.writeFailed
    }
    return [
      "path": path,
      "bytes": data.count,
      "filename": URL(fileURLWithPath: path).lastPathComponent,
    ]
  }

  static func write(data: Data, filename: String) -> String? {
    let directory = ZenithFiles.downloadsDirectory
    let base = sanitize(filename)
    var candidate = directory.appendingPathComponent(base).appendingPathExtension("pdf")
    var index = 1
    while FileManager.default.fileExists(atPath: candidate.path) {
      candidate = directory.appendingPathComponent("\(base)-\(index)").appendingPathExtension("pdf")
      index += 1
    }
    do {
      try data.write(to: candidate, options: .atomic)
      return candidate.path
    } catch {
      return nil
    }
  }

  static func sanitize(_ value: String) -> String {
    let trimmed = value.trimmingCharacters(in: .whitespacesAndNewlines)
    let illegal = CharacterSet(charactersIn: "/\\:*?\"<>|\n\r\t")
    let cleaned = trimmed.components(separatedBy: illegal).joined(separator: "-")
    let limited = String(cleaned.prefix(90))
    return limited.isEmpty ? "page" : limited
  }

  // MARK: - Page source

  static func pageSource(webView: WKWebView) async throws -> [String: Any] {
    let html = (try? await ZenithPageTools.evaluateString(
      webView,
      script: "document.documentElement ? document.documentElement.outerHTML : ''"
    )) ?? ""
    guard !html.isEmpty else {
      throw Failure.emptySource
    }
    let url = await MainActor.run { webView.url?.absoluteString ?? "" }
    return ["html": html, "url": url]
  }

  // MARK: - Reader

  static let readerScript = #"""
  (function () {
    function text(node) {
      return (node.innerText || node.textContent || '').replace(/\s+/g, ' ').trim();
    }
    function meta(name) {
      var el = document.querySelector('meta[property="og:' + name + '"], meta[name="' + name + '"]');
      return el && el.getAttribute('content') ? el.getAttribute('content').trim() : '';
    }
    function byline() {
      var el = document.querySelector('[rel="author"], .author, .byline, [itemprop="author"]');
      return el ? text(el) : meta('article:author');
    }
    var candidates = Array.prototype.slice.call(document.querySelectorAll(
      'article, main, [role="main"], .article, .post, .entry-content, .content, #content'
    ));
    if (document.body) { candidates.push(document.body); }
    var best = null;
    var bestScore = 0;
    for (var i = 0; i < candidates.length; i++) {
      var candidate = candidates[i];
      if (!candidate) { continue; }
      var paragraphs = candidate.querySelectorAll('p');
      var score = 0;
      for (var j = 0; j < paragraphs.length; j++) {
        var length = text(paragraphs[j]).length;
        if (length > 40) { score += length; }
      }
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    if (!best) { return null; }
    var clone = best.cloneNode(true);
    var remove = clone.querySelectorAll('script, style, nav, aside, form, noscript, iframe, button, .ad, .ads, .share, .social, .comments, .related');
    for (var k = 0; k < remove.length; k++) {
      if (remove[k].parentNode) { remove[k].parentNode.removeChild(remove[k]); }
    }
    var blocks = clone.querySelectorAll('p, h1, h2, h3, h4, li, blockquote, pre');
    var paragraphs = [];
    var total = 0;
    for (var b = 0; b < blocks.length; b++) {
      var block = blocks[b];
      if (block.querySelector('p, li, blockquote, pre')) { continue; }
      var content = text(block);
      if (content.length < 2) { continue; }
      var isHeading = block.tagName === 'H1' || block.tagName === 'H2' || block.tagName === 'H3' || block.tagName === 'H4';
      if (content.length < 25 && !isHeading) { continue; }
      paragraphs.push({ tag: block.tagName.toLowerCase(), text: content });
      total += content.length;
    }
    if (paragraphs.length === 0) { return null; }
    return JSON.stringify({
      title: (meta('title') || document.title || '').trim(),
      byline: byline(),
      site: location.hostname.replace(/^www\./, ''),
      paragraphs: paragraphs,
      wordCount: total
    });
  })()
  """#

  static func readerArticle(webView: WKWebView) async throws -> [String: Any] {
    let raw = (try? await ZenithPageTools.evaluateString(
      webView,
      script: ZenithPageTools.readerScript
    )) ?? ""
    guard let data = raw.data(using: .utf8),
      let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    else {
      throw Failure.unreadable
    }
    var paragraphs: [[String: String]] = []
    var words = 0
    for item in (json["paragraphs"] as? [[String: Any]]) ?? [] {
      let text = item["text"] as? String ?? ""
      words += text.count
      paragraphs.append(["tag": item["tag"] as? String ?? "p", "text": text])
    }
    return [
      "title": json["title"] as? String ?? "",
      "byline": json["byline"] as? String ?? "",
      "site": json["site"] as? String ?? "",
      "paragraphs": paragraphs,
      "wordCount": words,
      "url": await MainActor.run { webView.url?.absoluteString ?? "" },
    ]
  }

  // MARK: - Certificate inspection

  /// Reads the negotiated TLS version, cipher and leaf certificate.
  static func certificateInfo(host: String) async throws -> ZenithCertificate {
    try await withCheckedThrowingContinuation { continuation in
      inspectCertificate(host: host) { certificate, error in
        if let certificate {
          continuation.resume(returning: certificate)
        } else {
          continuation.resume(throwing: UnreachableCertificate(message: error))
        }
      }
    }
  }

  /// Opens a TLS connection to read the negotiated version, cipher and certificate.
  static func inspectCertificate(
    host: String,
    completion: @escaping (ZenithCertificate?, String?) -> Void
  ) {
    guard !host.isEmpty, let port = NWEndpoint.Port(rawValue: 443) else {
      completion(nil, "接続先がありません")
      return
    }
    let inspector = ZenithTLSInspector(host: host)
    inspector.connect(port: port) { info, error in
      DispatchQueue.main.async {
        if let info {
          completion(info, nil)
        } else {
          completion(nil, error ?? "接続情報を取得できませんでした")
        }
      }
    }
  }

  /// Captures the visible viewport as PNG data.
  static func screenshotData(webView: WKWebView) async -> Data? {
    await withCheckedContinuation { continuation in
      screenshotData(webView: webView) { data in
        continuation.resume(returning: data)
      }
    }
  }

  static func screenshotData(webView: WKWebView, completion: @escaping (Data?) -> Void) {
    DispatchQueue.main.async {
      let configuration = WKSnapshotConfiguration()
      configuration.afterScreenUpdates = true
      webView.takeSnapshot(with: configuration) { image, _ in
        completion(image?.pngData())
      }
    }
  }
}

private struct ZenithDERElement {
  let tag: UInt8
  let value: [UInt8]
  let children: [ZenithDERElement]

  static func decode(_ bytes: [UInt8], at offset: Int = 0) -> (element: ZenithDERElement, next: Int)? {
    guard offset >= 0, offset + 2 <= bytes.count else { return nil }
    let tag = bytes[offset]
    var cursor = offset + 1
    let firstLength = bytes[cursor]
    cursor += 1
    let length: Int
    if firstLength & 0x80 == 0 {
      length = Int(firstLength)
    } else {
      let lengthBytes = Int(firstLength & 0x7F)
      guard lengthBytes > 0, lengthBytes <= MemoryLayout<Int>.size, cursor + lengthBytes <= bytes.count else {
        return nil
      }
      var decodedLength = 0
      for byte in bytes[cursor..<(cursor + lengthBytes)] {
        guard decodedLength <= (Int.max - Int(byte)) / 256 else { return nil }
        decodedLength = decodedLength * 256 + Int(byte)
      }
      length = decodedLength
      cursor += lengthBytes
    }
    guard length <= bytes.count - cursor else { return nil }
    let end = cursor + length
    let value = Array(bytes[cursor..<end])
    var children: [ZenithDERElement] = []
    if tag & 0x20 != 0 {
      var childOffset = cursor
      while childOffset < end {
        guard let child = decode(bytes, at: childOffset), child.next > childOffset, child.next <= end else {
          return nil
        }
        children.append(child.element)
        childOffset = child.next
      }
    }
    return (ZenithDERElement(tag: tag, value: value, children: children), end)
  }
}

struct UnreachableCertificate: LocalizedError {
  let message: String?
  var errorDescription: String? {
    message ?? "接続情報を取得できませんでした"
  }
}

/// Performs a TLS handshake with Network.framework to expose certificate details.
final class ZenithTLSInspector: NSObject, URLSessionDelegate {
  private let host: String
  private var connection: NWConnection?
  private var finished = false
  private var completion: ((ZenithCertificate?, String?) -> Void)?

  init(host: String) {
    self.host = host
    super.init()
  }

  func connect(port: NWEndpoint.Port, completion: @escaping (ZenithCertificate?, String?) -> Void) {
    self.completion = completion
    let parameters = NWParameters(tls: NWProtocolTLS.Options(), tcp: NWProtocolTCP.Options())
    Self.applyServerName(host, to: parameters)
    let connection = NWConnection(host: NWEndpoint.Host(host), port: port, using: parameters)
    self.connection = connection
    connection.stateUpdateHandler = { [weak self] state in
      guard let self else { return }
      switch state {
      case .ready:
        self.finish(certificate: ZenithTLSInspector.certificate(from: connection, host: self.host), error: nil)
      case .failed(let error):
        self.finish(certificate: nil, error: error.localizedDescription)
      case .cancelled:
        self.finish(certificate: nil, error: "接続がキャンセルされました")
      default:
        break
      }
    }
    connection.start(queue: DispatchQueue(label: "app.zenith.tls"))
    DispatchQueue.global().asyncAfter(deadline: .now() + 8) { [weak self] in
      self?.finish(certificate: nil, error: "接続がタイムアウトしました")
    }
  }

  private static func applyServerName(_ host: String, to parameters: NWParameters) {
    guard let tls = parameters.defaultProtocolStack.applicationProtocols.first as? NWProtocolTLS.Options else {
      return
    }
    let secOptions = tls.securityProtocolOptions
    sec_protocol_options_set_tls_server_name(secOptions, host)
    sec_protocol_options_set_peer_authentication_required(secOptions, false)
  }

  private static func certificate(from connection: NWConnection, host: String) -> ZenithCertificate? {
    guard let metadata = connection.metadata(definition: NWProtocolTLS.definition) as? NWProtocolTLS.Metadata else {
      return nil
    }
    let secMetadata = metadata.securityProtocolMetadata
    let version = Self.versionDescription(sec_protocol_metadata_get_negotiated_tls_protocol_version(secMetadata))
    let cipher = Self.cipherDescription(sec_protocol_metadata_get_negotiated_tls_ciphersuite(secMetadata))
    var chain: [SecCertificate] = []
    let chainAvailable = sec_protocol_metadata_access_peer_certificate_chain(secMetadata) { certificate in
      chain.append(sec_certificate_copy_ref(certificate).takeRetainedValue())
    }
    guard chainAvailable, let leaf = chain.first else { return nil }
    let subject = SecCertificateCopySubjectSummary(leaf) as? String ?? ""
    let details = Self.certificateDetails(leaf)
    let policy = SecPolicyCreateSSL(true, host as CFString)
    var trust: SecTrust?
    let trustStatus = SecTrustCreateWithCertificates(chain as CFArray, policy, &trust)
    let isValid: Bool
    if trustStatus == errSecSuccess, let trust {
      isValid = SecTrustEvaluateWithError(trust, nil)
    } else {
      isValid = false
    }
    return ZenithCertificate(
      host: host,
      secure: true,
      trusted: isValid,
      subject: subject,
      issuer: details.issuer,
      tlsVersion: version,
      cipher: cipher,
      validFrom: details.validFrom,
      validTo: details.validTo,
      error: ""
    )
  }

  private static func versionDescription(_ version: tls_protocol_version_t) -> String {
    switch version {
    case .TLSv13:
      return "TLS 1.3"
    case .TLSv12:
      return "TLS 1.2"
    case .TLSv11:
      return "TLS 1.1"
    case .TLSv10:
      return "TLS 1.0"
    default:
      return "TLS"
    }
  }

  private static func cipherDescription(_ suite: tls_ciphersuite_t) -> String {
    switch suite {
    case .AES_128_GCM_SHA256:
      return "AES-128-GCM"
    case .AES_256_GCM_SHA384:
      return "AES-256-GCM"
    case .CHACHA20_POLY1305_SHA256:
      return "CHACHA20-POLY1305"
    case .RSA_WITH_AES_128_CBC_SHA256:
      return "AES-128-CBC"
    case .RSA_WITH_AES_256_CBC_SHA256:
      return "AES-256-CBC"
    default:
      return "AES"
    }
  }

  private static func certificateDetails(_ certificate: SecCertificate) -> (issuer: String, validFrom: String, validTo: String) {
    let bytes = Array(SecCertificateCopyData(certificate) as Data)
    guard let root = ZenithDERElement.decode(bytes)?.element,
      root.tag == 0x30,
      let tbs = root.children.first(where: { $0.tag == 0x30 })
    else {
      return ("", "", "")
    }
    let fields = tbs.children
    let offset = fields.first?.tag == 0xA0 ? 1 : 0
    guard fields.count > offset + 3 else { return ("", "", "") }
    let validity = fields[offset + 3].children
    guard validity.count >= 2 else { return (Self.commonName(in: fields[offset + 2]), "", "") }
    return (
      Self.commonName(in: fields[offset + 2]),
      Self.dateText(validity[0]),
      Self.dateText(validity[1])
    )
  }

  private static func commonName(in name: ZenithDERElement) -> String {
    let attributes = name.children.flatMap { $0.children }
    let commonNameOID: [UInt8] = [0x55, 0x04, 0x03]
    for attribute in attributes where attribute.tag == 0x30 && attribute.children.count >= 2 {
      if attribute.children[0].tag == 0x06,
        attribute.children[0].value == commonNameOID,
        let value = directoryString(attribute.children[1]), !value.isEmpty
      {
        return value
      }
    }
    for attribute in attributes where attribute.tag == 0x30 && attribute.children.count >= 2 {
      if let value = directoryString(attribute.children[1]), !value.isEmpty {
        return value
      }
    }
    return ""
  }

  private static func directoryString(_ element: ZenithDERElement) -> String? {
    let data = Data(element.value)
    let value: String?
    if element.tag == 0x1E {
      value = String(data: data, encoding: .utf16BigEndian)
    } else {
      value = String(data: data, encoding: .utf8) ?? String(data: data, encoding: .isoLatin1)
    }
    return value?.trimmingCharacters(in: .whitespacesAndNewlines)
  }

  private static func dateText(_ element: ZenithDERElement) -> String {
    let source = String(bytes: element.value, encoding: .ascii) ?? ""
    var normalized = source
    let pattern: String
    if element.tag == 0x17 {
      guard source.count >= 11, let yearPart = Int(source.prefix(2)) else { return source }
      let year = yearPart >= 50 ? 1900 + yearPart : 2000 + yearPart
      normalized = String(format: "%04d", year) + String(source.dropFirst(2))
      pattern = normalized.count == 15 ? "yyyyMMddHHmmss'Z'" : "yyyyMMddHHmm'Z'"
    } else if element.tag == 0x18 {
      if let fraction = normalized.firstIndex(of: ".") {
        normalized = String(normalized[..<fraction]) + (normalized.hasSuffix("Z") ? "Z" : "")
      }
      pattern = normalized.count == 15 ? "yyyyMMddHHmmss'Z'" : "yyyyMMddHHmm'Z'"
    } else {
      return source
    }
    let parser = DateFormatter()
    parser.locale = Locale(identifier: "en_US_POSIX")
    parser.timeZone = TimeZone(secondsFromGMT: 0)
    parser.dateFormat = pattern
    guard let date = parser.date(from: normalized) else { return source }
    let display = DateFormatter()
    display.locale = Locale(identifier: "ja_JP")
    display.dateStyle = .medium
    display.timeStyle = .none
    return display.string(from: date)
  }

  private func finish(certificate: ZenithCertificate?, error: String?) {
    guard !finished else {
      return
    }
    finished = true
    connection?.cancel()
    connection = nil
    let callback = completion
    completion = nil
    callback?(certificate, error)
  }
}
