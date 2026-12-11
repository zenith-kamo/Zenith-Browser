import { haptics } from '@/components/ui/haptics';
import { engine } from '@/features/browser/engine';
import { newTab, reconcileLiveTabs } from '@/features/browser/session';
import { tabActions } from '@/store/actions';
import { runtimeStore } from '@/store/runtime';
import { appStore } from '@/store/store';

type Modifiers = {
  command?: boolean;
  shift?: boolean;
  alt?: boolean;
  control?: boolean;
};

export type HardwareKey = {
  /** Normalised key identifier, e.g. `t`, `[`, `ArrowLeft`. */
  key: string;
  modifiers?: Modifiers;
  isComposing?: boolean;
};

function activateTab(profileId: string, tabId: string) {
  tabActions.setActive(profileId, tabId);
  engine.setActiveTab(tabId);
  reconcileLiveTabs();
}

/**
 * Runs a Safari-style hardware-keyboard command.
 * ⌘T new tab, ⌘⇧T reopen closed, ⌘W close, ⌘L address bar, ⌘R reload, ⌘F find,
 * ⌘[ / ⌘] history, ⌘1…⌘9 switch tab. Returns true when the key was handled.
 */
export function runShortcut(event: HardwareKey): boolean {
  const modifiers = event.modifiers ?? {};
  if (!modifiers.command || modifiers.control || modifiers.alt || event.isComposing) {
    return false;
  }
  const key = event.key.toLowerCase();
  const state = appStore.getState();
  const profileId = state.activeProfileId;
  const tabId = state.activeTabByProfile[profileId];

  switch (key) {
    case 't': {
      if (modifiers.shift) {
        const closed = state.closedTabsByProfile[profileId]?.[0];
        const restored = closed ? tabActions.reopenClosed(profileId, closed.id) : null;
        if (restored) {
          activateTab(profileId, restored.id);
        }
        return true;
      }
      const created = newTab(profileId, '');
      activateTab(profileId, created.id);
      runtimeStore.set({ urlBarFocused: true });
      return true;
    }
    case 'w': {
      if (!tabId) {
        return true;
      }
      haptics.press();
      tabActions.closeMany([tabId]);
      const next = appStore.getState().activeTabByProfile[profileId];
      if (next) {
        engine.setActiveTab(next);
      }
      reconcileLiveTabs();
      return true;
    }
    case 'l': {
      runtimeStore.set({ urlBarFocused: true });
      return true;
    }
    case 'r': {
      if (tabId) {
        engine.reload(tabId);
      }
      return true;
    }
    case 'f': {
      runtimeStore.setSheet('find');
      return true;
    }
    case '[': {
      if (tabId) {
        engine.goBack(tabId);
      }
      return true;
    }
    case ']': {
      if (tabId) {
        engine.goForward(tabId);
      }
      return true;
    }
    default:
      break;
  }

  if (/^[1-9]$/.test(key)) {
    const tabs = state.tabsByProfile[profileId] ?? [];
    const target = tabs[Number(key) - 1];
    if (target) {
      activateTab(profileId, target.id);
    }
    return true;
  }
  return false;
}
