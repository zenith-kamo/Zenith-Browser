import { createTab, defaultProfileSettings } from './defaults';
import { appStore } from './store';
import type {
  AppState,
  Bookmark,
  BrowserTab,
  ClosedTab,
  DownloadItem,
  HistoryEntry,
  PermissionKind,
  PermissionValue,
  Profile,
  ProfileSettings,
  SitePermission,
  TabGroup,
} from './types';
import { createUUID } from '@/lib/id';

const MAX_CLOSED_TABS = 25;
const MAX_HISTORY = 5000;

type NewProfileInput = {
  name: string;
  symbol: string;
  color: string;
  settings?: Partial<ProfileSettings>;
};

function update(mutator: (state: AppState) => void): void {
  appStore.update(mutator);
}

export function ensureProfileBuckets(state: AppState, profileId: string): void {
  state.tabsByProfile[profileId] ??= [];
  state.groupsByProfile[profileId] ??= [];
  state.closedTabsByProfile[profileId] ??= [];;
  state.bookmarksByProfile[profileId] ??= [];
  state.bookmarkFoldersByProfile[profileId] ??= [];
  state.historyByProfile[profileId] ??= [];
  state.permissionsByProfile[profileId] ??= {};
  if (!(profileId in state.activeTabByProfile)) {
    state.activeTabByProfile[profileId] = null;
  }
}

export const profileActions = {
  addProfile(input: NewProfileInput): Profile {
    const now = Date.now();
    const profile: Profile = {
      id: createUUID(),
      name: input.name.trim() || 'プロファイル',
      symbol: input.symbol,
      color: input.color,
      isPrivate: false,
      isDefault: false,
      createdAt: now,
      settings: { ...defaultProfileSettings(), ...(input.settings ?? {}) },
    };
    update((state) => {
      state.profiles.push(profile);
      ensureProfileBuckets(state, profile.id);
    });
    return profile;
  },

  updateProfile(profileId: string, patch: Partial<Pick<Profile, 'name' | 'symbol' | 'color'>>): void {
    update((state) => {
      const profile = state.profiles.find((item) => item.id === profileId);
      if (!profile) {
        return;
      }
      if (patch.name !== undefined) {
        profile.name = patch.name.trim() || profile.name;
      }
      if (patch.symbol !== undefined) {
        profile.symbol = patch.symbol;
      }
      if (patch.color !== undefined) {
        profile.color = patch.color;
      }
    });
  },

  updateSettings(profileId: string, patch: Partial<ProfileSettings>): void {
    update((state) => {
      const profile = state.profiles.find((item) => item.id === profileId);
      if (!profile) {
        return;
      }
      profile.settings = { ...profile.settings, ...patch };
    });
  },

  resetSettings(profileId: string): void {
    update((state) => {
      const profile = state.profiles.find((item) => item.id === profileId);
      if (!profile) {
        return;
      }
      profile.settings = defaultProfileSettings();
    });
  },

  setDefault(profileId: string): void {
    update((state) => {
      for (const profile of state.profiles) {
        profile.isDefault = !profile.isPrivate && profile.id === profileId;
      }
    });
  },

  deleteProfile(profileId: string): string | null {
    let nextActive: string | null = null;
    update((state) => {
      const profile = state.profiles.find((item) => item.id === profileId);
      if (!profile || profile.isPrivate) {
        return;
      }
      const remaining = state.profiles.filter((item) => item.id !== profileId && !item.isPrivate);
      if (remaining.length === 0) {
        return;
      }
      state.profiles = state.profiles.filter((item) => item.id !== profileId);
      delete state.tabsByProfile[profileId];
      delete state.groupsByProfile[profileId];
      delete state.closedTabsByProfile[profileId];
      delete state.activeTabByProfile[profileId];
      delete state.bookmarksByProfile[profileId];
      delete state.bookmarkFoldersByProfile[profileId];
      delete state.historyByProfile[profileId];
      delete state.permissionsByProfile[profileId];
      state.downloads = state.downloads.filter((item) => item.profileId !== profileId);
      if (profile.isDefault) {
        remaining[0].isDefault = true;
      }
      if (state.activeProfileId === profileId) {
        state.activeProfileId = remaining.find((item) => item.isDefault)?.id ?? remaining[0].id;
      }
      nextActive = state.activeProfileId;
    });
    return nextActive;
  },

  setActive(profileId: string): void {
    update((state) => {
      const profile = state.profiles.find((item) => item.id === profileId);
      if (!profile) {
        return;
      }
      state.activeProfileId = profileId;
      ensureProfileBuckets(state, profileId);
      if (!profile.isPrivate && state.tabsByProfile[profileId].length === 0) {
        const tab = createTab(profileId);
        state.tabsByProfile[profileId] = [tab];
        state.activeTabByProfile[profileId] = tab.id;
      } else if (!state.activeTabByProfile[profileId]) {
        state.activeTabByProfile[profileId] =
          state.tabsByProfile[profileId][state.tabsByProfile[profileId].length - 1]?.id ?? null;
      }
    });
  },
}

