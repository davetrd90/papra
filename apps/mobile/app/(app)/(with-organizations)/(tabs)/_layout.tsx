import { Tabs } from 'expo-router';
import React from 'react';

import { useAppTranslations } from '@/modules/i18n/hooks/use-app-translations';
import { LiquidGlassTabBar } from '@/modules/ui/components/liquid-glass-tab-bar';

export default function TabLayout() {
  const t = useAppTranslations();

  return (
    <Tabs
      tabBar={(props) => <LiquidGlassTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        sceneStyle: { backgroundColor: 'transparent' },
        tabBarStyle: {
          position: 'absolute',
          backgroundColor: 'transparent',
          borderTopWidth: 0,
          elevation: 0,
          height: 108,
        },
      }}
    >
      <Tabs.Screen name="list" options={{ title: t.documents.title }} />
      <Tabs.Screen name="search" options={{ title: t.documents.search.title }} />
      <Tabs.Screen name="notes" options={{ title: t.notes.title }} />
      <Tabs.Screen name="import" options={{ title: t.documents.import.title }} />
      <Tabs.Screen name="settings" options={{ title: t.settings.title }} />
    </Tabs>
  );
}
