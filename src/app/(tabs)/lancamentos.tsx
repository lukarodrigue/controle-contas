import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Card } from '@/components/Surface';
import { Badge } from '@/components/Status';
import { Icon } from '@/components/Icon';
import { CycleSelector } from '@/components/CycleSelector';
import { SwipeableRow } from '@/components/SwipeableRow';
import { TransactionDetails, confirmDelete } from '@/components/TransactionDetails';
import { useToast } from '@/components/Toast';
import { errorMessage, useStore } from '@/data/store';
import { useCycleData, useLookups } from '@/data/selectors';
import type { ChargeRow } from '@/domain/budget';
import type { Transaction } from '@/data/types';
import { formatAmount, formatDayHeader } from '@/lib/format';
import { colors, spacing } from '@/theme';

export default function Lancamentos() {
  const { state, actions } = useStore();
  const toast = useToast();
  const { category, method } = useLookups();
  const [seq, setSeq] = useState<number | undefined>(undefined);
  const { cycle, current, isCurrent, charges, summary } = useCycleData(seq);
  const [details, setDetails] = useState<Transaction | null>(null);

  // Agrupa por dia (mais recente primeiro), com total do dia.
  const groups = useMemo(() => {
    const map = new Map<string, ChargeRow[]>();
    for (const row of charges) map.set(row.tx.date, [...(map.get(row.tx.date) ?? []), row]);
    return [...map.entries()].map(([date, rows]) => ({
      date,
      rows,
      total: rows.reduce((s, r) => s + r.amountCents, 0),
    }));
  }, [charges]);

  const remove = (tx: Transaction) =>
    confirmDelete(tx, async () => {
      try {
        await actions.deleteTransaction(tx.id);
        toast('Gasto excluído');
      } catch (e) {
        toast(errorMessage(e, 'Não deu para excluir. Tente de novo.'));
      }
    });

  const count = charges.length;

  return (
    <Screen title="Lançamentos" refreshable>
      <CycleSelector
        cycle={cycle}
        canPrev={state.cycles.some((c) => c.seq === cycle.seq - 1)}
        canNext={!isCurrent}
        onPrev={() => setSeq(cycle.seq - 1)}
        onNext={() => setSeq(cycle.seq + 1 >= current.seq ? undefined : cycle.seq + 1)}
      />

      {count === 0 ? (
        <View style={styles.empty}>
          <Icon name="receipt" size={32} />
          <Text color="textSecondary" align="center">
            {cycle.archivedSpentCents
              ? `Os gastos deste ciclo não estão nos dados de exemplo. Total gasto: ${formatAmount(summary.spentCents)}.`
              : 'Nenhum gasto neste ciclo ainda.'}
          </Text>
          {isCurrent ? <Button label="Lançar gasto" onPress={() => router.push('/novo')} style={{ alignSelf: 'stretch' }} /> : null}
        </View>
      ) : (
        <>
          <Text variant="caption" color="textSecondary" style={{ fontVariant: ['tabular-nums'] }}>
            {`${count} ${count === 1 ? 'lançamento' : 'lançamentos'} · total ${formatAmount(summary.spentCents)}`}
          </Text>
          {groups.map((g) => (
            <View key={g.date} style={{ gap: spacing.sm }}>
              <View style={styles.groupHeader}>
                <Text variant="caption" color="textSecondary">
                  {formatDayHeader(g.date)}
                </Text>
                <Text variant="caption" color="textSecondary" style={{ fontVariant: ['tabular-nums'] }}>
                  {formatAmount(g.total)}
                </Text>
              </View>
              <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
                {g.rows.map((row, i) => {
                  const cat = category(row.tx.categoryId);
                  return (
                    <SwipeableRow key={`${row.tx.id}-${row.installment}`} enabled={isCurrent} onDelete={() => remove(row.tx)}>
                      <Pressable
                        onPress={() => setDetails(row.tx)}
                        onLongPress={() => remove(row.tx)}
                        accessibilityRole="button"
                        accessibilityHint="Toque para ver detalhes"
                        style={[styles.row, i > 0 && styles.rowBorder]}
                      >
                        <View style={styles.iconCircle}>
                          <Icon name={cat?.icon ?? 'ellipsis'} size={20} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={styles.titleLine}>
                            <Text numberOfLines={1} style={{ flexShrink: 1 }}>
                              {row.tx.description || cat?.name}
                            </Text>
                            {row.tx.recurringId ? <Badge label="Fixo" tone="neutral" /> : null}
                          </View>
                          <Text variant="caption" color="textSecondary" numberOfLines={1}>
                            {`${cat?.name ?? ''} · ${method(row.tx.paymentMethodId)?.name ?? ''}`}
                          </Text>
                        </View>
                        {row.tx.installments > 1 ? <Badge label={`${row.installment}/${row.tx.installments}`} tone="neutral" /> : null}
                        <Text variant="bodyStrong">{formatAmount(row.amountCents)}</Text>
                      </Pressable>
                    </SwipeableRow>
                  );
                })}
              </Card>
            </View>
          ))}
        </>
      )}

      <TransactionDetails tx={details} onClose={() => setDetails(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl },
  groupHeader: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, backgroundColor: colors.surface },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  iconCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
