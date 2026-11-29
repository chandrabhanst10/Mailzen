import { Text, type TextProps, type TextStyle, StyleSheet } from 'react-native';
import { colors, fonts, type FontWeightName } from '@/theme/tokens';

interface AppTextProps extends TextProps {
  weight?: FontWeightName;
  size?: number;
  lineHeight?: number;
  color?: string;
}

/** Text in Inter. Font scaling stays on so Dynamic Type works. */
export function AppText({
  weight = 'regular',
  size = 15,
  lineHeight,
  color = colors.text,
  style,
  ...rest
}: AppTextProps) {
  const base: TextStyle = {
    fontFamily: fonts[weight],
    fontSize: size,
    lineHeight: lineHeight ?? Math.round(size * 1.4),
    color,
  };
  return <Text {...rest} style={StyleSheet.compose(base, style)} />;
}
