import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Favicon } from '@/components/ui/favicon';
import { haptics } from '@/components/ui/haptics';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Row, RowGroup } from '@/components/ui/rows';
import { Symbol } from '@/components/ui/symbol';
import { FontSize, Radius, Spacing } from '@/constants/theme';
import { navigate } from '@/features/browser/session';
import { displayHost } from '@/lib/url';
import {
  getBookmarks,
  getMostVisited,
  getProfile,
  getRecentHistory,
} from '@/store/selectors';
import { useRuntimeState } from '@/store/runtime';
import { useAppState } from '@/store/store';
import { useTheme } from '@/theme/use-theme';

const FAVORITES = [
  { title: 'Apple', url: 'https://www.apple.com/jp/', tint: '#1C1C1E' },
  { title: 'Wikipedia', url: 'https://ja.wikipedia.org/', tint: '#54595D' },
  { title: 'GitHub', url: 'https://github.com/', tint: '#24292F' },
  { title: 'NHK', url: 'https://www3.nhk.or.jp/news/', tint: '#1F5FA9' },
  { title: 'YouTube', url: 'https://m.youtube.com/', tint: '#FF0033' },
  { title: 'はてな', url: 'https://b.hatena.ne.jp/', tint: '#2C6BD3' },
] as const;

export function StartPage({
  tabId,
  topInset,
  bottomInset,
  title,
}: {
  tabId?: string;
  topInset: number;
  bottomInset: number;
  /** Overrides the headline, e.g. to explain why a page is not on screen. */
  title?: string;
}) {
  const { palette } = useTheme();
  const state = useAppState();
  const runtime = useRuntimeState();
  const profileId = state.activeProfileId;
  const profile = getProfile(state, profileId);
  const bookmarks = getBookmarks(state, profileId).slice(0, 6);
  const frequent = getMostVisited(state, profileId, 6);
  const recent = getRecentHistory(state, profileId, 5);
  const lastVisited = runtime.lastVisitedByProfile[profileId];

  const open = (url: string) => {
    if (!tabId) {
      return;
    }
    haptics.tap();
    navigate(tabId, url);
  };

  const section = (title: string, children: React.ReactNode) => (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>{title}</Text>
      {children}
    </View>
  );

  return (
    <ScrollView
      style={{ backgroundColor: palette.background }}
      contentContainerStyle={{
        paddingTop: topInset + Spacing.three,
        paddingBottom: bottomInset + Spacing.six,
        paddingHorizontal: Spacing.four,
      }}
      keyboardShouldPersistTaps="handled"
>
      <View style={styles.header}>
        <View
          style={[
            styles.profileChip,
            { backgroundColor: profile?.color ?? palette.accent },
          ]}
>
          <Symbol name={(profile?.symbol ?? 'person.crop.circle') as never} size={15} color="#FFFFFF" fallback="•" />
        </View>
        <Text style={[styles.greeting, { color: palette.text }]}>
          {profile?.name ?? 'ブラウズ'}
        </Text>
      </View>

      <Text style={[styles.headline, { color: palette.text }]}>
        {title ?? (profile?.isPrivate ? 'プライベートブラウズ' : 'Webをひらく')}
      </Text>

      {lastVisited ? (
        <Pressable
          onPress={() => open(lastVisited)}
          style={[styles.continueCard, { backgroundColor: palette.card, borderColor: palette.separator }]}
>
          <View style={styles.continueText}>
            <Text style={[styles.continueLabel, { color: palette.textTertiary }]}>前回の続きから</Text>
            <Text numberOfLines={1} style={[styles.continueUrl, { color: palette.text }]}>
              {displayHost(lastVisited) || lastVisited}
            </Text>
          </View>
          <Symbol name="arrow.right.circle.fill" size={22} color={palette.accent} fallback="→" />
        </Pressable>
      ) : null}

      {section(
        'お気に入り',
        <View style={styles.grid}>
          {FAVORITES.map((site) => (
            <PressableScale
              key={site.url}
              onPress={() => open(site.url)}
              style={[styles.tile, { backgroundColor: palette.card, borderColor: palette.separator }]}
>
              <View style={[styles.tileDot, { backgroundColor: site.tint }]} />
              <Text numberOfLines={1} style={[styles.tileLabel, { color: palette.text }]}>
                {site.title}
              </Text>
            </PressableScale>
          ))}
        </View>,
      )}

      {frequent.length > 0
        ? section(
            'よく見るページ',
            <RowGroup>
              {frequent.map((entry, index) => (
                <Row
                  key={entry.url}
                  label={entry.title || displayHost(entry.url)}
                  detail={displayHost(entry.url)}
                  isFirst={index === 0}
                  isLast={index === frequent.length - 1}
                  onPress={() => open(entry.url)}
                />
              ))}
            </RowGroup>,
          )
        : null}

      {bookmarks.length > 0
        ? section(
            'ブックマーク',
            <RowGroup>
              {bookmarks.map((bookmark, index) => (
                <Row
                  key={bookmark.id}
                  label={bookmark.title}
                  detail={displayHost(bookmark.url)}
                  isFirst={index === 0}
                  isLast={index === bookmarks.length - 1}
                  onPress={() => open(bookmark.url)}
                />
              ))}
            </RowGroup>,
          )
        : null}

      {!profile?.isPrivate && recent.length > 0
        ? section(
            '最近の履歴',
            <RowGroup>
              {recent.map((entry, index) => (
                <Row
                  key={entry.id}
                  label={entry.title || displayHost(entry.url)}
                  detail={displayHost(entry.url)}
                  isFirst={index === 0}
                  isLast={index === recent.length - 1}
                  onPress={() => open(entry.url)}
                />
              ))}
            </RowGroup>,
          )
        : null}

      <View style={styles.footer}>
        <Favicon url="https://zenith.local/" size={22} radius={6} />
        <Text style={{ color: palette.textTertiary, fontSize: FontSize.footnote }}>
          Zenith — プライバシー優先のブラウザ
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  profileChip: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  greeting: {
    fontSize: FontSize.callout,
    fontWeight: '600',
  },
  headline: {
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -1,
    marginTop: Spacing.two,
  },
  continueCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.four,
    padding: Spacing.three,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
  },
  continueText: {
    flex: 1,
  },
  continueLabel: {
    fontSize: FontSize.caption,
    fontWeight: '600',
  },
  continueUrl: {
    fontSize: FontSize.body,
    fontWeight: '600',
    marginTop: 2,
  },
  section: {
    marginTop: Spacing.five,
  },
  sectionTitle: {
    fontSize: FontSize.footnote,
    fontWeight: '600',
    letterSpacing: 0.2,
    marginBottom: Spacing.two,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  tile: {
    flexGrow: 1,
    flexBasis: '30%',
    padding: Spacing.three,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    gap: Spacing.two,
    minHeight: 86,
    justifyContent: 'space-between',
  },
  tileDot: {
    width: 22,
    height: 22,
    borderRadius: 7,
  },
  tileLabel: {
    fontSize: FontSize.callout,
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.six,
  },
});