export const searchEngineActions = {
  setDefault(profileId: string, engineId: string): void {
    update((state) => {
      const profile = state.profiles.find((item) => item.id === profileId);
      if (!profile) {
        return;
      }
      profile.settings = { ...profile.settings, searchEngineId: engineId };
    });
  },

  addCustom(profileId: string, input: { name: string; searchUrl: string }): string {
    const id = createUUID();
    update((state) => {
      const profile = state.profiles.find((item) => item.id === profileId);
      if (!profile) {
        return;
      }
      profile.settings = {
        ...profile.settings,
        customSearchEngines: [
          ...profile.settings.customSearchEngines,
          { id, name: input.name, searchUrl: input.searchUrl, custom: true },
        ],
        searchEngineId: id,
      };
    });
    return id;
  },

  removeCustom(profileId: string, engineId: string): void {
    update((state) => {
      const profile = state.profiles.find((item) => item.id === profileId);
      if (!profile) {
        return;
      }
      const custom = profile.settings.customSearchEngines.filter((item) => item.id !== engineId);
      profile.settings = {
        ...profile.settings,
        customSearchEngines: custom,
        searchEngineId:
          profile.settings.searchEngineId === engineId ? 'google' : profile.settings.searchEngineId,
      };
    });
  },
};

export const tabActions = {
  create(profileId: string, input?: { url?: string; title?: string; groupId?: string | null }): BrowserTab {
    const tab = createTab(profileId, {
      url: input?.url ?? '',
      title: input?.title ?? '新しいタブ',
      groupId: input?.groupId ?? null,
    });
    update((state) => {
      ensureProfileBuckets(state, profileId);
      state.tabsByProfile[profileId].push(tab);
      state.activeTabByProfile[profileId] = tab.id;
    });
    return tab;
  },

  close(tabId: string, options?: { remember?: boolean }): { profileId: string; nextTabId: string | null } {
    let profileId = '';
    let nextTabId: string | null = null;
    update((state) => {
      for (const [pid, tabs] of Object.entries(state.tabsByProfile)) {
        const index = tabs.findIndex((tab) => tab.id === tabId);
        if (index === -1) {
          continue;
        }
        profileId = pid;
        const [closed] = tabs.splice(index, 1);
        if (closed && options?.remember !== false) {
          const entry: ClosedTab = {
            id: createUUID(),
            tab: { ...closed, lastActiveAt: Date.now() },
            closedAt: Date.now(),
          };
          const list = state.closedTabsByProfile[pid] ?? [];
          list.unshift(entry);
          state.closedTabsByProfile[pid] = list.slice(0, MAX_CLOSED_TABS);
        }
        if (state.activeTabByProfile[pid] === tabId) {
          const neighbour = tabs[index] ?? tabs[index - 1] ?? null;
          state.activeTabByProfile[pid] = neighbour?.id ?? null;
        }
        if (state.activeTabByProfile[pid] === null && tabs.length > 0) {
          state.activeTabByProfile[pid] = tabs[tabs.length - 1].id;
        }
        if (tabs.length === 0) {
          const tab = createTab(pid);
          tabs.push(tab);
          state.activeTabByProfile[pid] = tab.id;
        }
        nextTabId = state.activeTabByProfile[pid] ?? null;
        break;
      }
    });
    return { profileId, nextTabId };
  },

  closeMany(tabIds: string[], options?: { remember?: boolean }): void {
    const ids = new Set(tabIds);
    update((state) => {
      for (const [pid, tabs] of Object.entries(state.tabsByProfile)) {
        const closed = tabs.filter((tab) => ids.has(tab.id));
        const remaining = tabs.filter((tab) => !ids.has(tab.id));
        if (remaining.length === tabs.length) {
          continue;
        }
        if (closed.length > 0 && options?.remember !== false) {
          const entries: ClosedTab[] = closed.map((tab) => ({
            id: createUUID(),
            tab: { ...tab, lastActiveAt: Date.now() },
            closedAt: Date.now(),
          }));
          state.closedTabsByProfile[pid] = [...entries, ...(state.closedTabsByProfile[pid] ?? [])].slice(
            0,
            MAX_CLOSED_TABS,
          );
        }
        state.tabsByProfile[pid] = remaining;
        if (!remaining.some((tab) => tab.id === state.activeTabByProfile[pid])) {
          state.activeTabByProfile[pid] = remaining[remaining.length - 1]?.id ?? null;
        }
        if (remaining.length === 0) {
          const tab = createTab(pid);
          state.tabsByProfile[pid] = [tab];
          state.activeTabByProfile[pid] = tab.id;
          state.closedTabsByProfile[pid] = [];
        }
      }
    });
  },

  closeOthers(profileId: string, keepTabId: string): void {
    update((state) => {
      const tabs = state.tabsByProfile[profileId] ?? [];
      const keep = tabs.find((tab) => tab.id === keepTabId);
      if (!keep) {
        return;
      }
      state.tabsByProfile[profileId] = [keep];
      state.activeTabByProfile[profileId] = keep.id;
    });
  },

  closeAll(profileId: string): string {
    const tab = createTab(profileId);
    update((state) => {
      const closed: ClosedTab[] = (state.tabsByProfile[profileId] ?? []).map((item) => ({
        id: createUUID(),
        tab: { ...item, lastActiveAt: Date.now() },
        closedAt: Date.now(),
      }));
      state.closedTabsByProfile[profileId] = [...closed, ...(state.closedTabsByProfile[profileId] ?? [])]
        .slice(0, MAX_CLOSED_TABS);
      state.tabsByProfile[profileId] = [tab];
      state.activeTabByProfile[profileId] = tab.id;
    });
    return tab.id;
  },

  setActive(profileId: string, tabId: string): void {
    update((state) => {
      const tab = (state.tabsByProfile[profileId] ?? []).find((item) => item.id === tabId);
      if (!tab) {
        return;
      }
      tab.lastActiveAt = Date.now();
      state.activeTabByProfile[profileId] = tabId;
    });
  },

  updateMeta(
    tabId: string,
    patch: Partial<Pick<BrowserTab, 'title' | 'url' | 'faviconUrl' | 'groupId' | 'isSuspended'>>,
  ): void {
    update((state) => {
      for (const tabs of Object.values(state.tabsByProfile)) {
        const tab = tabs.find((item) => item.id === tabId);
        if (!tab) {
          continue;
        }
        if (patch.url !== undefined) {
          tab.url = patch.url;
        }
        if (patch.title !== undefined && patch.title.trim()) {
          tab.title = patch.title;
        }
        if (patch.faviconUrl !== undefined) {
          tab.faviconUrl = patch.faviconUrl;
        }
        if (patch.groupId !== undefined) {
          tab.groupId = patch.groupId;
        }
        if (patch.isSuspended !== undefined) {
          tab.isSuspended = patch.isSuspended;
        }
        break;
      }
    });
  },

  reorder(profileId: string, orderedIds: string[]): void {
    update((state) => {
      const tabs = state.tabsByProfile[profileId] ?? [];
      const map = new Map(tabs.map((tab) => [tab.id, tab]));
      const next = orderedIds
        .map((id) => map.get(id))
        .filter((tab): tab is BrowserTab => Boolean(tab));
      for (const tab of tabs) {
        if (!next.some((item) => item.id === tab.id)) {
          next.push(tab);
        }
      }
      state.tabsByProfile[profileId] = next;
    });
  },

  reopenClosed(profileId: string, closedId: string): BrowserTab | null {
    let created: BrowserTab | null = null;
    update((state) => {
      const list = state.closedTabsByProfile[profileId] ?? [];
      const index = list.findIndex((item) => item.id === closedId);
      if (index === -1) {
        return;
      }
      const [entry] = list.splice(index, 1);
      state.closedTabsByProfile[profileId] = list;
      const tab: BrowserTab = {
        ...entry.tab,
        id: createUUID(),
        profileId,
        lastActiveAt: Date.now(),
        isSuspended: false,
      };
      state.tabsByProfile[profileId] = [...(state.tabsByProfile[profileId] ?? []), tab];
      state.activeTabByProfile[profileId] = tab.id;
      created = tab;
    });
    return created;
  },

  clearClosed(profileId: string): void {
    update((state) => {
      state.closedTabsByProfile[profileId] = [];
    });
  },

  createGroup(profileId: string, name: string, color: string): TabGroup {
    const group: TabGroup = {
      id: createUUID(),
      profileId,
      name: name.trim() || 'グループ',
      color,
      createdAt: Date.now(),
    };
    update((state) => {
      ensureProfileBuckets(state, profileId);
      state.groupsByProfile[profileId].push(group);
    });
    return group;
  },

  renameGroup(groupId: string, name: string, color?: string): void {
    update((state) => {
      for (const groups of Object.values(state.groupsByProfile)) {
        const group = groups.find((item) => item.id === groupId);
        if (group) {
          group.name = name.trim() || group.name;
          if (color) {
            group.color = color;
          }
          return;
        }
      }
    });
  },

  deleteGroup(groupId: string): void {
    update((state) => {
      for (const [pid, groups] of Object.entries(state.groupsByProfile)) {
        const index = groups.findIndex((item) => item.id === groupId);
        if (index === -1) {
          continue;
        }
        groups.splice(index, 1);
        for (const tab of state.tabsByProfile[pid] ?? []) {
          if (tab.groupId === groupId) {
            tab.groupId = null;
          }
        }
        return;
      }
    });
  },

  assignGroup(tabIds: string[], groupId: string | null): void {
    const ids = new Set(tabIds);
    update((state) => {
      for (const tabs of Object.values(state.tabsByProfile)) {
        for (const tab of tabs) {
          if (ids.has(tab.id)) {
            tab.groupId = groupId;
          }
        }
      }
    });
  },
};

