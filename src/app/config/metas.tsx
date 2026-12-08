import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Card, Divider } from '@/components/Surface';
import { Stepper } from '@/components/Fields';
import { useToast } from '@/components/Toast';
import { errorMessage, useStore, currentCycle } from '@/data/store';
import { formatAmount } from '@/lib/format';
import type { Targets } from '@/data/types';
import { spacing } from '@/theme';

const ROWS: { key: keyof Targets; label: string }[] = [
  { key: 'essential', label: 'Essencial' },
  { key: 'nonEssential', label: 'Não essencial' },
  { key: 'savings', label: 'Poupança' },
];

export default function Metas() {
  const { state, actions } = useStore();
  const toast = useToast();
  const [targets, setTargets] = useState<Targets>(state.targets);
  const income = state.cycles.length ? currentCycle(state).incomeCents : 0;
  const [saving, setSaving] = useState(false);
  const total = targets.essential + targets.nonEssential + targets.savings;
  const valid = total === 100;

  return (
    <Screen
      back
      title="Metas 50/30/20"
      edges={['top', 'bottom']}
      footer={
        <Button
          label="Salvar"
          disabled={!valid}
          loading={saving}
          onPress={async () => {
            setSaving(true);
            try {
              await actions.setTargets(targets);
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
      <Card>
        {ROWS.map((row, i) => (
          <View key={row.key} style={{ gap: spacing.sm }}>
            {i > 0 ? <Divider /> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{row.label}</Text>
                <Text variant="caption" color="textSecondary">
                  {`${formatAmount(Math.round((income * targets[row.key]) / 100))} do salário`}
                </Text>
              </View>
              <Stepper
                value={targets[row.key]}
                onChange={(v) => setTargets((t) => ({ ...t, [row.key]: v }))}
                min={0}
                max={100}
                step={5}
                label={`${targets[row.key]}%`}
                decreaseLabel={`Diminuir ${row.label}`}
                increaseLabel={`Aumentar ${row.label}`}
              />
            </View>
          </View>
        ))}
      </Card>
      <Text variant="bodyStrong" color={valid ? 'textPrimary' : 'danger'}>{`Total: ${total}%`}</Text>
      {!valid ? (
        <Text variant="caption" color="danger">
          As três metas precisam somar 100%.
        </Text>
      ) : null}
      <Button variant="text" label="Voltar para 50/30/20" onPress={() => setTargets({ essential: 50, nonEssential: 30, savings: 20 })} style={{ alignSelf: 'flex-start' }} />
    </Screen>
  );
}
