import { useSyncExternalStore } from 'react';

export type TabRuntime = {
  title: string;
  url: string;
  faviconUrl: string;
  canGoBack: boolean;
  canGoForward: boolean;
  isLoading: boolean;
  progress: number;
  secure: boolean;
  host: string;
  httpStatusCode: number;
  updatedAt: number;
  /** Epoch ms when the load that is running now started. */
  loadStartedAt?: number;
  /** Epoch ms of the last byte of progress WebKit reported. */
  lastProgressAt?: number;
  /** Bumped natively when a response starts rendering, even if progress never moves. */
  stallWatch: number;
};

/** A load that has not moved for this long is treated as stalled. */
export const STALL_TIMEOUT_MS = 20000;

export type ReaderTarget = { tabId: string; url: string; title: string };

export type SheetName =
  | 'none'
  | 'tabs'
  | 'profiles'
  | 'pageMenu'
  | 'find'
  | 'reader'
  | 'source'
  | 'security'
  | 'menu';

export type PermissionPrompt = {
  requestId: string;
  tabId: string;
  host: string;
  kind: 'camera' | 'microphone';
};

export type ToastMessage = {
  id: string;
  message: string;
  tone: 'info' | 'warning' | 'danger' | 'success';
};

export type RuntimeState = {
  tabState: Record<string, TabRuntime>;
  sheet: SheetName;
  findQuery: string;
  findMatches: number;
  findIndex: number;
  readerTarget: ReaderTarget | null;
  securityHost: string | null;
  permissionPrompt: PermissionPrompt | null;
  toasts: ToastMessage[];
  searchSuggestions: string[];
  /** Last address visited per profile, used by the start page. */
  lastVisitedByProfile: Record<string, string>;
  /** Address handed over by a deep link, consumed by the browser screen. */
  pendingUrl: string | null;
  urlBarFocused: boolean;
  /** True while the address field is open; the page yields the screen to it. */
  urlBarEditing: boolean;
};

const initialState: RuntimeState = {
  tabState: {},
  sheet: 'none',
  findQuery: '',
  findMatches: 0,
  findIndex: 0,
  readerTarget: null,
  securityHost: null,
  permissionPrompt: null,
  toasts: [],
  searchSuggestions: [],
  lastVisitedByProfile: {},
  pendingUrl: null,
  urlBarFocused: false,
  urlBarEditing: false,
};

type Listener = () => void;

class RuntimeStore {
  private state: RuntimeState = initialState;
  private listeners = new Set<Listener>();

  getState = (): RuntimeState => this.state;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  set(patch: Partial<RuntimeState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      listener();
    }
  }

  setTabState(tabId: string, next: Partial<TabRuntime>): void {
    const current = this.state.tabState[tabId];
    const now = Date.now();
    const merged: TabRuntime = {
      title: next.title ?? current?.title ?? '',
      url: next.url ?? current?.url ?? '',
      faviconUrl: next.faviconUrl ?? current?.faviconUrl ?? '',
      canGoBack: next.canGoBack ?? current?.canGoBack ?? false,
      canGoForward: next.canGoForward ?? current?.canGoForward ?? false,
      isLoading: next.isLoading ?? current?.isLoading ?? false,
      progress: next.progress ?? current?.progress ?? 0,
      secure: next.secure ?? current?.secure ?? false,
      host: next.host ?? current?.host ?? '',
      httpStatusCode: next.httpStatusCode ?? current?.httpStatusCode ?? 0,
      updatedAt: now,
      loadStartedAt: current?.loadStartedAt,
      lastProgressAt: current?.lastProgressAt,
      stallWatch: next.stallWatch ?? current?.stallWatch ?? 0,
    };
    // A new address or a fresh load starts a new watchdog window; progress — or the
    // native "rendering started" marker, which arrives even when progress never moves —
    // resets the clock, so a slow but living page is never mistaken for a stalled one.
    if (merged.isLoading) {
      const previousProgress = current?.progress ?? 0;
      const restarted = !current?.isLoading || merged.url !== current.url;
      const advanced = next.progress !== undefined && next.progress > previousProgress + 0.001;
      const rendering = (next.stallWatch ?? 0) !== (current?.stallWatch ?? 0);
      if (restarted) {
        merged.loadStartedAt = now;
        merged.lastProgressAt = now;
      } else if (advanced || rendering) {
        merged.lastProgressAt = now;
      }
    }
    this.set({ tabState: { ...this.state.tabState, [tabId]: merged } });
  }

  dropTabState(tabId: string): void {
    if (!(tabId in this.state.tabState)) {
      return;
    }
    const next = { ...this.state.tabState };
    delete next[tabId];
    this.set({ tabState: next });
  }

  pushToast(message: string, tone: ToastMessage['tone'] = 'info'): void {
    const toast: ToastMessage = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      message,
      tone,
    };
    this.set({ toasts: [...this.state.toasts, toast].slice(-3) });
    setTimeout(() => this.dismissToast(toast.id), 3200);
  }

  dismissToast(id: string): void {
    this.set({ toasts: this.state.toasts.filter((toast) => toast.id !== id) });
  }

  setSheet(sheet: SheetName): void {
    if (this.state.sheet === sheet) {
      return;
    }
    this.set({ sheet });
  }
}

export const runtimeStore = new RuntimeStore();

export function useRuntimeState(): RuntimeState {
  return useSyncExternalStore(runtimeStore.subscribe, runtimeStore.getState, runtimeStore.getState);
}
