import { Pressable, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { colors, radius, spacing } from '@/theme';
import { Text } from './Text';
import { Icon } from './Icon';
import type { BadgeTone } from './Status';
import { Badge } from './Status';

/** Cartão: surface, borda de 1 pt, cantos 16, padding 16. */
export function Card({ style, children, tone, ...rest }: ViewProps & { tone?: 'primary-soft' | 'danger-soft' }) {
  return (
    <View
      style={[
        styles.card,
        tone === 'primary-soft' && { backgroundColor: colors.primarySoft, borderColor: colors.primarySoft },
        tone === 'danger-soft' && { backgroundColor: colors.dangerSoft, borderColor: colors.dangerSoft },
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}

export function PressableCard({
  onPress,
  children,
  style,
  accessibilityLabel,
}: {
  onPress: () => void;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }, style]}
    >
      {children}
    </Pressable>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.divider, style]} />;
}

/** Título de seção dentro de cartão. */
export function CardTitle({ children }: { children: React.ReactNode }) {
  return <Text variant="heading">{children}</Text>;
}

/** Linha de configuração (52 pt) com valor à direita e seta. */
export function SettingsRow({
  label,
  value,
  onPress,
  danger,
  chevron = true,
  badge,
}: {
  label: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
  chevron?: boolean;
  badge?: { label: string; tone: BadgeTone };
}) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.settingsRow, pressed && onPress ? { opacity: 0.7 } : null]}
    >
      <Text color={danger ? 'danger' : 'textPrimary'} style={{ flex: 1 }}>
        {label}
      </Text>
      {badge ? <Badge label={badge.label} tone={badge.tone} /> : null}
      {value ? (
        <Text color="textSecondary" style={{ marginLeft: spacing.sm }}>
          {value}
        </Text>
      ) : null}
      {chevron && onPress && !danger ? <Icon name="chevron-right" size={20} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: spacing.lg,
    gap: spacing.md,
  },
  divider: { height: 1, backgroundColor: colors.border },
  settingsRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
