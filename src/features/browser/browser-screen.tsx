import { router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { GlassSurface } from '@/components/ui/glass';
import { haptics } from '@/components/ui/haptics';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Symbol } from '@/components/ui/symbol';
import { Radius, Spacing } from '@/constants/theme';
import { NavPad } from '@/features/browser/nav-pad';
import { engine } from '@/features/browser/engine';
import { PageMenu } from '@/features/browser/page-menu';
import { navigate, newTab } from '@/features/browser/session';
import { FindBar, ReaderModeView, SecurityPanel, SourceView } from '@/features/browser/sheets';
import { StartPage } from '@/features/browser/start-page';
import { StallBanner } from '@/features/browser/stall-banner';
import { UrlBar } from '@/features/browser/url-bar';
import { useStallWatchdog } from '@/features/browser/use-stall-watchdog';
import { TabsGrid } from '@/features/tabs/tabs-grid';
import { WebCanvasMount } from '@/features/browser/web-canvas';
import { isStartPageUrl } from '@/lib/url';
import { runtimeStore, useRuntimeState } from '@/store/runtime';
import { useAppState } from '@/store/store';
import { profileActions } from '@/store/actions';
import { getActiveTab, getProfile } from '@/store/selectors';
import type { BrowserTab } from '@/store/types';
import { useChromeLayout } from '@/theme/use-layout';
import { useTheme } from '@/theme/use-theme';

type DeckProps = {
  tab: BrowserTab | undefined;
  liveUrl: string;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  tabCount: number;
  showNav: boolean;
  onOpenBookmarks: () => void;
  onOpenFind: () => void;
  onOpenHome: () => void;
};

function Deck({
  tab,
  liveUrl,
  isLoading,
  canGoBack,
  canGoForward,
  tabCount,
  showNav,
  onOpenBookmarks,
  onOpenFind,
  onOpenHome,
}: DeckProps) {
  const { palette } = useTheme();

  return (
    <View style={styles.deckInner}>
      {showNav ? (
        <NavPad
          tabId={tab?.id}
          canGoBack={canGoBack}
          canGoForward={canGoForward}
          isLoading={isLoading}
          onOpenBookmarks={onOpenBookmarks}
          onOpenFind={onOpenFind}
          onOpenHome={onOpenHome}
        />
      ) : null}
      <UrlBar
        tab={tab}
        liveUrl={liveUrl}
        isLoading={isLoading}
        active
        tabCount={tabCount}
        onOpenTabs={() => runtimeStore.setSheet('tabs')}
        onOpenMenu={() => runtimeStore.setSheet('pageMenu')}
      />
      {tab && !isStartPageUrl(liveUrl) && !isLoading ? (
        <View style={[styles.slimProgress, { backgroundColor: palette.separator }]} />
      ) : null}
    </View>
  );
}

