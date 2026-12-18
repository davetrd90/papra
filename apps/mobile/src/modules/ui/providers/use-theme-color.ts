/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import type { ThemeColors } from '../theme.constants';
import { usePapraTheme } from './papra-theme.provider';

export function useThemeColor(): ThemeColors {
  return usePapraTheme().colors;
}
