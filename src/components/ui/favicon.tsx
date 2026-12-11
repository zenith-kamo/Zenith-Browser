import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { Radius } from '@/constants/theme';
import { displayHost } from '@/lib/url';
import { useTheme } from '@/theme/use-theme';
import { Symbol } from './symbol';

type Props = {
  url: string;
  faviconUrl?: string;
  size?: number;
  radius?: number;
};

export function Favicon({ url, faviconUrl, size = 26, radius = 7 }: Props) {
  const { palette } = useTheme();
  const host = displayHost(url);
  const letter = host.replace(/^www\./, '').charAt(0).toUpperCase();

  return (
    <View
      style={[
        styles.frame,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: palette.fill,
        },
      ]}
>
      {faviconUrl ? (
        <Image
          source={{ uri: faviconUrl }}
          style={{ width: size * 0.62, height: size * 0.62, borderRadius: radius * 0.5 }}
          contentFit="contain"
          transition={120}
        />
      ) : letter ? (
        <Text style={{ fontSize: size * 0.44, fontWeight: '700', color: palette.textSecondary }}>
          {letter}
        </Text>
      ) : (
        <Symbol name="globe" size={size * 0.5} color={palette.textTertiary} fallback="g" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: Radius.small,
  },
});
