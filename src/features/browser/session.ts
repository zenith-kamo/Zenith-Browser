import { engine } from '@/features/browser/engine';
import { resolveInput } from '@/lib/url';
import { historyActions, tabActions } from '@/store/actions';
import { runtimeStore } from '@/store/runtime';
import { getActiveTab, getSearchEngines, getSettings } from '@/store/selectors';
import { appStore, PRIVATE_PROFILE_ID } from '@/store/store';
import type { BrowserTab } from '@/store/types';

/** Maximum number of simultaneously live (in-memory) web views per profile. */
export function liveTabLimit(profileId: string): number {
  const state = appStore.getState();
  return Math.max(1, getSettings(state, profileId).maxLiveTabs);
}

/** Tabs whose web view should be mounted right now, most recent first. */
export function liveTabs(state = appStore.getState()): BrowserTab[] {
  const profileId = state.activeProfileId;
  const limit = liveTabLimit(profileId);
  const activeId = state.activeTabByProfile[profileId];
  const tabs = state.tabsByProfile[profileId] ?? [];
  const ordered = [...tabs].sort((a, b) => b.lastActiveAt - a.lastActiveAt);
  const live = ordered.slice(0, limit);
  if (activeId && !live.some((tab) => tab.id === activeId)) {
    const active = tabs.find((tab) => tab.id === activeId);
    if (active) {
      live.unshift(active);
    }
  }
  return live;
}

/** Releases web views that exceeded the live tab limit for the active profile. */
export function reconcileLiveTabs(): void {
  const state = appStore.getState();
  const live = new Set(liveTabs(state).map((tab) => tab.id));
  const activeId = state.activeTabByProfile[state.activeProfileId];
  if (activeId) {
    live.add(activeId);
  }
  for (const tab of state.tabsByProfile[state.activeProfileId] ?? []) {
    if (!live.has(tab.id)) {
      engine.releaseTab(tab.id);
      runtimeStore.dropTabState(tab.id);
    }
  }
}

/** Creates a tab (or reuses the current blank one) and returns its id. */
export function newTab(profileId: string, url = ''): BrowserTab {
  const state = appStore.getState();
  const tabs = state.tabsByProfile[profileId] ?? [];
  const activeId = state.activeTabByProfile[profileId];
  const active = tabs.find((tab) => tab.id === activeId);
  if (!url && active && !active.url) {
    return active;
  }
  const tab = tabActions.create(profileId, { url });
  reconcileLiveTabs();
  return tab;
}

/** Turns text from the URL field into an address using the profile's engine. */
export function resolveAddress(input: string, profileId = appStore.getState().activeProfileId) {
  const state = appStore.getState();
  const settings = getSettings(state, profileId);
  return resolveInput(input, getSearchEngines(state, profileId), settings.searchEngineId);
}

/** Navigates a tab in place and records history (never for the private profile). */
export function navigate(tabId: string, url: string): void {
  const state = appStore.getState();
  let owner: BrowserTab | undefined;
  for (const tabs of Object.values(state.tabsByProfile)) {
    owner = tabs.find((tab) => tab.id === tabId);
    if (owner) {
      break;
    }
  }
  if (!owner) {
    return;
  }
  const previousUrl = runtimeStore.getState().tabState[tabId]?.url || owner.url;
  const blank = !owner.url;
  tabActions.updateMeta(tabId, { url });
  engine.load(tabId, url);
  engine.setActiveTab(tabId);
  if (url !== 'about:blank' && owner.profileId !== PRIVATE_PROFILE_ID && previousUrl !== url) {
    historyActions.record(owner.profileId, { url, title: owner.title });
  }
  if (blank) {
    runtimeStore.set({ urlBarFocused: false });
  }
}

/** Opens an address in the current tab, creating one when needed. */
export function openInCurrentTab(url: string): string {
  const state = appStore.getState();
  const profileId = state.activeProfileId;
  const active = getActiveTab(state, profileId);
  const tab = active ?? newTab(profileId, url);
  navigate(tab.id, url);
  return tab.id;
}
