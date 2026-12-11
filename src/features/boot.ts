import { AppState } from 'react-native';

import { ensureProfileBuckets, restoreTabsForProfile } from '@/store/actions';
import { flushSave } from '@/store/persistence';
import { appStore, hydrateStore } from '@/store/store';

import { startNativeBridge } from './browser/native-bridge';
import { reconcileLiveTabs } from './browser/session';

let booted: Promise<void> | null = null;

export function bootApp(): Promise<void> {
  booted ??= hydrateStore().then(() => {
    const state = appStore.getState();
    for (const profile of state.profiles) {
      appStore.update((draft) => ensureProfileBuckets(draft, profile.id));
    }
    // Sessions that were open when the app was last closed come back as tabs.
    restoreTabsForProfile(state.activeProfileId);
    startNativeBridge();
    reconcileLiveTabs();
    AppState.addEventListener('change', (status) => {
      if (status !== 'active') {
        flushSave();
      }
    });
  });
  return booted;
}
