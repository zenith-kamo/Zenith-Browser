import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ScreenContainer } from '@/components/ui/screen-container';
import { haptics } from '@/components/ui/haptics';
import { Row, RowGroup } from '@/components/ui/rows';
import { Symbol } from '@/components/ui/symbol';
import { FontSize, Radius, Spacing } from '@/constants/theme';
import { permissionActions } from '@/store/actions';
import { getSitePermission } from '@/store/selectors';
import { useAppState } from '@/store/store';
import { useTheme } from '@/theme/use-theme';

const KINDS = [
  { kind: 'camera', label: 'カメラ' },
  { kind: 'microphone', label: 'マイク' },
  { kind: 'geolocation', label: '位置情報' },
  { kind: 'popups', label: 'ポップアップ' },
  { kind: 'javascript', label: 'JavaScript' },
] as const;

export default function SiteSettingsScreen() {
  const { palette } = useTheme();
  const state = useAppState();
  const profileId = state.activeProfileId;
  const [newHost, setNewHost] = useState('');
  const hosts = Object.keys(state.permissionsByProfile[profileId] ?? {}).sort();


  const cycle = (host: string, kind: (typeof KINDS)[number]['kind']) => {
    const current = getSitePermission(state, profileId, host)[kind];
    haptics.select();
    if (current === undefined) {
      permissionActions.set(profileId, host, kind, 'allow');
    } else if (current === 'allow') {
      permissionActions.set(profileId, host, kind, 'deny');
    } else {
      permissionActions.set(profileId, host, kind, null);
    }
  };

  return (
    <ScreenContainer title="サイトごとの権限" subtitle="カメラ・マイク・位置情報・ポップアップ・JavaScript">
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <RowGroup title="サイトを追加" footer="ホスト名だけを入力してください。追加後、各項目をタップするたびに 許可 → 拒否 → 初期化 と切り替わります。">
          <Row
            symbol="plus.circle"
            label={newHost || '例: example.com'}
            isLast
            onPress={() => {
              Alert.prompt?.('サイトのホスト名', 'example.com', (value) => {
                const host = (value ?? '').trim().toLowerCase();
                if (host) {
                  permissionActions.set(profileId, host, 'javascript', getSitePermission(state, profileId, host).javascript ?? null);
                  setNewHost('');
                }
              });
            }}
          />
        </RowGroup>

        {hosts.length === 0 ? (
          <View style={styles.empty}>
            <Symbol name="hand.raised" size={30} color={palette.textTertiary} fallback="H" />
            <Text style={{ color: palette.textSecondary, textAlign: 'center' }}>
              サイトを閲覧してカメラや位置情報を要求すると、ここに許可状態が記憶されます。
            </Text>
          </View>
        ) : (
          <RowGroup title={`記憶されたサイト（${hosts.length}）`}>
            {hosts.map((host, index) => {
              const permission = getSitePermission(state, profileId, host);
              return (
                <View key={host}>
                  <View style={styles.header}>
                    <Text style={[styles.host, { color: palette.text }]}>{host}</Text>
                    <Pressable
                      accessibilityLabel="削除"
                      hitSlop={8}
                      onPress={() => permissionActions.reset(profileId, host)}
                    >
                      <Symbol name="trash" size={14} color={palette.danger} fallback="T" />
                    </Pressable>
                  </View>
                  <View style={styles.chipRow}>
                    {KINDS.map((item) => {
                      const value = permission[item.kind];
                      const tint =
                        value === 'allow' ? palette.success : value === 'deny' ? palette.danger : palette.textTertiary;
                      return (
                        <Pressable
                          key={item.kind}
                          onPress={() => cycle(host, item.kind)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: palette.fill,
                              borderColor: value ? tint : palette.separator,
                            },
                          ]}
>
                          <Text style={{ color: value ? tint : palette.textSecondary, fontSize: FontSize.footnote }}>
                            {`${item.label} ${value === 'allow' ? '許可' : value === 'deny' ? '拒否' : '—'}`}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {index < hosts.length - 1 ? (
                    <View style={[styles.divider, { backgroundColor: palette.separator }]} />
                  ) : null}
                </View>
              );
            })}
          </RowGroup>
        )}

        <RowGroup
          title="リセット"
          footer="コンテンツブロッカーは WKContentRuleList を使って広告・トラッカーを遮断します。既知のトラッカードメインは Safari と同様に扱われます。"
        >
          <Row
            symbol="arrow.counterclockwise"
            label="すべてのサイト設定を消去"
            destructive
            isLast
            onPress={() => {
              haptics.warning();
              permissionActions.clearAll(profileId);
            }}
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
    gap: Spacing.two,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.two,
    paddingTop: Spacing.two,
  },
  host: {
    fontSize: FontSize.callout,
    fontWeight: '600',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
    padding: Spacing.two,
  },
  chip: {
    paddingHorizontal: Spacing.two,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: Spacing.two,
  },
  empty: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.seven,
    paddingHorizontal: Spacing.three,
  },
});
