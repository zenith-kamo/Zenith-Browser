import { router } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ScreenContainer } from '@/components/ui/screen-container';
import { haptics } from '@/components/ui/haptics';
import { Row, RowGroup, SwitchRow } from '@/components/ui/rows';
import { Symbol } from '@/components/ui/symbol';
import { Radius, Spacing } from '@/constants/theme';
import { engine } from '@/features/browser/engine';
import { reconcileLiveTabs } from '@/features/browser/session';
import {
  clearPrivateSessionData,
  downloadActions,
  prefActions,
  profileActions,
  tabActions,
} from '@/store/actions';
import { getSearchEngine } from '@/store/selectors';
import { PRIVATE_PROFILE_ID, useAppState } from '@/store/store';
import { useTheme } from '@/theme/use-theme';

const APPERANCE_OPTIONS = [
  { value: 'system', label: 'システム' },
  { value: 'light', label: 'ライト' },
  { value: 'dark', label: 'ダーク' },
] as const;

export default function SettingsScreen() {
  const { palette } = useTheme();
  const state = useAppState();
  const profileId = state.activeProfileId;
  const settings = getSearchEngine(state, profileId);
  const current = state.profiles.find((profile) => profile.id === profileId);

  const appearance = state.prefs.appearance;

  return (
    <ScreenContainer title="設定" subtitle={current?.name}>
      <ScrollView contentContainerStyle={styles.content}>
        <RowGroup title="ブラウズ">
          <Row
            symbol="magnifyingglass"
            label="検索エンジン"
            detail={settings?.name}
            onPress={() => router.push('/search-engines')}
          />
          <Row
            symbol="bookmark"
            label="ブックマーク"
            onPress={() => router.push('/bookmarks')}
          />
          <Row
            symbol="clock"
            label="履歴"
            onPress={() => router.push('/history')}
          />
          <Row
            symbol="arrow.down.circle"
            label="ダウンロード"
            isLast
            onPress={() => router.push('/downloads')}
          />
        </RowGroup>

        <RowGroup title="プライバシー">
          <SwitchRow
            label="コンテンツブロッカー"
            detail="広告とトラッカーをブロックします"
            value={current?.settings.contentBlocking ?? true}
            onValueChange={(value) => profileActions.updateSettings(profileId, { contentBlocking: value })}
            isFirst
          />
          <SwitchRow
            label="ポップアップをブロック"
            value={current?.settings.blockPopups ?? true}
            onValueChange={(value) => profileActions.updateSettings(profileId, { blockPopups: value })}
          />
          <SwitchRow
            label="安全でない接続を警告"
            value={current?.settings.warnOnInsecure ?? true}
            onValueChange={(value) => profileActions.updateSettings(profileId, { warnOnInsecure: value })}
          />
          <SwitchRow
            label="既定で JavaScript"
            value={current?.settings.javascriptEnabled ?? true}
            onValueChange={(value) => profileActions.updateSettings(profileId, { javascriptEnabled: value })}
            isLast
          />
        </RowGroup>

        <RowGroup title="サイト" footer="サイトごとにカメラ・マイク・位置情報・ポップアップ・JavaScript の許可状態を管理します。">
          <Row
            symbol="hand.raised"
            label="サイトごとの権限"
            isLast
            onPress={() => router.push('/site-settings')}
          />
        </RowGroup>

        <RowGroup title="表示">
          <View style={styles.segmentRow}>
            {APPERANCE_OPTIONS.map((option) => (
              <Pressable
                key={option.value}
                onPress={() => {
                  haptics.select();
                  prefActions.setAppearance(option.value);
                }}
                style={[
                  styles.segment,
                  { backgroundColor: appearance === option.value ? palette.card : 'transparent' },
                ]}
>
                <Text
                  style={{
                    color: palette.text,
                    fontWeight: appearance === option.value ? '600' : '400',
                  }}
>
                  {option.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <SwitchRow
            label="デスクトップ用サイト"
            value={current?.settings.desktopMode ?? false}
            onValueChange={(value) => profileActions.updateSettings(profileId, { desktopMode: value })}
          />
          <SwitchRow
            label="Web インスペクタ"
            detail="有効にすると Mac の Safari から検査できます"
            value={current?.settings.webInspector ?? false}
            onValueChange={(value) => {
              profileActions.updateSettings(profileId, { webInspector: value });
              haptics.success();
            }}
            isLast
          />
        </RowGroup>

        <RowGroup title="タブ">
          <SwitchRow
            label="起動時にタブを復元"
            value={current?.settings.restoreTabs ?? true}
            onValueChange={(value) => profileActions.updateSettings(profileId, { restoreTabs: value })}
            isFirst
          />
          <Row
            label="同時に読み込むタブ数"
            detail={`${current?.settings.maxLiveTabs ?? 3}タブ。超えたタブはメモリから解放されます。`}
            trailing={
              <View style={styles.stepper}>
                <Pressable
                  accessibilityLabel="減らす"
                  onPress={() =>
                    profileActions.updateSettings(profileId, {
                      maxLiveTabs: Math.max(1, (current?.settings.maxLiveTabs ?? 3) - 1),
                    })
                  }
                  style={styles.stepperButton}
>
                  <Symbol name="minus" size={14} color={palette.text} fallback="-" />
                </Pressable>
                <Pressable
                  accessibilityLabel="増やす"
                  onPress={() =>
                    profileActions.updateSettings(profileId, {
                      maxLiveTabs: Math.min(8, (current?.settings.maxLiveTabs ?? 3) + 1),
                    })
                  }
                  style={styles.stepperButton}
>
                  <Symbol name="plus" size={14} color={palette.text} fallback="+" />
                </Pressable>
              </View>
            }
          />
          <Row
            label="タブをすべて閉じる"
            isLast
            onPress={() => {
              tabActions.closeAll(profileId);
              reconcileLiveTabs();
              haptics.success();
            }}
          />
        </RowGroup>

        <RowGroup title="データ">
          <Row
            symbol="trash"
            label="このプロファイルのサイトデータを消去"
            destructive
            onPress={() =>
              Alert.alert('サイトデータを消去しますか？', 'Cookie、キャッシュ、ローカルストレージを削除します。', [
                { text: 'キャンセル', style: 'cancel' },
                {
                  text: '消去',
                  style: 'destructive',
                  onPress: () => {
                    void engine.clearProfileData(profileId);
                    haptics.success();
                  },
                },
              ])
            }
          />
          <Row
            label="キャッシュのみを消去"
            onPress={() => {
              void engine.clearCache(profileId);
              haptics.success();
            }}
          />
          <Row
            label="ダウンロード履歴を消去"
            onPress={() => downloadActions.clear(profileId)}
          />
          <Row
            label="プライベートブラウズのデータを破棄"
            destructive
            isLast
            onPress={() => {
              const { tabIds } = clearPrivateSessionData();
              for (const tabId of tabIds) {
                engine.wipeTab(tabId);
              }
              void engine.clearProfileData(PRIVATE_PROFILE_ID);
            }}
          />
        </RowGroup>

        <RowGroup
          title="エンジン"
          footer={
            engine.isAvailable
              ? 'Zenith の Web エンジン（WKWebView）が読み込まれています。各プロファイルは独立した WKWebsiteDataStore を使用します。'
              : 'Web エンジンが読み込まれていません。Expo Go ではなく開発ビルドで実行してください。'
          }
        >
          <Row label="プロファイル" detail={String(state.profiles.length)} />
          <Row
            label="バージョン"
            detail="Zenith 1.0.0"
            trailing={<Text style={{ color: palette.textTertiary }}>1.0.0</Text>}
            isLast
          />
        </RowGroup>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.three,
    paddingBottom: Spacing.seven,
  },
  segmentRow: {
    flexDirection: 'row',
    margin: Spacing.one,
    padding: 3,
    borderRadius: Radius.small,
    backgroundColor: 'rgba(120,120,128,0.12)',
    gap: 2,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    borderRadius: Radius.small - 3,
  },
  stepper: {
    flexDirection: 'row',
    gap: Spacing.one,
  },
  stepperButton: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
