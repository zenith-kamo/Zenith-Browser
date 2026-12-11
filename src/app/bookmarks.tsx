import { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ScreenContainer } from '@/components/ui/screen-container';
import { Favicon } from '@/components/ui/favicon';
import { haptics } from '@/components/ui/haptics';
import { Symbol } from '@/components/ui/symbol';
import { FontSize, Radius, Spacing } from '@/constants/theme';
import { openExternalUrl } from '@/features/browser/native-bridge';
import { displayHost } from '@/lib/url';
import { bookmarkActions } from '@/store/actions';
import { getBookmarkFolders, getBookmarks } from '@/store/selectors';
import { useAppState } from '@/store/store';
import type { Bookmark } from '@/store/types';
import { useTheme } from '@/theme/use-theme';

export default function BookmarksScreen() {
  const { palette } = useTheme();
  const state = useAppState();
  const profileId = state.activeProfileId;
  const bookmarks = getBookmarks(state, profileId);
  const folders = getBookmarkFolders(state, profileId);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(false);

  const visible = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    return bookmarks
      .slice()
      .filter((bookmark) => (folderId === null ? true : bookmark.folderId === folderId))
      .filter(
        (bookmark) =>
          !trimmed ||
          bookmark.title.toLowerCase().includes(trimmed) ||
          bookmark.url.toLowerCase().includes(trimmed),
      )
      .sort((a, b) => a.order - b.order);
  }, [bookmarks, folderId, query]);

  const createFolder = () => {
    Alert.prompt?.('新しいフォルダ', 'フォルダ名を入力してください', (name) => {
      if (name?.trim()) {
        const { id } = bookmarkActions.createFolder(profileId, name);
        setFolderId(id);
      }
    });
  };

  const move = (bookmark: Bookmark, direction: -1 | 1) => {
    const ids = bookmarks
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((item) => item.id);
    const index = ids.indexOf(bookmark.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= ids.length) {
      return;
    }
    const swapped = ids.slice();
    swapped[index] = ids[target];
    swapped[target] = ids[index];
    bookmarkActions.reorder(profileId, swapped);
    haptics.select();
  };

  const assignFolder = (bookmark: Bookmark) => {
    const options = [
      { text: 'フォルダなし', onPress: () => bookmarkActions.update(profileId, bookmark.id, { folderId: null }) },
      ...folders.map((folder) => ({
        text: folder.name,
        onPress: () => bookmarkActions.update(profileId, bookmark.id, { folderId: folder.id }),
      })),
      { text: 'キャンセル', style: 'cancel' as const },
    ];
    Alert.alert('フォルダに移動', bookmark.title, options);
  };

  const remove = (bookmark: Bookmark) => {
    Alert.alert('ブックマークを削除', bookmark.title, [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '削除',
        style: 'destructive',
        onPress: () => bookmarkActions.remove(profileId, bookmark.id),
      },
    ]);
  };

  const rename = (bookmark: Bookmark) => {
    Alert.prompt?.('タイトルを変更', bookmark.title, (text) => {
      if (text?.trim()) {
        bookmarkActions.update(profileId, bookmark.id, { title: text.trim() });
      }
    });
  };

  return (
    <ScreenContainer
      title="ブックマーク"
      subtitle={`${bookmarks.length}件`}
      trailing={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="編集"
          hitSlop={8}
          onPress={() => setEditing((value) => !value)}
        >
          <Text style={{ color: palette.accent, fontWeight: '600', fontSize: FontSize.body }}>
            {editing ? '完了' : '編集'}
          </Text>
        </Pressable>
      }
    >
      <View style={styles.toolbar}>
        <View style={[styles.searchBar, { backgroundColor: palette.fill }]}>
          <Symbol name="magnifyingglass" size={14} color={palette.textTertiary} fallback="?" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="ブックマークを検索"
            placeholderTextColor={palette.textTertiary}
            style={[styles.searchInput, { color: palette.text }]}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="フォルダを作成"
          onPress={createFolder}
          style={[styles.iconButton, { backgroundColor: palette.fill }]}
>
          <Symbol name="folder.badge.plus" size={16} color={palette.text} fallback="F" />
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipBar}>
        <Pressable
          onPress={() => setFolderId(null)}
          style={[
            styles.chip,
            { backgroundColor: folderId === null ? palette.text : palette.fill },
          ]}
