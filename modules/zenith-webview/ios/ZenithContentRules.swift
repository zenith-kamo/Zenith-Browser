import Foundation
import WebKit

/// Builds the content-rule lists used for tracking protection and ad/tracker blocking.
enum ZenithContentRules {
  static let identifier = "zenith-tracking-protection"

  private static var cachedList: WKContentRuleList?
  private static var isCompiling = false
  private static var waiters: [(WKContentRuleList?) -> Void] = []

  /// Returns the compiled rule list, compiling it on first use.
  static func ruleList(completion: @escaping (WKContentRuleList?) -> Void) {
    if let cachedList {
      completion(cachedList)
      return
    }
    waiters.append(completion)
    guard !isCompiling else {
      return
    }
    isCompiling = true
    WKContentRuleListStore.default().compileContentRuleList(
      forIdentifier: identifier,
      encodedContentRuleList: json
    ) { list, error in
      DispatchQueue.main.async {
        isCompiling = false
        cachedList = error == nil ? list : nil
        let pending = waiters
        waiters = []
        for waiter in pending {
          waiter(cachedList)
        }
      }
    }
  }

  /// Blocks known analytics, ad and tracking endpoints.
  static let json: String = """
  [
    {
      "trigger": {
        "url-filter": ".*",
        "if-domain": [
          "*doubleclick.net",
          "*googlesyndication.com",
          "*googleadservices.com",
          "*google-analytics.com",
          "*googletagmanager.com",
          "*adservice.google.com",
          "*scorecardresearch.com",
          "*facebook.net",
          "*taboola.com",
          "*outbrain.com",
          "*criteo.com",
          "*adnxs.com",
          "*amazon-adsystem.com",
          "*quantserve.com",
          "*hotjar.com",
          "*mixpanel.com",
          "*segment.io",
          "*amplitude.com",
          "*adsrvr.org",
          "*casalemedia.com",
          "*rubiconproject.com",
          "*pubmatic.com",
          "*smartadserver.com",
          "*yads.yahoo.com",
          "*ad-delivery.net"
        ]
      },
      "action": { "type": "block" }
    },
    {
      "trigger": {
        "url-filter": "[?&](gclid|fbclid|msclkid|yclid|igshid|mc_eid|_hsenc|_hsmi|twclid|ttclid)=",
        "url-filter-is-case-sensitive": true
      },
      "action": { "type": "block" }
    }
  ]
  """
}

/// Wraps the JavaScript injected into every page of every tab.
enum ZenithInjectedScripts {
  /// Reports the best favicon candidate back to native land via the `zenithMeta` handler.
  static let metadata: String = """
  (function () {
    if (window.__zenithMetaInstalled) { return; }
    window.__zenithMetaInstalled = true;
    function report() {
      try {
        var candidates = [];
        var icons = document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"], link[rel="apple-touch-icon-precomposed"]');
        for (var i = 0; i < icons.length; i++) {
          var href = icons[i].getAttribute('href');
          if (!href) { continue; }
          try { candidates.push(new URL(href, location.href).href); } catch (e) {}
        }
        if (candidates.length === 0) {
          candidates.push(location.origin + '/favicon.ico');
        }
        var ogTitle = document.querySelector('meta[property="og:title"]');
        var payload = {
          favicon: candidates[0],
          title: (ogTitle && ogTitle.getAttribute('content')) || document.title || '',
          description: (document.querySelector('meta[name="description"]') || {}).content || ''
        };
        window.webkit.messageHandlers.zenithMeta.postMessage(payload);
      } catch (e) {}
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', report);
    }
    report();
  })();
  """

  /// Blocks geolocation only on hosts whose site policy says "deny".
  /// Allowed hosts keep WebKit's native prompt, which is the only public API WebKit offers.
  static func geolocationDeniedHosts(_ hosts: Set<String>) -> String {
    let list = Array(hosts).sorted()
    let data = (try? JSONSerialization.data(withJSONObject: list)) ?? Data("[]".utf8)
    let json = String(data: data, encoding: .utf8) ?? "[]"
    return """
    (function () {
      try {
        var denied = \(json);
        function isDenied(host) {
          for (var i = 0; i < denied.length; i++) {
            var item = denied[i];
            if (host === item || host.slice(-(item.length + 1)) === '.' + item) { return true; }
          }
          return false;
        }
        if (!navigator.geolocation || !isDenied(location.hostname)) { return; }
        var deniedError = function () {
          if (typeof arguments[1] === 'function') {
            arguments[1]({ code: 1, message: 'User denied Geolocation', PERMISSION_DENIED: 1 });
          }
        };
        navigator.geolocation.getCurrentPosition = deniedError;
        navigator.geolocation.watchPosition = function () {
          deniedError.apply(null, arguments);
          return 0;
        };
        navigator.geolocation.clearWatch = function () {};
      } catch (error) {}
    })();
    """
  }
}
