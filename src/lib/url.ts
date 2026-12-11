import type { SearchEngine } from '@/store/types';

const HTTP_SCHEMES = new Set(['http:', 'https:']);
const EXTERNAL_SCHEMES = new Set([
  'mailto:',
  'tel:',
  'sms:',
  'maps:',
  'itms-apps:',
  'shortcuts:',
  'googlechrome:',
  'firefox:',
  'x-safari-https:',
]);

export type InputResult = {
  kind: 'url' | 'search' | 'blocked';
  url: string;
  query: string;
};

export function isHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return HTTP_SCHEMES.has(parsed.protocol);
  } catch {
    return false;
  }
}

export function isExternalScheme(url: string): boolean {
  try {
    return EXTERNAL_SCHEMES.has(new URL(url).protocol);
  } catch {
    return false;
  }
}

export function hostFromUrl(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

export function originFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.origin;
  } catch {
    return '';
  }
}

export function displayHost(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'about:') {
      return '';
    }
    const host = parsed.hostname.replace(/^www\./, '');
    return parsed.port ? `${host}:${parsed.port}` : host;
  } catch {
    return url;
  }
}

export function prettyUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'about:') {
      return '';
    }
    const path = `${parsed.pathname === '/' ? '' : parsed.pathname}${parsed.search}${parsed.hash}`;
    return `${parsed.host}${path}`;
  } catch {
    return url;
  }
}

export function isStartPageUrl(url: string): boolean {
  return !url || url === 'about:blank';
}

export function looksLikeDomain(value: string): boolean {
  const input = value.trim();
  if (!input || /\s/.test(input)) {
    return false;
  }
  if (input === 'localhost' || input.startsWith('localhost:')) {
    return true;
  }
  if (/^(\d{1,3}\.){3}\d{1,3}(:\d+)?(\/.*)?$/.test(input)) {
    return true;
  }
  if (/^\[[0-9a-f:]+\](:\d+)?(\/.*)?$/i.test(input)) {
    return true;
  }
  return /^[^\s/?#]+\.[^\s/?#]{2,}(:\d+)?([/?#].*)?$/i.test(input);
}

export function buildSearchUrl(engine: SearchEngine | undefined, query: string): string {
  const template = engine?.searchUrl ?? 'https://www.google.com/search?q=%s';
  const encoded = encodeURIComponent(query);
  return template.includes('%s') ? template.replace('%s', encoded) : `${template}${encoded}`;
}

export function resolveInput(
  input: string,
  engines: SearchEngine[],
  engineId: string,
): InputResult {
  const value = input.trim();
  if (!value) {
    return { kind: 'blocked', url: '', query: '' };
  }
  const lower = value.toLowerCase();
  if (lower === 'about:blank') {
    return { kind: 'url', url: 'about:blank', query: '' };
  }
  if (lower.startsWith('javascript:') || lower.startsWith('file:') || lower.startsWith('data:')) {
    return { kind: 'blocked', url: '', query: value };
  }
  if (lower.startsWith('http://') || lower.startsWith('https://')) {
    return { kind: 'url', url: value, query: '' };
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    const engine = engines.find((item) => item.id === engineId);
    return { kind: 'search', url: buildSearchUrl(engine, value), query: value };
  }
  if (looksLikeDomain(value)) {
    return { kind: 'url', url: `https://${value}`, query: '' };
  }
  const engine = engines.find((item) => item.id === engineId);
  return { kind: 'search', url: buildSearchUrl(engine, value), query: value };
}

export type UrlSafety = {
  level: 'ok' | 'warning' | 'blocked';
  reasons: string[];
};

export function analyzeUrl(url: string): UrlSafety {
  const reasons: string[] = [];
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { level: 'blocked', reasons: ['URLの形式が正しくありません。'] };
  }
  if (parsed.protocol === 'javascript:' || parsed.protocol === 'data:' || parsed.protocol === 'file:') {
    return {
      level: 'blocked',
      reasons: ['この種類のURLは安全のため開けません。'],
    };
  }
  if (parsed.protocol === 'http:') {
    reasons.push('このサイトはHTTPSで保護されていません。');
  }
  if (parsed.username || parsed.password) {
    reasons.push('URLにユーザー情報が含まれています。偽サイトの可能性があります。');
  }
  if (parsed.hostname.startsWith('xn--') || /[^\x00-\x7F]/.test(parsed.hostname)) {
    reasons.push('国際化ドメインです。表示と実際のドメインが異なる場合があります。');
  }
  if (!parsed.hostname && parsed.protocol !== 'about:') {
    return { level: 'blocked', reasons: ['ホスト名がありません。'] };
  }
  return {
    level: reasons.length > 0 ? 'warning' : 'ok',
    reasons,
  };
}

export function translatePageUrl(url: string): string {
  const target = localeLanguage();
  return `https://translate.google.com/translate?sl=auto&tl=${encodeURIComponent(
    target,
  )}&u=${encodeURIComponent(url)}`;
}

function localeLanguage(): string {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale;
    const language = locale.split('-')[0];
    if (language === 'ja' || language === 'en' || language === 'ko' || language === 'zh') {
      return language;
    }
  } catch {
    // Fall through to the app's primary language.
  }
  return 'ja';
}

export const SUGGESTED_SITES = [
  { title: 'Apple', url: 'https://www.apple.com/jp/', color: '#111111' },
  { title: 'Wikipedia', url: 'https://ja.wikipedia.org/', color: '#636466' },
  { title: 'GitHub', url: 'https://github.com/', color: '#24292F' },
  { title: 'NHK', url: 'https://www3.nhk.or.jp/news/', color: '#1F5FA9' },
  { title: 'YouTube', url: 'https://m.youtube.com/', color: '#FF0033' },
  { title: 'はてな', url: 'https://b.hatena.ne.jp/', color: '#2C6BD3' },
] as const;

export function hostPermissionKey(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}
