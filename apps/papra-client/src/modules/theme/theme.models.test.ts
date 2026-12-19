import { describe, expect, test } from 'vitest';
import {
  getPaletteFromPreference,
  getThemeFromPreference,
  isValidThemePreference,
} from './theme.models';

describe('theme models', () => {
  describe('isValidThemePreference', () => {
    test('valid theme preferences are either "light", "dark" or "system"', () => {
      expect(isValidThemePreference('light')).toBe(true);
      expect(isValidThemePreference('dark')).toBe(true);
      expect(isValidThemePreference('system')).toBe(true);
      expect(isValidThemePreference('ocean')).toBe(true);
      expect(isValidThemePreference('ember')).toBe(true);
      expect(isValidThemePreference('grove')).toBe(true);
      expect(isValidThemePreference('reflect')).toBe(true);

      expect(isValidThemePreference('invalid')).toBe(false);
      expect(isValidThemePreference(123)).toBe(false);
      expect(isValidThemePreference(null)).toBe(false);
      expect(isValidThemePreference(undefined)).toBe(false);
      expect(isValidThemePreference({})).toBe(false);
    });
  });

  describe('getThemeFromPreference', () => {
    test('returns the system theme when preference is "system", otherwise returns the theme preference', () => {
      expect(getThemeFromPreference({ themePreference: 'light', systemTheme: 'dark' })).toBe(
        'light',
      );
      expect(getThemeFromPreference({ themePreference: 'light', systemTheme: 'light' })).toBe(
        'light',
      );

      expect(getThemeFromPreference({ themePreference: 'dark', systemTheme: 'dark' })).toBe('dark');
      expect(getThemeFromPreference({ themePreference: 'dark', systemTheme: 'light' })).toBe(
        'dark',
      );

      expect(getThemeFromPreference({ themePreference: 'system', systemTheme: 'dark' })).toBe(
        'dark',
      );
      expect(getThemeFromPreference({ themePreference: 'system', systemTheme: 'light' })).toBe(
        'light',
      );

      expect(getThemeFromPreference({ themePreference: 'ocean', systemTheme: 'light' })).toBe(
        'dark',
      );
      expect(getThemeFromPreference({ themePreference: 'reflect', systemTheme: 'dark' })).toBe(
        'light',
      );
      expect(getPaletteFromPreference('ocean')).toBe('ocean');
      expect(getPaletteFromPreference('reflect')).toBe('reflect');
      expect(getPaletteFromPreference('dark')).toBe(null);
      expect(getPaletteFromPreference('light')).toBe(null);
    });
  });
});
