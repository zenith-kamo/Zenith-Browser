import { StyleSheet, Text, View } from 'react-native';

import { FontSize, Spacing } from '@/constants/theme';
import { useTheme } from '@/theme/use-theme';
import { Symbol, type SymbolName } from './symbol';

export function EmptyState({
  symbol,
  title,
  message,
}: {
  symbol: SymbolName;
  title: string;
  message?: string;
}) {
  const { palette } = useTheme();
  return (
    <View style={styles.root}>
      <View style={[styles.circle, { backgroundColor: palette.fill }]}>
        <Symbol name={symbol} size={26} color={palette.textTertiary} fallback="·" />
      </View>
      <Text style={[styles.title, { color: palette.text }]}>{title}</Text>
      {message ? (
        <Text style={[styles.message, { color: palette.textSecondary }]}>{message}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.seven,
    paddingHorizontal: Spacing.five,
    gap: Spacing.two,
  },
  circle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: FontSize.headline,
    fontWeight: '600',
    textAlign: 'center',
  },
  message: {
    fontSize: FontSize.callout,
    textAlign: 'center',
    lineHeight: 20,
  },
});
