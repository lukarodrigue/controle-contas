import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Card } from '@/components/Surface';
import { ChipGroup } from '@/components/Chip';
import { DateField, MoneyInput, Stepper } from '@/components/Fields';
import { Icon, type AnyIconName } from '@/components/Icon';
import { errorMessage, useStore } from '@/data/store';
import { useToast } from '@/components/Toast';
import { paydayInMonth, predictedCycleEnd, type PaydayRule } from '@/domain/cycles';
import { formatFullDate, formatWeekdayFull, type ISODate } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';

/** Último pagamento previsto até hoje (sugestão para o passo 2). */
function lastPayday(today: ISODate, rule: PaydayRule): ISODate {
  const [y, m] = today.split('-').map(Number);
  const thisMonth = paydayInMonth(y, m, rule);
  if (thisMonth <= today) return thisMonth;
  return m === 1 ? paydayInMonth(y - 1, 12, rule) : paydayInMonth(y, m - 1, rule);
}

/** Próximo pagamento previsto depois de hoje. */
function nextPayday(today: ISODate, rule: PaydayRule): ISODate {
  const [y, m] = today.split('-').map(Number);
  const thisMonth = paydayInMonth(y, m, rule);
  if (thisMonth > today) return thisMonth;
  return m === 12 ? paydayInMonth(y + 1, 1, rule) : paydayInMonth(y, m + 1, rule);
}

function ProgressSteps({ step }: { step: number }) {
  return (
    <View style={styles.steps}>
      {[1, 2, 3, 4].map((s) => (
        <View key={s} style={[styles.stepBar, { backgroundColor: s <= step ? colors.primary : colors.surfaceMuted }]} />
      ))}
    </View>
  );
}

function ActionCard({ icon, title, body, done, onPress }: { icon: AnyIconName; title: string; body: string; done?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.action, pressed && { opacity: 0.85 }]}>
      <Icon name={done ? 'circle-check' : icon} color={done ? 'success' : 'textSecondary'} />
      <View style={{ flex: 1, gap: spacing.xs }}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="caption" color="textSecondary">
          {done ?? body}
        </Text>
      </View>
      <Icon name="chevron-right" size={20} />
    </Pressable>
  );
}

export default function BoasVindas() {
  const { state, actions } = useStore();
  const [step, setStep] = useState(1);
  const [ruleType, setRuleType] = useState<PaydayRule['type']>('business_day');
  const [ruleNumber, setRuleNumber] = useState(5);
  const rule: PaydayRule = { type: ruleType, number: ruleNumber };
  const [income, setIncome] = useState(200000);
  const [date, setDate] = useState<ISODate>(() => lastPayday(state.today, { type: 'business_day', number: 5 }));
  const [openInvoices, setOpenInvoices] = useState(0);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const next = useMemo(() => nextPayday(state.today, rule), [state.today, ruleType, ruleNumber]); // eslint-disable-line react-hooks/exhaustive-deps
  const dateError = date > state.today ? 'A data não pode ser depois de hoje.' : null;
  const credit = state.paymentMethods.find((m) => m.type === 'credit' && !m.archived);
  const fixedCount = state.recurring.filter((r) => r.active).length;

  const finish = async () => {
    setSaving(true);
    try {
      await actions.completeOnboarding({ rule, incomeCents: income, startDate: date, openInvoicesCents: openInvoices });
      router.replace('/');
    } catch (e) {
      setSaving(false);
      toast(errorMessage(e));
    }
  };

  const canContinue = step === 2 ? income > 0 && !dateError : true;

  const footer =
    step < 4 ? (
      <Button label="Continuar" disabled={!canContinue} onPress={() => setStep((s) => s + 1)} />
    ) : (
      <View style={{ gap: spacing.xs }}>
        <Button label="Concluir" onPress={finish} loading={saving} />
        <Button variant="text" label="Fazer depois" onPress={finish} disabled={saving} style={{ alignSelf: 'center' }} />
      </View>
    );

  // Sem sessão volta ao login; quem já tem ciclo não passa por aqui de novo.
  if (state.status === 'signedOut' || !state.session) return <Redirect href="/login" />;
  if (!state.needsOnboarding && !saving) return <Redirect href="/" />;

  return (
    <Screen back={step > 1} onBack={() => setStep((s) => s - 1)} footer={footer} edges={['top', 'bottom']}>
      {step > 1 ? null : <View style={{ height: spacing.lg }} />}
      <Text variant="caption" color="textSecondary">{`Passo ${step} de 4`}</Text>
      <ProgressSteps step={step} />

      {step === 1 ? (
        <>
          <Text variant="title">Quando seu salário cai?</Text>
          <ChipGroup
            options={[
              { value: 'business_day', label: 'Nº dia útil do mês' },
              { value: 'fixed_day', label: 'Dia fixo' },
            ]}
            value={ruleType}
            onChange={(v) => setRuleType(v as PaydayRule['type'])}
          />
          <Stepper
            value={ruleNumber}
            onChange={setRuleNumber}
            min={1}
            max={ruleType === 'business_day' ? 23 : 31}
            label={ruleType === 'business_day' ? `${ruleNumber}º dia útil` : `Todo dia ${ruleNumber}`}
          />
          <Card>
            <Text>{`Próximo pagamento previsto: ${formatWeekdayFull(next)}`}</Text>
            <Text variant="caption" color="textSecondary">
              Sábado conta como dia útil; domingo e feriado não.
            </Text>
          </Card>
        </>
      ) : null}

      {step === 2 ? (
        <>
          <Text variant="title">Quanto você recebeu no último pagamento?</Text>
          <MoneyInput size="field" label="Valor" value={income} onChange={setIncome} />
          <DateField label="Recebido em" value={date} onChange={setDate} maximumDate={state.today} error={dateError} />
          <Card>
            <Text>{`Seu primeiro ciclo: ${formatFullDate(date)} a ${formatFullDate(predictedCycleEnd(date, rule))}`}</Text>
          </Card>
        </>
      ) : null}

      {step === 3 ? (
        <>
          <Text variant="title">Você já tem fatura de cartão para pagar?</Text>
          <Text color="textSecondary">
            Some o que já está nas faturas abertas. Esse valor sai do seu livre agora, porque vai ser pago com este salário.
          </Text>
          <MoneyInput size="field" label="Total em faturas abertas" value={openInvoices} onChange={setOpenInvoices} />
          <Button
            variant="secondary"
            label="Não tenho fatura aberta"
            onPress={() => {
              setOpenInvoices(0);
              setStep(4);
            }}
          />
        </>
      ) : null}

      {step === 4 ? (
        <>
          <Text variant="title">Quer adiantar a configuração?</Text>
          <ActionCard
            icon="credit-card"
            title="Adicionar cartão de crédito"
            body="Para o app saber quando cada fatura vence."
            done={credit ? `${credit.name} · fecha dia ${credit.closingDay}, vence dia ${credit.dueDay}` : undefined}
            onPress={() => router.push('/config/pagamentos')}
          />
          <ActionCard
            icon="home"
            title="Adicionar gastos fixos"
            body="Aluguel, internet, luz."
            done={fixedCount > 0 ? `${fixedCount} ${fixedCount === 1 ? 'fixo cadastrado' : 'fixos cadastrados'}` : undefined}
            onPress={() => router.push('/config/fixos')}
          />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  steps: { flexDirection: 'row', gap: spacing.xs },
  stepBar: { flex: 1, height: 4, borderRadius: radius.full },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.card,
    padding: spacing.lg,
  },
});
