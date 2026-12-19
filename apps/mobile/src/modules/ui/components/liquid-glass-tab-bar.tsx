import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ImportDrawer } from '@/modules/documents/components/import-drawer';
import { Icon } from '@/modules/ui/components/icon';
import type { IconName } from '@/modules/ui/components/icon';
import { usePapraTheme } from '@/modules/ui/providers/papra-theme.provider';
import { useThemeColor } from '@/modules/ui/providers/use-theme-color';

const TAB_ICONS: Record<string, IconName> = {
  list: 'home',
  search: 'search',
  notes: 'edit-3',
  settings: 'settings',
};

export function LiquidGlassTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const themeColors = useThemeColor();
  const { isDark, themeId } = usePapraTheme();
  const reflect = themeId === 'reflect';
  const insets = useSafeAreaInsets();
  const [isImportOpen, setIsImportOpen] = useState(false);

  return (
    <View
      style={[
        styles.frame,
        { paddingBottom: Math.max(insets.bottom, 10), backgroundColor: 'transparent' },
      ]}
    >
      <View
        style={[
          styles.shell,
          {
            borderColor: reflect
              ? 'rgba(255,255,255,0.82)'
              : isDark
                ? 'rgba(255,255,255,0.22)'
                : 'rgba(255,255,255,0.75)',
            shadowColor: themeColors.primary,
          },
        ]}
      >
        <BlurView
          intensity={reflect ? 90 : isDark ? 70 : 80}
          tint={isDark && !reflect ? 'dark' : 'light'}
          experimentalBlurMethod="dimezisBlurView"
          blurReductionFactor={2}
          style={StyleSheet.absoluteFill}
        />
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: reflect
                ? 'rgba(247,244,236,0.58)'
                : isDark
                  ? 'rgba(12,12,12,0.28)'
                  : 'rgba(255,255,255,0.34)',
            },
          ]}
        />
        <View pointerEvents="none" style={styles.highlight} />
        <View style={styles.row}>
          {state.routes.map((route, index) => {
            const isFocused = state.index === index;
            const isImport = route.name === 'import';
            const color = isFocused ? themeColors.primary : themeColors.mutedForeground;
            const iconName: IconName = isImport ? 'plus' : (TAB_ICONS[route.name] ?? 'circle');
            const label = descriptors[route.key]?.options.title ?? route.name;

            const onPress = () => {
              void Haptics.impactAsync(
                isImport ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light,
              );

              if (isImport) {
                setIsImportOpen(true);
                return;
              }

              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });

              if (!isFocused && !event.defaultPrevented) {
                navigation.navigate(route.name);
              }
            };

            return (
              <Pressable
                key={route.key}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={isFocused ? { selected: true } : {}}
                onPress={onPress}
                style={styles.tab}
              >
                {isFocused ? (
                  <View
                    style={[
                      styles.glow,
                      {
                        backgroundColor: `${themeColors.primary}33`,
                        shadowColor: themeColors.primary,
                      },
                    ]}
                  />
                ) : null}
                <Icon name={iconName} size={26} color={color} />
              </Pressable>
            );
          })}
        </View>
      </View>
      <ImportDrawer visible={isImportOpen} onClose={() => setIsImportOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    backgroundColor: 'transparent',
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  shell: {
    height: 68,
    borderRadius: 34,
    borderWidth: 1,
    overflow: 'hidden',
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  highlight: {
    position: 'absolute',
    top: 0,
    left: 18,
    right: 18,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.55)',
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  tab: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: {
    position: 'absolute',
    width: 46,
    height: 46,
    borderRadius: 23,
    shadowOpacity: 0.9,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
});