export function BrowserScreen() {
  const { palette } = useTheme();
  const layout = useChromeLayout();
  const state = useAppState();
  const runtime = useRuntimeState();
  const profileId = state.activeProfileId;
  const profile = getProfile(state, profileId);
  const tab = getActiveTab(state, profileId);
  const live = tab ? runtime.tabState[tab.id] : undefined;
  const liveUrl = live?.url || tab?.url || '';
  const isLoading = live?.isLoading ?? false;
  const canGoBack = live?.canGoBack ?? false;
  const canGoForward = live?.canGoForward ?? false;
  const tabCount = (state.tabsByProfile[profileId] ?? []).length;
  const startPage = !tab || (isStartPageUrl(liveUrl) && !runtime.urlBarEditing);
  const sheet = runtime.sheet;
  const browsing = !startPage && !tab?.isSuspended;
  const { stalledTabId, dismiss: dismissStall } = useStallWatchdog();

  // A deep link or a start-page shortcut hands an address to the active tab.
  useEffect(() => {
    if (!runtime.pendingUrl) {
      return;
    }
    const url = runtime.pendingUrl;
    runtimeStore.set({ pendingUrl: null });
    const target = tab ?? newTab(profileId, url);
    navigate(target.id, url);
  }, [runtime.pendingUrl, tab, profileId]);


  const sheetContent = useMemo(() => {
    switch (sheet) {
      case 'find':
        return tab ? <FindBar tabId={tab.id} /> : null;
      case 'security':
        return runtime.securityHost ? <SecurityPanel host={runtime.securityHost} /> : null;
      case 'source':
        return <SourceView />;
      case 'reader':
        return <ReaderModeView />;
      default:
        return null;
    }
  }, [sheet, tab, runtime.securityHost]);

  const openHome = () => {
    if (!tab) {
      return;
    }
    haptics.tap();
    navigate(tab.id, 'about:blank');
  };

  const deck = (
    <View
      style={[
        styles.deck,
        layout.kind === 'tablet'
          ? {
              top: layout.insets.top + Spacing.half,
              left: layout.insets.left + Spacing.two,
              right: layout.insets.right + Spacing.two,
            }
          : {
              bottom: layout.insets.bottom + Spacing.half,
              left: Spacing.two,
              right: Spacing.two,
            },
      ]}
>
      <GlassSurface radius={26} style={styles.deckGlass}>
        <Deck
          tab={tab}
          liveUrl={liveUrl}
          isLoading={isLoading}
          canGoBack={canGoBack}
          canGoForward={canGoForward}
          tabCount={tabCount}
          showNav={browsing}
          onOpenBookmarks={() => router.push('/bookmarks')}
          onOpenFind={() => runtimeStore.setSheet('find')}
          onOpenHome={openHome}
        />
      </GlassSurface>
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: palette.background }]}>
      <WebCanvasMount
        bottomInset={layout.webViewportBottomInset}
        topInset={layout.webViewportTopInset}
        covered={runtime.urlBarEditing}
      />      {startPage ? (
        <View style={StyleSheet.absoluteFill}>
          <StartPage
            tabId={tab?.id}
            title={tab?.isSuspended ? 'このタブはメモリから解放されています' : undefined}
            topInset={layout.kind === 'tablet' ? layout.webViewportTopInset : layout.insets.top + 34}
            bottomInset={layout.webViewportBottomInset}
          />
        </View>
      ) : null}

      {layout.kind === 'phone' && browsing ? (
        <View
          style={[
            styles.topBar,
            { top: layout.insets.top + Spacing.half },
          ]}
>
          <PressableScale
            accessibilityLabel="ホーム"
            onPress={openHome}
            style={[styles.topButton, { backgroundColor: palette.fill }]}
          >
            <Symbol name="house" size={16} color={palette.text} fallback="H" />
          </PressableScale>
        </View>
      ) : null}

      {deck}

      {stalledTabId && tab && stalledTabId === tab.id ? (
        <StallBanner
          top={layout.kind === 'tablet' ? layout.webViewportTopInset + Spacing.two : layout.insets.top + 56}
          onRetry={() => {
            engine.reload(stalledTabId);
            dismissStall();
          }}
          onRetryWithoutBlocking={() => {
            profileActions.updateSettings(profileId, { contentBlocking: false });
            engine.reload(stalledTabId);
            runtimeStore.pushToast('コンテンツブロッカーをオフにして再読み込みします', 'info');
            dismissStall();
          }}
          onDismiss={dismissStall}
        />
      ) : null}

      {sheetContent ? (
        <View
          style={[
            styles.overlay,
            layout.kind === 'tablet'
              ? { top: layout.insets.top + Spacing.two, left: Spacing.three, right: Spacing.three }
              : { top: layout.insets.top + Spacing.two, left: Spacing.two, right: Spacing.two },
          ]}
>
          <GlassSurface radius={22} style={styles.overlayGlass}>
            {sheetContent}
          </GlassSurface>
        </View>
      ) : null}

      <PageMenu visible={sheet === 'pageMenu'} onClose={() => runtimeStore.setSheet('none')} />
      <TabsGrid visible={sheet === 'tabs'} onClose={() => runtimeStore.setSheet('none')} />
      {profile?.isPrivate ? (
        <View style={[styles.privatePill, { top: layout.insets.top + 4 }]}>
          <Symbol name="eyeglasses" size={11} color="#FFFFFF" fallback="P" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  deck: {
    position: 'absolute',
  },
  deckGlass: {
    paddingVertical: Spacing.half,
  },
  deckInner: {
    gap: 2,
  },
  slimProgress: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: Spacing.four,
  },
  topBar: {
    position: 'absolute',
    right: Spacing.three,
  },
  topButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlay: {
    position: 'absolute',
  },
  overlayGlass: {
    padding: 0,
    borderRadius: Radius.large,
  },
  privatePill: {
    position: 'absolute',
    alignSelf: 'center',
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#5B5BD6',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
