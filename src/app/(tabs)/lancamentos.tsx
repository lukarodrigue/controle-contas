import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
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
import type { Income, Transaction } from '@/data/types';
import { formatAmount, formatDayHeader } from '@/lib/format';
import { colors, spacing } from '@/theme';

type Row = { kind: 'charge'; charge: ChargeRow } | { kind: 'income'; income: Income };

export default function Lancamentos() {
  const { state, actions } = useStore();
  const toast = useToast();
  const { category, method } = useLookups();
  const [seq, setSeq] = useState<number | undefined>(undefined);
  const { cycle, current, isCurrent, charges, incomes, summary } = useCycleData(seq);
  const [details, setDetails] = useState<Transaction | null>(null);

  // Gastos e entradas agrupados por dia (mais recente primeiro). O total do dia soma só os gastos.
  const groups = useMemo(() => {
    const map = new Map<string, Row[]>();
    const push = (date: string, row: Row) => map.set(date, [...(map.get(date) ?? []), row]);
    for (const income of incomes) push(income.date, { kind: 'income', income });
    for (const charge of charges) push(charge.tx.date, { kind: 'charge', charge });
    return [...map.entries()]
      .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
      .map(([date, rows]) => ({
        date,
        rows,
        total: rows.reduce((s, r) => s + (r.kind === 'charge' ? r.charge.amountCents : 0), 0),
      }));
  }, [charges, incomes]);

  const removeTransaction = (tx: Transaction) =>
    confirmDelete(tx, async () => {
      try {
        await actions.deleteTransaction(tx.id);
        toast('Gasto excluído');
      } catch (e) {
        toast(errorMessage(e, 'Não deu para excluir. Tente de novo.'));
      }
    });

  const removeIncome = (income: Income) =>
    Alert.alert('Excluir esta entrada?', 'Se você guardou o valor na Reserva, esse lançamento também é excluído.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            await actions.deleteIncome(income.id);
            toast('Entrada excluída');
          } catch (e) {
            toast(errorMessage(e, 'Não deu para excluir. Tente de novo.'));
          }
        },
      },
    ]);

  const count = charges.length + incomes.length;
  const summaryLine = [
    `${count} ${count === 1 ? 'lançamento' : 'lançamentos'}`,
    `gastos ${formatAmount(summary.spentCents)}`,
    summary.extraIncomeCents > 0 ? `entradas ${formatAmount(summary.extraIncomeCents)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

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
            Nenhum gasto neste ciclo ainda.
          </Text>
          {isCurrent ? <Button label="Lançar gasto" onPress={() => router.push('/novo')} style={{ alignSelf: 'stretch' }} /> : null}
        </View>
      ) : (
        <>
          <Text variant="caption" color="textSecondary" style={{ fontVariant: ['tabular-nums'] }}>
            {summaryLine}
          </Text>
          {groups.map((g) => (
            <View key={g.date} style={{ gap: spacing.sm }}>
              <View style={styles.groupHeader}>
                <Text variant="caption" color="textSecondary">
                  {formatDayHeader(g.date)}
                </Text>
                {g.total > 0 ? (
                  <Text variant="caption" color="textSecondary" style={{ fontVariant: ['tabular-nums'] }}>
                    {formatAmount(g.total)}
                  </Text>
                ) : null}
              </View>
              <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
                {g.rows.map((row, i) => {
                  if (row.kind === 'income') {
                    const inc = row.income;
                    return (
                      <SwipeableRow key={`inc-${inc.id}`} enabled={isCurrent} onDelete={() => removeIncome(inc)}>
                        <Pressable
                          onLongPress={() => removeIncome(inc)}
                          accessibilityLabel={`Entrada ${inc.description || ''}, mais ${formatAmount(inc.amountCents)}`}
                          style={[styles.row, i > 0 && styles.rowBorder]}
                        >
                          <View style={[styles.iconCircle, { backgroundColor: colors.successSoft }]}>
                            <Icon name="plus" size={20} color="success" />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text numberOfLines={1}>{inc.description || 'Entrada'}</Text>
                            <Text variant="caption" color="textSecondary">
                              Entrada
                            </Text>
                          </View>
                          <Text variant="bodyStrong" color="success">{`+${formatAmount(inc.amountCents)}`}</Text>
                        </Pressable>
                      </SwipeableRow>
                    );
                  }
                  const ch = row.charge;
                  const cat = category(ch.tx.categoryId);
                  return (
                    <SwipeableRow key={`${ch.tx.id}-${ch.installment}`} enabled={isCurrent} onDelete={() => removeTransaction(ch.tx)}>
                      <Pressable
                        onPress={() => setDetails(ch.tx)}
                        onLongPress={() => removeTransaction(ch.tx)}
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
                              {ch.tx.description || cat?.name}
                            </Text>
                            {ch.tx.recurringId ? <Badge label="Fixo" tone="neutral" /> : null}
                          </View>
                          <Text variant="caption" color="textSecondary" numberOfLines={1}>
                            {`${cat?.name ?? ''} · ${method(ch.tx.paymentMethodId)?.name ?? ''}`}
                          </Text>
                        </View>
                        {ch.tx.installments > 1 ? <Badge label={`${ch.installment}/${ch.tx.installments}`} tone="neutral" /> : null}
                        <Text variant="bodyStrong">{formatAmount(ch.amountCents)}</Text>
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
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  iconCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
