import { useSyncExternalStore } from 'react';

import {
  createInitialState,
  createTab,
  defaultProfileSettings,
  PRIVATE_PROFILE_ID,
} from './defaults';
import { loadStateFile, scheduleSave } from './persistence';
import type { AppState, BrowserTab, Profile, ProfileSettings } from './types';

type Listener = () => void;

function isTabArray(value: unknown): value is BrowserTab[] {
  return Array.isArray(value);
}

function normalizeSettings(raw: Partial<ProfileSettings> | undefined): ProfileSettings {
  const merged: ProfileSettings = { ...defaultProfileSettings(), ...(raw ?? {}) };
  if (!Number.isFinite(merged.maxLiveTabs)) {
    merged.maxLiveTabs = 3;
  }
  merged.maxLiveTabs = Math.max(1, Math.min(8, Math.round(merged.maxLiveTabs)));
  merged.readerFontSize = Math.max(14, Math.min(28, Math.round(merged.readerFontSize || 18)));
  if (!Array.isArray(merged.customSearchEngines)) {
    merged.customSearchEngines = [];
  }
  return merged;
}

export function normalizeState(raw: Partial<AppState> | null): AppState {
  if (!raw || !Array.isArray(raw.profiles) || raw.profiles.length === 0) {
    return createInitialState();
  }

  const fallbackState = createInitialState();
  const profiles: Profile[] = raw.profiles
    .filter((profile): profile is Profile => Boolean(profile && typeof profile.id === 'string'))
    .map((profile) => ({
      ...profile,
      symbol: profile.symbol || 'person.crop.circle.fill',
      color: profile.color || '#2F6BFF',
      isPrivate: Boolean(profile.isPrivate),
      isDefault: Boolean(profile.isDefault),
      settings: normalizeSettings(profile.settings),
    }));

  if (profiles.length === 0) {
    return createInitialState();
  }

  if (!profiles.some((profile) => profile.isPrivate)) {
    const privateProfile = fallbackState.profiles.find((profile) => profile.isPrivate);
    if (privateProfile) {
      profiles.push({ ...privateProfile, settings: defaultProfileSettings() });
    }
  }

  const normalProfiles = profiles.filter((profile) => !profile.isPrivate);
  if (normalProfiles.length === 0) {
    const personal = fallbackState.profiles.find((profile) => !profile.isPrivate);
    if (personal) {
      profiles.unshift({ ...personal, settings: defaultProfileSettings() });
    }
  }

  const normalNow = profiles.filter((profile) => !profile.isPrivate);
  let defaultProfile = normalNow.find((profile) => profile.isDefault);
  if (!defaultProfile) {
    defaultProfile = normalNow[0];
  }
  for (const profile of profiles) {
    profile.isDefault = !profile.isPrivate && profile.id === defaultProfile.id;
  }

  const state: AppState = {
    ...createInitialState(),
    ...raw,
    version: 1,
    profiles,
    prefs: { appearance: 'system', ...(raw.prefs ?? {}) },
    tabsByProfile: { ...(raw.tabsByProfile ?? {}) },
    groupsByProfile: { ...(raw.groupsByProfile ?? {}) },
    closedTabsByProfile: { ...(raw.closedTabsByProfile ?? {}) },
    activeTabByProfile: { ...(raw.activeTabByProfile ?? {}) },
    bookmarksByProfile: { ...(raw.bookmarksByProfile ?? {}) },
    bookmarkFoldersByProfile: { ...(raw.bookmarkFoldersByProfile ?? {}) },
    historyByProfile: { ...(raw.historyByProfile ?? {}) },
    permissionsByProfile: { ...(raw.permissionsByProfile ?? {}) },
    downloads: Array.isArray(raw.downloads) ? raw.downloads : [],
    hydrated: true,
  };

  state.activeProfileId = profiles.some(
    (profile) => profile.id === state.activeProfileId && !profile.isPrivate,
  )
    ? state.activeProfileId
    : defaultProfile.id;

  for (const profile of profiles) {
    const tabs = isTabArray(state.tabsByProfile[profile.id]) ? state.tabsByProfile[profile.id] : [];
    state.tabsByProfile[profile.id] = profile.isPrivate ? [] : tabs;
    state.groupsByProfile[profile.id] = Array.isArray(state.groupsByProfile[profile.id])
      ? state.groupsByProfile[profile.id]
      : [];
    state.closedTabsByProfile[profile.id] = Array.isArray(state.closedTabsByProfile[profile.id])
      ? state.closedTabsByProfile[profile.id]
      : [];
    state.bookmarksByProfile[profile.id] = Array.isArray(state.bookmarksByProfile[profile.id])
      ? state.bookmarksByProfile[profile.id]
      : [];
    state.bookmarkFoldersByProfile[profile.id] = Array.isArray(
      state.bookmarkFoldersByProfile[profile.id],
    )
      ? state.bookmarkFoldersByProfile[profile.id]
      : [];
    state.historyByProfile[profile.id] = profile.isPrivate
      ? []
      : Array.isArray(state.historyByProfile[profile.id])
        ? state.historyByProfile[profile.id]
        : [];
    state.permissionsByProfile[profile.id] = profile.isPrivate
      ? {}
      : state.permissionsByProfile[profile.id] ?? {};
    if (profile.isPrivate) {
      state.activeTabByProfile[profile.id] = null;
      state.closedTabsByProfile[profile.id] = [];
    }
    if (!profile.isPrivate && !profile.settings.restoreTabs) {
      state.tabsByProfile[profile.id] = [];
      state.activeTabByProfile[profile.id] = null;
    }
    const activeId = state.activeTabByProfile[profile.id];
    const hasActive = tabs.some((tab) => tab.id === activeId);
    if (!hasActive) {
      state.activeTabByProfile[profile.id] = tabs[tabs.length - 1]?.id ?? null;
    }
  }

  state.downloads = state.downloads.map((download) =>
    download.status === 'downloading'
      ? { ...download, status: 'failed', error: 'アプリの再起動により中断されました' }
      : download,
  );

  const activeTabs = state.tabsByProfile[state.activeProfileId] ?? [];
  if (activeTabs.length === 0) {
    const tab = createTab(state.activeProfileId);
    state.tabsByProfile[state.activeProfileId] = [tab];
    state.activeTabByProfile[state.activeProfileId] = tab.id;
  } else if (!state.activeTabByProfile[state.activeProfileId]) {
    state.activeTabByProfile[state.activeProfileId] = activeTabs[activeTabs.length - 1].id;
  }

  return state;
}

class AppStore {
  private state: AppState = createInitialState();
  private listeners = new Set<Listener>();
  private hydrated = false;

  getState = (): AppState => this.state;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  update(mutator: (state: AppState) => void): void {
    mutator(this.state);
    this.state = { ...this.state, hydrated: this.hydrated };
    this.emit();
    if (this.hydrated) {
      scheduleSave(this.state);
    }
  }

  hydrate(next: AppState): void {
    this.state = { ...next, hydrated: true };
    this.hydrated = true;
    this.emit();
    scheduleSave(this.state);
  }

  setHydrated(): void {
    this.hydrated = true;
    this.state = { ...this.state, hydrated: true };
    this.emit();
    scheduleSave(this.state);
  }

  isHydrated(): boolean {
    return this.hydrated;
  }
}

export const appStore = new AppStore();

export async function hydrateStore(): Promise<void> {
  const raw = await loadStateFile();
  const next = normalizeState(raw);
  appStore.hydrate(next);
}

export function useAppState(): AppState {
  return useSyncExternalStore(appStore.subscribe, appStore.getState, appStore.getState);
}

export { PRIVATE_PROFILE_ID };
