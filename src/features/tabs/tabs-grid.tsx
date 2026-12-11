import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Animated,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Favicon } from '@/components/ui/favicon';
import { haptics } from '@/components/ui/haptics';
import { Symbol } from '@/components/ui/symbol';
import { FontSize, GroupColors, Radius, Spacing } from '@/constants/theme';
import { engine } from '@/features/browser/engine';
import { newTab, reconcileLiveTabs } from '@/features/browser/session';
import { formatTime } from '@/lib/format';
import { displayHost, isStartPageUrl } from '@/lib/url';
import { tabActions } from '@/store/actions';
import { useRuntimeState } from '@/store/runtime';
import { getClosedTabs, getProfile, getTabGroups } from '@/store/selectors';
import { useAppState } from '@/store/store';
import { useChromeLayout } from '@/theme/use-layout';
import { useTheme } from '@/theme/use-theme';

type Props = {
  visible: boolean;
  onClose: () => void;
};

export function TabsGrid({ visible, onClose }: Props) {
  const { palette } = useTheme();
  const layout = useChromeLayout();
  const insets = useSafeAreaInsets();
  const state = useAppState();
  const runtime = useRuntimeState();
  const profileId = state.activeProfileId;
  const profile = getProfile(state, profileId);
  const tabs = useMemo(() => state.tabsByProfile[profileId] ?? [], [state.tabsByProfile, profileId]);
  const groups = getTabGroups(state, profileId);
  const activeTabId = state.activeTabByProfile[profileId];
  const [selected, setSelected] = useState<string[]>([]);
  const [groupFilter, setGroupFilter] = useState<string | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [slide] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.spring(slide, {
      toValue: visible ? 1 : 0,
      useNativeDriver: true,
      speed: 18,
      bounciness: 3,
    }).start();
  }, [visible, slide]);

  // The grid is unmounted while hidden, so transient UI state resets naturally;
  // here we only make sure the spring finishes in a settled position.
  useEffect(() => {
    if (!visible) {
      slide.setValue(0);
    }
  }, [visible, slide]);

  const closed = getClosedTabs(state, profileId);

  const filtered = useMemo(() => {
    let result = tabs;
    if (groupFilter) {
      result = result.filter((tab) => tab.groupId === groupFilter);
    }
    const trimmed = query.trim().toLowerCase();
    if (trimmed) {
      result = result.filter(
        (tab) =>
          tab.title.toLowerCase().includes(trimmed) || tab.url.toLowerCase().includes(trimmed),
      );
    }
    return result;
  }, [tabs, groupFilter, query]);

  const toggleSelect = (tabId: string) => {
    haptics.select();
    setSelected((current) =>
      current.includes(tabId) ? current.filter((id) => id !== tabId) : [...current, tabId],
    );
  };

  const openTab = (tabId: string) => {
    haptics.tap();
    tabActions.setActive(profileId, tabId);
    engine.setActiveTab(tabId);
    reconcileLiveTabs();
    onClose();
  };

  const closeTabs = (ids: string[]) => {
    haptics.press();
    tabActions.closeMany(ids);
    setSelected([]);
    reconcileLiveTabs();
    if ((state.tabsByProfile[profileId] ?? []).length <= ids.length) {
      newTab(profileId, '');
    }
  };

  const createTab = () => {
    haptics.tap();
    const tab = newTab(profileId, '');
    if (groupFilter) {
      tabActions.assignGroup([tab.id], groupFilter);
    }
    tabActions.setActive(profileId, tab.id);
    onClose();
  };

  const createGroup = () => {
    Alert.prompt(
      'タブグループ',
      'グループ名を入力してください。',
      [
        { text: 'キャンセル', style: 'cancel' },
        {
          text: '作成',
          onPress: (name?: string) => {
            const label = (name ?? '').trim();
            if (!label) {
              return;
            }
            haptics.success();
            const color = GroupColors[groups.length % GroupColors.length];
            tabActions.createGroup(profileId, label, color);
          },
        },
      ],
      'plain-text',
      `グループ ${groups.length + 1}`,
    );
  };

  const editGroup = (groupId: string) => {
    const group = groups.find((item) => item.id === groupId);
    if (!group) {
      return;
    }
    haptics.tap();
    Alert.prompt(
      'グループ名を変更',
      undefined,
      [
        { text: 'キャンセル', style: 'cancel' },
        {
          text: '保存',
          onPress: (name?: string) => {
            const label = (name ?? '').trim();
            if (label) {
              tabActions.renameGroup(group.id, label);
            }
          },
        },
        {
          text: 'グループを削除',
          style: 'destructive',
          onPress: () => {
            haptics.warning();
            tabActions.deleteGroup(group.id);
            setGroupFilter(null);
          },
        },
      ],
      'plain-text',
      group.name,
    );
  };

  /** Adds the selected tabs (or the current one) to a group, or removes them from it. */
  const assignSelection = (groupId: string | null) => {
    const ids = selected.length > 0 ? selected : activeTabId ? [activeTabId] : [];
    if (ids.length === 0) {
      return;
    }
    haptics.select();
    tabActions.assignGroup(ids, groupId);
    setSelected([]);
    setGroupFilter(groupId);
  };

  const showAssignMenu = () => {
    if (groups.length === 0) {
      createGroup();
      return;
    }
    Alert.alert(
      'グループに追加',
      selected.length > 0 ? `${selected.length}個のタブ` : '現在のタブ',
      [
        ...groups.map((group) => ({
          text: group.name,
          onPress: () => assignSelection(group.id),
        })),
        selected.length > 0
          ? { text: 'グループから外す', onPress: () => assignSelection(null) }
          : { text: '新しいグループ', onPress: createGroup },
        { text: 'キャンセル', style: 'cancel' as const },
      ],
    );
  };

  const columns = layout.kind === 'tablet' ? layout.gridColumns : Math.max(2, layout.gridColumns);
  const heading = profile?.isPrivate ? 'プライベートタブ' : 'タブ';

  return (
    <Modal visible={visible} animationType="none" transparent onRequestClose={onClose}>
      <Animated.View
        style={[
          styles.root,
          {
            backgroundColor: palette.background,
            paddingTop: insets.top + Spacing.two,
            paddingBottom: insets.bottom + Spacing.two,
            opacity: slide,
            transform: [{ scale: slide.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }],
          },
        ]}
>
        <View style={styles.headerRow}>
          <HeaderButton
            symbol={searching ? 'xmark' : 'chevron.down'}
            label={searching ? '検索を閉じる' : 'タブ画面を閉じる'}
            onPress={() => {
              if (searching) {
                setSearching(false);
                setQuery('');
              } else {
                onClose();
              }
            }}
          />
          {searching ? (
            <TextInput
              value={query}
              autoFocus
              placeholder="タブを検索"
              placeholderTextColor={palette.textTertiary}
              onChangeText={setQuery}
              style={[styles.searchInput, { color: palette.text, backgroundColor: palette.fill }]}
            />
          ) : (
            <View style={styles.headerTitleBox}>
              <Text style={[styles.title, { color: palette.text }]}>{heading}</Text>
              <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
                {`${tabs.length}個`}
              </Text>
            </View>
          )}
          <HeaderButton
            symbol="magnifyingglass"
            label="タブを検索"
            muted
            onPress={() => setSearching((value) => !value)}
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.groupBar}>
            <GroupChip label="すべて" color={palette.textSecondary} active={groupFilter === null} onPress={() => setGroupFilter(null)} />
          {groups.map((group) => (
            <GroupChip
              key={group.id}
              label={group.name}
              color={group.color}
              active={groupFilter === group.id}
              onPress={() => setGroupFilter(group.id)}
              onLongPress={() => editGroup(group.id)}
            />
          ))}
          <GroupChip
            label="＋ グループ"
            color={palette.textSecondary}
            active={false}
            onPress={createGroup}
          />
          <GroupChip
            label="振り分け"
            color={palette.accent}
            active={false}
            onPress={showAssignMenu}
          />
        </ScrollView>

        <FlatList
          data={filtered}
          key={columns}
          numColumns={columns}
          keyExtractor={(tab) => tab.id}
          contentContainerStyle={styles.gridContent}
          columnWrapperStyle={columns > 1 ? { gap: Spacing.two } : undefined}
          ListEmptyComponent={
            <Text style={{ color: palette.textSecondary, padding: Spacing.six, textAlign: 'center' }}>
              一致するタブがありません
            </Text>
          }
          renderItem={({ item }) => {
            const live = runtime.tabState[item.id];
            const isActive = item.id === activeTabId;
            const isSelected = selected.includes(item.id);
            return (
              <Pressable
                onPress={() => (selected.length > 0 ? toggleSelect(item.id) : openTab(item.id))}
                onLongPress={() => toggleSelect(item.id)}
                style={[
                  styles.card,
                  {
                    backgroundColor: palette.card,
                    borderColor: isSelected ? palette.accent : isActive ? palette.textTertiary : palette.separator,
                    borderWidth: isSelected || isActive ? 1.5 : StyleSheet.hairlineWidth,
                  },
                ]}
>
                <View style={styles.cardHeader}>
                  <Favicon url={item.url} faviconUrl={item.faviconUrl} size={18} radius={5} />
                  <Text numberOfLines={1} style={[styles.cardTitle, { color: palette.text }]}>
                    {item.title || (isStartPageUrl(item.url) ? '新しいタブ' : displayHost(item.url))}
                  </Text>
                  <Pressable accessibilityLabel="タブを閉じる" hitSlop={10} onPress={() => closeTabs([item.id])}>
                    <Symbol name="xmark" size={12} color={palette.textTertiary} weight="bold" fallback="x" />
                  </Pressable>
                </View>
                <View style={[styles.thumb, { backgroundColor: palette.fill }]}>
                  <Symbol
                    name={isStartPageUrl(item.url) ? 'safari' : 'globe'}
                    size={24}
                    color={palette.textTertiary}
                    fallback="•"
                  />
                  {live?.isLoading ? <View style={styles.loadingDot} /> : null}
                </View>
                <Text numberOfLines={1} style={[styles.cardUrl, { color: palette.textSecondary }]}>
                  {isStartPageUrl(item.url) ? 'ホーム' : displayHost(item.url)}
                </Text>
              </Pressable>
            );
          }}
        />

        {showClosed ? (
          <View style={[styles.closedPanel, { backgroundColor: palette.card }]}>
            <Text style={[styles.closedTitle, { color: palette.textSecondary }]}>最近閉じたタブ</Text>
            <FlatList
              data={closed}
              keyExtractor={(item) => item.id}
              style={styles.closedList}
              ListEmptyComponent={
                <Text style={{ color: palette.textTertiary, padding: Spacing.two }}>閉じたタブはありません</Text>
              }
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    haptics.tap();
                    const restored = tabActions.reopenClosed(profileId, item.id);
                    if (restored) {
                      engine.setActiveTab(restored.id);
                    }
                    reconcileLiveTabs();
                    onClose();
                  }}
                  style={styles.closedRow}
                >
                  <Favicon url={item.tab.url} size={16} radius={4} />
                  <Text numberOfLines={1} style={{ color: palette.text, flex: 1 }}>
                    {item.tab.title || displayHost(item.tab.url)}
                  </Text>
                  <Text style={{ color: palette.textTertiary, fontSize: FontSize.caption }}>
                    {formatTime(item.closedAt)}
                  </Text>
                </Pressable>
              )}
            />
          </View>
        ) : null}

        <View style={[styles.bottomBar, { borderColor: palette.separator }]}>
          {selected.length > 0 ? (
            <>
              <Text style={[styles.selectionLabel, { color: palette.textSecondary }]}>
                {`${selected.length}個を選択中`}
              </Text>
              <ActionPill label="閉じる" color={palette.danger} onPress={() => closeTabs(selected)} />
              <ActionPill label="解除" color={palette.fill} textColor={palette.text} onPress={() => setSelected([])} />
            </>
          ) : (
            <>
              <BottomItem symbol="plus" label="新規タブ" color={palette.text} onPress={createTab} />
              <BottomItem
                symbol="clock.arrow.circlepath"
                label="最近閉じた"
                color={palette.text}
                onPress={() => setShowClosed((value) => !value)}
              />
              <BottomItem
                symbol="trash"
                label="すべて閉じる"
                color={palette.danger}
                onPress={() => {
                  haptics.press();
                  tabActions.closeAll(profileId);
                  setSelected([]);
                  reconcileLiveTabs();
                  onClose();
                }}
              />
            </>
          )}
        </View>
      </Animated.View>
    </Modal>
  );
}

