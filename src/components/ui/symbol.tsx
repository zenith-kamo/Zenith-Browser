import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { Platform, Text } from 'react-native';

export type SymbolName = SymbolViewProps['name'];

type Props = {
  name: SymbolName;
  size?: number;
  color?: string;
  weight?: 'regular' | 'medium' | 'semibold' | 'bold';
  fallback?: string;
};

/** SF Symbols on iOS; a short text glyph keeps other platforms readable. */
export function Symbol({ name, size = 20, color, weight = 'semibold', fallback }: Props) {
  if (Platform.OS !== 'ios') {
    return <Text style={{ fontSize: size * 0.8, color }}>{fallback ?? '•'}</Text>;
  }
  return (
    <SymbolView
      name={name}
      size={size}
      tintColor={color}
      weight={weight}
      resizeMode="scaleAspectFit"
      fallback={
        <Text style={{ fontSize: size * 0.8, color }}>{fallback ?? '•'}</Text>
      }
    />
  );
}
