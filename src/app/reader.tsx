import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Symbol } from '@/components/ui/symbol';
import { FontSize, Spacing } from '@/constants/theme';
import { ReaderModeView } from '@/features/browser/sheets';
import { useTheme } from '@/theme/use-theme';

export default function ReaderScreen() {
  const { palette } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: palette.background }}>
      <View style={[styles.nav, { borderColor: palette.separator }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="閉じる" onPress={() => router.back()} hitSlop={8} style={styles.button}>
          <Symbol name="xmark" size={16} color={palette.text} weight="semibold" fallback="×" />
          <Text style={{ color: palette.text, fontSize: FontSize.body, fontWeight: '600' }}>閉じる</Text>
        </Pressable>
        <Text style={[styles.title, { color: palette.textSecondary }]}>リーダー</Text>
        <View style={styles.button} />
      </View>
      <ReaderModeView />
    </View>
  );
}

const styles = StyleSheet.create({
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minWidth: 72,
    height: 36,
  },
  title: {
    fontSize: FontSize.callout,
    fontWeight: '600',
  },
});
