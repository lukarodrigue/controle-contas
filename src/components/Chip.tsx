import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '@/theme';
import { Text } from './Text';
import { Icon, type AnyIconName } from './Icon';

export function Chip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: AnyIconName;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected ? styles.selected : styles.unselected]}
    >
      {icon ? <Icon name={icon} size={16} color={selected ? 'onPrimary' : 'textSecondary'} /> : null}
      <Text color={selected ? 'onPrimary' : 'textPrimary'} variant="caption" style={{ fontFamily: 'Inter_500Medium' }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Grupo de chips de seleção única. `scroll` = rolagem horizontal; senão quebra linha. */
export function ChipGroup<T extends string>({
  options,
  value,
  onChange,
  scroll,
}: {
  options: { value: T; label: string; icon?: AnyIconName }[];
  value: T | null;
  onChange: (v: T) => void;
  scroll?: boolean;
}) {
  const chips = options.map((o) => (
    <Chip key={o.value} label={o.label} icon={o.icon} selected={o.value === value} onPress={() => onChange(o.value)} />
  ));
  if (scroll) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} keyboardShouldPersistTaps="handled">
        {chips}
      </ScrollView>
    );
  }
  return (
    <View style={[styles.row, styles.wrap]} accessibilityRole="radiogroup">
      {chips}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    height: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  selected: { backgroundColor: colors.primary },
  unselected: { backgroundColor: colors.surfaceMuted },
  row: { flexDirection: 'row', gap: spacing.sm },
  wrap: { flexWrap: 'wrap' },
});
