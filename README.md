# Zenith

iPhone / iPad 向けのネイティブ・ブラウザ。Expo SDK 58 + React Native 0.88 + WKWebView で構成しています。
WebView を包むだけのアプリではなく、Swift 製の Expo Module (`modules/zenith-webview`) が
タブごとに WKWebView を保持し、UI はすべて React Native で描画しています。

## ビルドと起動

```bash
npx expo install          # 依存関係(SDK に合わせて自動解決)
npx tsc --noEmit          # 型チェック
npx expo lint             # Lint
npx expo run:ios          # Development Build(iOS 17.0+)
```

**Expo Go では動作しません。** 独自の WKWebView ネイティブビュー、プロファイル別
`WKWebsiteDataStore(forIdentifier:)`、UIDocumentPicker 連携を含むため Development Build が必要です。

## 構成

| パス | 役割 |
| --- | --- |
| `modules/zenith-webview/ios` | Swift ネイティブモジュール(per-tab WKWebView、データストア分離、ダウンロード、コンテンツブロッカー、検索、PDF、リーダー抽出、証明書検査、キーボードコマンド) |
| `src/features/browser` | ブラウザ画面、URL バー、ナビゲーション、シート類、ネイティブブリッジ |
| `src/features/tabs` | タブグリッド(タブグループ、最近閉じたタブ、複数選択) |
| `src/features/profiles` | プロファイル切替・アバター |
| `src/store` | 永続ストア(`state.json`)と一時 UI ストア |
| `src/app` | Expo Router の画面 |

## iOS / WebKit の制約と代替手段

| 機能 | 制約 | 採用した代替 |
| --- | --- | --- |
| Web ページの翻訳 | WKWebView は Safari の翻訳ボタン/`Translation` フレームワークの公開 API を持たない(`Translation` はシステム UI 用でサードパーティの WKWebView には提供されない) | 翻訳サービス(`translate.google.com/translate?u=…`)へ現在の URL を渡して表示。オンライン前提である点を UI 上で明示 |
| ページ内検索の件数表示 | WebKit の `find(_:configuration:completionHandler:)` は「見つかったか」しか返さない | 一致位置への移動・大文字小文字・前後移動は実装し、件数は出さない(根拠のないカウンタは表示しない) |
| リーダーモード | Safari のリーダー相当の公開 API はない | 注入スクリプトで本文抽出(`<article>` → テキスト密度スコア)し、ネイティブ風の独自ビューで表示 |
| サイト別 JavaScript | 1 つの WKWebView は生成時にしか JS の可否を決められず、読み込むホストは事前に分からない | `decidePolicyFor navigationAction` で遷移先ホストの例外設定を反映してから読み込みを許可(再読み込み不要でページ単位に適用) |
| デスクトップ用サイト / ユーザーエージェント | WebKit はページ単位の設定を「再読み込み」では保持する | 設定変更を検知して明示的に再読み込みし、「○○を変更しました。ページを再読み込みします」とトーストで通知 |
| 広告ブロック | `WKContentRuleList` のみ利用可能 | 内蔵 JSON ルールをコンパイルして適用(プロファイル別に ON/OFF) |
| 接続情報 / 証明書 | `WKWebView` は `URLSession` の `URLAuthenticationChallenge` を受け取らない | Network.framework で同一ホストへ TLS ハンドシェイクを行い、プロトコル・暗号・証明書チェーン・有効期間を取得して表示 |
| ファイルアップロード | `WKWebView` は `<input type=file>` で自動的にピッカーを出さない | `WKUIDelegate.runOpenPanelWith` を実装し、`UIDocumentPickerViewController` の選択結果を WebKit に返却 |
| リンクの長押しメニュー | 既定はプレビュー(ピーク)のみ | `WKUIDelegate` の `contextMenuConfigurationForElement` を差し替え、「新しいタブ / バックグラウンドで開く / リンクをコピー / リンクのテキストをコピー / 共有 / ダウンロード / Safari で開く」を提供 |
| キーボードショートカット | システムのコマンド機構のみ | `ZenithWebView.keyCommands` で `UIKeyCommand` を登録し、イベントを JS へ転送して Safari 互換の動作を実装 |
| プロファイル分離 | アプリ全体で 1 ストアしか使えない場合は分離できない | プロファイルごとに `WKWebsiteDataStore(forIdentifier:)` を割り当て、Cookie / LocalStorage / IndexedDB / キャッシュを物理的に分離 |
| プライベートブラウズ | — | `WKWebsiteDataStore.nonPersistent()` + 履歴記録の停止 + 終了時 `wipeTab` |
| Web インスペクタ | iOS 16.4+ のみ | `WKWebView.isInspectable` を設定で切替可能に |
| 拡張機能 | iOS の Safari 拡張は WKWebView アプリに読み込めない | コンテンツブロッカー + サイト別権限で代替 |

## データ

- アプリ状態は `Documents/zenith/state.json` に保存(450ms デバウンス)。
- ダウンロード先は `Documents/ZenithDownloads`(`UIFileSharingEnabled` によりファイル App からも参照可能)。
- プライベートプロファイルの閲覧データは保存されず、終了時に破棄されます。
