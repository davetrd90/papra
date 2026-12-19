import type { TextProps } from 'react-native';
import { StyleSheet, Text } from 'react-native';
import { usePapraTheme } from '@/modules/ui/providers/papra-theme.provider';
import { reflectHeading } from '@/modules/ui/theme.constants';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'defaultSemiBold' | 'subtitle' | 'link';
};

const styles = StyleSheet.create({
  default: {
    fontSize: 16,
    lineHeight: 24,
  },
  defaultSemiBold: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '600',
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    lineHeight: 32,
  },
  subtitle: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  link: {
    lineHeight: 30,
    fontSize: 16,
    color: '#0a7ea4',
  },
});

export function ThemedText({ style, type = 'default', ...rest }: ThemedTextProps) {
  const { themeId } = usePapraTheme();
  const serif = themeId === 'reflect' && (type === 'title' || type === 'subtitle');

  return (
    <Text
      style={[
        type === 'default' ? styles.default : undefined,
        type === 'title' ? styles.title : undefined,
        type === 'defaultSemiBold' ? styles.defaultSemiBold : undefined,
        type === 'subtitle' ? styles.subtitle : undefined,
        type === 'link' ? styles.link : undefined,
        serif ? reflectHeading : undefined,
        style,
      ]}
      {...rest}
    />
  );
}
