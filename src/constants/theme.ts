import { Platform } from 'react-native';

export const Spacing = {
  half: 4,
  one: 8,
  two: 12,
  three: 16,
  four: 20,
  five: 24,
  six: 32,
  seven: 40,
} as const;

export const Radius = {
  small: 10,
  medium: 14,
  large: 20,
  xlarge: 28,
  pill: 999,
} as const;

export const FontSize = {
  largeTitle: 32,
  title: 24,
  title2: 20,
  headline: 17,
  body: 16,
  callout: 15,
  footnote: 13,
  caption: 11,
} as const;

export const Fonts = {
  mono: Platform.select({ ios: 'Menlo', default: 'monospace' }),
} as const;

export type Palette = {
  background: string;
  backgroundElevated: string;
  backgroundSunken: string;
  card: string;
  cardElevated: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  separator: string;
  fill: string;
  fillStrong: string;
  chrome: string;
  chromeSolid: string;
  danger: string;
  dangerSurface: string;
  success: string;
  warning: string;
  shadow: string;
  overlay: string;
  input: string;
  onAccent: string;
};

export const LightPalette: Palette = {
  background: '#F5F3EE',
  backgroundElevated: '#FBFAF7',
  backgroundSunken: '#ECE9E2',
  card: '#FFFFFF',
  cardElevated: '#F7F5F0',
  text: '#16181D',
  textSecondary: '#646870',
  textTertiary: '#969AA2',
  separator: 'rgba(22, 24, 29, 0.09)',
  fill: 'rgba(22, 24, 29, 0.05)',
  fillStrong: 'rgba(22, 24, 29, 0.1)',
  chrome: 'rgba(250, 249, 246, 0.86)',
  chromeSolid: '#FAF9F6',
  danger: '#C43D3D',
  dangerSurface: 'rgba(196, 61, 61, 0.1)',
  success: '#237A54',
  warning: '#A66A16',
  shadow: 'rgba(22, 24, 29, 0.16)',
  overlay: 'rgba(16, 17, 20, 0.36)',
  input: 'rgba(22, 24, 29, 0.06)',
  onAccent: '#FFFFFF',
};

export const DarkPalette: Palette = {
  background: '#0B0C0F',
  backgroundElevated: '#121419',
  backgroundSunken: '#07080A',
  card: '#171A20',
  cardElevated: '#1E222A',
  text: '#F4F2EC',
  textSecondary: '#A7ABB4',
  textTertiary: '#717681',
  separator: 'rgba(244, 242, 236, 0.09)',
  fill: 'rgba(244, 242, 236, 0.06)',
  fillStrong: 'rgba(244, 242, 236, 0.12)',
  chrome: 'rgba(18, 20, 25, 0.84)',
  chromeSolid: '#121419',
  danger: '#FF7A7A',
  dangerSurface: 'rgba(255, 122, 122, 0.14)',
  success: '#62C99A',
  warning: '#E8B45F',
  shadow: 'rgba(0, 0, 0, 0.45)',
  overlay: 'rgba(0, 0, 0, 0.55)',
  input: 'rgba(244, 242, 236, 0.08)',
  onAccent: '#0B0C0F',
};

export const ProfileColors = [
  '#2F6BFF',
  '#D96B4A',
  '#4C8B63',
  '#8E5CC7',
  '#C98A2E',
  '#4E8794',
  '#B44D78',
  '#5B6472',
] as const;

export const GroupColors = [
  '#2F6BFF',
  '#4C8B63',
  '#D96B4A',
  '#8E5CC7',
  '#C98A2E',
  '#4E8794',
] as const;

export const ProfileSymbols = [
  'person.crop.circle.fill',
  'briefcase.fill',
  'hand.raised.fill',
  'leaf.fill',
  'moon.stars.fill',
  'book.fill',
  'gamecontroller.fill',
  'graduationcap.fill',
  'heart.fill',
  'star.fill',
  'bolt.fill',
  'globe',
  'camera.fill',
  'music.note',
  'cart.fill',
  'airplane',
] as const;

export function withAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const expanded =
    clean.length === 3
      ? clean
          .split('')
          .map((char) => `${char}${char}`)
          .join('')
      : clean;
  if (expanded.length !== 6) {
    return hex;
  }
  const r = Number.parseInt(expanded.slice(0, 2), 16);
  const g = Number.parseInt(expanded.slice(2, 4), 16);
  const b = Number.parseInt(expanded.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const Layout = {
  maxContentWidth: 920,
  tabCardMinWidth: 156,
  tabCardMaxWidth: 240,
  touch: 44,
} as const;
