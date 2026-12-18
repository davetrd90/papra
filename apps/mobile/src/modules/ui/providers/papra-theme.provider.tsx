import type { ReactNode } from 'react';
import type { AppThemeId, ThemeColors } from '../theme.constants';
import { createContext, useContext, useEffect, useState } from 'react';
import { colors, DEFAULT_APP_THEME, isDarkAppTheme } from '../theme.constants';
import { themeStorage } from '../theme.storage';

type PapraThemeContextValue = {
  themeId: AppThemeId;
  colors: ThemeColors;
  isDark: boolean;
  setTheme: (themeId: AppThemeId) => Promise<void>;
};

const PapraThemeContext = createContext<PapraThemeContextValue | undefined>(undefined);

export function PapraThemeProvider({ children }: { children: ReactNode }) {
  const [themeId, setThemeId] = useState<AppThemeId>(DEFAULT_APP_THEME);

  useEffect(() => {
    let cancelled = false;

    void themeStorage.getTheme().then((stored) => {
      if (!cancelled) {
        setThemeId(stored);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const setTheme = async (nextTheme: AppThemeId) => {
    await themeStorage.setTheme(nextTheme);
    setThemeId(nextTheme);
  };

  return (
    <PapraThemeContext.Provider
      value={{
        themeId,
        colors: colors[themeId],
        isDark: isDarkAppTheme(themeId),
        setTheme,
      }}
    >
      {children}
    </PapraThemeContext.Provider>
  );
}

export function usePapraTheme() {
  const theme = useContext(PapraThemeContext);

  if (theme === undefined) {
    return {
      themeId: DEFAULT_APP_THEME,
      colors: colors[DEFAULT_APP_THEME],
      isDark: true,
      setTheme: async () => undefined,
    };
  }

  return theme;
}