export const historyActions = {
  record(profileId: string, entry: { url: string; title: string; faviconUrl?: string }): void {
    if (!entry.url || entry.url === 'about:blank') {
      return;
    }
    update((state) => {
      const list = state.historyByProfile[profileId] ?? [];
      const first = list[0];
      if (first && first.url === entry.url && Date.now() - first.visitedAt < 6000) {
        first.visitedAt = Date.now();
        first.title = entry.title || first.title;
        return;
      }
      const record: HistoryEntry = {
        id: createUUID(),
        profileId,
        url: entry.url,
        title: entry.title || entry.url,
        faviconUrl: entry.faviconUrl ?? '',
        visitedAt: Date.now(),
      };
      state.historyByProfile[profileId] = [record, ...list].slice(0, MAX_HISTORY);
    });
  },

  remove(profileId: string, entryId: string): void {
    update((state) => {
      state.historyByProfile[profileId] = (state.historyByProfile[profileId] ?? []).filter(
        (entry) => entry.id !== entryId,
      );
    });
  },

  removeUrl(profileId: string, url: string): void {
    update((state) => {
      state.historyByProfile[profileId] = (state.historyByProfile[profileId] ?? []).filter(
        (entry) => entry.url !== url,
      );
    });
  },

  clear(profileId: string): void {
    update((state) => {
      state.historyByProfile[profileId] = [];
    });
  },
}

