import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { engine } from '@/features/browser/engine';
import { navigate } from '@/features/browser/session';
import { EmptyState } from '@/components/ui/empty-state';
import { haptics } from '@/components/ui/haptics';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Row, RowGroup } from '@/components/ui/rows';
import { Symbol } from '@/components/ui/symbol';
import { FontSize, Radius, Spacing } from '@/constants/theme';
import { titleFromUrl } from '@/lib/format';
import { analyzeUrl, prettyUrl } from '@/lib/url';
import { useRuntimeState } from '@/store/runtime';
import { useAppState } from '@/store/store';
import { getActiveTab, getSettings } from '@/store/selectors';
import { toCertificateInfo, type CertificateInfo } from '@/features/browser/types';
import { useTheme } from '@/theme/use-theme';


export function FindBar({ tabId }: { tabId: string }) {
  const { palette } = useTheme();
  const runtime = useRuntimeState();
  const [query, setQuery] = useState(runtime.findQuery);
  const [found, setFound] = useState<boolean | null>(null);

  useEffect(() => {
    engine.clearFind(tabId);
  }, [tabId]);

  const search = async (text: string, backwards = false) => {
    if (!text) {
      engine.clearFind(tabId);
      setFound(null);
      return;
    }
    try {
      const result = await engine.find(tabId, text, false, backwards);
      setFound(result.found);
    } catch {
      setFound(false);
    }
  };

  return (
    <View style={[styles.findBar, { backgroundColor: palette.card, borderColor: palette.separator }]}>
      <Symbol name="magnifyingglass" size={16} color={palette.textSecondary} fallback="?" />
      <TextInput
        value={query}
        autoFocus
        placeholder="ページ内を検索"
        placeholderTextColor={palette.textTertiary}
        returnKeyType="search"
        onChangeText={(text) => {
          setQuery(text);
          void search(text);
        }}
        style={[styles.findInput, { color: palette.text }]}
      />
      {found === false ? (
        <Text style={{ color: palette.danger, fontSize: FontSize.footnote }}>見つかりません</Text>
      ) : found ? (
        <Text style={{ color: palette.success, fontSize: FontSize.footnote }}>一致</Text>
      ) : null}
      <PressableScale
        accessibilityLabel="前へ"
        onPress={() => {
          haptics.tap();
          void search(query, true);
        }}
        style={styles.findButton}
      >
        <Symbol name="chevron.up" size={15} color={palette.text} weight="bold" fallback="^" />
      </PressableScale>
      <PressableScale
        accessibilityLabel="次へ"
        onPress={() => {
          haptics.tap();
          void search(query);
        }}
        style={styles.findButton}
      >
        <Symbol name="chevron.down" size={15} color={palette.text} weight="bold" fallback="v" />
      </PressableScale>
      <PressableScale
        accessibilityLabel="検索を閉じる"
        onPress={() => {
          haptics.tap();
          engine.clearFind(tabId);
          router.back();
        }}
        style={styles.findButton}
      >
        <Symbol name="xmark" size={15} color={palette.textSecondary} weight="bold" fallback="x" />
      </PressableScale>
    </View>
  );
}

