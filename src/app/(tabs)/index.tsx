import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Card, CardTitle, Divider, PressableCard } from '@/components/Surface';
import { Badge, ProgressBar, type BadgeTone } from '@/components/Status';
import { Icon } from '@/components/Icon';
import { CycleSelector } from '@/components/CycleSelector';
import { Sheet } from '@/components/Sheet';
import { MoneyInput } from '@/components/Fields';
import { useToast } from '@/components/Toast';
import { errorMessage, useStore } from '@/data/store';
import { useCycleData, useLookups } from '@/data/selectors';
import type { ClassStatus } from '@/domain/budget';
import type { Recurring } from '@/data/types';
import { formatAmount, formatDayMonth, formatFullDate, formatMoney, formatMoneyShort } from '@/lib/format';
import { spacing } from '@/theme';

const CLASS_BADGE: Record<ClassStatus, { label: string; tone: Exclude<BadgeTone, 'neutral'> }> = {
  dentro: { label: 'Dentro', tone: 'success' },
  atencao: { label: 'Atenção', tone: 'warning' },
  estourou: { label: 'Estourou', tone: 'danger' },
  abaixo: { label: 'Abaixo da meta', tone: 'warning' },
  ok: { label: 'Na meta', tone: 'success' },
};

function nextDay(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

export default function Dashboard() {
  const { state, actions } = useStore();
  const toast = useToast();
  const { method, category } = useLookups();
  const [seq, setSeq] = useState<number | undefined>(undefined);
  const data = useCycleData(seq);
  const { cycle, current, isCurrent, summary, classes, critical, cuts, pending } = data;

  const [paying, setPaying] = useState<Recurring | null>(null);
  const [payAmount, setPayAmount] = useState(0);

  const predictedPayday = nextDay(current.end);
  const paydayReached = isCurrent && state.today >= predictedPayday;
  const subtitle = isCurrent ? `Ciclo atual · dia ${summary.dayOfCycle} de ${summary.cycleDays}` : 'Ciclo encerrado';

  const hasSeq = (s: number) => state.cycles.some((c) => c.seq === s);

  const breakdown = useMemo(() => {
    const cols = [
      { label: 'Salário', value: summary.incomeCents },
      ...(summary.extraIncomeCents > 0 ? [{ label: 'Extras', value: summary.extraIncomeCents }] : []),
      { label: 'Gastos', value: summary.spentCents },
      ...(isCurrent ? [{ label: 'Fixos a pagar', value: summary.pendingFixedCents }] : []),
    ];
    if (summary.openingCents !== 0) cols.unshift({ label: 'Do ciclo anterior', value: summary.openingCents });
    return cols;
  }, [summary, isCurrent]);

  const freeValue = cycle.closing ? cycle.closing.leftoverCents : summary.freeCents;

  const closingText = (() => {
    const c = cycle.closing;
    if (!c) return null;
    if (c.leftoverCents < 0) return `Faltaram ${formatAmount(-c.leftoverCents)}, descontados do ciclo seguinte`;
    const parts = [
      c.toNextCents > 0 ? `${formatAmount(c.toNextCents)} para o próximo ciclo` : null,
      c.toReserveCents > 0 ? `${formatAmount(c.toReserveCents)} para Reserva` : null,
      c.toInvestCents > 0 ? `${formatAmount(c.toInvestCents)} para Investimento` : null,
    ].filter(Boolean);
    return `${formatAmount(c.leftoverCents)} · ${parts.join(', ')}`;
  })();

  const [payingSaving, setPayingSaving] = useState(false);
  const confirmPay = async () => {
    if (!paying) return;
    setPayingSaving(true);
    try {
      await actions.addTransaction({
        description: paying.description,
        amountCents: payAmount,
        date: state.today,
        categoryId: paying.categoryId,
        paymentMethodId: paying.paymentMethodId,
        installments: 1,
        recurringId: paying.id,
      });
      const newFree = summary.freeCents - (payAmount - paying.amountCents);
      toast(`${paying.description} pago · livre ${formatMoney(newFree)}`);
      setPaying(null);
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setPayingSaving(false);
    }
  };

  return (
    <Screen refreshable>
      <CycleSelector
        cycle={cycle}
        subtitle={subtitle}
        canPrev={hasSeq(cycle.seq - 1)}
        canNext={!isCurrent}
        onPrev={() => setSeq(cycle.seq - 1)}
        onNext={() => setSeq(cycle.seq + 1 >= current.seq ? undefined : cycle.seq + 1)}
      />

      {paydayReached ? (
        <Card tone="primary-soft">
          <Text>Hoje é o dia previsto do pagamento. O salário caiu?</Text>
          <Button label="Salário caiu" onPress={() => router.push('/salario')} />
        </Card>
      ) : null}

      {/* Cartão Livre */}
      <Card>
        <View style={{ gap: spacing.xs }}>
          <Text variant="caption" color="textSecondary">
            {cycle.closing ? 'Resultado do ciclo' : 'Livre no ciclo'}
          </Text>
          <Text variant="display" color={freeValue < 0 ? 'danger' : 'textPrimary'} adjustsFontSizeToFit numberOfLines={1}>
            {formatMoney(freeValue)}
          </Text>
          {isCurrent ? (
            <Text color="textSecondary" style={{ fontVariant: ['tabular-nums'] }}>
              {summary.freeCents < 0
                ? 'Você passou do salário deste ciclo.'
                : `${formatMoneyShort(summary.perDayCents)} por dia até ${formatDayMonth(cycle.end)}`}
            </Text>
          ) : closingText ? (
            <Text color="textSecondary">{closingText}</Text>
          ) : null}
        </View>
        <Divider />
        <View style={styles.breakdown}>
          {breakdown.map((col) => (
            <View key={col.label} style={styles.breakdownCol}>
              <Text variant="caption" color="textSecondary">
                {col.label}
              </Text>
              <Text variant="bodyStrong" color={col.value < 0 ? 'danger' : 'textPrimary'}>
                {formatAmount(col.value)}
              </Text>
            </View>
          ))}
        </View>
      </Card>

      {/* Reservado para faturas */}
      {isCurrent && summary.reservedCents > 0 ? (
        <PressableCard onPress={() => router.navigate('/faturas')} accessibilityLabel="Reservado para faturas" style={styles.rowCard}>
          <Icon name="credit-card" />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Text variant="heading">Reservado para faturas</Text>
            <Text variant="caption" color="textSecondary">
              {`Já saiu do livre. Próximo vencimento: ${summary.nextDueDate ? formatDayMonth(summary.nextDueDate) : '—'}.`}
            </Text>
          </View>
          <Text variant="bodyStrong">{formatMoney(summary.reservedCents)}</Text>
          <Icon name="chevron-right" size={20} />
        </PressableCard>
      ) : null}

      {/* 50/30/20 */}
      <Card>
        <CardTitle>Para onde foi o salário</CardTitle>
        {classes.map((c) => {
          const badge = CLASS_BADGE[c.status];
          return (
            <View key={c.budgetClass} style={{ gap: spacing.xs }}>
              <View style={styles.between}>
                <Text variant="bodyStrong">{c.label}</Text>
                <Badge label={badge.label} tone={badge.tone} />
              </View>
              <ProgressBar
                pct={c.pct}
                tone={badge.tone}
                accessibilityLabel={`${c.label}, ${Math.round(c.realizedCents / 100)} de ${Math.round(c.targetCents / 100)} reais, ${badge.label.toLowerCase()}`}
              />
              <Text variant="caption" color="textSecondary" style={{ fontVariant: ['tabular-nums'] }}>
                {`${formatAmount(c.realizedCents)} de ${formatAmount(c.targetCents)} · meta ${c.targetPct}%`}
              </Text>
            </View>
          );
        })}
      </Card>

      {/* Precisa de atenção */}
      {summary.spentCents > 0 ? (
        <Card>
          <CardTitle>Precisa de atenção</CardTitle>
          {critical.length === 0 ? (
            <Text color="success">Nenhuma categoria passou do limite.</Text>
          ) : (
            critical.map((row) => (
              <View key={row.category.id} style={styles.between}>
                <View style={styles.rowLeft}>
                  <Icon name={row.category.icon} />
                  <View style={{ flex: 1 }}>
                    <Text>{row.category.name}</Text>
                    <Text variant="caption" color="textSecondary" style={{ fontVariant: ['tabular-nums'] }}>
                      {`${formatAmount(row.spentCents)} de ${formatAmount(row.limitCents)}${
                        row.projectionCents !== null && row.status === 'em_risco' ? ` · projeção ${formatAmount(row.projectionCents)}` : ''
                      }`}
                    </Text>
                  </View>
                </View>
                <Badge label={row.status === 'estourou' ? 'Estourou' : 'Em risco'} tone={row.status === 'estourou' ? 'danger' : 'warning'} />
              </View>
            ))
          )}
        </Card>
      ) : null}

      {/* Onde dá para economizar */}
      <Card>
        <CardTitle>
          {cuts.excessCents > 0 ? `Corte ${formatMoney(cuts.excessCents)} para voltar à meta` : 'Onde dá para economizar no próximo ciclo'}
        </CardTitle>
        {cuts.rows.length === 0 ? (
          <Text color="textSecondary">Lance seus gastos para ver onde dá para economizar.</Text>
        ) : (
          cuts.rows.map((row) => (
            <View key={row.category.id} style={styles.between}>
              <View style={{ flex: 1 }}>
                <Text>{row.category.name}</Text>
                {row.suggestedCutCents !== null ? (
                  <Text variant="caption" color="textSecondary">
                    {`Corte sugerido: ${formatAmount(row.suggestedCutCents)}`}
                  </Text>
                ) : null}
              </View>
              <Text variant="bodyStrong">{formatAmount(row.spentCents)}</Text>
            </View>
          ))
        )}
      </Card>

      {/* Fixos a pagar */}
      {isCurrent ? (
        <Card>
          <CardTitle>Fixos a pagar</CardTitle>
          {pending.length === 0 ? (
            <Text color="textSecondary">Todos os fixos deste ciclo estão pagos.</Text>
          ) : (
            pending.map((r, i) => (
              <View key={r.id} style={{ gap: spacing.md }}>
                {i > 0 ? <Divider /> : null}
                <View style={styles.between}>
                  <View style={{ flex: 1 }}>
                    <Text>{r.description}</Text>
                    <Text variant="caption" color="textSecondary">
                      {`Vence dia ${r.day} · ${method(r.paymentMethodId)?.name ?? ''}`}
                    </Text>
                  </View>
                  <Text variant="bodyStrong">{formatAmount(r.amountCents)}</Text>
                  <Button
                    compact
                    variant="secondary"
                    label="Pagar"
                    accessibilityLabel={`Pagar ${r.description}`}
                    onPress={() => {
                      setPayAmount(r.amountCents);
                      setPaying(r);
                    }}
                  />
                </View>
              </View>
            ))
          )}
        </Card>
      ) : null}

      {isCurrent && !paydayReached ? (
        <View style={styles.between}>
          <Text variant="caption" color="textSecondary">
            {`Próximo pagamento previsto: ${formatDayMonth(predictedPayday)}`}
          </Text>
          <Button variant="text" label="Salário caiu" onPress={() => router.push('/salario')} />
        </View>
      ) : null}

      <Sheet
        visible={paying !== null}
        onClose={() => setPaying(null)}
        title={paying?.description}
        footer={<Button label="Confirmar pagamento" disabled={payAmount === 0} loading={payingSaving} onPress={confirmPay} />}
      >
        <MoneyInput size="field" label="Valor" value={payAmount} onChange={setPayAmount} />
        <View style={styles.between}>
          <Text variant="caption" color="textSecondary">
            {`Hoje, ${formatFullDate(state.today)}`}
          </Text>
          <Text variant="caption" color="textSecondary">
            {paying ? `${method(paying.paymentMethodId)?.name ?? ''} · ${category(paying.categoryId)?.name ?? ''}` : ''}
          </Text>
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Quebra linha quando há muitas colunas (saldo anterior + salário + extras + gastos + fixos).
  breakdown: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md, columnGap: spacing.sm },
  breakdownCol: { flexBasis: '30%', flexGrow: 1, gap: spacing.xs },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flex: 1 },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
