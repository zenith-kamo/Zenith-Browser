import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ScreenContainer } from '@/components/ui/screen-container';
import { haptics } from '@/components/ui/haptics';
import { Symbol } from '@/components/ui/symbol';
import { FontSize, Radius, Spacing } from '@/constants/theme';
import { engine } from '@/features/browser/engine';
import { formatBytes, formatDayLabel, formatTime } from '@/lib/format';
import { downloadActions } from '@/store/actions';
import { getDownloads } from '@/store/selectors';
import { useAppState } from '@/store/store';
import type { DownloadItem } from '@/store/types';
import { useTheme } from '@/theme/use-theme';

function statusLabel(item: DownloadItem): string {
  if (item.status === 'completed') {
    return formatBytes(item.totalBytes || item.receivedBytes);
  }
  if (item.status === 'failed') {
    return '失敗しました';
  }
  return 'ダウンロード中';
}

export default function DownloadsScreen() {
  const { palette } = useTheme();
  const state = useAppState();
  const profileId = state.activeProfileId;
  const items = getDownloads(state, profileId)
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt);

  const reveal = (item: DownloadItem) => {
    haptics.tap();
    void engine.shareFile(item.path);
  };

  return (
    <ScreenContainer
      title="ダウンロード"
      subtitle={`${items.length}件`}
      trailing={
        items.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() =>
              Alert.alert('ダウンロード履歴を消去', 'ファイルは削除されません。履歴の表示のみを消去します。', [
                { text: 'キャンセル', style: 'cancel' },
                { text: '消去', style: 'destructive', onPress: () => downloadActions.clear() },
              ])
            }
          >
            <Text style={{ color: palette.accent, fontWeight: '600', fontSize: FontSize.body }}>消去</Text>
          </Pressable>
        ) : null
      }
    >
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.hint, { color: palette.textTertiary }]}>
          {'ファイル'}アプリの「Zenith」フォルダに保存されます。項目をタップすると共有メニューが開きます。
        </Text>
        {items.length === 0 ? (
          <View style={styles.empty}>
            <Symbol name="arrow.down.circle" size={30} color={palette.textTertiary} fallback="D" />
            <Text style={{ color: palette.textSecondary, textAlign: 'center' }}>ダウンロードしたファイルはありません。</Text>
          </View>
        ) : null}
        {items.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => reveal(item)}
            onLongPress={() =>
              Alert.alert(item.filename, undefined, [
                { text: '共有', onPress: () => reveal(item) },
                { text: '履歴から削除', style: 'destructive', onPress: () => downloadActions.remove(item.id) },
                { text: 'キャンセル', style: 'cancel' },
              ])
            }
            style={[styles.row, { backgroundColor: palette.card, borderColor: palette.separator }]}
>
            <View style={[styles.icon, { backgroundColor: palette.fill }]}>
              <Symbol
                name={item.filename.toLowerCase().endsWith('.pdf') ? 'doc.richtext' : 'arrow.down.doc'}
                size={18}
                color={item.status === 'failed' ? palette.danger : palette.text}
                fallback="D"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={[styles.name, { color: palette.text }]}>{item.filename}</Text>
              <Text numberOfLines={1} style={[styles.meta, { color: palette.textSecondary }]}>
                {statusLabel(item)}
                {item.status === 'completed'
                  ? ` ・ ${formatDayLabel(item.createdAt)} ${formatTime(item.createdAt)}`
                  : item.error
                    ? ` ・ ${item.error}`
                    : ''}
              </Text>
            </View>
            <Symbol name="square.and.arrow.up" size={16} color={palette.textTertiary} fallback="S" />
          </Pressable>
        ))}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.three,
    paddingBottom: Spacing.seven,
    gap: Spacing.one,
  },
  hint: {
    fontSize: FontSize.footnote,
    lineHeight: 18,
    marginBottom: Spacing.two,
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
  icon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    fontSize: FontSize.body,
    fontWeight: '500',
  },
  meta: {
    fontSize: FontSize.footnote,
    marginTop: 1,
  },
  empty: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.seven,
  },
});
