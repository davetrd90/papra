import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { ShareIntentProvider } from 'expo-share-intent';
import { StatusBar } from 'expo-status-bar';
import { useAppTranslations } from '@/modules/i18n/hooks/use-app-translations';
import { AppProviders } from '@/modules/app/providers/app-providers';
import { ShareIntentHandler } from '@/modules/documents/components/share-intent-handler';

import { ReflectBackdrop } from '@/modules/ui/components/reflect-backdrop';
import { PapraThemeProvider, usePapraTheme } from '@/modules/ui/providers/papra-theme.provider';
import 'react-native-reanimated';
import { LocaleProvider } from '@/modules/i18n/hooks/use-locale';

// Splash screen control is best-effort; failures must not block app startup.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  return (
    <LocaleProvider>
      <PapraThemeProvider>
        <LocalizedLayout />
      </PapraThemeProvider>
    </LocaleProvider>
  );
}

function LocalizedLayout() {
  const t = useAppTranslations();
  const theme = usePapraTheme();

  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  return (
    <ShareIntentProvider>
      <AppProviders>
        <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.colors.background }}>
          {theme.themeId === 'reflect' ? <ReflectBackdrop /> : null}
          <ThemeProvider
            value={{
              ...(theme.isDark ? DarkTheme : DefaultTheme),
              colors: {
                ...(theme.isDark ? DarkTheme : DefaultTheme).colors,
                primary: theme.colors.primary,
                background: theme.colors.background,
                card: theme.colors.secondaryBackground,
                text: theme.colors.foreground,
                border: theme.colors.border,
                notification: theme.colors.destructive,
              },
            }}
          >
            <Stack>
              <Stack.Screen name="index" options={{ headerShown: false }} />
              <Stack.Screen name="config/server-selection" options={{ headerShown: false }} />
              <Stack.Screen name="(app)" options={{ headerShown: false }} />
              <Stack.Screen
                name="app-settings"
                options={{ presentation: 'modal', headerShown: false }}
              />
              <Stack.Screen
                name="modal"
                options={{ presentation: 'modal', title: t.navigation.modalTitle }}
              />
            </Stack>
            <ShareIntentHandler />
            <StatusBar style={theme.isDark ? 'light' : 'dark'} />
          </ThemeProvider>
        </GestureHandlerRootView>
      </AppProviders>
    </ShareIntentProvider>
  );
}
