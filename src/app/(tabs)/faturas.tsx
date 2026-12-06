import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Card, Divider } from '@/components/Surface';
import { Badge } from '@/components/Status';
import { Icon } from '@/components/Icon';
import { TransactionDetails } from '@/components/TransactionDetails';
import { useStore } from '@/data/store';
import { upcomingInvoices } from '@/domain/budget';
import { closingForDue } from '@/domain/invoices';
import type { Transaction } from '@/data/types';
import { formatAmount, formatDayMonth, formatFullDate } from '@/lib/format';
import { spacing } from '@/theme';

export default function Faturas() {
  const { state } = useStore();
  const [open, setOpen] = useState<string | null>(null);
  const [details, setDetails] = useState<Transaction | null>(null);
  const cards = state.paymentMethods.filter((m) => m.type === 'credit' && !m.archived);

  return (
    <Screen title="Faturas" refreshable>
      <Text variant="caption" color="textSecondary">
        Quando cada fatura vai ser cobrada. Essas compras já saíram do seu livre.
      </Text>

      {cards.length === 0 ? (
        <View style={styles.empty}>
          <Icon name="credit-card" size={32} />
          <Text color="textSecondary" align="center">
            Você ainda não cadastrou cartão de crédito.
          </Text>
          <Button label="Adicionar cartão" onPress={() => router.push('/config/pagamentos')} style={{ alignSelf: 'stretch' }} />
        </View>
      ) : null}

      {cards.map((card) => {
        const invoices = upcomingInvoices(card, state.transactions, state.today, (due) =>
          closingForDue(due, card.closingDay ?? 1, card.dueDay ?? 1),
        );
        const total = invoices.reduce((s, i) => s + i.totalCents, 0);
        return (
          <Card key={card.id}>
            <View style={styles.header}>
              <Icon name="credit-card" />
              <View style={{ flex: 1 }}>
                <Text variant="heading">{card.name}</Text>
                <Text variant="caption" color="textSecondary">
                  {`Fecha dia ${card.closingDay} · vence dia ${card.dueDay}`}
                </Text>
              </View>
            </View>

            {invoices.length === 0 ? (
              <Text color="textSecondary">Nenhuma compra a vencer neste cartão.</Text>
            ) : (
              invoices.map((inv, i) => {
                const key = `${card.id}-${inv.dueDate}`;
                const expanded = open === key;
                return (
                  <View key={key} style={{ gap: spacing.sm }}>
                    <Divider />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded }}
                      accessibilityLabel={`Fatura de ${formatFullDate(inv.dueDate)}, ${formatAmount(inv.totalCents)}`}
                      onPress={() => setOpen(expanded ? null : key)}
                      style={styles.invoiceRow}
                    >
                      <View style={{ flex: 1, gap: spacing.xs }}>
                        <View style={styles.titleLine}>
                          <Text variant="bodyStrong">{formatFullDate(inv.dueDate)}</Text>
                          {i === 0 ? <Badge label="Próxima" tone="neutral" /> : null}
                        </View>
                        <Text variant="caption" color="textSecondary">
                          {`${inv.items.length} ${inv.items.length === 1 ? 'item' : 'itens'} · fecha ${formatDayMonth(inv.closingDate)}`}
                        </Text>
                      </View>
                      <Text variant="bodyStrong">{formatAmount(inv.totalCents)}</Text>
                      <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={20} />
                    </Pressable>
                    {expanded
                      ? inv.items.map((item) => (
                          <Pressable
                            key={`${item.tx.id}-${item.installment}`}
                            onPress={() => setDetails(item.tx)}
                            accessibilityRole="button"
                            style={styles.itemRow}
                          >
                            <Text style={{ flex: 1 }} numberOfLines={1}>
                              {item.tx.installments > 1 ? `${item.tx.description} · ${item.installment}/${item.tx.installments}` : item.tx.description}
                            </Text>
                            <Text color="textSecondary" style={{ fontVariant: ['tabular-nums'] }}>
                              {formatAmount(item.amountCents)}
                            </Text>
                          </Pressable>
                        ))
                      : null}
                  </View>
                );
              })
            )}

            {invoices.length > 0 ? (
              <>
                <Divider />
                <Text variant="caption" color="textSecondary" style={{ fontVariant: ['tabular-nums'] }}>
                  {`Total a vencer: ${formatAmount(total)}`}
                </Text>
              </>
            ) : null}
          </Card>
        );
      })}

      <TransactionDetails tx={details} onClose={() => setDetails(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  invoiceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44, paddingLeft: spacing.md },
});
