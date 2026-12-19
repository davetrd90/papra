export const THEME_PREFERENCES = {
  LIGHT: 'light',
  DARK: 'dark',
  OCEAN: 'ocean',
  EMBER: 'ember',
  GROVE: 'grove',
  REFLECT: 'reflect',
  SYSTEM: 'system',
} as const;

export const APP_PALETTES = ['ocean', 'ember', 'grove', 'reflect'] as const;

export const THEME_STORAGE_KEY = 'papra_color_mode';
export const DEFAULT_THEME_PREFERENCE = THEME_PREFERENCES.DARK;
export const THEME_ATTRIBUTE = 'data-kb-theme';
export const PALETTE_ATTRIBUTE = 'data-papra-palette';
