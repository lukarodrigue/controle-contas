import { useState } from 'react';
import { router } from 'expo-router';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Card } from '@/components/Surface';
import { ChipGroup } from '@/components/Chip';
import { Stepper } from '@/components/Fields';
import { useToast } from '@/components/Toast';
import { errorMessage, useStore, currentCycle, todayISO } from '@/data/store';
import { nextPaydayAfter, type PaydayRule } from '@/domain/cycles';
import { formatWeekdayFull } from '@/lib/format';

export default function SalarioRegra() {
  const { state, actions } = useStore();
  const toast = useToast();
  const [type, setType] = useState<PaydayRule['type']>(state.paydayRule.type);
  const [number, setNumber] = useState(state.paydayRule.number);
  const rule: PaydayRule = { type, number };
  const next = nextPaydayAfter(state.cycles.length ? currentCycle(state).start : todayISO(), rule);
  const [saving, setSaving] = useState(false);

  return (
    <Screen
      back
      title="Quando o salário cai"
      edges={['top', 'bottom']}
      footer={
        <Button
          label="Salvar"
          loading={saving}
          onPress={async () => {
            setSaving(true);
            try {
              await actions.setPaydayRule(rule);
              toast('Salvo');
              router.back();
            } catch (e) {
              setSaving(false);
              toast(errorMessage(e));
            }
          }}
        />
      }
    >
      <ChipGroup
        options={[
          { value: 'business_day', label: 'Nº dia útil do mês' },
          { value: 'fixed_day', label: 'Dia fixo' },
        ]}
        value={type}
        onChange={(v) => {
          setType(v as PaydayRule['type']);
          if (v === 'business_day' && number > 23) setNumber(5);
        }}
      />
      <Stepper
        value={number}
        onChange={setNumber}
        min={1}
        max={type === 'business_day' ? 23 : 31}
        label={type === 'business_day' ? `${number}º dia útil` : `Todo dia ${number}`}
      />
      <Card>
        <Text>{`Próximo pagamento previsto: ${formatWeekdayFull(next)}`}</Text>
        <Text variant="caption" color="textSecondary">
          Sábado conta como dia útil; domingo e feriado não.
        </Text>
      </Card>
    </Screen>
  );
}
