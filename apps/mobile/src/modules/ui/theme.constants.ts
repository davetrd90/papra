/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import { Platform } from 'react-native';

const lightColors = {
  foreground: '#1c1a16',
  background: '#f6f4f1',
  primary: '#fe7d4d',
  primaryForeground: '#0a0a0a',
  muted: '#f3f3f3',
  mutedForeground: '#737373',
  border: '#e5e5e5',
  secondaryBackground: '#ffffff',
  destructive: '#d32f2f',
  destructiveBackground: '#ffe0e0',
};

const darkColors: ThemeColors = {
  foreground: '#f2efea',
  background: '#111010',
  primary: '#d9ff7a',
  primaryForeground: '#0a0a0a',
  muted: '#262626',
  mutedForeground: '#a59f96',
  border: '#262626',
  secondaryBackground: '#1b1a18',
  destructive: '#ff6b6b',
  destructiveBackground: '#2a1a1a',
};

export type ThemeColors = typeof lightColors;

const oceanColors: ThemeColors = {
  foreground: '#e7f4f6',
  background: '#07141c',
  primary: '#7ee7ff',
  primaryForeground: '#04141c',
  muted: '#12303c',
  mutedForeground: '#9bb8c2',
  border: '#1c4554',
  secondaryBackground: '#0d2230',
  destructive: '#ff8d8d',
  destructiveBackground: '#2a1618',
};

const emberColors: ThemeColors = {
  foreground: '#f8efe6',
  background: '#160e0c',
  primary: '#ffb067',
  primaryForeground: '#1a0d06',
  muted: '#3a2418',
  mutedForeground: '#cbb3a4',
  border: '#4a2e1e',
  secondaryBackground: '#241610',
  destructive: '#ff8a7a',
  destructiveBackground: '#3a1612',
};

const groveColors: ThemeColors = {
  foreground: '#e7f3ea',
  background: '#0c1610',
  primary: '#8ee6a8',
  primaryForeground: '#06210f',
  muted: '#1a3324',
  mutedForeground: '#a8c7b2',
  border: '#234832',
  secondaryBackground: '#12261a',
  destructive: '#ff8d8d',
  destructiveBackground: '#2a1618',
};

const reflectColors: ThemeColors = {
  foreground: '#243028',
  background: 'rgba(247, 244, 236, 0.74)',
  primary: '#566042',
  primaryForeground: '#f7f3e8',
  muted: 'rgba(255, 252, 246, 0.7)',
  mutedForeground: '#3e4a3c',
  border: 'rgba(255, 255, 255, 0.72)',
  secondaryBackground: 'rgba(255, 252, 246, 0.82)',
  destructive: '#9c3b32',
  destructiveBackground: '#f8e4e0',
};

export const APP_THEME_IDS = ['dark', 'light', 'ocean', 'ember', 'grove', 'reflect'] as const;
export type AppThemeId = (typeof APP_THEME_IDS)[number];
export const DEFAULT_APP_THEME: AppThemeId = 'dark';

export const colors: Record<AppThemeId, ThemeColors> = {
  dark: darkColors,
  light: lightColors,
  ocean: oceanColors,
  ember: emberColors,
  grove: groveColors,
  reflect: reflectColors,
};

export function isDarkAppTheme(themeId: AppThemeId) {
  return themeId !== 'light' && themeId !== 'reflect';
}

export const reflectHeading = {
  fontFamily: 'serif',
  fontWeight: '500' as const,
  letterSpacing: -0.4,
  fontSize: 34,
};

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