export function SecurityPanel({ host }: { host: string }) {
  const { palette } = useTheme();
  const state = useAppState();
  const tab = getActiveTab(state);
  const runtime = useRuntimeState();
  const live = tab ? runtime.tabState[tab.id] : undefined;
  const [info, setInfo] = useState<CertificateInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    engine
      .certificate(host)
      .then((native) => {
        if (!cancelled) {
          setInfo(toCertificateInfo(native));
          setError(null);
        }
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setInfo(null);
          setError(reason instanceof Error ? reason.message : '接続情報を取得できませんでした');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [host]);

  const safety = live?.url ? analyzeUrl(live.url) : null;

  return (
    <ScrollView contentContainerStyle={styles.panelContent}>
      <RowGroup title="接続">
        <Row label="ホスト" detail={host} />
        <Row label="HTTPS" detail={live?.secure ? '接続は暗号化されています' : '暗号化されていません'} />
        {info ? (
          <>
            <Row label={info.tlsVersion || 'TLS'} detail={`暗号化方式: ${info.cipher || '—'}`} />
            <Row label="証明書の状態" detail={info.trusted ? '信頼済み' : '検証できませんでした'} />
            <Row label="発行元" detail={info.issuer || '—'} />
            <Row label="有効期間" detail={`${info.validFrom || '—'} 〜 ${info.validTo || '—'}`} />
          </>
        ) : error ? (
          <Row label="接続情報" detail={error} />
        ) : (
          <Row label="接続情報" trailing={<ActivityIndicator />} />
        )}
      </RowGroup>
      {safety && safety.reasons.length > 0 ? (
        <RowGroup title="安全性" footer="サイト運営者ではなく通信の状態に基づく判定です。">
          {safety.reasons.map((reason, index) => (
            <Row key={reason} label={`注意 ${index + 1}`} detail={reason} />
          ))}
        </RowGroup>
      ) : null}
      <Text style={[styles.note, { color: palette.textTertiary }]}>
        この画面の情報は現在の通信内容から取得しています。証明書の検証に失敗した場合でも、サイトを表示するために接続が続行されることがあります。
      </Text>
    </ScrollView>
  );
}

export function ReaderModeView() {
  const { palette } = useTheme();
  const state = useAppState();
  const target = useRuntimeState().readerTarget;
  const tab = getActiveTab(state);
  const settings = getSettings(state);
  const insets = useSafeAreaInsets();
  const [entry, setEntry] = useState<{
    title: string;
    byline: string;
    paragraphs: { tag: string; text: string }[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [fontSize, setFontSize] = useState(settings.readerFontSize);

  useEffect(() => {
    const tabId = target?.tabId ?? tab?.id;
    if (!tabId) {
      queueMicrotask(() => {
        setError('タブが見つかりません');
        setLoading(false);
      });
      return;
    }
    engine
      .readerArticle(tabId)
      .then((article) => {
        setLoading(false);
        if (!article || article.paragraphs.length === 0) {
          setError('このページから本文を抽出できませんでした。');
        } else {
          setEntry({
            title: article.title || target?.title || titleFromUrl(article.url || ''),
            byline: article.byline,
            paragraphs: article.paragraphs,
          });
        }
      })
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : '本文を抽出できませんでした'),
      )
      .finally(() => setLoading(false));
  }, [target?.tabId, target?.title, tab?.id]);

  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.readerToolbar, { borderColor: palette.separator }]}>
        <PressableScale
          accessibilityLabel="文字を小さく"
          onPress={() => setFontSize((size) => Math.max(14, size - 2))}
          style={[styles.readerButton, { backgroundColor: palette.fill }]}
        >
          <Symbol name="textformat.size.smaller" size={16} color={palette.text} fallback="A-" />
        </PressableScale>
        <Text style={[styles.readerSizeLabel, { color: palette.textSecondary }]}>{fontSize}pt</Text>
        <PressableScale
          accessibilityLabel="文字を大きく"
          onPress={() => setFontSize((size) => Math.min(30, size + 2))}
          style={[styles.readerButton, { backgroundColor: palette.fill }]}
        >
          <Symbol name="textformat.size.larger" size={16} color={palette.text} fallback="A+" />
        </PressableScale>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + Spacing.six }}>
        {loading ? (
          <ActivityIndicator style={{ marginTop: Spacing.seven }} />
        ) : error ? (
          <EmptyState symbol="doc.text" title="リーダーモードを表示できません" message={error} />
        ) : entry ? (
          <View style={styles.readerBody}>
            <Text style={[styles.readerTitle, { color: palette.text }]}>{entry.title}</Text>
            {entry.byline ? (
              <Text style={[styles.readerByline, { color: palette.textSecondary }]}>{entry.byline}</Text>
            ) : null}
            {entry.paragraphs.map((paragraph, index) =>
              paragraph.tag.startsWith('h') ? (
                <Text
                  key={`h-${index}`}
                  style={[styles.readerHeading, { color: palette.text, fontSize: fontSize + 4 }]}
>
                  {paragraph.text}
                </Text>
              ) : (
                <Text
                  key={`p-${index}`}
                  style={[styles.readerParagraph, { color: palette.text, fontSize, lineHeight: fontSize * 1.7 }]}
>
                  {paragraph.text}
                </Text>
              ),
            )}
            <Text style={[styles.readerFootnote, { color: palette.textTertiary }]}>
              本文はページから抽出しました。レイアウトは元のサイトと異なります。
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

export function SourceView() {
  const { palette } = useTheme();
  const tab = getActiveTab(useAppState());
  const [html, setHtml] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tab) {
      return;
    }
    engine
      .pageSource(tab.id)
      .then((result) => setHtml(result.html))
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : 'ソースを取得できませんでした'),
      );
  }, [tab]);

  if (error) {
    return <EmptyState symbol="chevron.left.forwardslash.chevron.right" title="ソースを表示できません" message={error} />;
  }

  return (
    <ScrollView horizontal contentContainerStyle={{ flexGrow: 1 }}>
      <ScrollView contentContainerStyle={{ padding: Spacing.three }}>
        <Text
          selectable
          style={[styles.source, { color: palette.textSecondary }]}
>
          {html.slice(0, 220_000)}
        </Text>
      </ScrollView>
    </ScrollView>
  );
}

