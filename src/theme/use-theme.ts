import { useColorScheme } from '@/hooks/use-color-scheme';

import { DarkPalette, LightPalette, type Palette } from '@/constants/theme';
import { getProfile } from '@/store/selectors';
import { useAppState } from '@/store/store';

export type Theme = {
  palette: Palette & { accent: string };
  scheme: 'light' | 'dark';
  isDark: boolean;
};

export function useTheme(): Theme {
  const state = useAppState();
  const systemScheme = useColorScheme();
  const preference = state.prefs.appearance;
  const scheme: 'light' | 'dark' =
    preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;
  const base = scheme === 'dark' ? DarkPalette : LightPalette;
  const accent = getProfile(state, state.activeProfileId)?.color ?? base.text;
  return {
    palette: { ...base, accent },
    scheme,
    isDark: scheme === 'dark',
  };
}
