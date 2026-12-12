import type { ComponentType } from 'react';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { ZenithWebViewProps } from '@/native/zenith-webview';

import { nativeModuleUnavailableReason } from '@/features/browser/engine';
import { buildTabOptions } from '@/features/browser/options';
import { liveTabs } from '@/features/browser/session';
import { Symbol } from '@/components/ui/symbol';
import { FontSize, Spacing } from '@/constants/theme';
import { isStartPageUrl } from '@/lib/url';
import { ZenithWebView as NativeZenithWebView } from '@/native/zenith-webview';
import { useAppState } from '@/store/store';
import { useTheme } from '@/theme/use-theme';

const ZenithWebView = NativeZenithWebView as ComponentType<ZenithWebViewProps>;

type Props = {
  /** Space the page must leave empty at the bottom for the browser deck. */
  bottomInset: number;
  /** Space the page must leave empty at the top for the browser deck. */
  topInset: number;
  /** True while the address bar or another overlay owns the screen instead of the page. */
  covered: boolean;
};

/**
 * Hosts one native WKWebView per live tab. Only the selected tab is visible; the
 * others stay mounted so switching tabs is instant and keeps their scroll position.
 */
export function WebCanvasMount({ bottomInset, topInset, covered }: Props) {
  const { palette } = useTheme();
  const state = useAppState();
  const profileId = state.activeProfileId;
  const activeTabId = state.activeTabByProfile[profileId] ?? null;
  const tabs = state.tabsByProfile[profileId] ?? [];
  const mounted = useMemo(() => liveTabs(state), [state]);
  // Only the selected tab paints. Keeping the other live views out of the compositor
  // bounds their cost, and it stops a view that is re-creating itself (after the media
  // process was killed) from flashing an empty page over the content on screen.
  const shown = tabs.find((tab) => tab.id === activeTabId);
  const showLayer = Boolean(shown) && !isStartPageUrl(shown?.url ?? '') && !covered;

  if (!NativeZenithWebView) {
    return (
      <View style={[styles.fallback, { paddingTop: topInset + Spacing.six, backgroundColor: palette.background }]}>
        <Symbol name="exclamationmark.triangle" size={30} color={palette.warning} fallback="!" />
        <Text style={[styles.fallbackTitle, { color: palette.text }]}>ブラウザエンジンを読み込めません</Text>
        <Text style={[styles.fallbackBody, { color: palette.textSecondary }]}>
          {nativeModuleUnavailableReason}
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.canvas, showLayer ? styles.layerOn : styles.layerOff]} pointerEvents="none">
      {mounted.map((tab) => {
        const isActive = tab.id === activeTabId;
        return (
          <View
            key={tab.id}
            style={isActive && showLayer ? styles.activeLayer : styles.hiddenLayer}
            pointerEvents={isActive && showLayer ? 'auto' : 'none'}
          >
            <ZenithWebView
              style={StyleSheet.absoluteFill}
              tabId={tab.id}
              profileId={profileId}
              active={isActive && showLayer}
              options={buildTabOptions(state, profileId)}
              viewportTopInset={topInset}
              viewportBottomInset={bottomInset}
              bottomSwipeBarHeight={0}
            />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: {
    ...StyleSheet.absoluteFill,
  },
  layerOn: {
    display: 'flex',
  },
  layerOff: {
    display: 'none',
  },
  activeLayer: {
    ...StyleSheet.absoluteFill,
  },
  hiddenLayer: {
    ...StyleSheet.absoluteFill,
    display: 'none',
  },
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.five,
  },
  fallbackTitle: {
    fontSize: FontSize.headline,
    fontWeight: '700',
    textAlign: 'center',
  },
  fallbackBody: {
    fontSize: FontSize.callout,
    textAlign: 'center',
    lineHeight: 21,
  },
});
