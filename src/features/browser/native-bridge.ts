import { router } from 'expo-router';
import * as Linking from 'expo-linking';
import { Alert } from 'react-native';

import { analyzeUrl, isExternalScheme } from '@/lib/url';
import {
  getNativeModule,
  type NativeDownloadEvent,
  type NativeExternalScheme,
  type NativeOpenTab,
  type NativeOpenUrl,
  type NativePermissionRequest,
  type NativePopupBlocked,
  type NativeShortcut,
  type NativeTabState,
  type NativeToast,
} from '@/native/zenith-webview';
import { runShortcut } from '@/features/browser/use-keyboard-shortcuts';
import { activateTab, reconcileLiveTabs } from '@/features/browser/session';
import { downloadActions, tabActions } from '@/store/actions';
import { runtimeStore } from '@/store/runtime';
import { appStore } from '@/store/store';
import type { DownloadItem } from '@/store/types';

let started = false;
let subscriptions: { remove: () => void }[] = [];

function handleState(payload: NativeTabState): void {
  runtimeStore.setTabState(payload.tabId, {
    title: payload.title,
    url: payload.url,
    faviconUrl: payload.faviconUrl,
    canGoBack: payload.canGoBack,
    canGoForward: payload.canGoForward,
    isLoading: payload.isLoading,
    progress: payload.progress,
    secure: payload.secure,
    host: payload.host,
    httpStatusCode: payload.httpStatusCode,
    stallWatch: payload.stallWatch,
  });
  tabActions.updateMeta(payload.tabId, {
    title: payload.title,
    url: payload.url,
    faviconUrl: payload.faviconUrl,
  });
}

function handleDownload(payload: NativeDownloadEvent): void {
  const status =
    payload.phase === 'completed' ? 'completed' : payload.phase === 'failed' ? 'failed' : 'downloading';
  const item: DownloadItem = {
    id: payload.id,
    tabId: payload.tabId,
    profileId: payload.profileId,
    url: payload.url,
    filename: payload.filename,
    path: payload.path,
    mimeType: payload.mimeType,
    receivedBytes: payload.receivedBytes,
    totalBytes: payload.totalBytes,
    status,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    error: payload.error || undefined,
  };
  downloadActions.upsert(item);
  if (status === 'completed') {
    runtimeStore.pushToast(`「${payload.filename}」をダウンロードしました`, 'success');
  } else if (status === 'failed') {
    runtimeStore.pushToast(`ダウンロードに失敗しました: ${payload.filename}`, 'danger');
  }
}

function handleOpenTab(payload: NativeOpenTab): void {
  const profileId = appStore.getState().activeProfileId;
  const safety = analyzeUrl(payload.url);
  if (safety.level === 'blocked') {
    runtimeStore.pushToast(safety.reasons[0] ?? 'このURLは開けません。', 'danger');
    return;
  }
  const previousActive = appStore.getState().activeTabByProfile[profileId];
  const tab = tabActions.create(profileId, { url: payload.url, title: payload.url });
  if (payload.background) {
    // Keep the current tab focused; the new one waits in the tab grid.
    if (previousActive) {
      tabActions.setActive(profileId, previousActive);
      runtimeStore.setTabState(tab.id, { isLoading: true, url: payload.url, title: payload.url });
    }
  } else {
    activateTab(tab.id);
  }
  reconcileLiveTabs();
}

/** Sends an address to the browser screen, which owns the active tab. */
export function openExternalUrl(url: string): void {
  const safety = analyzeUrl(url);
  if (safety.level === 'blocked') {
    runtimeStore.pushToast(safety.reasons[0] ?? 'このURLは開けません。', 'danger');
    return;
  }
  if (isExternalScheme(url)) {
    void Linking.openURL(url).catch(() => {
      runtimeStore.pushToast('この種類のリンクを開けるアプリが見つかりません。', 'warning');
    });
    return;
  }
  runtimeStore.set({ pendingUrl: url });
  router.push('/browser');
}

function handleExternalScheme(payload: NativeExternalScheme): void {
  Alert.alert(`${payload.scheme} リンクを開きますか？`, payload.url, [
    { text: 'キャンセル', style: 'cancel' },
    {
      text: '開く',
      onPress: () => {
        void Linking.openURL(payload.url).catch(() => {
          runtimeStore.pushToast('このリンクを開けるアプリが見つかりません。', 'warning');
        });
      },
    },
  ]);
}

function handlePermissionRequest(payload: NativePermissionRequest): void {
  runtimeStore.set({
    permissionPrompt: {
      requestId: payload.requestId,
      tabId: payload.tabId,
      host: payload.host,
      kind: payload.kind,
    },
  });
}

function handleToast(payload: NativeToast): void {
  runtimeStore.pushToast(payload.message, 'info');
}

function handleOpenUrl(payload: NativeOpenUrl): void {
  openExternalUrl(payload.url);
}

function handleShortcut(payload: NativeShortcut): void {
  runShortcut({
    key: payload.key,
    modifiers: {
      command: payload.command,
      shift: payload.shift,
      alt: payload.alt,
      control: payload.control,
    },
  });
}

function handlePopup(payload: NativePopupBlocked): void {
  if (payload.blocked) {
    runtimeStore.pushToast(`${payload.host} のポップアップをブロックしました`, 'info');
    return;
  }
  Alert.alert(`${payload.host} が新しいタブを開こうとしています`, payload.url, [
    { text: 'ブロック', style: 'cancel' },
    {
      text: '開く',
      onPress: () => {
        const tab = tabActions.create(payload.profileId, { url: payload.url });
        activateTab(tab.id);
      },
    },
  ]);
}

export function startNativeBridge(): void {
  const native = getNativeModule();
  if (!native || started) {
    return;
  }
  started = true;
  subscriptions = [
    native.addListener('onState', handleState),
    native.addListener('onDownload', handleDownload),
    native.addListener('onOpenTab', handleOpenTab),
    native.addListener('onPopupBlocked', handlePopup),
    native.addListener('onExternalScheme', handleExternalScheme),
    native.addListener('onPermissionRequest', handlePermissionRequest),
    native.addListener('onToast', handleToast),
    native.addListener('onOpenUrl', handleOpenUrl),
    native.addListener('onShortcut', handleShortcut),
  ];
}

export function stopNativeBridge(): void {
  for (const subscription of subscriptions) {
    subscription.remove();
  }
  subscriptions = [];
  started = false;
}
