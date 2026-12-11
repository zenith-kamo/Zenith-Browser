import { Directory, File, Paths } from 'expo-file-system';

import type { AppState } from './types';

const stateDirectory = new Directory(Paths.document, 'zenith');
const stateFile = new File(stateDirectory, 'state.json');

function ensureDirectory(): void {
  try {
    if (!stateDirectory.exists) {
      stateDirectory.create({ intermediates: true, idempotent: true });
    }
  } catch {
    // The write below will surface a useful error if the directory is unavailable.
  }
}

export function serializeState(state: AppState): AppState {
  const privateIds = new Set(
    state.profiles.filter((profile) => profile.isPrivate).map((profile) => profile.id),
  );
  const tabsByProfile: AppState['tabsByProfile'] = {};
  const groupsByProfile: AppState['groupsByProfile'] = {};
  const closedTabsByProfile: AppState['closedTabsByProfile'] = {};
  const activeTabByProfile: AppState['activeTabByProfile'] = {};
  const bookmarksByProfile: AppState['bookmarksByProfile'] = {};
  const bookmarkFoldersByProfile: AppState['bookmarkFoldersByProfile'] = {};
  const historyByProfile: AppState['historyByProfile'] = {};
  const permissionsByProfile: AppState['permissionsByProfile'] = {};

  for (const profile of state.profiles) {
    const id = profile.id;
    if (privateIds.has(id)) {
      tabsByProfile[id] = [];
      groupsByProfile[id] = [];
      closedTabsByProfile[id] = [];
      activeTabByProfile[id] = null;
      bookmarksByProfile[id] = [];
      bookmarkFoldersByProfile[id] = [];
      historyByProfile[id] = [];
      permissionsByProfile[id] = {};
      continue;
    }
    tabsByProfile[id] = state.tabsByProfile[id] ?? [];
    groupsByProfile[id] = state.groupsByProfile[id] ?? [];
    closedTabsByProfile[id] = state.closedTabsByProfile[id] ?? [];
    activeTabByProfile[id] = state.activeTabByProfile[id] ?? null;
    bookmarksByProfile[id] = state.bookmarksByProfile[id] ?? [];
    bookmarkFoldersByProfile[id] = state.bookmarkFoldersByProfile[id] ?? [];
    historyByProfile[id] = state.historyByProfile[id] ?? [];
    permissionsByProfile[id] = state.permissionsByProfile[id] ?? {};
  }

  const activeProfile = state.profiles.find((profile) => profile.id === state.activeProfileId);
  const fallback =
    state.profiles.find((profile) => profile.isDefault && !profile.isPrivate) ??
    state.profiles.find((profile) => !profile.isPrivate);
  const activeProfileId =
    activeProfile && !activeProfile.isPrivate ? activeProfile.id : fallback?.id ?? state.activeProfileId;

  return {
    ...state,
    hydrated: false,
    activeProfileId,
    tabsByProfile,
    groupsByProfile,
    closedTabsByProfile,
    activeTabByProfile,
    bookmarksByProfile,
    bookmarkFoldersByProfile,
    historyByProfile,
    permissionsByProfile,
    downloads: state.downloads.filter((download) => !privateIds.has(download.profileId)),
  };
}

export async function loadStateFile(): Promise<Partial<AppState> | null> {
  try {
    if (!stateFile.exists) {
      return null;
    }
    const text = await stateFile.text();
    if (!text.trim()) {
      return null;
    }
    return JSON.parse(text) as Partial<AppState>;
  } catch {
    return null;
  }
}

let writeChain: Promise<void> = Promise.resolve();

async function writeState(state: AppState): Promise<void> {
  ensureDirectory();
  const payload = JSON.stringify(serializeState(state));
  await stateFile.write(payload);
}

export function saveStateNow(state: AppState): Promise<void> {
  writeChain = writeChain.then(() => writeState(state)).catch(() => undefined);
  return writeChain;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingState: AppState | null = null;

export function scheduleSave(state: AppState): void {
  pendingState = serializeState(state);
  if (saveTimer) {
    clearTimeout(saveTimer);
  }
  saveTimer = setTimeout(() => {
    saveTimer = null;
    const next = pendingState;
    pendingState = null;
    if (next) {
      saveStateNow(next);
    }
  }, 450);
}

export function flushSave(): void {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (pendingState) {
    const next = pendingState;
    pendingState = null;
    saveStateNow(next);
  }
}
