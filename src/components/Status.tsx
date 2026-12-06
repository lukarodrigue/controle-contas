import { StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '@/theme';
import { Text } from './Text';

export type BadgeTone = 'success' | 'warning' | 'danger' | 'neutral';

const TONE = {
  success: { bg: colors.successSoft, fg: 'success' },
  warning: { bg: colors.warningSoft, fg: 'warning' },
  danger: { bg: colors.dangerSoft, fg: 'danger' },
  neutral: { bg: colors.surfaceMuted, fg: 'textSecondary' },
} as const;

/** Badge de status: sempre com texto, nunca só cor. */
export function Badge({ label, tone }: { label: string; tone: BadgeTone }) {
  const t = TONE[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]}>
      <Text variant="small" color={t.fg}>
        {label}
      </Text>
    </View>
  );
}

/** Barra de progresso de 8 pt; o preenchimento para em 100%. */
export function ProgressBar({ pct, tone, accessibilityLabel }: { pct: number; tone: Exclude<BadgeTone, 'neutral'>; accessibilityLabel: string }) {
  const width = `${Math.max(0, Math.min(100, pct))}%` as const;
  return (
    <View
      style={styles.track}
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.min(100, pct) }}
    >
      <View style={[styles.fill, { width, backgroundColor: colors[tone] }]} />
    </View>
  );
}

/** Bloco cinza para o estado de carregamento. */
export function Skeleton({ height = 16, width = '100%' }: { height?: number; width?: number | `${number}%` }) {
  return <View style={{ height, width, borderRadius: 8, backgroundColor: colors.surfaceMuted }} />;
}

const styles = StyleSheet.create({
  badge: { height: 22, paddingHorizontal: spacing.sm, borderRadius: radius.full, justifyContent: 'center', alignSelf: 'flex-start' },
  track: { height: 8, borderRadius: radius.full, backgroundColor: colors.surfaceMuted, overflow: 'hidden' },
  fill: { height: 8, borderRadius: radius.full },
});
