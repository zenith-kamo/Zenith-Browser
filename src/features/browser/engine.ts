import type { NativeTabOptions, ZenithNativeModule } from '@/native/zenith-webview';
import { getNativeModule, isNativeModuleAvailable } from '@/native/zenith-webview';


function call<K extends keyof ZenithNativeModule>(
  method: K,
  ...args: Parameters<ZenithNativeModule[K]>
): void {
  const native = getNativeModule();
  if (!native) {
    return;
  }
  const fn = native[method] as unknown as (...params: unknown[]) => Promise<unknown>;
  void fn
    .apply(native, args)
    .catch((error: unknown) => {
      if (__DEV__) {
        console.warn(`[zenith] ${String(method)} failed`, error);
      }
    });
}

async function callAsync<K extends keyof ZenithNativeModule>(
  method: K,
  ...args: Parameters<ZenithNativeModule[K]>
): Promise<Awaited<ReturnType<ZenithNativeModule[K]>>> {
  const native = getNativeModule();
  if (!native) {
    throw new Error('ブラウザエンジンが利用できません。開発ビルドで起動してください。');
  }
  const fn = native[method] as unknown as (...params: unknown[]) => Promise<unknown>;
  return (await fn.apply(native, args)) as Awaited<ReturnType<ZenithNativeModule[K]>>;
}

export const engine = {
  isAvailable: isNativeModuleAvailable,
  call,
  callAsync,
  goBack: (tabId: string) => call('goBack', tabId),
  goForward: (tabId: string) => call('goForward', tabId),
  reload: (tabId: string) => call('reload', tabId),
  stop: (tabId: string) => call('stopLoading', tabId),
  load: (tabId: string, url: string) => call('loadUrl', tabId, url),
  setDesktopMode: (tabId: string, enabled: boolean) => call('setDesktopMode', tabId, enabled),
  setActiveTab: (tabId: string) => call('setActiveTab', tabId),
  releaseTab: (tabId: string) => call('releaseTab', tabId),
  releaseProfileTabs: (profileId: string) => call('releaseProfileTabs', profileId),
  wipeTab: (tabId: string) => call('wipeTab', tabId),
  find: (tabId: string, query: string, caseSensitive: boolean, backwards: boolean) =>
    callAsync('find', tabId, query, caseSensitive, backwards),
  clearFind: (tabId: string) => call('clearFind', tabId),
  respondToPermission: (requestId: string, allow: boolean) =>
    call('respondToPermission', requestId, allow),
  createPDF: (tabId: string, filename: string) => callAsync('createPDF', tabId, filename),
  pageSource: (tabId: string) => callAsync('getPageSource', tabId),
  readerArticle: (tabId: string) => callAsync('getReaderArticle', tabId),
  certificate: (host: string) => callAsync('inspectCertificate', host),
  screenshot: (tabId: string) => callAsync('captureScreenshot', tabId),
  captureThumbnail: (tabId: string) => call('captureThumbnail', tabId),
  isPageBlank: (tabId: string) => callAsync('isPageBlank', tabId),
  setInspectable: (tabId: string, enabled: boolean) => call('setInspectable', tabId, enabled),
  shareText: (text: string) => callAsync('shareText', text),
  shareURL: (url: string, title: string) => callAsync('shareURL', url, title),
  shareFile: (path: string) => callAsync('shareFile', path),
  openInSafari: (url: string) => callAsync('openInSafari', url),
  clearProfileData: (profileId: string) => callAsync('clearProfileData', profileId),
  clearCache: (profileId: string) => callAsync('clearCache', profileId),
  siteDataRecords: (profileId: string) => callAsync('getSiteDataRecords', profileId),
  clearSiteData: (profileId: string, displayName: string) =>
    callAsync('clearSiteData', profileId, displayName),
  cookies: (profileId: string, host: string) => callAsync('getCookies', profileId, host),
  clearCookies: (profileId: string, host: string) => callAsync('clearCookies', profileId, host),
};

export type { NativeTabOptions };
export { isNativeModuleAvailable, nativeModuleUnavailableReason } from '@/native/zenith-webview';
