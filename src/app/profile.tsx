import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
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
import { haptics } from '@/components/ui/haptics';
import { Row, RowGroup, SwitchRow } from '@/components/ui/rows';
import { Symbol } from '@/components/ui/symbol';
import { FontSize, ProfileColors, ProfileSymbols, Radius, Spacing } from '@/constants/theme';
import { engine } from '@/features/browser/engine';
import { ProfileAvatar } from '@/features/profiles/profile-avatar';
import { profileActions } from '@/store/actions';
import { defaultProfileSettings } from '@/store/defaults';
import { getProfile, getSearchEngines } from '@/store/selectors';
import { useAppState } from '@/store/store';
import type { Profile } from '@/store/types';
import { useTheme } from '@/theme/use-theme';

export default function ProfileEditScreen() {
  const { palette } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const state = useAppState();
  const existing = params.id ? getProfile(state, params.id) : undefined;
  const isNew = !existing;
  const [name, setName] = useState(existing?.name ?? '');
  const [symbol, setSymbol] = useState(existing?.symbol ?? ProfileSymbols[0]);
  const [color, setColor] = useState(existing?.color ?? ProfileColors[2]);
  const settings = existing?.settings;
  const engines = existing ? getSearchEngines(state, existing.id) : [];

  const preview: Profile = {
    id: existing?.id ?? 'preview',
    name: name || '新しいプロファイル',
    symbol,
    color,
    isPrivate: false,
    isDefault: false,
    createdAt: 0,
    settings: settings ?? getProfile(state, state.activeProfileId)?.settings ?? defaultProfileSettings(),
  };

  const save = () => {
    haptics.success();
    if (isNew) {
      const created = profileActions.addProfile({ name: name || '新しいプロファイル', symbol, color });
      router.replace({ pathname: '/profile', params: { id: created.id } });
      return;
    }
    if (existing) {
      profileActions.updateProfile(existing.id, { name, symbol, color });
    }
    router.back();
  };

  const update = (patch: Partial<NonNullable<typeof settings>>) => {
    if (existing) {
      profileActions.updateSettings(existing.id, patch);
    }
  };

  return (
    <ScreenContainer
      title={isNew ? '新しいプロファイル' : 'プロファイルを編集'}
      subtitle={isNew ? '独立したデータストアで作成されます' : existing?.name}
      trailing={
        <Pressable accessibilityRole="button" onPress={save} hitSlop={8}>
          <Text style={{ color: palette.accent, fontSize: FontSize.body, fontWeight: '700' }}>
            {isNew ? '作成' : '保存'}
          </Text>
        </Pressable>
      }
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.preview}>
          <ProfileAvatar profile={preview} size={64} />
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="プロファイル名"
            placeholderTextColor={palette.textTertiary}
            style={[styles.nameInput, { color: palette.text, backgroundColor: palette.card }]}
            maxLength={24}
          />
        </View>

        <RowGroup title="アイコン">
          <View style={styles.symbolGrid}>
            {ProfileSymbols.map((item) => (
              <Pressable
                key={item}
                onPress={() => {
                  haptics.select();
                  setSymbol(item);
                }}
                style={[
                  styles.symbolCell,
                  {
                    backgroundColor: symbol === item ? color : palette.fill,
                  },
                ]}
>
                <Symbol
                  name={item as never}
                  size={18}
                  color={symbol === item ? '#FFFFFF' : palette.text}
                  fallback="•"
                />
              </Pressable>
            ))}
          </View>
        </RowGroup>

        <RowGroup title="テーマカラー">
          <View style={styles.colorRow}>
            {ProfileColors.map((item) => (
              <Pressable
                key={item}
                accessibilityRole="button"
                accessibilityLabel={`色 ${item}`}
                onPress={() => {
                  haptics.select();
                  setColor(item);
                }}
                style={[
                  styles.colorCell,
                  {
                    backgroundColor: item,
                    borderColor: color === item ? palette.text : 'transparent',
                  },
                ]}
>
                {color === item ? (
                  <Symbol name="checkmark" size={15} color="#FFFFFF" weight="bold" fallback="v" />
                ) : null}
              </Pressable>
            ))}
          </View>
        </RowGroup>

        {existing && settings ? (
          <>
            <RowGroup title="検索" footer="このプロファイルで使う既定の検索エンジンです。">
              <Row
                symbol="magnifyingglass"
                label="検索エンジン"
                detail={engines.find((item) => item.id === settings.searchEngineId)?.name}
                onPress={() => {
                  const index = engines.findIndex((item) => item.id === settings.searchEngineId);
                  const next = engines[(index + 1) % Math.max(1, engines.length)];
                  if (next) {
                    update({ searchEngineId: next.id });
                  }
                }}
              />
              <Row
                symbol="plus"
                label="カスタム検索エンジンを追加"
                isLast
                onPress={() => router.push('/search-engines')}
              />
            </RowGroup>

            <RowGroup title="プライバシー">
              <SwitchRow label="コンテンツブロッカー" detail="広告・トラッカーを遮断します" value={settings.contentBlocking} onValueChange={(value) => update({ contentBlocking: value })} isFirst />
              <SwitchRow label="ポップアップをブロック" value={settings.blockPopups} onValueChange={(value) => update({ blockPopups: value })} />
              <SwitchRow label="安全でない接続を警告" value={settings.warnOnInsecure} onValueChange={(value) => update({ warnOnInsecure: value })} />
              <SwitchRow label="JavaScript" detail="サイト単位の例外は設定から変更できます" value={settings.javascriptEnabled} onValueChange={(value) => update({ javascriptEnabled: value })} isLast />
            </RowGroup>

            <RowGroup title="表示">
              <SwitchRow label="デスクトップ用サイト" value={settings.desktopMode} onValueChange={(value) => update({ desktopMode: value })} isFirst />
              <Row label="ユーザーエージェント" detail={settings.customUserAgent ?? '既定（iPhone/iPad）'} />
              <SwitchRow label="Web インスペクタ" detail="Mac の Safari から WebView を検査できます" value={settings.webInspector} onValueChange={(value) => update({ webInspector: value })} isLast />
            </RowGroup>

            <RowGroup title="タブ">
              <SwitchRow label="起動時にタブを復元" detail="前回終了時のタブを再び開きます" value={settings.restoreTabs} onValueChange={(value) => update({ restoreTabs: value })} isFirst />
              <Row label="同時に保持するタブ" detail={`${settings.maxLiveTabs}タブ（メモリ最適化）`} />
              <Row
                label="保持数を増やす"
                trailing={<Symbol name="plus.circle" size={20} color={palette.accent} fallback="+" />}
                isLast
                onPress={() => update({ maxLiveTabs: Math.min(8, settings.maxLiveTabs + 1) })}
              />
            </RowGroup>

            <RowGroup title="サイトデータ" footer="Cookie・キャッシュ・ローカルストレージを削除します。ブックマークと履歴は残ります。">
              <Row
                symbol="shield.lefthalf.filled"
                label="サイトデータを消去"
                destructive
                isLast
                onPress={() => {
                  Alert.alert('サイトデータを消去しますか？', `「${existing.name}」の Cookie、キャッシュ、ローカルストレージ、IndexedDB を削除します。`, [
                    { text: 'キャンセル', style: 'cancel' },
                    {
                      text: '消去',
                      style: 'destructive',
                      onPress: () => {
                        engine.clearProfileData(existing.id);
                        haptics.success();
                      },
                    },
                  ]);
                }}
              />
            </RowGroup>

            <RowGroup title="既定のプロファイル">
              <Row
                symbol="checkmark.seal"
                label={existing.isDefault ? 'このプロファイルが既定です' : '既定にする'}
                isLast
                onPress={() => profileActions.setDefault(existing.id)}
              />
            </RowGroup>

            <RowGroup title="詳細設定">
              <Row
                symbol="globe"
                label="サイトごとの権限"
                isLast
                onPress={() => router.push('/site-settings')}
              />
            </RowGroup>

            <RowGroup>
              <Row
                symbol="arrow.counterclockwise"
                label="設定を初期化"
                isLast
                onPress={() =>
                  Alert.alert('設定を初期化しますか？', undefined, [
                    { text: 'キャンセル', style: 'cancel' },
                    { text: '初期化', style: 'destructive', onPress: () => profileActions.resetSettings(existing.id) },
                  ])
                }
              />
            </RowGroup>
          </>
        ) : (
          <Text style={[styles.hint, { color: palette.textTertiary }]}>
            プロファイルを作成すると、検索エンジンやプライバシー設定を個別に調整できます。
          </Text>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.three,
    paddingBottom: Spacing.seven,
  },
  preview: {
    alignItems: 'center',
    gap: Spacing.two,
    marginBottom: Spacing.four,
  },
  nameInput: {
    fontSize: FontSize.headline,
    fontWeight: '600',
    textAlign: 'center',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.medium,
    minWidth: 220,
  },
  symbolGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    padding: Spacing.three,
  },
  symbolCell: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    padding: Spacing.three,
    alignItems: 'center',
  },
  colorCell: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: {
    fontSize: FontSize.footnote,
    lineHeight: 19,
  },
});
