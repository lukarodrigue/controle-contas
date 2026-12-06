import { Text as RNText, type TextProps } from 'react-native';
import { colors, typography, type ColorName, type TypographyVariant } from '@/theme';

export interface AppTextProps extends TextProps {
  variant?: TypographyVariant;
  color?: ColorName;
  align?: 'left' | 'center' | 'right';
}

/** Texto com os estilos da escala tipográfica do doc (display, title, heading, body...). */
export function Text({ variant = 'body', color = 'textPrimary', align, style, ...rest }: AppTextProps) {
  return (
    <RNText
      maxFontSizeMultiplier={1.3}
      style={[typography[variant], { color: colors[color] }, align ? { textAlign: align } : null, style]}
      {...rest}
    />
  );
}