export const bookmarkActions = {
  toggle(profileId: string, input: { url: string; title: string }): boolean {
    let added = false;
    update((state) => {
      const list = state.bookmarksByProfile[profileId] ?? [];
      const index = list.findIndex((bookmark) => bookmark.url === input.url);
      if (index >= 0) {
        list.splice(index, 1);
        added = false;
      } else {
        const bookmark: Bookmark = {
          id: createUUID(),
          profileId,
          folderId: null,
          title: input.title || input.url,
          url: input.url,
          createdAt: Date.now(),
          order: list.length,
        };
        list.unshift(bookmark);
        added = true;
      }
      state.bookmarksByProfile[profileId] = list;
    });
    return added;
  },

  add(profileId: string, input: { url: string; title: string; folderId?: string | null }): Bookmark {
    const list = appStore.getState().bookmarksByProfile[profileId] ?? [];
    const bookmark: Bookmark = {
      id: createUUID(),
      profileId,
      folderId: input.folderId ?? null,
      title: input.title || input.url,
      url: input.url,
      createdAt: Date.now(),
      order: list.length,
    };
    update((state) => {
      state.bookmarksByProfile[profileId] = [bookmark, ...(state.bookmarksByProfile[profileId] ?? [])];
    });
    return bookmark;
  },

  remove(profileId: string, bookmarkId: string): void {
    update((state) => {
      state.bookmarksByProfile[profileId] = (state.bookmarksByProfile[profileId] ?? []).filter(
        (bookmark) => bookmark.id !== bookmarkId,
      );
    });
  },

  update(
    profileId: string,
    bookmarkId: string,
    patch: Partial<Pick<Bookmark, 'title' | 'url' | 'folderId'>>,
  ): void {
    update((state) => {
      const bookmark = (state.bookmarksByProfile[profileId] ?? []).find(
        (item) => item.id === bookmarkId,
      );
      if (!bookmark) {
        return;
      }
      if (patch.title !== undefined) {
        bookmark.title = patch.title;
      }
      if (patch.url !== undefined) {
        bookmark.url = patch.url;
      }
      if (patch.folderId !== undefined) {
        bookmark.folderId = patch.folderId;
      }
    });
  },

  reorder(profileId: string, orderedIds: string[]): void {
    update((state) => {
      const list = state.bookmarksByProfile[profileId] ?? [];
      const map = new Map(list.map((bookmark) => [bookmark.id, bookmark]));
      const next = orderedIds
        .map((id) => map.get(id))
        .filter((bookmark): bookmark is Bookmark => Boolean(bookmark));
      for (const bookmark of list) {
        if (!next.includes(bookmark)) {
          next.push(bookmark);
        }
      }
      state.bookmarksByProfile[profileId] = next.map((bookmark, index) => ({
        ...bookmark,
        order: index,
      }));
    });
  },

  createFolder(profileId: string, name: string): { id: string } {
    const id = createUUID();
    update((state) => {
      const list = state.bookmarkFoldersByProfile[profileId] ?? [];
      state.bookmarkFoldersByProfile[profileId] = [
        ...list,
        {
          id,
          profileId,
          name: name.trim() || 'フォルダ',
          createdAt: Date.now(),
          order: list.length,
        },
      ];
    });
    return { id };
  },

  renameFolder(profileId: string, folderId: string, name: string): void {
    update((state) => {
      const folder = (state.bookmarkFoldersByProfile[profileId] ?? []).find(
        (item) => item.id === folderId,
      );
      if (folder) {
        folder.name = name.trim() || folder.name;
      }
    });
  },

  deleteFolder(profileId: string, folderId: string): void {
    update((state) => {
      state.bookmarkFoldersByProfile[profileId] = (
        state.bookmarkFoldersByProfile[profileId] ?? []
      ).filter((folder) => folder.id !== folderId);
      for (const bookmark of state.bookmarksByProfile[profileId] ?? []) {
        if (bookmark.folderId === folderId) {
          bookmark.folderId = null;
        }
      }
    });
  },
}