function HeaderButton({
  symbol,
  label,
  onPress,
  muted,
}: {
  symbol: Parameters<typeof Symbol>[0]['name'];
  label: string;
  onPress: () => void;
  muted?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={styles.headerButton}
    >
      <Symbol name={symbol} size={17} color={muted ? palette.textSecondary : palette.text} fallback="•" />
    </Pressable>
  );
}

function ActionPill({
  label,
  color,
  textColor,
  onPress,
}: {
  label: string;
  color: string;
  textColor?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={[styles.pillButton, { backgroundColor: color }]}
    >
      <Text style={[styles.pillButtonText, textColor ? { color: textColor } : null]}>{label}</Text>
    </Pressable>
  );
}

function BottomItem({
  symbol,
  label,
  color,
  onPress,
}: {
  symbol: Parameters<typeof Symbol>[0]['name'];
  label: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.bottomItem}>
      <Symbol name={symbol} size={18} color={color} fallback="•" />
      <Text style={[styles.bottomLabel, { color }]}>{label}</Text>
    </Pressable>
  );
}

function GroupChip({
  label,
  color,
  active,
  onPress,
  onLongPress,
}: {
  label: string;
  color: string;
  active: boolean;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptics.select();
        onPress();
      }}
      onLongPress={onLongPress}
      delayLongPress={400}
      style={[styles.chip, { backgroundColor: active ? color : palette.fill }]}
