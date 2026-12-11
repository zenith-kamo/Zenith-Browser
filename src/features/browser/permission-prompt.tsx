import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { haptics } from '@/components/ui/haptics';
import { Symbol } from '@/components/ui/symbol';
import { FontSize, Radius, Spacing } from '@/constants/theme';
import { engine } from '@/features/browser/engine';
import { permissionActions } from '@/store/actions';
import { runtimeStore, useRuntimeState } from '@/store/runtime';
import { useAppState } from '@/store/store';
import { useTheme } from '@/theme/use-theme';

const labels = {
  camera: { title: 'カメラ', body: 'カメラを使用して写真や動画を撮影します。' },
  microphone: { title: 'マイク', body: 'マイクを使用して音声を録音します。' },
} as const;

/** Acts as the WebKit permission gate: nothing is granted until the user says so. */
export function PermissionPromptSheet() {
  const { palette } = useTheme();
  const runtime = useRuntimeState();
  const state = useAppState();
  const prompt = runtime.permissionPrompt;

  if (!prompt) {
    return null;
  }

  const label = labels[prompt.kind];

  const decide = (allow: boolean, remember: boolean) => {
    if (allow) {
      haptics.success();
    } else {
      haptics.warning();
    }
    engine.respondToPermission(prompt.requestId, allow);
    if (remember) {
      permissionActions.set(state.activeProfileId, prompt.host, prompt.kind, allow ? 'allow' : 'deny');
    }
    runtimeStore.set({ permissionPrompt: null });
  };

  const button = (title: string, onPress: () => void, primary?: boolean) => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: primary ? palette.accent : palette.fill,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
>
      <Text style={[styles.buttonText, { color: primary ? '#FFFFFF' : palette.text }]}>{title}</Text>
    </Pressable>
  );

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => decide(false, false)}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: palette.card }]}>
          <View style={[styles.iconWrap, { backgroundColor: palette.fill }]}>
            <Symbol
              name={prompt.kind === 'camera' ? 'camera' : 'mic'}
              size={24}
              color={palette.accent}
              fallback="•"
            />
          </View>
          <Text style={[styles.title, { color: palette.text }]}>
            {`「${prompt.host}」が${label.title}の使用を求めています`}
          </Text>
          <Text style={[styles.body, { color: palette.textSecondary }]}>{label.body}</Text>
          {button('このサイトでは許可', () => decide(true, true), true)}
          {button('今回のみ許可', () => decide(true, false))}
          {button('許可しない', () => decide(false, true))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.five,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: Radius.large,
    padding: Spacing.four,
    gap: Spacing.two,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: Spacing.one,
  },
  title: {
    fontSize: FontSize.headline,
    fontWeight: '700',
    textAlign: 'center',
  },
  body: {
    fontSize: FontSize.callout,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: Spacing.two,
  },
  button: {
    height: 46,
    borderRadius: Radius.medium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: FontSize.body,
    fontWeight: '600',
  },
});