export const permissionActions = {
  set(profileId: string, host: string, kind: PermissionKind, value: PermissionValue | null): void {
    const key = host.toLowerCase();
    if (!key) {
      return;
    }
    update((state) => {
      const record = (state.permissionsByProfile[profileId] ??= {});
      const current: SitePermission = record[key] ?? {};
      if (value === null) {
        delete current[kind];
      } else {
        current[kind] = value;
      }
      if (Object.keys(current).length === 0) {
        delete record[key];
      } else {
        record[key] = current;
      }
    });
  },

  reset(profileId: string, host: string): void {
    update((state) => {
      const record = state.permissionsByProfile[profileId] ?? {};
      delete record[host.toLowerCase()];
    });
  },

  clearAll(profileId: string): void {
    update((state) => {
      state.permissionsByProfile[profileId] = {};
    });
  },
}

export const downloadActions = {
  upsert(download: DownloadItem): void {
    update((state) => {
      const index = state.downloads.findIndex((item) => item.id === download.id);
      if (index >= 0) {
        state.downloads[index] = { ...state.downloads[index], ...download };
      } else {
        state.downloads = [download, ...state.downloads];
      }
    });
  },

  remove(downloadId: string): void {
    update((state) => {
      state.downloads = state.downloads.filter((item) => item.id !== downloadId);
    });
  },

  clear(profileId?: string): void {
    update((state) => {
      state.downloads = profileId
        ? state.downloads.filter((item) => item.profileId !== profileId)
        : [];
    });
  },
}

