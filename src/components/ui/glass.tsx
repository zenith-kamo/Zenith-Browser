import { GlassView, isGlassEffectAPIAvailable } from 'expo-glass-effect';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme/use-theme';

const glassAvailable = Platform.OS === 'ios' && isGlassEffectAPIAvailable();

type Props = {
  children: React.ReactNode;
  style?: ViewStyle | ViewStyle[];
  radius?: number;
  tintColor?: string;
};

/**
 * Liquid Glass on iOS 26+, and a translucent solid surface elsewhere. Both keep
 * text legible over page content so the chrome never disappears.
 */
export function GlassSurface({ children, style, radius = 24, tintColor }: Props) {
  const { palette, isDark } = useTheme();
  const fallback = isDark ? 'rgba(24,26,31,0.90)' : 'rgba(250,249,246,0.92)'

  if (glassAvailable) {
    return (
      <GlassView
        glassEffectStyle="regular"
        tintColor={tintColor}
        style={[{ borderRadius: radius, overflow: 'hidden' }, style]}
      >
        {children}
      </GlassView>
    );
  }

  return (
    <View
      style={[
        {
          borderRadius: radius,
          overflow: 'hidden',
          backgroundColor: fallback,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: palette.separator,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export { glassAvailable };
