import type { AppPalette, Theme, ThemePreference } from './theme.types';
import { APP_PALETTES, THEME_PREFERENCES } from './theme.constants';

export function isValidThemePreference(value: unknown): value is ThemePreference {
  return (
    value === THEME_PREFERENCES.LIGHT ||
    value === THEME_PREFERENCES.DARK ||
    value === THEME_PREFERENCES.OCEAN ||
    value === THEME_PREFERENCES.EMBER ||
    value === THEME_PREFERENCES.GROVE ||
    value === THEME_PREFERENCES.REFLECT ||
    value === THEME_PREFERENCES.SYSTEM
  );
}

export function getPaletteFromPreference(themePreference: ThemePreference): AppPalette | null {
  return (APP_PALETTES as readonly string[]).includes(themePreference)
    ? (themePreference as AppPalette)
    : null;
}

export function getThemeFromPreference({
  themePreference,
  systemTheme,
}: {
  themePreference: ThemePreference;
  systemTheme: Theme;
}): Theme {
  if (themePreference === THEME_PREFERENCES.SYSTEM) {
    return systemTheme;
  }

  if (
    themePreference === THEME_PREFERENCES.LIGHT ||
    themePreference === THEME_PREFERENCES.REFLECT
  ) {
    return 'light';
  }

  return 'dark';
}
