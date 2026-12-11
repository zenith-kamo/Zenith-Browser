import type { NativeTabOptions } from '@/native/zenith-webview';
import { getGeolocationPolicy, getJavascriptExceptions, getPopupPolicy, getSettings } from '@/store/selectors';
import type { AppState, BrowserTab } from '@/store/types';

export function buildTabOptions(
  state: AppState,
  profileId: string,
  tab: BrowserTab | undefined,
): NativeTabOptions {
  const settings = getSettings(state, profileId);
  return {
    javascriptEnabled: settings.javascriptEnabled,
    javascriptExceptions: getJavascriptExceptions(state, profileId),
    contentBlocking: settings.contentBlocking,
    popupsEnabled: !settings.blockPopups,
    desktopMode: settings.desktopMode,
    customUserAgent: settings.customUserAgent ?? '',
    inspectable: settings.webInspector,
    geolocationPolicy: getGeolocationPolicy(state, profileId),
    popupPolicy: getPopupPolicy(state, profileId),
    // Only a real page may be handed to the view. The start page is drawn by React
    // Native, and passing it through as an empty string makes the native side skip the
    // load entirely, leaving a newly created tab permanently blank.
    initialUrl: tab?.url && tab.url !== 'about:blank' ? tab.url : '',
  };
}
