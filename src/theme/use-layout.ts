import { Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type LayoutKind = 'phone' | 'tablet';

export type ChromeLayout = {
  kind: LayoutKind;
  isTablet: boolean;
  width: number;
  height: number;
  insets: { top: number; bottom: number; left: number; right: number };
  /** Height of the bottom URL deck (iPhone) or top deck (iPad). */
  deckHeight: number;
  /** Space the web view must reserve so its content clears the chrome. */
  webViewportBottomInset: number;
  webViewportTopInset: number;
  gridColumns: number;
};

export const PhoneDeckHeight = 60;
export const TabletDeckHeight = 58;
export const TabletTabRailWidth = 264;

export function useChromeLayout(): ChromeLayout {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isTablet = Platform.OS === 'ios' && Platform.isPad;
  const kind: LayoutKind = width >= 744 || isTablet ? 'tablet' : 'phone';

  if (kind === 'tablet') {
    return {
      kind,
      isTablet,
      width,
      height,
      insets,
      deckHeight: TabletDeckHeight,
      webViewportBottomInset: insets.bottom,
      webViewportTopInset: insets.top + TabletDeckHeight + 10,
      gridColumns: width >= 1100 ? 5 : 4,
    };
  }

  return {
    kind,
    isTablet,
    width,
    height,
    insets,
    deckHeight: PhoneDeckHeight,
    webViewportBottomInset: insets.bottom + PhoneDeckHeight + 12,
    webViewportTopInset: insets.top + 46,
    gridColumns: width >= 430 ? 3 : 2,
  };
}
