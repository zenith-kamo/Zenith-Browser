import { requireOptionalNativeModule, requireNativeView } from 'expo';
import { Platform, type StyleProp, type ViewStyle } from 'react-native';

export type NativeTabState = {
  tabId: string;
  title: string;
  url: string;
  faviconUrl: string;
  canGoBack: boolean;
  canGoForward: boolean;
  isLoading: boolean;
  progress: number;
  secure: boolean;
  host: string;
  httpStatusCode: number;
  activeTabId: string;
  /** Bumped natively whenever a response starts rendering. */
  stallWatch?: number;
};

export type NativeDownloadEvent = {
  id: string;
  tabId: string;
  profileId: string;
  url: string;
  filename: string;
  path: string;
  mimeType: string;
  receivedBytes: number;
  totalBytes: number;
  phase: 'downloading' | 'completed' | 'failed';
  error: string;
};

export type NativeOpenTab = { url: string; background?: boolean };

export type NativePopupBlocked = {
  tabId: string;
  profileId: string;
  url: string;
  host: string;
  blocked?: boolean;
};

export type NativeExternalScheme = {
  tabId: string;
  url: string;
  scheme: string;
};

export type NativePermissionRequest = {
  requestId: string;
  tabId: string;
  host: string;
  kind: 'camera' | 'microphone';
};

export type NativeToast = { message: string };

export type NativeOpenUrl = { url: string };

export type NativeShortcut = {
  /** Key produced by the native `UIKeyCommand`, e.g. `t`, `[`, `3`. */
  key: string;
  command: boolean;
  shift: boolean;
  alt: boolean;
  control: boolean;
  tabId?: string;
};

export type NativeFindResult = {
  matches: number;
  index: number;
  found: boolean;
};

export type NativePageSource = { html: string; url: string };

export type NativeScreenshot = string;

export type NativeReaderParagraph = { tag: string; text: string };

export type NativeReaderArticle = {
  title: string;
  byline: string;
  site: string;
  url: string;
  paragraphs: NativeReaderParagraph[];
  wordCount: number;
};

export type NativeCertificate = {
  host: string;
  secure: boolean;
  trusted: boolean;
  subject: string;
  issuer: string;
  tlsVersion: string;
  cipher: string;
  validFrom: string;
  validTo: string;
  checkedAt?: number;
  error?: string;
};

export type NativePDF = { path: string; bytes: number; filename: string };

export type NativeSiteDataRecord = { displayName: string; types: string[] };

export type NativeCookie = {
  name: string;
  domain: string;
  path: string;
  secure: boolean;
  session: boolean;
};

export type NativeTabOptions = {
  javascriptEnabled: boolean;
  javascriptExceptions: Record<string, boolean>;
  contentBlocking: boolean;
  popupsEnabled: boolean;
  desktopMode: boolean;
  customUserAgent: string;
  inspectable: boolean;
  geolocationPolicy: Record<string, string>;
  popupPolicy: Record<string, string>;
};

export type ZenithWebViewProps = {
  style?: StyleProp<ViewStyle>;
  tabId: string;
  profileId: string;
  options: NativeTabOptions;
  viewportTopInset: number;
  viewportBottomInset: number;
  bottomSwipeBarHeight: number;
  active: boolean;
};

type Events = {
  onState: (payload: NativeTabState) => void;
  onDownload: (payload: NativeDownloadEvent) => void;
  onOpenTab: (payload: NativeOpenTab) => void;
  onPopupBlocked: (payload: NativePopupBlocked) => void;
  onExternalScheme: (payload: NativeExternalScheme) => void;
  onPermissionRequest: (payload: NativePermissionRequest) => void;
  onToast: (payload: NativeToast) => void;
  onOpenUrl: (payload: NativeOpenUrl) => void;
  onShortcut: (payload: NativeShortcut) => void;
};

export type ZenithNativeModule = {
  goBack: (tabId: string) => Promise<void>;
  goForward: (tabId: string) => Promise<void>;
  reload: (tabId: string) => Promise<void>;
  stopLoading: (tabId: string) => Promise<void>;
  loadUrl: (tabId: string, url: string) => Promise<void>;
  setDesktopMode: (tabId: string, enabled: boolean) => Promise<void>;
  getPageSource: (tabId: string) => Promise<NativePageSource>;
  getReaderArticle: (tabId: string) => Promise<NativeReaderArticle>;
  createPDF: (tabId: string, filename: string) => Promise<NativePDF>;
  captureScreenshot: (tabId: string) => Promise<string>;
  captureThumbnail: (tabId: string) => Promise<void>;
  /** True when the visible part of the page paints nothing (blank or lost renderer). */
  isPageBlank: (tabId: string) => Promise<boolean>;
  inspectCertificate: (host: string) => Promise<NativeCertificate>;
  find: (
    tabId: string,
    query: string,
    caseSensitive: boolean,
    backwards: boolean,
  ) => Promise<NativeFindResult>;
  clearFind: (tabId: string) => Promise<void>;
  shareText: (text: string) => Promise<void>;
  shareURL: (url: string, title: string) => Promise<void>;
  shareFile: (path: string) => Promise<void>;
  openInSafari: (url: string) => Promise<void>;
  copyToClipboard: (text: string) => Promise<void>;
  readClipboard: () => Promise<string>;
  setInspectable: (tabId: string, enabled: boolean) => Promise<void>;
  wipeTab: (tabId: string) => Promise<void>;
  respondToPermission: (requestId: string, allow: boolean) => Promise<void>;
  setActiveTab: (tabId: string) => Promise<void>;
  releaseTab: (tabId: string) => Promise<void>;
  releaseProfileTabs: (profileId: string) => Promise<void>;
  supportsProfileIsolation: () => boolean;
  getSiteDataRecords: (profileId: string) => Promise<NativeSiteDataRecord[]>;
  clearSiteData: (profileId: string, displayName: string) => Promise<boolean>;
  clearProfileData: (profileId: string) => Promise<boolean>;
  clearCache: (profileId: string) => Promise<boolean>;
  getCookies: (profileId: string, host: string) => Promise<NativeCookie[]>;
  clearCookies: (profileId: string, host: string) => Promise<boolean>;
  addListener: <K extends keyof Events>(event: K, listener: Events[K]) => { remove: () => void };
};

const nativeModule =
  Platform.OS === 'ios'
    ? requireOptionalNativeModule<ZenithNativeModule>('ZenithWebview')
    : null;

export const nativeModuleUnavailableReason = nativeModule
  ? null
  : Platform.OS === 'ios'
    ? 'Expo Go ではブラウザエンジン (ZenithWebview) が含まれないため、開発ビルド (npx expo run:ios) で起動してください。'
    : 'zenith-webview は iOS 専用モジュールです。';

export const isNativeModuleAvailable = nativeModule !== null;

export function getNativeModule(): ZenithNativeModule | null {
  return nativeModule;
}

function missing(): never {
  throw new Error(nativeModuleUnavailableReason ?? 'ネイティブモジュールを利用できません。');
}

export function callNative<K extends keyof ZenithNativeModule>(
  method: K,
): ZenithNativeModule[K] {
  if (!nativeModule) {
    missing();
  }
  return nativeModule[method];
}

export const ZenithWebView =
  Platform.OS === 'ios' && nativeModule
    ? requireNativeView<ZenithWebViewProps>('ZenithWebview', 'ZenithWebView')
    : null;
