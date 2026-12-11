import { StyleSheet, View } from 'react-native';

import { Symbol } from '@/components/ui/symbol';
import type { Profile } from '@/store/types';

export function ProfileAvatar({ profile, size = 44 }: { profile: Profile; size?: number }) {
  return (
    <View
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 3,
          backgroundColor: profile.color,
        },
      ]}
>
      <Symbol
        name={profile.symbol as never}
        size={size * 0.44}
        color="#FFFFFF"
        weight="semibold"
        fallback={profile.name.charAt(0)}
      />
      {profile.isPrivate ? (
        <View style={styles.badge}>
          <Symbol name="eye.slash.fill" size={9} color="#FFFFFF" fallback="P" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#3A3A3C',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
});