export function TranslationPanel({ url, title }: { url: string; title: string }) {
  const { palette } = useTheme();
  const state = useAppState();

  return (
    <View style={{ padding: Spacing.three }}>
      <RowGroup
        title="翻訳"
        footer="WKWebView には Safari の翻訳機能がありません。翻訳サービスにページのアドレスを渡す方式で代替します。"
      >
        <Row
          symbol="character.bubble"
          label="日本語に翻訳して開く"
          detail="Google 翻訳を新しいタブで開きます"
          onPress={() => {
            haptics.tap();
            if (!url) {
              return;
            }
            const target = `https://translate.google.com/translate?sl=auto&tl=ja&u=${encodeURIComponent(url)}`;
            const tabId = state.activeTabByProfile[state.activeProfileId];
            if (tabId) {
              navigate(tabId, target);
              router.back();
            }
          }}
        />
      </RowGroup>
      <Text style={{ color: palette.textTertiary, fontSize: FontSize.footnote, lineHeight: 18 }}>
        ページの内容そのものは翻訳サービスのサーバーに送信されます。機密情報を含むページでは使用しないでください。{title ? `（${title}）` : ''}
      </Text>
      <Text style={{ color: palette.textTertiary, fontSize: FontSize.footnote, marginTop: Spacing.two }}>
        {prettyUrl(url)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  findBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
  },
  findInput: {
    flex: 1,
    fontSize: FontSize.body,
    minHeight: 34,
  },
  findButton: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panelContent: {
    padding: Spacing.three,
    paddingBottom: Spacing.six,
  },
  note: {
    fontSize: FontSize.footnote,
    lineHeight: 19,
  },
  readerToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  readerButton: {
    width: 36,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  readerSizeLabel: {
    fontSize: FontSize.footnote,
    fontWeight: '600',
  },
  readerBody: {
    paddingHorizontal: Spacing.five,
    paddingTop: Spacing.four,
    gap: Spacing.three,
  },
  readerTitle: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  readerByline: {
    fontSize: FontSize.footnote,
  },
  readerHeading: {
    fontWeight: '700',
    marginTop: Spacing.three,
  },
  readerParagraph: {
    letterSpacing: 0.1,
  },
  readerFootnote: {
    fontSize: FontSize.footnote,
    marginTop: Spacing.five,
    lineHeight: 18,
  },
  source: {
    fontFamily: 'Menlo',
    fontSize: 11,
    lineHeight: 16,
  },
});
