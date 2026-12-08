import { useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { colors, spacing, TOUCH } from '@/theme';
import { useStore } from '@/data/store';
import { Text } from './Text';
import { Icon } from './Icon';

/**
 * Tela padrão: fundo background, margem lateral 16, rolagem vertical.
 * `footer` fica fixo no rodapé (ex.: botão principal).
 */
export function Screen({
  title,
  back,
  onBack,
  children,
  footer,
  refreshable,
  right,
  edges = ['top'],
}: {
  title?: string;
  back?: boolean;
  /** Ação do voltar; padrão: voltar na navegação. */
  onBack?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  refreshable?: boolean;
  right?: ReactNode;
  edges?: ('top' | 'bottom')[];
}) {
  const { actions } = useStore();
  const [refreshing, setRefreshing] = useState(false);
  // Puxar para baixo recarrega os dados do Supabase.
  const onRefresh = async () => {
    setRefreshing(true);
    await actions.reload().catch(() => undefined);
    setRefreshing(false);
  };
  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      {back || title || right ? (
        <View style={[styles.header, back && { paddingLeft: spacing.xs }]}>
          {back ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={onBack ?? (() => router.back())} style={styles.back}>
              <Icon name="chevron-left" color="textPrimary" />
            </Pressable>
          ) : null}
          {title ? (
            <Text variant="title" style={{ flex: 1 }} accessibilityRole="header">
              {title}
            </Text>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          {right}
        </View>
      ) : null}
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={refreshable ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} /> : undefined}
      >
        {children}
      </ScrollView>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.pageMargin,
    gap: spacing.xs,
  },
  back: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: spacing.pageMargin, paddingTop: spacing.sm, paddingBottom: spacing.xxl, gap: spacing.cardGap },
  footer: { paddingHorizontal: spacing.pageMargin, paddingTop: spacing.sm, paddingBottom: spacing.lg, backgroundColor: colors.background },
});
