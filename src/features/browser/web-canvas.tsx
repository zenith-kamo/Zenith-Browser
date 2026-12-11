import type { ComponentType } from 'react';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { ZenithWebViewProps } from '@/native/zenith-webview';

import { nativeModuleUnavailableReason } from '@/features/browser/engine';
import { buildTabOptions } from '@/features/browser/options';
import { liveTabs } from '@/features/browser/session';
import { Symbol } from '@/components/ui/symbol';
import { FontSize, Spacing } from '@/constants/theme';
import { ZenithWebView as NativeZenithWebView } from '@/native/zenith-webview';
import { useAppState } from '@/store/store';
import { useTheme } from '@/theme/use-theme';

const ZenithWebView = NativeZenithWebView as ComponentType<ZenithWebViewProps>;

type Props = {
  /** Space the page must leave empty at the bottom for the browser deck. */
  bottomInset: number;
  /** Space the page must leave empty at the top for the browser deck. */
  topInset: number;
};

/**
 * Hosts one native WKWebView per live tab. Only the selected tab is visible; the
 * others stay mounted so switching tabs is instant and keeps their scroll position.
 */
export function WebCanvasMount({ bottomInset, topInset }: Props) {
  const { palette } = useTheme();
  const state = useAppState();
  const profileId = state.activeProfileId;
  const activeTabId = state.activeTabByProfile[profileId] ?? null;
  const tabs = state.tabsByProfile[profileId] ?? [];
  const mounted = useMemo(() => liveTabs(state), [state]);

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

  // Inactive tabs leave the layout entirely: a fully transparent WKWebView would still
  // composite, and it would cover the start page drawn on top of it.
  return (
    <View style={styles.canvas} pointerEvents="none">
      {mounted.map((tab) => {
        const isActive = tab.id === activeTabId;
        const entity = tabs.find((item) => item.id === tab.id) ?? tab;
        return (
          <View
            key={tab.id}
            style={isActive ? styles.activeLayer : styles.hiddenLayer}
            pointerEvents={isActive ? 'auto' : 'none'}
          >
            <ZenithWebView
              style={StyleSheet.absoluteFill}
              tabId={tab.id}
              profileId={profileId}
              active={isActive}
              options={buildTabOptions(state, profileId, entity)}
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
