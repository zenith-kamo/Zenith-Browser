import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FontSize, Radius, Spacing } from '@/constants/theme';
import { useChromeLayout } from '@/theme/use-layout';
import { runtimeStore, useRuntimeState } from '@/store/runtime';

const toneColors = {
  info: '#3A3A3C',
  success: '#1F8A4C',
  warning: '#B26B00',
  danger: '#C0392B',
} as const;

export function Toasts() {
  const runtime = useRuntimeState();
  const layout = useChromeLayout();
  const insets = useSafeAreaInsets();

  if (runtime.toasts.length === 0) {
    return null;
  }

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.root,
        layout.kind === 'tablet'
          ? { top: insets.top + layout.deckHeight + Spacing.three }
          : { top: insets.top + Spacing.three },
      ]}
>
      {runtime.toasts.map((toast) => (
        <Pressable
          key={toast.id}
          onPress={() => runtimeStore.dismissToast(toast.id)}
          style={[styles.toast, { backgroundColor: toneColors[toast.tone] }]}
>
          <Text style={styles.text}>{toast.message}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    left: Spacing.four,
    right: Spacing.four,
    alignItems: 'center',
    gap: Spacing.one,
  },
  toast: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.medium,
    maxWidth: 420,
    shadowColor: '#000000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  text: {
    color: '#FFFFFF',
    fontSize: FontSize.footnote,
    fontWeight: '600',
    textAlign: 'center',
  },
});
