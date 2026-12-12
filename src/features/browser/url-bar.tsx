import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { haptics } from '@/components/ui/haptics';
import { Symbol } from '@/components/ui/symbol';
import { FontSize, Radius, Spacing } from '@/constants/theme';
import { navigate, resolveAddress } from '@/features/browser/session';
import { prettyUrl } from '@/lib/url';
import { getSearchEngines, getSettings } from '@/store/selectors';
import { runtimeStore, useRuntimeState } from '@/store/runtime';
import { useAppState } from '@/store/store';
import { searchEngineActions } from '@/store/actions';
import type { BrowserTab } from '@/store/types';
import { useTheme } from '@/theme/use-theme';

type Props = {
  tab: BrowserTab | undefined;
  liveUrl: string;
  isLoading: boolean;
  active: boolean;
  onOpenTabs: () => void;
  onOpenMenu: () => void;
  tabCount: number;
};

export function UrlBar({
  tab,
  liveUrl,
  isLoading,
  active,
  onOpenTabs,
  onOpenMenu,
  tabCount,
}: Props) {
  const { palette } = useTheme();
  const state = useAppState();
  // ⌘L (hardware keyboard) opens the address bar for editing. Deriving `editing` from the
  // runtime flag keeps the transition synchronous with the render that consumes it.
  const focusRequest = useRuntimeState().urlBarFocused;
  const [editingManually, setEditingManually] = useState(false);
  const editing = editingManually || focusRequest;

  const settings = getSettings(state, state.activeProfileId);
  const engines = getSearchEngines(state, state.activeProfileId);
  const currentEngine = engines.find((item) => item.id === settings.searchEngineId) ?? engines[0];
  const [draft, setDraft] = useState('');
  const [caretEnd, setCaretEnd] = useState(true);

  const committed = useMemo(() => prettyUrl(liveUrl || tab?.url || ''), [liveUrl, tab?.url]);

  const beginEditing = (selectAll: boolean) => {
    haptics.tap();
    setCaretEnd(!selectAll);
    setDraft(liveUrl || tab?.url || '');
    setEditingManually(true);
  };

  const endEditing = () => {
    setEditingManually(false);
    if (focusRequest) {
      runtimeStore.set({ urlBarFocused: false });
    }
  };

  // The keyboard covers the page, so the web view steps aside while the field is open.
  useEffect(() => {
    runtimeStore.set({ urlBarEditing: editing });
  }, [editing]);

  useEffect(() => () => runtimeStore.set({ urlBarEditing: false }), []);

  const commit = () => {
    const value = draft.trim();
    endEditing();
    if (!value) {
      return;
    }
    const resolved = resolveAddress(value);
    if (resolved.kind === 'blocked') {
      haptics.warning();
      return;
    }
    if (!tab) {
      return;
    }
    navigate(tab.id, resolved.url);
  };

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="タブ"
        hitSlop={6}
        onPress={() => {
          haptics.tap();
          onOpenTabs();
        }}
        style={styles.iconButton}
      >
        <Symbol name="square.on.square" size={19} color={palette.text} fallback="▢" />
        {tabCount > 0 ? (
          <Text style={[styles.badge, { color: palette.textSecondary }]}>{tabCount}</Text>
        ) : null}
      </Pressable>

      <View
        style={[
          styles.field,
          {
            backgroundColor: editing ? palette.card : palette.fill,
            borderColor: editing ? palette.textTertiary : 'transparent',
          },
        ]}
>
        {editing ? (
          <TextInput
            value={draft}
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="web-search"
            returnKeyType="go"
            selectTextOnFocus
            scrollEnabled
            caretHidden={false}
            clearButtonMode="never"
            placeholder="検索またはアドレスを入力"
            placeholderTextColor={palette.textTertiary}
            onChangeText={(text) => {
              setDraft(text);
              // The end-of-text selection is only needed to place the caret after a
              // select-all; keeping it while typing fights the user's edits.
              if (caretEnd) {
                setCaretEnd(false);
              }
            }}
            onSubmitEditing={commit}
            onBlur={endEditing}
            selection={caretEnd ? { start: draft.length, end: draft.length } : undefined}
            style={[styles.input, { color: palette.text }]}
          />
        ) : null}
        {/* Stay on screen while editing so the TextInput keeps focus and its keyboard. */}
        <Pressable
          accessibilityRole="search"
          accessibilityLabel="アドレスバー"
          disabled={editing}
          onPress={() => beginEditing(false)}
          onLongPress={() => beginEditing(true)}
          style={[styles.placeholderTarget, editing ? styles.placeholderHidden : null]}
        >
          {committed ? (
            <View style={styles.lockRow}>
              {liveUrl.startsWith('https:') ? (
                <Symbol name="lock.fill" size={12} color={palette.success} fallback="L" />
              ) : liveUrl ? (
                <Symbol name="exclamationmark.triangle.fill" size={11} color={palette.warning} fallback="!" />
              ) : null}
            </View>
          ) : null}
          <Text
            numberOfLines={1}
            style={[styles.urlText, { color: committed ? palette.text : palette.textTertiary }]}
>
            {committed || '検索またはアドレスを入力'}
          </Text>
          {isLoading ? (
            <View style={[styles.progress, { backgroundColor: palette.accent }]} />
          ) : null}
        </Pressable>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="検索エンジンを切り替え"
        hitSlop={6}
        onPress={() => {
          haptics.tap();
          const sorted = [...engines].sort((a, b) => a.id.localeCompare(b.id));
          const currentIndex = sorted.findIndex((item) => item.id === currentEngine?.id);
          const next = sorted[(currentIndex + 1) % Math.max(1, sorted.length)];
          if (next) {
            searchEngineActions.setDefault(state.activeProfileId, next.id);
          }
        }}
        style={styles.engineButton}
      >
        <Text numberOfLines={1} style={[styles.engineText, { color: palette.textSecondary }]}>
          {currentEngine?.name ?? '検索'}
        </Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="メニュー"
        hitSlop={6}
        onPress={() => {
          haptics.tap();
          onOpenMenu();
        }}
        style={styles.iconButton}
      >
        <Symbol name="ellipsis" size={19} color={palette.text} fallback="…" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  engineButton: {
    width: 46,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  engineText: {
    fontSize: FontSize.caption,
    fontWeight: '600',
    maxWidth: 44,
  },
  badge: {
    position: 'absolute',
    top: 4,
    right: 4,
    fontSize: 9,
    fontWeight: '700',
  },
  field: {
    flex: 1,
    height: 40,
    borderRadius: Radius.small + 2,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    paddingHorizontal: Spacing.two,
    overflow: 'hidden',
  },
  placeholderTarget: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  placeholderHidden: {
    opacity: 0,
  },
  lockRow: {
    width: 14,
    alignItems: 'center',
  },
  urlText: {
    flex: 1,
    fontSize: FontSize.callout,
    fontWeight: '500',
  },
  input: {
    flex: 1,
    fontSize: FontSize.callout,
    minHeight: 38,
  },
  progress: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 2,
  },
});
