export type AppearanceMode = 'system' | 'light' | 'dark';

export type PermissionKind =
  | 'camera'
  | 'microphone'
  | 'geolocation'
  | 'popups'
  | 'javascript';

export type PermissionValue = 'allow' | 'deny' | 'ask';

export type SitePermission = {
  camera?: PermissionValue;
  microphone?: PermissionValue;
  geolocation?: PermissionValue;
  popups?: PermissionValue;
  javascript?: PermissionValue;
};

export type SearchEngine = {
  id: string;
  name: string;
  searchUrl: string;
  custom: boolean;
};

export type ProfileSettings = {
  searchEngineId: string;
  customSearchEngines: SearchEngine[];
  homePage: string | null;
  javascriptEnabled: boolean;
  contentBlocking: boolean;
  blockPopups: boolean;
  safeBrowsing: boolean;
  warnOnInsecure: boolean;
  desktopMode: boolean;
  customUserAgent: string | null;
  restoreTabs: boolean;
  maxLiveTabs: number;
  webInspector: boolean;
  readerFontSize: number;
};

export type Profile = {
  id: string;
  name: string;
  symbol: string;
  color: string;
  isPrivate: boolean;
  isDefault: boolean;
  createdAt: number;
  settings: ProfileSettings;
};

export type BrowserTab = {
  id: string;
  profileId: string;
  title: string;
  url: string;
  faviconUrl: string;
  groupId: string | null;
  createdAt: number;
  lastActiveAt: number;
  /** Set when the tab was dropped from memory; it loads again when selected. */
  isSuspended?: boolean;
};

export type TabGroup = {
  id: string;
  profileId: string;
  name: string;
  color: string;
  createdAt: number;
};

export type ClosedTab = {
  id: string;
  tab: BrowserTab;
  closedAt: number;
};

export type HistoryEntry = {
  id: string;
  profileId: string;
  url: string;
  title: string;
  faviconUrl: string;
  visitedAt: number;
};

export type BookmarkFolder = {
  id: string;
  profileId: string;
  name: string;
  createdAt: number;
  order: number;
};

export type Bookmark = {
  id: string;
  profileId: string;
  folderId: string | null;
  title: string;
  url: string;
  createdAt: number;
  order: number;
};

export type DownloadStatus = 'downloading' | 'completed' | 'failed' | 'cancelled';

export type DownloadItem = {
  id: string;
  tabId: string;
  profileId: string;
  url: string;
  filename: string;
  path: string;
  mimeType: string;
  receivedBytes: number;
  totalBytes: number;
  status: DownloadStatus;
  createdAt: number;
  updatedAt: number;
  error?: string;
};

export type AppPrefs = {
  appearance: AppearanceMode;
};

export type AppState = {
  version: number;
  hydrated: boolean;
  profiles: Profile[];
  activeProfileId: string;
  tabsByProfile: Record<string, BrowserTab[]>;
  groupsByProfile: Record<string, TabGroup[]>;
  closedTabsByProfile: Record<string, ClosedTab[]>;
  activeTabByProfile: Record<string, string | null>;
  bookmarksByProfile: Record<string, Bookmark[]>;
  bookmarkFoldersByProfile: Record<string, BookmarkFolder[]>;
  historyByProfile: Record<string, HistoryEntry[]>;
  permissionsByProfile: Record<string, Record<string, SitePermission>>;
  downloads: DownloadItem[];
  prefs: AppPrefs;
};

export type ReaderParagraph = {
  tag: string;
  text: string;
};

export type ReaderArticle = {
  title: string;
  byline: string;
  site: string;
  url: string;
  paragraphs: ReaderParagraph[];
  wordCount: number;
  readingMinutes: number;
};

export type CertificateInfo = {
  host: string;
  secure: boolean;
  trusted: boolean;
  subject: string;
  networkProtocol: string;
  cipher: string;
  issuer: string;
  validFrom: string;
  validTo: string;
  checkedAt: number;
  error?: string;
};

export type CookieInfo = {
  name: string;
  domain: string;
  path: string;
  secure: boolean;
  session: boolean;
};

export type SiteDataRecord = {
  displayName: string;
  types: string[];
};
