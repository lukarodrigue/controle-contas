import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, spacing, TOUCH } from '@/theme';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'text' | 'danger-text';

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
  /** Botão pequeno (ex.: "Pagar" dentro de uma linha). */
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/** Botão principal (52 pt, fundo primary), secundário (contorno) e de texto. */
export function Button({ label, onPress, variant = 'primary', disabled, loading, compact, style, accessibilityLabel }: ButtonProps) {
  const isFilled = variant === 'primary';
  const isOutline = variant === 'secondary';
  const textColor = isFilled ? 'onPrimary' : variant === 'danger-text' ? 'danger' : isOutline ? 'textPrimary' : 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        compact ? styles.compact : isFilled || isOutline ? styles.full : styles.textOnly,
        isFilled && styles.primary,
        isOutline && styles.secondary,
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
        style,
      ]}
    >
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator color={isFilled ? colors.onPrimary : colors.primary} />
        ) : (
          <Text variant={compact ? 'caption' : 'bodyStrong'} color={textColor} style={compact ? styles.compactText : null}>
            {label}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  full: { height: 52, paddingHorizontal: spacing.lg },
  compact: { minHeight: TOUCH, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  textOnly: { minHeight: TOUCH, paddingHorizontal: spacing.xs },
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.85 },
  content: { flexDirection: 'row', alignItems: 'center' },
  compactText: { fontFamily: 'Inter_500Medium' },
});
