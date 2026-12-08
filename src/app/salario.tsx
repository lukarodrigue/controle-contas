import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Card } from '@/components/Surface';
import { ChipGroup } from '@/components/Chip';
import { DateField, MoneyInput } from '@/components/Fields';
import { Icon, type AnyIconName } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { errorMessage, useStore } from '@/data/store';
import { useCycleData } from '@/data/selectors';
import { formatAmount, formatCycleRange, formatFullDate, formatMoney } from '@/lib/format';
import { colors, fonts, radius, spacing } from '@/theme';

/** Campo de valor pequeno, alinhado à direita, para a divisão da sobra. */
function SmallMoney({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  const text = formatAmount(value);
  return (
    <TextInput
      accessibilityLabel={label}
      value={text}
      keyboardType="number-pad"
      selection={{ start: text.length, end: text.length }}
      onChangeText={(t) => {
        const digits = t.replace(/\D/g, '').replace(/^0+/, '');
        onChange(digits ? Number(digits) : 0);
      }}
      style={styles.small}
    />
  );
}

function SplitRow({ icon, label, children }: { icon: AnyIconName; label: string; children: React.ReactNode }) {
  return (
    <View style={styles.splitRow}>
      <Icon name={icon} />
      <Text style={{ flex: 1 }}>{label}</Text>
      {children}
    </View>
  );
}

export default function SalarioCaiu() {
  const { state, actions } = useStore();
  const toast = useToast();
  const { cycle, summary } = useCycleData();

  const [income, setIncome] = useState(cycle.incomeCents);
  const [date, setDate] = useState(state.today);
  const [toReserve, setToReserve] = useState(0);
  const [toInvest, setToInvest] = useState(0);

  // Fixos não pagos passam para o próximo ciclo, então voltam para a sobra (regra 7).
  const leftover = summary.freeCents + summary.pendingFixedCents;
  const positive = leftover > 0;
  const toNext = positive ? leftover - toReserve - toInvest : leftover;
  const splitError = positive && toReserve + toInvest > leftover ? `A soma passou da sobra de ${formatAmount(leftover)}.` : null;
  const dateError =
    date <= cycle.start
      ? `A data precisa ser depois de ${formatFullDate(cycle.start)}.`
      : date > state.today
        ? 'A data não pode ser depois de hoje.'
        : null;
  const newStart = income + (positive ? Math.max(0, toNext) : leftover);

  const [saving, setSaving] = useState(false);
  const confirm = async () => {
    setSaving(true);
    try {
      await actions.closeCycle({ incomeCents: income, startDate: date, toReserveCents: toReserve, toInvestCents: toInvest });
      toast('Novo ciclo iniciado');
      router.back();
    } catch (e) {
      setSaving(false);
      toast(errorMessage(e, 'Não deu para fechar o ciclo. Tente de novo.'));
    }
  };

  return (
    <Screen
      back
      title="Salário caiu"
      edges={['top', 'bottom']}
      footer={<Button label="Começar novo ciclo" disabled={!!splitError || !!dateError || income === 0} loading={saving} onPress={confirm} />}
    >
      <Text variant="heading">Novo salário</Text>
      <MoneyInput size="field" label="Valor" value={income} onChange={setIncome} />
      <DateField label="Recebido em" value={date} onChange={setDate} maximumDate={state.today} error={dateError} />
      <Text variant="caption" color="textSecondary">{`O ciclo atual vai até ${formatFullDate(cycle.end)}.`}</Text>

      <Card>
        <Text variant="heading">{`Ciclo ${formatCycleRange(cycle.start, cycle.end)}`}</Text>
        <Text variant="caption" color="textSecondary">
          {positive ? 'Sobrou' : 'Resultado'}
        </Text>
        <Text variant="heading" color={positive ? 'success' : 'danger'} style={{ fontVariant: ['tabular-nums'] }}>
          {formatMoney(leftover)}
        </Text>
        {summary.pendingFixedCents > 0 ? (
          <Text variant="caption" color="textSecondary">
            {`Inclui ${formatAmount(summary.pendingFixedCents)} de fixos não pagos, que passam para o próximo ciclo.`}
          </Text>
        ) : null}
      </Card>

      {positive ? (
        <Card>
          <Text variant="heading">O que fazer com a sobra</Text>
          <ChipGroup
            options={[
              { value: 'next', label: 'Tudo para o próximo ciclo' },
              { value: 'reserve', label: 'Tudo para a Reserva' },
            ]}
            value={toReserve === 0 && toInvest === 0 ? 'next' : toReserve === leftover ? 'reserve' : null}
            onChange={(v) => {
              setToInvest(0);
              setToReserve(v === 'reserve' ? leftover : 0);
            }}
          />
          <SplitRow icon="arrow-right" label="Deixar para o próximo ciclo">
            <Text variant="bodyStrong" color={toNext < 0 ? 'danger' : 'textPrimary'}>
              {formatAmount(Math.max(0, toNext))}
            </Text>
          </SplitRow>
          <SplitRow icon="piggy-bank" label="Guardar na Reserva">
            <SmallMoney label="Valor para a Reserva" value={toReserve} onChange={setToReserve} />
          </SplitRow>
          <SplitRow icon="trending-up" label="Investir">
            <SmallMoney label="Valor para investir" value={toInvest} onChange={setToInvest} />
          </SplitRow>
          {splitError ? (
            <Text variant="caption" color="danger">
              {splitError}
            </Text>
          ) : null}
        </Card>
      ) : (
        <Card tone="danger-soft">
          <Text>{`Faltaram ${formatAmount(-leftover)} neste ciclo. Esse valor vai descontar do próximo.`}</Text>
        </Card>
      )}

      <View style={{ gap: spacing.xs }}>
        <Text variant="caption" color="textSecondary">{`O novo ciclo começa em ${formatFullDate(date)} com`}</Text>
        <Text variant="heading" style={{ fontVariant: ['tabular-nums'] }}>
          {formatMoney(newStart)}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  splitRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  small: {
    width: 112,
    height: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    paddingHorizontal: spacing.md,
    textAlign: 'right',
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
});
