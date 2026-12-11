import { Pressable, StyleSheet, View } from 'react-native';

import { Symbol, type SymbolName } from '@/components/ui/symbol';
import { Spacing } from '@/constants/theme';
import { engine } from '@/features/browser/engine';
import { newTab } from '@/features/browser/session';
import { appStore } from '@/store/store';
import { useTheme } from '@/theme/use-theme';

type Props = {
  tabId?: string;
  canGoBack: boolean;
  canGoForward: boolean;
  isLoading: boolean;
  onOpenBookmarks: () => void;
  onOpenFind: () => void;
  onOpenHome: () => void;
};

/** Compact navigation cluster mirroring Safari's toolbar. */
export function NavPad({
  tabId,
  canGoBack,
  canGoForward,
  isLoading,
  onOpenBookmarks,
  onOpenFind,
  onOpenHome,
}: Props) {
  const { palette } = useTheme();

  const item = (name: SymbolName, label: string, enabled: boolean, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={!enabled}
      onPress={onPress}
      style={styles.item}
    >
      <Symbol
        name={name}
        size={18}
        color={enabled ? palette.text : palette.textTertiary}
        fallback="•"
      />
    </Pressable>
  );

  return (
    <View style={styles.row}>
      {item('chevron.left', '戻る', Boolean(tabId) && canGoBack, () => tabId && engine.goBack(tabId))}
      {item('chevron.right', '進む', Boolean(tabId) && canGoForward, () => tabId && engine.goForward(tabId))}
      {item(
        isLoading ? 'xmark' : 'arrow.clockwise',
        isLoading ? '読み込みを中止' : '再読み込み',
        Boolean(tabId),
        () => {
          if (!tabId) {
            return;
          }
          if (isLoading) {
            engine.stop(tabId);
          } else {
            engine.reload(tabId);
          }
        },
      )}
      {item('text.magnifyingglass', 'ページ内検索', Boolean(tabId), onOpenFind)}
      {item('book', 'ブックマーク', true, onOpenBookmarks)}
      {item('plus', '新規タブ', true, () => {
        newTab(appStore.getState().activeProfileId, '');
      })}
      {item('house', 'ホーム', true, onOpenHome)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
  item: {
    width: 40,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
