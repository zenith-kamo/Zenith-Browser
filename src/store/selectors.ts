import { allSearchEngines } from './defaults';
import type {
  AppState,
  Bookmark,
  BookmarkFolder,
  BrowserTab,
  DownloadItem,
  HistoryEntry,
  Profile,
  ProfileSettings,
  SearchEngine,
  SitePermission,
  TabGroup,
} from './types';

export function getProfile(state: AppState, id: string | null | undefined): Profile | undefined {
  if (!id) {
    return undefined;
  }
  return state.profiles.find((profile) => profile.id === id);
}

export function getActiveProfile(state: AppState): Profile {
  return (
    getProfile(state, state.activeProfileId) ??
    state.profiles.find((profile) => profile.isDefault && !profile.isPrivate) ??
    state.profiles[0]
  );
}

export function getDefaultProfile(state: AppState): Profile {
  return (
    state.profiles.find((profile) => profile.isDefault && !profile.isPrivate) ??
    state.profiles.find((profile) => !profile.isPrivate) ??
    state.profiles[0]
  );
}

export function getProfileTabs(state: AppState, profileId: string): BrowserTab[] {
  return state.tabsByProfile[profileId] ?? [];
}

export function getTab(state: AppState, tabId: string | null | undefined): BrowserTab | undefined {
  if (!tabId) {
    return undefined;
  }
  for (const tabs of Object.values(state.tabsByProfile)) {
    const tab = tabs.find((item) => item.id === tabId);
    if (tab) {
      return tab;
    }
  }
  return undefined;
}

export function getActiveTab(state: AppState, profileId?: string): BrowserTab | undefined {
  const id = profileId ?? state.activeProfileId;
  const tabs = getProfileTabs(state, id);
  const activeId = state.activeTabByProfile[id];
  return tabs.find((tab) => tab.id === activeId) ?? tabs[tabs.length - 1];
}

export function getTabGroups(state: AppState, profileId: string): TabGroup[] {
  return state.groupsByProfile[profileId] ?? [];
}

export function getClosedTabs(state: AppState, profileId: string) {
  return state.closedTabsByProfile[profileId] ?? [];
}

export function getBookmarks(state: AppState, profileId: string): Bookmark[] {
  return state.bookmarksByProfile[profileId] ?? [];
}

export function getBookmarkFolders(state: AppState, profileId: string): BookmarkFolder[] {
  return state.bookmarkFoldersByProfile[profileId] ?? [];
}

export function getHistory(state: AppState, profileId: string): HistoryEntry[] {
  return state.historyByProfile[profileId] ?? [];
}

export function getDownloads(state: AppState, profileId?: string): DownloadItem[] {
  return profileId
    ? state.downloads.filter((download) => download.profileId === profileId)
    : state.downloads;
}

export function getSettings(state: AppState, profileId?: string): ProfileSettings {
  return getProfile(state, profileId ?? state.activeProfileId)?.settings ?? getActiveProfile(state).settings;
}

export function getSearchEngines(state: AppState, profileId?: string): SearchEngine[] {
  return allSearchEngines(getSettings(state, profileId));
}

export function getSearchEngine(state: AppState, profileId?: string): SearchEngine | undefined {
  const settings = getSettings(state, profileId);
  return allSearchEngines(settings).find((engine) => engine.id === settings.searchEngineId);
}

export function getSitePermission(
  state: AppState,
  profileId: string,
  host: string,
): SitePermission {
  return state.permissionsByProfile[profileId]?.[host.toLowerCase()] ?? {};
}

export function getJavascriptExceptions(state: AppState, profileId: string): Record<string, boolean> {
  const record = state.permissionsByProfile[profileId] ?? {};
  const exceptions: Record<string, boolean> = {};
  for (const [host, permission] of Object.entries(record)) {
    if (permission.javascript === 'deny') {
      exceptions[host] = false;
    } else if (permission.javascript === 'allow') {
      exceptions[host] = true;
    }
  }
  return exceptions;
}

export type SitePolicy = Record<
  string,
  { geolocation?: 'allow' | 'deny'; popups?: 'allow' | 'deny' }
>;

export function getSitePolicy(state: AppState, profileId: string): SitePolicy {
  const record = state.permissionsByProfile[profileId] ?? {};
  const policy: SitePolicy = {};
  for (const [host, permission] of Object.entries(record)) {
    const entry: SitePolicy[string] = {};
    if (permission.geolocation === 'allow' || permission.geolocation === 'deny') {
      entry.geolocation = permission.geolocation;
    }
    if (permission.popups === 'allow' || permission.popups === 'deny') {
      entry.popups = permission.popups;
    }
    if (Object.keys(entry).length > 0) {
      policy[host] = entry;
    }
  }
  return policy;
}

/// Geolocation decisions handed to WebKit (only explicit decisions are injected).
export function getGeolocationPolicy(state: AppState, profileId: string): Record<string, string> {
  const record = state.permissionsByProfile[profileId] ?? {};
  const policy: Record<string, string> = {};
  for (const [host, permission] of Object.entries(record)) {
    if (permission.geolocation === 'allow' || permission.geolocation === 'deny') {
      policy[host] = permission.geolocation;
    }
  }
  return policy;
}

/// Popup decisions handed to WebKit (only explicit decisions are injected).
export function getPopupPolicy(state: AppState, profileId: string): Record<string, string> {
  const record = state.permissionsByProfile[profileId] ?? {};
  const policy: Record<string, string> = {};
  for (const [host, permission] of Object.entries(record)) {
    if (permission.popups === 'allow' || permission.popups === 'deny') {
      policy[host] = permission.popups;
    }
  }
  return policy;
}

export function getPermissionHosts(state: AppState, profileId: string): string[] {
  return Object.keys(state.permissionsByProfile[profileId] ?? {}).sort();
}

export function getMostVisited(state: AppState, profileId: string, limit = 8): { url: string; title: string; count: number }[] {
  const counts = new Map<string, { url: string; title: string; count: number; last: number }>();
  for (const entry of getHistory(state, profileId)) {
    const current = counts.get(entry.url);
    if (current) {
      current.count += 1;
      if (entry.visitedAt > current.last) {
        current.last = entry.visitedAt;
        current.title = entry.title;
      }
    } else {
      counts.set(entry.url, {
        url: entry.url,
        title: entry.title,
        count: 1,
        last: entry.visitedAt,
      });
    }
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || b.last - a.last)
    .slice(0, limit)
    .map(({ url, title, count }) => ({ url, title, count }));
}

export function getRecentHistory(state: AppState, profileId: string, limit = 8): HistoryEntry[] {
  return getHistory(state, profileId).slice(0, limit);
}

export function getProfileTabCount(state: AppState, profileId: string): number {
  return getProfileTabs(state, profileId).length;
}

export function isBookmarked(state: AppState, profileId: string, url: string): boolean {
  if (!url) {
    return false;
  }
  return getBookmarks(state, profileId).some((bookmark) => bookmark.url === url);
}
