import { useMemo, useState } from 'react';
import { Alert, Pressable, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';

import { ScreenContainer } from '@/components/ui/screen-container';
import { Favicon } from '@/components/ui/favicon';
import { haptics } from '@/components/ui/haptics';
import { Symbol } from '@/components/ui/symbol';
import { FontSize, Radius, Spacing } from '@/constants/theme';
import { openExternalUrl } from '@/features/browser/native-bridge';
import { formatDayLabel, formatTime } from '@/lib/format';
import { displayHost } from '@/lib/url';
import { historyActions } from '@/store/actions';
import { getHistory, getProfile } from '@/store/selectors';
import { useAppState } from '@/store/store';
import type { HistoryEntry } from '@/store/types';
import { useTheme } from '@/theme/use-theme';

type Section = { title: string; data: HistoryEntry[] };

export default function HistoryScreen() {
  const { palette } = useTheme();
  const state = useAppState();
  const profileId = state.activeProfileId;
  const profile = getProfile(state, profileId);
  const entries = getHistory(state, profileId);
  const [query, setQuery] = useState('');

  const sections = useMemo<Section[]>(() => {
    const trimmed = query.trim().toLowerCase();
    const filtered = entries.filter(
      (entry) =>
        !trimmed ||
        entry.title.toLowerCase().includes(trimmed) ||
        entry.url.toLowerCase().includes(trimmed),
    );
    const buckets = new Map<string, HistoryEntry[]>();
    for (const entry of filtered) {
      const label = formatDayLabel(entry.visitedAt);
      const bucket = buckets.get(label);
      if (bucket) {
        bucket.push(entry);
      } else {
        buckets.set(label, [entry]);
      }
    }
    return [...buckets.entries()].map(([title, data]) => ({ title, data }));
  }, [entries, query]);

  const total = entries.length;

  return (
    <ScreenContainer
      title="履歴"
      subtitle={`${total}件 ・ ${profile?.isPrivate ? 'プライベートでは記録されません' : 'このプロファイルのみ'}`}
      trailing={
        total > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="履歴をすべて削除"
            hitSlop={8}
            onPress={() =>
              Alert.alert('履歴をすべて削除しますか？', 'このプロファイルの閲覧履歴を削除します。元に戻せません。', [
                { text: 'キャンセル', style: 'cancel' },
                {
                  text: 'すべて削除',
                  style: 'destructive',
                  onPress: () => {
                    haptics.warning();
                    historyActions.clear(profileId);
                  },
                },
              ])
            }
          >
            <Text style={{ color: palette.danger, fontWeight: '600', fontSize: FontSize.body }}>削除</Text>
          </Pressable>
        ) : null
      }
    >
      <View style={[styles.searchBar, { backgroundColor: palette.fill }]}>
        <Symbol name="magnifyingglass" size={14} color={palette.textTertiary} fallback="?" />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="履歴を検索"
          placeholderTextColor={palette.textTertiary}
          style={[styles.searchInput, { color: palette.text }]}
        />
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled
        contentContainerStyle={styles.content}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Symbol name="clock" size={30} color={palette.textTertiary} fallback="T" />
            <Text style={{ color: palette.textSecondary, textAlign: 'center' }}>閲覧履歴はまだありません。</Text>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text style={[styles.sectionTitle, { color: palette.textSecondary, backgroundColor: palette.background }]}>
            {section.title}
          </Text>
        )}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => {
              haptics.tap();
              openExternalUrl(item.url);
            }}
            onLongPress={() =>
              Alert.alert(item.title || displayHost(item.url), item.url, [
                {
                  text: 'この履歴を削除',
                  onPress: () => historyActions.remove(profileId, item.id),
                },
                { text: 'キャンセル', style: 'cancel' },
              ])
            }
            style={({ pressed }) => [
              styles.row,
              { backgroundColor: pressed ? palette.fill : 'transparent' },
            ]}
>
            <Favicon url={item.url} size={28} radius={7} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={[styles.title, { color: palette.text }]}>
                {item.title || displayHost(item.url)}
              </Text>
              <Text numberOfLines={1} style={[styles.url, { color: palette.textSecondary }]}>
                {displayHost(item.url)}
              </Text>
            </View>
            <Text style={[styles.time, { color: palette.textTertiary }]}>{formatTime(item.visitedAt)}</Text>
          </Pressable>
        )}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    height: 36,
    marginHorizontal: Spacing.three,
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.two,
  },
  searchInput: {
    flex: 1,
    fontSize: FontSize.callout,
  },
  content: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.seven,
  },
  sectionTitle: {
    fontSize: FontSize.footnote,
    fontWeight: '700',
    paddingVertical: Spacing.one,
    paddingTop: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    borderRadius: Radius.small,
    minHeight: 56,
  },
  title: {
    fontSize: FontSize.body,
    fontWeight: '500',
  },
  url: {
    fontSize: FontSize.footnote,
    marginTop: 1,
  },
  time: {
    fontSize: FontSize.caption,
  },
  empty: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.seven,
  },
});
