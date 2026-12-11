import { GroupColors, ProfileColors, ProfileSymbols } from '@/constants/theme';
import { createUUID } from '@/lib/id';

import type {
  AppState,
  BrowserTab,
  Profile,
  ProfileSettings,
  SearchEngine,
} from './types';

export const BUILT_IN_SEARCH_ENGINES: SearchEngine[] = [
  {
    id: 'google',
    name: 'Google',
    searchUrl: 'https://www.google.com/search?q=%s',
    custom: false,
  },
  {
    id: 'duckduckgo',
    name: 'DuckDuckGo',
    searchUrl: 'https://duckduckgo.com/?q=%s',
    custom: false,
  },
  {
    id: 'brave',
    name: 'Brave Search',
    searchUrl: 'https://search.brave.com/search?q=%s',
    custom: false,
  },
  {
    id: 'bing',
    name: 'Bing',
    searchUrl: 'https://www.bing.com/search?q=%s',
    custom: false,
  },
  {
    id: 'yahoo-jp',
    name: 'Yahoo! JAPAN',
    searchUrl: 'https://search.yahoo.co.jp/search?p=%s',
    custom: false,
  },
  {
    id: 'ecosia',
    name: 'Ecosia',
    searchUrl: 'https://www.ecosia.org/search?q=%s',
    custom: false,
  },
];

export function defaultProfileSettings(): ProfileSettings {
  return {
    searchEngineId: 'google',
    customSearchEngines: [],
    homePage: null,
    javascriptEnabled: true,
    contentBlocking: true,
    blockPopups: true,
    safeBrowsing: true,
    warnOnInsecure: true,
    desktopMode: false,
    customUserAgent: null,
    restoreTabs: true,
    maxLiveTabs: 3,
    webInspector: false,
    readerFontSize: 18,
  };
}

export function allSearchEngines(settings: ProfileSettings): SearchEngine[] {
  return [...BUILT_IN_SEARCH_ENGINES, ...settings.customSearchEngines];
}

function createProfile(input: {
  id?: string;
  name: string;
  symbol: string;
  color: string;
  isPrivate?: boolean;
  isDefault?: boolean;
}): Profile {
  return {
    id: input.id ?? createUUID(),
    name: input.name,
    symbol: input.symbol,
    color: input.color,
    isPrivate: input.isPrivate ?? false,
    isDefault: input.isDefault ?? false,
    createdAt: Date.now(),
    settings: defaultProfileSettings(),
  };
}

export function createTab(profileId: string, input?: Partial<BrowserTab>): BrowserTab {
  const now = Date.now();
  return {
    id: input?.id ?? createUUID(),
    profileId,
    title: input?.title ?? '新しいタブ',
    url: input?.url ?? '',
    faviconUrl: input?.faviconUrl ?? '',
    groupId: input?.groupId ?? null,
    createdAt: input?.createdAt ?? now,
    lastActiveAt: input?.lastActiveAt ?? now,
  };
}

export function createInitialState(): AppState {
  const personal: Profile = createProfile({
    name: 'パーソナル',
    symbol: ProfileSymbols[0],
    color: ProfileColors[0],
    isDefault: true,
  });
  const work: Profile = createProfile({
    name: 'ワーク',
    symbol: ProfileSymbols[1],
    color: ProfileColors[1],
  });
  const privateProfile: Profile = createProfile({
    id: 'private',
    name: 'プライベート',
    symbol: ProfileSymbols[2],
    color: ProfileColors[7],
    isPrivate: true,
  });
  const personalTab = createTab(personal.id);

  return {
    version: 1,
    hydrated: false,
    profiles: [personal, work, privateProfile],
    activeProfileId: personal.id,
    tabsByProfile: {
      [personal.id]: [personalTab],
      [work.id]: [],
      [privateProfile.id]: [],
    },
    groupsByProfile: {
      [personal.id]: [],
      [work.id]: [],
      [privateProfile.id]: [],
    },
    closedTabsByProfile: {
      [personal.id]: [],
      [work.id]: [],
      [privateProfile.id]: [],
    },
    activeTabByProfile: {
      [personal.id]: personalTab.id,
      [work.id]: null,
      [privateProfile.id]: null,
    },
    bookmarksByProfile: {
      [personal.id]: [],
      [work.id]: [],
      [privateProfile.id]: [],
    },
    bookmarkFoldersByProfile: {
      [personal.id]: [],
      [work.id]: [],
      [privateProfile.id]: [],
    },
    historyByProfile: {
      [personal.id]: [],
      [work.id]: [],
      [privateProfile.id]: [],
    },
    permissionsByProfile: {
      [personal.id]: {},
      [work.id]: {},
      [privateProfile.id]: {},
    },
    downloads: [],
    prefs: { appearance: 'system' },
  };
}

export const PRIVATE_PROFILE_ID = 'private';

export function groupColorAt(index: number): string {
  return GroupColors[index % GroupColors.length];
}
