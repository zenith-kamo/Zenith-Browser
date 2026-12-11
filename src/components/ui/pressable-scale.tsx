import { useCallback, useState } from 'react';
import { Animated, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

type Props = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  /** Scale applied while pressed, SwiftUI-like. */
  pressedScale?: number;
  dimOnPress?: boolean;
  children: React.ReactNode;
};

/**
 * Pressable with a spring-driven scale, mimicking SwiftUI's button press feel.
 * The animated value lives in state (not a ref) so it can be read while rendering.
 */
export function PressableScale({
  style,
  pressedScale = 0.94,
  dimOnPress = false,
  onPressIn,
  onPressOut,
  children,
  ...rest
}: Props) {
  const [value] = useState(() => new Animated.Value(1));

  const animate = useCallback(
    (to: number) => {
      Animated.spring(value, {
        toValue: to,
        useNativeDriver: true,
        speed: 40,
        bounciness: 4,
      }).start();
    },
    [value],
  );

  return (
    <Pressable
      {...rest}
      onPressIn={(event) => {
        animate(pressedScale);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        animate(1);
        onPressOut?.(event);
      }}
    >
      <Animated.View
        style={[
          style,
          {
            transform: [{ scale: value }],
            opacity: dimOnPress ? 0.9 : 1,
          },
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}
