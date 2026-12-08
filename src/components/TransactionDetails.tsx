import { Alert, StyleSheet, View } from 'react-native';
import { formatAmount, formatCycleRange, formatFullDate } from '@/lib/format';
import { predictedCycleEnd, nextPaydayAfter } from '@/domain/cycles';
import { errorMessage, useStore } from '@/data/store';
import { useLookups } from '@/data/selectors';
import type { Cycle, Transaction } from '@/data/types';
import { spacing } from '@/theme';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { Button } from './Button';
import { Divider } from './Surface';
import { useToast } from './Toast';

/** Confirmação de exclusão (diálogo do sistema), com o texto de compra parcelada do doc. */
export function confirmDelete(tx: Transaction, onConfirm: () => void) {
  if (tx.installments > 1) {
    Alert.alert(
      `Excluir ${tx.description}?`,
      `As ${tx.installments} parcelas (${formatAmount(tx.amountCents)} no total) serão excluídas, inclusive as dos próximos ciclos.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Excluir', style: 'destructive', onPress: onConfirm },
      ],
    );
  } else {
    Alert.alert('Excluir este gasto?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Excluir', style: 'destructive', onPress: onConfirm },
    ]);
  }
}

/** Faixa de datas de um ciclo, mesmo que ele ainda não exista (parcelas futuras). */
function cycleRangeFor(seq: number, cycles: Cycle[], rule: Parameters<typeof predictedCycleEnd>[1]): string {
  const known = cycles.find((c) => c.seq === seq);
  if (known) return formatCycleRange(known.start, known.end);
  // Ciclo futuro: projeta a partir do último ciclo conhecido.
  const last = cycles[cycles.length - 1];
  let start = last.start;
  for (let s = last.seq; s < seq; s++) start = nextPaydayAfter(start, rule);
  return formatCycleRange(start, predictedCycleEnd(start, rule));
}

/** Folha de detalhes (só leitura) com o botão "Excluir gasto". */
export function TransactionDetails({ tx, onClose }: { tx: Transaction | null; onClose: () => void }) {
  const { state, actions } = useStore();
  const { category, method } = useLookups();
  const toast = useToast();
  if (!tx) return <Sheet visible={false} onClose={onClose}>{null}</Sheet>;
  const rows: [string, string][] = [
    ['Valor', formatAmount(tx.amountCents)],
    ['Data', formatFullDate(tx.date)],
    ['Categoria', category(tx.categoryId)?.name ?? '—'],
    ['Forma de pagamento', method(tx.paymentMethodId)?.name ?? '—'],
  ];
  return (
    <Sheet
      visible
      onClose={onClose}
      title={tx.description || 'Detalhes'}
      footer={
        <Button
          variant="danger-text"
          label="Excluir gasto"
          onPress={() =>
            confirmDelete(tx, async () => {
              try {
                await actions.deleteTransaction(tx.id);
                onClose();
                toast('Gasto excluído');
              } catch (e) {
                toast(errorMessage(e, 'Não deu para excluir. Tente de novo.'));
              }
            })
          }
        />
      }
    >
      {rows.map(([label, value]) => (
        <View key={label} style={styles.row}>
          <Text color="textSecondary">{label}</Text>
          <Text variant="bodyStrong">{value}</Text>
        </View>
      ))}
      {tx.installments > 1 ? (
        <View style={{ gap: spacing.sm }}>
          <Divider />
          <Text variant="caption" color="textSecondary">
            Parcelas
          </Text>
          {tx.charges.map((c) => (
            <Text key={c.installment} style={{ fontVariant: ['tabular-nums'] }}>
              {`${c.installment}/${tx.installments} · ${formatAmount(c.amountCents)} · ciclo ${cycleRangeFor(c.cycleSeq, state.cycles, state.paydayRule)}`}
            </Text>
          ))}
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
});
