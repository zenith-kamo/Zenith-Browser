import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FontSize, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/theme/use-theme';
import { haptics } from './haptics';
import { Symbol } from './symbol';

type Props = {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  /** Rendered on the trailing edge of the navigation bar. */
  trailing?: React.ReactNode;
  onBack?: () => void;
};

export function ScreenContainer({ title, subtitle, children, trailing, onBack }: Props) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  return (
    <View style={[styles.root, { backgroundColor: palette.background }]}>
      <View style={[styles.navBar, { paddingTop: insets.top + Spacing.half }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="戻る"
          hitSlop={8}
          onPress={() => {
            haptics.tap();
            if (onBack) {
              onBack();
            } else if (router.canGoBack()) {
              router.back();
            }
          }}
          style={({ pressed }) => [
            styles.backButton,
            {
              backgroundColor: pressed ? palette.fillStrong : palette.fill,
            },
          ]}
>
          <Symbol name="chevron.left" size={17} color={palette.text} weight="bold" fallback="‹" />
          <Text style={[styles.backLabel, { color: palette.text }]}>戻る</Text>
        </Pressable>
        <View style={styles.navText}>
          <Text numberOfLines={1} style={[styles.title, { color: palette.text }]}>
            {title}
          </Text>
          {subtitle ? (
            <Text numberOfLines={1} style={[styles.subtitle, { color: palette.textSecondary }]}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        <View style={styles.trailing}>{trailing}</View>
      </View>
      <View style={styles.body}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  navBar: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.two,
    gap: Spacing.two,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingRight: Spacing.one,
    paddingLeft: Spacing.half,
    height: 32,
    borderRadius: Radius.pill,
  },
  backLabel: {
    fontSize: FontSize.callout,
    fontWeight: '600',
  },
  navText: {
    paddingHorizontal: Spacing.half,
  },
  title: {
    fontSize: FontSize.largeTitle,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  subtitle: {
    fontSize: FontSize.footnote,
    marginTop: 2,
  },
  trailing: {
    position: 'absolute',
    right: Spacing.three,
    bottom: Spacing.two + 2,
  },
  body: {
    flex: 1,
  },
});
