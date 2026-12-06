import { Pressable, StyleSheet, View } from 'react-native';
import { spacing, TOUCH } from '@/theme';
import { formatCycleRange } from '@/lib/format';
import type { Cycle } from '@/data/types';
import { Text } from './Text';
import { Icon } from './Icon';

/** Setas ‹ › com "05/12 a 06/01" e a legenda do ciclo. › desabilita no ciclo atual. */
export function CycleSelector({
  cycle,
  subtitle,
  canPrev,
  canNext,
  onPrev,
  onNext,
}: {
  cycle: Cycle;
  subtitle?: string;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ciclo anterior"
        disabled={!canPrev}
        onPress={onPrev}
        style={[styles.arrow, !canPrev && styles.disabled]}
      >
        <Icon name="chevron-left" color="textPrimary" />
      </Pressable>
      <View style={styles.center}>
        <Text variant="heading" style={{ fontVariant: ['tabular-nums'] }}>
          {formatCycleRange(cycle.start, cycle.end)}
        </Text>
        {subtitle ? (
          <Text variant="caption" color="textSecondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Próximo ciclo"
        disabled={!canNext}
        onPress={onNext}
        style={[styles.arrow, !canNext && styles.disabled]}
      >
        <Icon name="chevron-right" color={canNext ? 'textPrimary' : 'textMuted'} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.xs },
  arrow: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
  center: { alignItems: 'center' },
});
