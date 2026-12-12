import { StyleSheet, Text, View } from 'react-native';

import { haptics } from '@/components/ui/haptics';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Symbol } from '@/components/ui/symbol';
import { FontSize, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/theme/use-theme';

type Props = {
  top: number;
  onRetry: () => void;
  onRetryWithoutBlocking: () => void;
  onDismiss: () => void;
};

/**
 * Shown only when the page stopped loading and nothing is painted. It is a real offer,
 * not a decoration: both buttons perform the action they describe.
 */
export function StallBanner({ top, onRetry, onRetryWithoutBlocking, onDismiss }: Props) {
  const { palette } = useTheme();
  return (
    <View style={[styles.wrap, { top }]} pointerEvents="box-none">
      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.separator }]}>
        <View style={styles.header}>
          <Symbol name="exclamationmark.circle" size={16} color={palette.warning} fallback="!" />
          <Text style={[styles.title, { color: palette.text }]}>ページが表示されません</Text>
          <PressableScale accessibilityLabel="閉じる" onPress={onDismiss} style={styles.close}>
            <Symbol name="xmark" size={12} color={palette.textTertiary} weight="bold" fallback="x" />
          </PressableScale>
        </View>
        <Text style={[styles.body, { color: palette.textSecondary }]}>
          読み込みが止まったまま何も描画されていません。
        </Text>
        <View style={styles.actions}>
          <PressableScale
            accessibilityRole="button"
            onPress={() => {
              haptics.tap();
              onRetry();
            }}
            style={[styles.button, { backgroundColor: palette.accent }]}
          >
            <Text style={[styles.buttonLabel, { color: '#FFFFFF' }]}>再読み込み</Text>
          </PressableScale>
          <PressableScale
            accessibilityRole="button"
            onPress={() => {
              haptics.tap();
              onRetryWithoutBlocking();
            }}
            style={[styles.button, { backgroundColor: palette.fill }]}
          >
            <Text style={[styles.buttonLabel, { color: palette.text }]}>ブロッカーをオフにして再試行</Text>
          </PressableScale>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: Spacing.two,
    right: Spacing.two,
  },
  card: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  title: {
    fontSize: FontSize.callout,
    fontWeight: '700',
  },
  close: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    fontSize: FontSize.footnote,
    lineHeight: 18,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
    flexWrap: 'wrap',
  },
  button: {
    minHeight: 36,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.small + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLabel: {
    fontSize: FontSize.footnote,
    fontWeight: '600',
  },
});
