import { useEffect, useState } from 'react';

import { engine } from '@/features/browser/engine';
import { STALL_TIMEOUT_MS, runtimeStore, useRuntimeState } from '@/store/runtime';
import { appStore, useAppState } from '@/store/store';

/**
 * Catches the "load reaches the end but nothing is drawn" case.
 *
 * WebKit can keep a tab in `isLoading` forever (a page that never closes its last
 * request) while showing a blank surface. Progress then stops moving, so progress alone
 * cannot tell "still working" from "gave up". When the visible tab has not moved for
 * `STALL_TIMEOUT_MS`, its page is snapshotted: a page that is visibly rendered is left
 * alone, a blank one gets a choice of reloading, optionally without the blocker.
 */
export function useStallWatchdog(): { stalledTabId: string | null; dismiss: () => void } {
  const runtime = useRuntimeState();
  const state = useAppState();
  const [stalledTabId, setStalledTabId] = useState<string | null>(null);
  const [dismissedFor, setDismissedFor] = useState<{ tabId: string | null; at: number } | null>(null);
  const activeTabId = state.activeTabByProfile[state.activeProfileId] ?? null;
  const active = activeTabId ? runtime.tabState[activeTabId] : undefined;
  const loading = active?.isLoading === true;
  const lastProgressAt = active?.lastProgressAt ?? 0;

  useEffect(() => {
    if (!activeTabId || !loading || !lastProgressAt) {
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const check = async () => {
      const current = runtimeStore.getState().tabState[activeTabId];
      const stillActive = appStore.getState().activeTabByProfile[appStore.getState().activeProfileId];
      const idle = Date.now() - (current?.lastProgressAt ?? 0);
      if (!current?.isLoading || stillActive !== activeTabId) {
        return;
      }
      if (idle < STALL_TIMEOUT_MS) {
        timer = setTimeout(check, Math.max(300, STALL_TIMEOUT_MS - idle));
        return;
      }
      // Dismissed for this particular load: do not ask again until it moves.
      if (dismissedFor && dismissedFor.tabId === activeTabId && dismissedFor.at === lastProgressAt) {
        return;
      }
      let blank = false;
      try {
        blank = await engine.isPageBlank(activeTabId);
      } catch {
        blank = false;
      }
      if (!cancelled && blank) {
        setStalledTabId(activeTabId);
      }
    };

    const remaining = STALL_TIMEOUT_MS - (Date.now() - lastProgressAt);
    timer = setTimeout(check, Math.max(300, remaining));
    return () => {
      cancelled = true;
      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [activeTabId, loading, lastProgressAt, dismissedFor]);

  // The banner belongs to the tab it appeared for; switching tabs retires it.
  const visibleStalledTabId = stalledTabId === activeTabId ? stalledTabId : null;

  const dismiss = () => {
    setDismissedFor({ tabId: stalledTabId, at: lastProgressAt });
    setStalledTabId(null);
  };

  return { stalledTabId: visibleStalledTabId, dismiss };
}