>
      <Text style={{ color: active ? '#FFFFFF' : palette.text, fontWeight: '600', fontSize: FontSize.footnote }}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: Spacing.three,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginBottom: Spacing.two,
  },
  headerButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleBox: {
    flex: 1,
  },
  title: {
    fontSize: FontSize.title2,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: FontSize.caption,
  },
  searchInput: {
    flex: 1,
    height: 36,
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.two,
    fontSize: FontSize.callout,
  },
  groupBar: {
    gap: Spacing.one,
    paddingBottom: Spacing.two,
  },
  chip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  gridContent: {
    gap: Spacing.two,
    paddingBottom: Spacing.three,
  },
  card: {
    flex: 1,
    borderRadius: Radius.medium,
    padding: Spacing.two,
    gap: Spacing.one,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardTitle: {
    flex: 1,
    fontSize: FontSize.caption,
    fontWeight: '600',
  },
  thumb: {
    height: 84,
    borderRadius: Radius.small,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },

  loadingDot: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#34C759',
  },
  cardUrl: {
    fontSize: FontSize.caption,
  },
  closedPanel: {
    borderRadius: Radius.medium,
    padding: Spacing.two,
    marginBottom: Spacing.two,
  },
  closedTitle: {
    fontSize: FontSize.footnote,
    fontWeight: '600',
    marginBottom: Spacing.one,
  },
  closedList: {
    maxHeight: 240,
  },
  closedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.one,
    minHeight: 40,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  bottomItem: {
    alignItems: 'center',
    gap: 2,
    paddingVertical: Spacing.one,
    minWidth: 80,
  },
  bottomLabel: {
    fontSize: FontSize.caption,
    fontWeight: '500',
  },
  selectionLabel: {
    flex: 1,
    fontSize: FontSize.callout,
    fontWeight: '600',
    paddingHorizontal: Spacing.two,
  },
  pillButton: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
    borderRadius: Radius.pill,
    marginRight: Spacing.one,
    minHeight: 32,
    justifyContent: 'center',
  },
  pillButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: FontSize.callout,
  },
});
