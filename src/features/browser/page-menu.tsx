import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptics } from '@/components/ui/haptics';
import { Symbol, type SymbolName } from '@/components/ui/symbol';
import { FontSize, Radius, Spacing } from '@/constants/theme';
import { engine } from '@/features/browser/engine';
import { navigate } from '@/features/browser/session';
import { displayHost } from '@/lib/url';
import { bookmarkActions, profileActions } from '@/store/actions';
import { runtimeStore } from '@/store/runtime';
import { getActiveTab, getSettings, isBookmarked } from '@/store/selectors';
import { useAppState } from '@/store/store';
import { useTheme } from '@/theme/use-theme';

function markupText(title: string, url: string): string {
  return '【' + title + '】\n' + url;
}

function safeFilename(title: string): string {
  const cleaned = title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 60);
  return (cleaned || 'page') + '.pdf';
}

type Props = {
  visible: boolean;
  onClose: () => void;
};

export function PageMenu({ visible, onClose }: Props) {
  const { palette } = useTheme();
  const state = useAppState();
  const insets = useSafeAreaInsets();
  const profileId = state.activeProfileId;
  const tab = getActiveTab(state, profileId);
  const settings = getSettings(state, profileId);
  const url = tab?.url ?? '';
  const title = tab?.title ?? displayHost(url);
  const bookmarked = tab ? isBookmarked(state, profileId, url) : false;
  const canAct = Boolean(tab && url && url !== 'about:blank');

  const run = (action: () => void) => {
    haptics.tap();
    onClose();
    setTimeout(action, 180);
  };

  const toast = (message: string) => runtimeStore.pushToast(message, 'success');

  const items: { label: string; symbol: SymbolName; disabled?: boolean; run: () => void }[] = [
    {
      label: bookmarked ? 'ブックマークを削除' : 'ブックマークに追加',
      symbol: bookmarked ? 'bookmark.slash' : 'bookmark',
      disabled: !canAct,
      run: () => {
        const added = bookmarkActions.toggle(profileId, { url, title });
        toast(added ? 'ブックマークに追加しました' : 'ブックマークを削除しました');
      },
    },
    {
      label: 'リンクをコピー',
      symbol: 'link',
      disabled: !canAct,
      run: () => {
        void Clipboard.setStringAsync(url);
        toast('リンクをコピーしました');
      },
    },
    {
      label: 'ページを共有',
      symbol: 'square.and.arrow.up',
      disabled: !tab,
      run: () => {
        void engine.shareURL(url, title);
      },
    },
    {
      label: 'ページ内を検索',
      symbol: 'text.magnifyingglass',
      disabled: !canAct,
      run: () => runtimeStore.setSheet('find'),
    },
    {
      label: 'デスクトップ用サイトを要求',
      symbol: 'desktopcomputer',
      disabled: !tab,
      run: () => {
        const next = !settings.desktopMode;
        if (tab) {
          engine.setDesktopMode(tab.id, next);
        }
        profileActions.updateSettings(profileId, { desktopMode: next });
        toast(next ? 'デスクトップ版で読み込みます' : 'モバイル版で読み込みます');
        if (tab) {
          engine.reload(tab.id);
        }
      },
    },
    {
      label: 'リーダーモード',
      symbol: 'doc.plaintext',
      disabled: !canAct,
      run: () => {
        if (tab) {
          runtimeStore.set({ readerTarget: { tabId: tab.id, url, title } });
        }
        router.push('/reader');
      },
    },
    {
      label: 'ページのソース',
      symbol: 'chevron.left.forwardslash.chevron.right',
      disabled: !canAct,
      run: () => runtimeStore.setSheet('source'),
    },
    {
      label: '接続情報を表示',
      symbol: 'lock.shield',
      disabled: !canAct,
      run: () => runtimeStore.set({ securityHost: displayHost(url) }),
    },
    {
      label: 'PDFを作成して保存',
      symbol: 'doc.richtext',
      disabled: !canAct,
      run: () => {
        if (!tab) {
          return;
        }
        engine
          .createPDF(tab.id, safeFilename(title))
          .then((pdf) => {
            toast('PDFを保存しました');
            void engine.shareFile(pdf.path);
          })
          .catch(() => toast('PDFを作成できませんでした'));
      },
    },
    {
      label: 'スクリーンショットを保存',
      symbol: 'camera',
      disabled: !canAct,
      run: () => {
        if (!tab) {
          return;
        }
        engine
          .screenshot(tab.id)
          .then((path) => {
            toast('スクリーンショットを保存しました');
            void engine.shareFile(path);
          })
          .catch(() => toast('スクリーンショットを保存できませんでした'));
      },
    },
    {
      label: 'Safariで開く',
      symbol: 'safari',
      disabled: !canAct,
      run: () => {
        void engine.openInSafari(url);
      },
    },
    {
      label: '翻訳して開く',
      symbol: 'character.bubble',
      disabled: !canAct,
      run: () => {
        const target = `https://translate.google.com/translate?sl=auto&tl=ja&u=${encodeURIComponent(url)}`;
        if (tab) {
          navigate(tab.id, target);
        }
      },
    },
    {
      label: 'リンクをマークアップして共有',
      symbol: 'highlighter',
      disabled: !canAct,
      run: () => {
        void engine.shareText(markupText(title, url));
      },
    },
  ];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <View />
      </Pressable>
      <View
        style={[
          styles.sheetCard,
          {
            backgroundColor: palette.card,
            paddingBottom: insets.bottom + Spacing.three,
          },
        ]}
>
        <View style={styles.grabber} />
        <Text style={[styles.headerTitle, { color: palette.textSecondary }]}>ページオプション</Text>
        <ScrollView style={{ maxHeight: 460 }}>
          {items.map((item) => (
            <Pressable
              key={item.label}
              disabled={item.disabled}
              onPress={() => run(item.run)}
              style={({ pressed }) => [
                styles.item,
                {
                  backgroundColor: pressed ? palette.fill : 'transparent',
                  opacity: item.disabled ? 0.35 : 1,
                },
              ]}
>
              <Symbol name={item.symbol} size={19} color={palette.text} fallback="•" />
              <Text style={[styles.itemLabel, { color: palette.text }]}>{item.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheetCard: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: Radius.large,
    paddingTop: Spacing.two,
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(120,120,128,0.4)',
    marginBottom: Spacing.two,
  },
  headerTitle: {
    fontSize: FontSize.footnote,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: Spacing.two,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    minHeight: 46,
  },
  itemLabel: {
    fontSize: FontSize.body,
    fontWeight: '500',
  },
});