export const prefActions = {
  setAppearance(appearance: AppState['prefs']['appearance']): void {
    update((state) => {
      state.prefs.appearance = appearance;
    });
  },
}

/**
 * Called on launch: reopens the tabs that were live when the app was closed and
 * drops the leftover history of the private profile (it is never persisted anyway).
 */
export function restoreTabsForProfile(profileId: string): void {
  update((state) => {
    ensureProfileBuckets(state, profileId);
    const settings = state.profiles.find((profile) => profile.id === profileId)?.settings;
    const tabs = state.tabsByProfile[profileId];
    if (settings?.restoreTabs === false) {
      const fresh = createTab(profileId);
      state.tabsByProfile[profileId] = [fresh];
      state.activeTabByProfile[profileId] = fresh.id;
      return;
    }
    if (tabs.length === 0) {
      const fresh = createTab(profileId);
      state.tabsByProfile[profileId] = [fresh];
      state.activeTabByProfile[profileId] = fresh.id;
      return;
    }
    if (!state.activeTabByProfile[profileId]) {
      state.activeTabByProfile[profileId] = tabs[tabs.length - 1].id;
    }
  });
}

export function clearPrivateSessionData(): { tabIds: string[] } {
  const state = appStore.getState();
  const privateProfiles = state.profiles.filter((profile) => profile.isPrivate);
  const tabIds = privateProfiles.flatMap((profile) =>
    (state.tabsByProfile[profile.id] ?? []).map((tab) => tab.id),
  );
  update((next) => {
    for (const profile of privateProfiles) {
      next.tabsByProfile[profile.id] = [];
      next.activeTabByProfile[profile.id] = null;
      next.closedTabsByProfile[profile.id] = [];
      next.historyByProfile[profile.id] = [];
      next.permissionsByProfile[profile.id] = {};
      next.bookmarksByProfile[profile.id] = [];
      next.bookmarkFoldersByProfile[profile.id] = [];
      next.groupsByProfile[profile.id] = [];
    }
    next.downloads = next.downloads.filter((download) =>
      !privateProfiles.some((profile) => profile.id === download.profileId),
    );
  });
  return { tabIds };
}
