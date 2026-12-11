import { Pressable, StyleSheet, Switch, Text, View, type ViewStyle } from 'react-native';

import { FontSize, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/theme/use-theme';
import { haptics } from './haptics';
import { Symbol, type SymbolName } from './symbol';

export function RowGroup({
  title,
  footer,
  children,
  style,
}: {
  title?: string;
  footer?: string;
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const { palette } = useTheme();
  return (
    <View style={[styles.group, style]}>
      {title ? (
        <Text style={[styles.groupTitle, { color: palette.textSecondary }]}>{title}</Text>
      ) : null}
      <View style={[styles.groupCard, { backgroundColor: palette.card, borderColor: palette.separator }]}>
        {children}
      </View>
      {footer ? (
        <Text style={[styles.groupFooter, { color: palette.textTertiary }]}>{footer}</Text>
      ) : null}
    </View>
  );
}

export function Row({
  label,
  detail,
  symbol,
  symbolColor,
  onPress,
  trailing,
  destructive,
  isFirst,
  isLast,
  disabled,
}: {
  label: string;
  detail?: string;
  symbol?: SymbolName;
  symbolColor?: string;
  onPress?: () => void;
  trailing?: React.ReactNode;
  destructive?: boolean;
  isFirst?: boolean;
  isLast?: boolean;
  disabled?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || !onPress}
      onPress={() => {
        haptics.tap();
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.row,
        isFirst ? styles.rowFirst : null,
        isLast ? styles.rowLast : null,
        {
          backgroundColor: pressed ? palette.fill : 'transparent',
          opacity: disabled ? 0.4 : 1,
        },
      ]}
>
      {symbol ? (
        <View
          style={[
            styles.symbolBox,
            { backgroundColor: symbolColor ?? palette.fill },
          ]}
>
          <Symbol name={symbol} size={15} color={destructive ? palette.danger : palette.text} fallback="•" />
        </View>
      ) : null}
      <View style={styles.rowText}>
        <Text
          numberOfLines={1}
          style={[styles.rowLabel, { color: destructive ? palette.danger : palette.text }]}
>
          {label}
        </Text>
        {detail ? (
          <Text numberOfLines={2} style={[styles.rowDetail, { color: palette.textSecondary }]}>
            {detail}
          </Text>
        ) : null}
      </View>
      {trailing ??
        (onPress ? (
          <Symbol name="chevron.right" size={13} color={palette.textTertiary} weight="bold" fallback="›" />
        ) : null)}
    </Pressable>
  );
}

export function RowSeparator({ inset = 0 }: { inset?: number }) {
  const { palette } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: palette.separator, marginLeft: inset }} />;
}

export function SwitchRow({
  label,
  detail,
  value,
  onValueChange,
  isFirst,
  isLast,
  disabled,
}: {
  label: string;
  detail?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  isFirst?: boolean;
  isLast?: boolean;
  disabled?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <View
      style={[
        styles.row,
        isFirst ? styles.rowFirst : null,
        isLast ? styles.rowLast : null,
        disabled ? { opacity: 0.45 } : null,
      ]}
>
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, { color: palette.text }]}>{label}</Text>
        {detail ? (
          <Text style={[styles.rowDetail, { color: palette.textSecondary }]}>{detail}</Text>
        ) : null}
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={(next) => {
          haptics.select();
          onValueChange(next);
        }}
        trackColor={{ true: '#34C759', false: palette.fillStrong }}
        ios_backgroundColor={palette.fillStrong}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    marginBottom: Spacing.five,
  },
  groupTitle: {
    fontSize: FontSize.footnote,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: Spacing.one,
    marginLeft: Spacing.half,
  },
  groupCard: {
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  groupFooter: {
    fontSize: FontSize.footnote,
    marginTop: Spacing.one,
    marginHorizontal: Spacing.half,
    lineHeight: 18,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 52,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  rowFirst: {
    borderTopLeftRadius: Radius.medium,
    borderTopRightRadius: Radius.medium,
  },
  rowLast: {
    borderBottomLeftRadius: Radius.medium,
    borderBottomRightRadius: Radius.medium,
  },
  symbolBox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
  },
  rowLabel: {
    fontSize: FontSize.body,
    fontWeight: '500',
  },
  rowDetail: {
    fontSize: FontSize.footnote,
    marginTop: 2,
  },
});