>
          <Text style={{ color: folderId === null ? palette.background : palette.text, fontWeight: '600' }}>
            すべて
          </Text>
        </Pressable>
        {folders.map((folder) => (
          <Pressable
            key={folder.id}
            onPress={() => setFolderId(folder.id)}
            onLongPress={() =>
              Alert.alert(folder.name, 'フォルダを削除すると中のブックマークは「すべて」に移動します。', [
                { text: 'キャンセル', style: 'cancel' },
                {
                  text: '削除',
                  style: 'destructive',
                  onPress: () => {
                    bookmarkActions.deleteFolder(profileId, folder.id);
                    setFolderId(null);
                  },
                },
              ])
            }
            style={[
              styles.chip,
              { backgroundColor: folderId === folder.id ? palette.text : palette.fill },
            ]}
>
            <Text
              style={{
                color: folderId === folder.id ? palette.background : palette.text,
                fontWeight: '600',
              }}
>
              {folder.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView contentContainerStyle={styles.content}>
        {visible.length === 0 ? (
          <View style={styles.empty}>
            <Symbol name="book" size={30} color={palette.textTertiary} fallback="B" />
            <Text style={{ color: palette.textSecondary, textAlign: 'center' }}>
              ブックマークはまだありません。ページのメニューから追加できます。
            </Text>
          </View>
        ) : null}
        {visible.map((bookmark) => (
          <Pressable
            key={bookmark.id}
            onPress={() => {
              haptics.tap();
              openExternalUrl(bookmark.url);
            }}
            onLongPress={() => rename(bookmark)}
            style={[styles.row, { backgroundColor: palette.card, borderColor: palette.separator }]}
>
            <Favicon url={bookmark.url} size={30} radius={8} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={[styles.title, { color: palette.text }]}>
                {bookmark.title}
              </Text>
              <Text numberOfLines={1} style={[styles.url, { color: palette.textSecondary }]}>
                {displayHost(bookmark.url)}
              </Text>
            </View>
            {editing ? (
              <View style={styles.editActions}>
                <Pressable accessibilityLabel="上へ" onPress={() => move(bookmark, -1)} style={styles.editButton}>
                  <Symbol name="arrow.up" size={15} color={palette.textSecondary} fallback="^" />
                </Pressable>
                <Pressable accessibilityLabel="下へ" onPress={() => move(bookmark, 1)} style={styles.editButton}>
                  <Symbol name="arrow.down" size={15} color={palette.textSecondary} fallback="v" />
                </Pressable>
                <Pressable accessibilityLabel="フォルダ" onPress={() => assignFolder(bookmark)} style={styles.editButton}>
                  <Symbol name="folder" size={15} color={palette.textSecondary} fallback="F" />
                </Pressable>
                <Pressable accessibilityLabel="削除" onPress={() => remove(bookmark)} style={styles.editButton}>
                  <Symbol name="trash" size={15} color={palette.danger} fallback="T" />
                </Pressable>
              </View>
            ) : (
              <Symbol name="chevron.right" size={13} color={palette.textTertiary} weight="bold" fallback="›" />
            )}
          </Pressable>
        ))}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    height: 36,
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.two,
  },
  searchInput: {
    flex: 1,
    fontSize: FontSize.callout,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: Radius.small,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipBar: {
    gap: Spacing.one,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  chip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    minHeight: 28,
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.seven,
    gap: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.two,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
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
  editActions: {
    flexDirection: 'row',
    gap: 2,
  },
  editButton: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.seven,
    paddingHorizontal: Spacing.five,
  },
});
