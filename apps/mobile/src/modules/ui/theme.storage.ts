import type { AppThemeId } from './theme.constants';
import { buildStorageKey } from '../lib/local-storage/local-storage.models';
import { storage } from '../lib/local-storage/local-storage.services';
import { APP_THEME_IDS, DEFAULT_APP_THEME } from './theme.constants';

const THEME_KEY = buildStorageKey(['ui', 'theme']);

export const themeStorage = {
  getTheme: async (): Promise<AppThemeId> => {
    try {
      const stored = await storage.getItem(THEME_KEY);
      return APP_THEME_IDS.find((themeId) => themeId === stored) ?? DEFAULT_APP_THEME;
    } catch {
      return DEFAULT_APP_THEME;
    }
  },

  setTheme: async (themeId: AppThemeId) => {
    await storage.setItem(THEME_KEY, themeId);
  },
};
