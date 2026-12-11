import { engine } from '@/features/browser/engine';
import { isStartPageUrl, resolveInput } from '@/lib/url';
import { historyActions, tabActions } from '@/store/actions';
import { runtimeStore } from '@/store/runtime';
import { getActiveTab, getSearchEngines, getSettings } from '@/store/selectors';
import { appStore, PRIVATE_PROFILE_ID } from '@/store/store';
import type { AppState, BrowserTab } from '@/store/types';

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
      // The view is gone, so the page has to be loaded again when the tab comes back.
      if (!tab.isSuspended && !isStartPageUrl(tab.url)) {
        tabActions.updateMeta(tab.id, { isSuspended: true });
      }
    }
  }
}

/**
 * Brings a tab back into memory and resumes where the user left off.
 *
 * `navigate()` is deliberately not used here: it stamps the address into the tab
 * before the view exists, and the freshly created web view then skips its own
 * initial load. Writing the flag first and loading afterwards keeps both paths
 * consistent.
 */
export function activateTab(tabId: string): void {
  const state = appStore.getState();
  const tab = findTab(state, tabId);
  if (!tab) {
    return;
  }
  tabActions.setActive(tab.profileId, tabId);
  if (tab.isSuspended) {
    tabActions.updateMeta(tabId, { isSuspended: false });
    const liveTab = appStore.getState().tabsByProfile[tab.profileId]?.find((item) => item.id === tabId);
    if (liveTab && !isStartPageUrl(liveTab.url)) {
      engine.load(tabId, liveTab.url);
    }
  }
  engine.setActiveTab(tabId);
  reconcileLiveTabs();
}

function findTab(state: AppState, tabId: string): BrowserTab | undefined {
  for (const tabs of Object.values(state.tabsByProfile)) {
    const tab = tabs.find((item) => item.id === tabId);
    if (tab) {
      return tab;
    }
  }
  return undefined;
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
  const owner = findTab(appStore.getState(), tabId);
  if (!owner) {
    return;
  }
  const previousUrl = runtimeStore.getState().tabState[tabId]?.url || owner.url;
  const blank = !owner.url;
  // A suspended tab has no web view yet; its new address is loaded by `activateTab`.
  const suspended = owner.isSuspended === true;
  tabActions.updateMeta(tabId, { url });
  if (suspended) {
    // Clearing the flag after the address is written keeps every observer consistent:
    // whoever sees the tab awake also sees the destination it should load.
    tabActions.updateMeta(tabId, { isSuspended: false });
    activateTab(tabId);
    engine.load(tabId, url);
  } else {
    engine.load(tabId, url);
    engine.setActiveTab(tabId);
  }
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
