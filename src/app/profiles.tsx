import { router } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ScreenContainer } from '@/components/ui/screen-container';
import { haptics } from '@/components/ui/haptics';
import { Symbol } from '@/components/ui/symbol';
import { FontSize, Radius, Spacing } from '@/constants/theme';
import { engine } from '@/features/browser/engine';
import { reconcileLiveTabs } from '@/features/browser/session';
import { ProfileAvatar } from '@/features/profiles/profile-avatar';
import { clearPrivateSessionData, profileActions, tabActions } from '@/store/actions';
import { getProfileTabCount, getSearchEngine } from '@/store/selectors';
import { PRIVATE_PROFILE_ID, appStore, useAppState } from '@/store/store';
import { useTheme } from '@/theme/use-theme';

export default function ProfilesScreen() {
  const { palette } = useTheme();
  const state = useAppState();
  const regular = state.profiles.filter((profile) => !profile.isPrivate);
  const privateProfile = state.profiles.find((profile) => profile.isPrivate);

  const switchTo = (profileId: string) => {
    haptics.tap();
    const previous = appStore.getState().activeProfileId;
    if (previous !== profileId) {
      engine.releaseProfileTabs(previous);
    }
    profileActions.setActive(profileId);
    const next = appStore.getState().activeTabByProfile[profileId];
    if (next) {
      engine.setActiveTab(next);
    }
    reconcileLiveTabs();
    router.back();
    router.push('/browser');
  };

  const exitPrivate = () => {
    Alert.alert('プライベートブラウズを終了しますか？', 'タブ、Cookie、キャッシュ、サイトデータをすべて破棄します。', [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '終了',
        style: 'destructive',
        onPress: () => {
          const { tabIds } = clearPrivateSessionData();
          for (const tabId of tabIds) {
            engine.wipeTab(tabId);
          }
          void engine.clearProfileData(PRIVATE_PROFILE_ID);
          tabActions.clearClosed(PRIVATE_PROFILE_ID);
          const fallback =
            appStore.getState().profiles.find((item) => !item.isPrivate && item.isDefault) ??
            appStore.getState().profiles.find((item) => !item.isPrivate);
          if (fallback) {
            profileActions.setActive(fallback.id);
            const nextTab = appStore.getState().activeTabByProfile[fallback.id];
            if (nextTab) {
              engine.setActiveTab(nextTab);
            }
          }
          reconcileLiveTabs();
          router.back();
        },
      },
    ]);
  };

  const remove = (profileId: string, name: string) => {
    if (regular.length <= 1) {
      Alert.alert('削除できません', 'プロファイルは最低1つ必要です。');
      return;
    }
    Alert.alert(`「${name}」を削除`, 'このプロファイルのブックマーク、履歴、Cookie、サイトデータ、タブがすべて削除されます。', [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '削除',
        style: 'destructive',
        onPress: () => {
          haptics.warning();
          engine.releaseProfileTabs(profileId);
          void engine.clearProfileData(profileId);
          const next = profileActions.deleteProfile(profileId);
          if (next) {
            reconcileLiveTabs();
          }
        },
      },
    ]);
  };

  return (
    <ScreenContainer
      title="プロファイル"
      subtitle="データはプロファイルごとに完全に分離されます"
      trailing={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="新しいプロファイル"
          hitSlop={8}
          onPress={() => {
            haptics.tap();
            router.push('/profile');
          }}
          style={[styles.addButton, { backgroundColor: palette.fill }]}
>
          <Symbol name="plus" size={17} color={palette.text} fallback="+" />
        </Pressable>
      }
    >
      <ScrollView contentContainerStyle={styles.content}>
        {regular.map((profile) => {
          const isActive = profile.id === state.activeProfileId;
          return (
            <Pressable
              key={profile.id}
              onPress={() => switchTo(profile.id)}
              onLongPress={() => router.push({ pathname: '/profile', params: { id: profile.id } })}
              style={[
                styles.card,
                {
                  backgroundColor: palette.card,
                  borderColor: isActive ? profile.color : palette.separator,
                  borderWidth: isActive ? 1.5 : StyleSheet.hairlineWidth,
                },
              ]}
>
              <ProfileAvatar profile={profile} size={48} />
              <View style={styles.cardText}>
                <View style={styles.nameRow}>
                  <Text style={[styles.name, { color: palette.text }]}>{profile.name}</Text>
                  {profile.isDefault ? (
                    <Text style={[styles.tag, { color: palette.accent, backgroundColor: palette.fill }]}>
                      デフォルト
                    </Text>
                  ) : null}
                </View>
                <Text style={[styles.meta, { color: palette.textSecondary }]}>
                  {`${getSearchEngine(state, profile.id)?.name ?? '検索'} ・ ${getProfileTabCount(
                    state,
                    profile.id,
                  )}個のタブ`}
                </Text>
              </View>
              <View style={styles.cardActions}>
                <Pressable
                  accessibilityLabel="編集"
                  hitSlop={8}
                  onPress={() => router.push({ pathname: '/profile', params: { id: profile.id } })}
                  style={styles.iconButton}
>
                  <Symbol name="slider.horizontal.3" size={17} color={palette.textSecondary} fallback="E" />
                </Pressable>
                <Pressable
                  accessibilityLabel="削除"
                  hitSlop={8}
                  onPress={() => remove(profile.id, profile.name)}
                  style={styles.iconButton}
>
                  <Symbol name="trash" size={16} color={palette.danger} fallback="T" />
                </Pressable>
              </View>
            </Pressable>
          );
        })}

        <Pressable
          onPress={() => {
            haptics.tap();
            router.push('/profile');
          }}
          style={[styles.newCard, { borderColor: palette.separator, backgroundColor: palette.fill }]}
>
          <Symbol name="plus.circle.fill" size={22} color={palette.accent} fallback="+" />
          <Text style={[styles.newLabel, { color: palette.text }]}>新しいプロファイルを作成</Text>
        </Pressable>

        {privateProfile ? (
          <Pressable
            onPress={exitPrivate}
            style={[styles.card, { backgroundColor: '#1C1C1E', borderColor: '#1C1C1E' }]}
>
            <View style={[styles.privateIcon, { backgroundColor: 'rgba(255,255,255,0.14)' }]}>
              <Symbol name="eye.slash.fill" size={20} color="#FFFFFF" fallback="P" />
            </View>
            <View style={styles.cardText}>
              <Text style={[styles.name, { color: '#FFFFFF' }]}>プライベートブラウズ</Text>
              <Text style={[styles.meta, { color: 'rgba(255,255,255,0.7)' }]}>
                タップして終了 · データは保存されません
              </Text>
            </View>
          </Pressable>
        ) : null}

        <Text style={[styles.footnote, { color: palette.textTertiary }]}>
          Cookie・ログイン情報・ローカルストレージ・IndexedDB・キャッシュ・履歴・ブックマーク・タブはプロファイルごとに独立したストア（WKWebsiteDataStore）に保存されます。カードを長押しすると設定を編集できます。
        </Text>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.three,
    paddingBottom: Spacing.seven,
    gap: Spacing.two,
  },
  addButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.medium,
    minHeight: 76,
  },
  cardText: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  name: {
    fontSize: FontSize.headline,
    fontWeight: '600',
  },
  tag: {
    fontSize: 10,
    fontWeight: '700',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    overflow: 'hidden',
  },
  meta: {
    fontSize: FontSize.footnote,
    marginTop: 3,
  },
  cardActions: {
    flexDirection: 'row',
    gap: Spacing.one,
  },
  iconButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    borderStyle: 'dashed',
  },
  newLabel: {
    fontSize: FontSize.callout,
    fontWeight: '600',
  },
  privateIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footnote: {
    fontSize: FontSize.footnote,
    lineHeight: 19,
    marginTop: Spacing.three,
  },
});
