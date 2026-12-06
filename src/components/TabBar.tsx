import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, TOUCH } from '@/theme';
import { Text } from './Text';
import { Icon, type AnyIconName } from './Icon';

const TABS: Record<string, { label: string; icon: AnyIconName }> = {
  index: { label: 'Início', icon: 'home' },
  lancamentos: { label: 'Lançamentos', icon: 'list' },
  faturas: { label: 'Faturas', icon: 'credit-card' },
  ajustes: { label: 'Ajustes', icon: 'settings' },
};

/**
 * Barra de abas do doc: Início, Lançamentos, + (centro), Faturas, Ajustes.
 * Altura 64 + área segura; o + é um círculo de 56 pt, 12 pt mais alto, que abre /novo.
 */
export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const routes = state.routes.filter((r) => TABS[r.name]);
  const left = routes.slice(0, 2);
  const right = routes.slice(2);

  const renderTab = (route: (typeof routes)[number]) => {
    const meta = TABS[route.name];
    const focused = state.routes[state.index]?.key === route.key;
    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={meta.label}
        onPress={() => {
          if (!focused) navigateToTab(route.key);
        }}
        style={styles.tab}
      >
        <Icon name={meta.icon} color={focused ? 'primary' : 'textMuted'} />
        <Text variant="small" color={focused ? 'primary' : 'textMuted'} numberOfLines={1}>
          {meta.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
      {left.map(renderTab)}
      <View style={styles.tab}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Novo gasto"
          onPress={() => router.push('/novo')}
          style={({ pressed }) => [styles.plus, pressed && { opacity: 0.85 }]}
        >
          <Icon name="plus" size={28} color="onPrimary" />
        </Pressable>
      </View>
      {right.map(renderTab)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    minHeight: 64,
  },
  tab: { flex: 1, minHeight: TOUCH, alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  plus: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ translateY: -12 }],
  },
});
