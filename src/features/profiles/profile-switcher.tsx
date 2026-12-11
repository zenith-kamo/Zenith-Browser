import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptics } from '@/components/ui/haptics';
import { Row, RowGroup } from '@/components/ui/rows';
import { Symbol } from '@/components/ui/symbol';
import { FontSize, Radius, Spacing } from '@/constants/theme';
import { engine } from '@/features/browser/engine';
import { reconcileLiveTabs } from '@/features/browser/session';
import { ProfileAvatar } from '@/features/profiles/profile-avatar';
import { clearPrivateSessionData, profileActions, tabActions } from '@/store/actions';
import { runtimeStore } from '@/store/runtime';
import { getProfileTabCount, getSearchEngine } from '@/store/selectors';
import { PRIVATE_PROFILE_ID, appStore, useAppState } from '@/store/store';
import { useTheme } from '@/theme/use-theme';

type Props = {
  visible: boolean;
  onClose: () => void;
};

/** Switches between profiles; each one owns a separate WKWebsiteDataStore. */
export function ProfileSwitcher({ visible, onClose }: Props) {
  const { palette } = useTheme();
  const state = useAppState();
  const insets = useSafeAreaInsets();
  const [showAll, setShowAll] = useState(false);

  const regular = useMemo(() => state.profiles.filter((profile) => !profile.isPrivate), [state.profiles]);
  const privateProfile = state.profiles.find((profile) => profile.isPrivate);
  const visibleProfiles = showAll ? regular : regular.slice(0, 4);

  const select = (profileId: string) => {
    haptics.tap();
    const previous = state.activeProfileId;
    if (profileId === previous) {
      onClose();
      return;
    }
    engine.releaseProfileTabs(previous);
    profileActions.setActive(profileId);
    const next = appStore.getState().activeTabByProfile[profileId];
    if (next) {
      engine.setActiveTab(next);
    }
    reconcileLiveTabs();
    onClose();
    runtimeStore.set({ urlBarFocused: false });
  };

  const startPrivate = () => {
    haptics.tap();
    if (state.activeProfileId === PRIVATE_PROFILE_ID) {
      select(PRIVATE_PROFILE_ID);
      return;
    }
    profileActions.setActive(PRIVATE_PROFILE_ID);
    const next = appStore.getState().activeTabByProfile[PRIVATE_PROFILE_ID];
    if (next) {
      engine.setActiveTab(next);
    }
    reconcileLiveTabs();
    onClose();
  };

  const closePrivate = () => {
    Alert.alert(
      'プライベートブラウズを終了しますか？',
      'このプロファイルのタブ、Cookie、キャッシュ、サイトデータはすべて破棄されます。',
      [
        { text: 'キャンセル', style: 'cancel' },
        {
          text: '終了',
          style: 'destructive',
          onPress: () => {
            const { tabIds } = clearPrivateSessionData();
            for (const tabId of tabIds) {
              engine.releaseTab(tabId);
            }
            void engine.clearProfileData(PRIVATE_PROFILE_ID);
            tabActions.clearClosed(PRIVATE_PROFILE_ID);
            const fallback = appStore
              .getState()
              .profiles.find((item) => !item.isPrivate && item.isDefault);
            const target = fallback ?? appStore.getState().profiles.find((item) => !item.isPrivate);
            if (target) {
              profileActions.setActive(target.id);
              const nextTab = appStore.getState().activeTabByProfile[target.id];
              if (nextTab) {
                engine.setActiveTab(nextTab);
              }
            }
            reconcileLiveTabs();
            onClose();
          },
        },
      ],
    );
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View
        style={[
          styles.sheet,
          {
            backgroundColor: palette.background,
            paddingBottom: insets.bottom + Spacing.three,
          },
        ]}
>
        <View style={styles.grabber} />
        <Text style={[styles.title, { color: palette.text }]}>プロファイル</Text>
        <ScrollView contentContainerStyle={styles.content}>
          {visibleProfiles.map((profile) => {
            const isActive = profile.id === state.activeProfileId;
            const engineName = getSearchEngine(state, profile.id)?.name ?? '検索';
            const tabCount = getProfileTabCount(state, profile.id);
            return (
              <Pressable
                key={profile.id}
                onPress={() => select(profile.id)}
                onLongPress={() => router.push({ pathname: '/profile', params: { id: profile.id } })}
                style={[
                  styles.row,
                  {
                    backgroundColor: isActive ? palette.fill : 'transparent',
                    borderColor: palette.separator,
                  },
                ]}
>
                <ProfileAvatar profile={profile} size={40} />
                <View style={{ flex: 1 }}>
                  <View style={styles.nameRow}>
                    <Text style={[styles.name, { color: palette.text }]}>{profile.name}</Text>
                    {profile.isDefault ? (
                      <Text style={[styles.defaultTag, { color: palette.accent }]}>デフォルト</Text>
                    ) : null}
                  </View>
                  <Text style={[styles.meta, { color: palette.textSecondary }]}>
                    {`${engineName} ・ ${tabCount}個のタブ`}
                  </Text>
                </View>
                {isActive ? (
                  <Symbol name="checkmark" size={16} color={palette.accent} weight="bold" fallback="v" />
                ) : null}
              </Pressable>
            );
          })}

          {!showAll && regular.length > visibleProfiles.length ? (
            <Pressable
              onPress={() => setShowAll(true)}
              style={styles.moreRow}
>
              <Symbol name="ellipsis.circle" size={18} color={palette.accent} fallback="…" />
              <Text style={{ color: palette.accent, fontWeight: '600' }}>すべてのプロファイル</Text>
            </Pressable>
          ) : null}

          <View style={[styles.divider, { backgroundColor: palette.separator }]} />

          {privateProfile ? (
            <Pressable onPress={closePrivate} style={styles.row}>
              <View style={[styles.privateIcon, { backgroundColor: '#3A3A3C' }]}>
                <Symbol name="eye.slash.fill" size={17} color="#FFFFFF" fallback="P" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: palette.text }]}>プライベートブラウズを終了</Text>
                <Text style={[styles.meta, { color: palette.textSecondary }]}>
                  履歴とサイトデータを破棄します
                </Text>
              </View>
            </Pressable>
          ) : (
            <Pressable onPress={startPrivate} style={styles.row}>
              <View style={[styles.privateIcon, { backgroundColor: '#3A3A3C' }]}>
                <Symbol name="eye.slash.fill" size={17} color="#FFFFFF" fallback="P" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: palette.text }]}>プライベートブラウズ</Text>
                <Text style={[styles.meta, { color: palette.textSecondary }]}>
                  履歴・Cookie・キャッシュを残しません
                </Text>
              </View>
            </Pressable>
          )}

          <RowGroup style={{ marginTop: Spacing.three }}>
            <Row
              symbol="plus.circle"
              label="新しいプロファイル"
              isLast
              onPress={() => {
                onClose();
                router.push('/profile');
              }}
            />
          </RowGroup>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  sheet: {
    borderTopLeftRadius: Radius.large,
    borderTopRightRadius: Radius.large,
    paddingTop: Spacing.two,
    maxHeight: '78%',
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(120,120,128,0.4)',
    marginBottom: Spacing.two,
  },
  title: {
    fontSize: FontSize.title2,
    fontWeight: '700',
    paddingHorizontal: Spacing.four,
    marginBottom: Spacing.two,
  },
  content: {
    paddingHorizontal: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    borderRadius: Radius.medium,
    minHeight: 60,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  name: {
    fontSize: FontSize.body,
    fontWeight: '600',
  },
  defaultTag: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  meta: {
    fontSize: FontSize.footnote,
    marginTop: 2,
  },
  moreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: Spacing.two,
  },
  privateIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
