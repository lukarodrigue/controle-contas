import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Card, Divider } from '@/components/Surface';
import { ChipGroup } from '@/components/Chip';
import { MoneyInput, Stepper, TextField, Toggle } from '@/components/Fields';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { useToast } from '@/components/Toast';
import { errorMessage, useStore } from '@/data/store';
import { useLookups } from '@/data/selectors';
import type { Recurring } from '@/data/types';
import { formatAmount } from '@/lib/format';
import { spacing, TOUCH } from '@/theme';

export default function Fixos() {
  const { state, actions } = useStore();
  const { category, method } = useLookups();
  const toast = useToast();
  const [form, setForm] = useState<Recurring | null>(null);
  const [saving, setSaving] = useState(false);
  const canSave = !!form && form.description.trim().length > 0 && form.amountCents > 0;

  const blank = (): Recurring => ({
    id: '',
    description: '',
    amountCents: 0,
    categoryId: state.categories.find((c) => c.budgetClass === 'essential' && !c.archived)?.id ?? state.categories[0].id,
    paymentMethodId: state.paymentMethods.find((m) => m.type === 'pix')?.id ?? state.paymentMethods[0].id,
    day: 10,
    active: true,
  });

  // id vazio = fixo novo: o banco cria a linha e gera o id.
  const save = async () => {
    if (!form || !canSave) return;
    setSaving(true);
    try {
      await actions.upsertRecurring({ ...form, description: form.description.trim() });
      setForm(null);
      toast('Salvo');
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (r: Recurring, active: boolean) => {
    try {
      await actions.upsertRecurring({ ...r, active });
    } catch (e) {
      toast(errorMessage(e));
    }
  };

  return (
    <Screen
      back
      title="Gastos fixos"
      edges={['top', 'bottom']}
      right={
        <Pressable accessibilityRole="button" accessibilityLabel="Novo fixo" onPress={() => setForm(blank())} style={styles.add}>
          <Icon name="plus" color="primary" />
        </Pressable>
      }
    >
      {state.recurring.length === 0 ? (
        <View style={styles.empty}>
          <Text color="textSecondary" align="center">
            Cadastre aluguel, internet e outras contas que se repetem.
          </Text>
          <Button label="Adicionar fixo" onPress={() => setForm(blank())} style={{ alignSelf: 'stretch' }} />
        </View>
      ) : (
        <Card style={{ paddingVertical: spacing.xs, gap: 0 }}>
          {state.recurring.map((r, i) => (
            <View key={r.id}>
              {i > 0 ? <Divider /> : null}
              <View style={styles.row}>
                <Pressable accessibilityRole="button" onPress={() => setForm(r)} style={styles.rowMain}>
                  <View style={{ flex: 1 }}>
                    <Text color={r.active ? 'textPrimary' : 'textMuted'}>{r.description}</Text>
                    <Text variant="caption" color="textSecondary">
                      {`Dia ${r.day} · ${method(r.paymentMethodId)?.name ?? ''} · ${category(r.categoryId)?.name ?? ''}`}
                    </Text>
                  </View>
                  <Text variant="bodyStrong" color={r.active ? 'textPrimary' : 'textMuted'}>
                    {formatAmount(r.amountCents)}
                  </Text>
                </Pressable>
                <Toggle
                  value={r.active}
                  onChange={(active) => toggleActive(r, active)}
                  label={`${r.description} ativo`}
                />
              </View>
            </View>
          ))}
        </Card>
      )}

      <Sheet
        visible={form !== null}
        onClose={() => setForm(null)}
        title={form?.id ? 'Editar fixo' : 'Novo fixo'}
        footer={<Button label="Salvar" disabled={!canSave} loading={saving} onPress={save} />}
      >
        {form ? (
          <>
            <TextField label="Descrição" value={form.description} onChangeText={(description) => setForm({ ...form, description })} placeholder="Ex.: Aluguel" />
            <MoneyInput size="field" label="Valor" value={form.amountCents} onChange={(amountCents) => setForm({ ...form, amountCents })} />
            <View style={{ gap: spacing.xs }}>
              <Text variant="caption" color="textSecondary">
                Categoria
              </Text>
              <ChipGroup
                options={state.categories.filter((c) => !c.archived).map((c) => ({ value: c.id, label: c.name, icon: c.icon }))}
                value={form.categoryId}
                onChange={(categoryId) => setForm({ ...form, categoryId })}
              />
            </View>
            <View style={{ gap: spacing.xs }}>
              <Text variant="caption" color="textSecondary">
                Forma de pagamento
              </Text>
              <ChipGroup
                scroll
                options={state.paymentMethods.filter((m) => !m.archived).map((m) => ({ value: m.id, label: m.name }))}
                value={form.paymentMethodId}
                onChange={(paymentMethodId) => setForm({ ...form, paymentMethodId })}
              />
            </View>
            <View style={styles.between}>
              <Text style={{ flex: 1 }}>Dia do mês</Text>
              <Stepper value={form.day} onChange={(day) => setForm({ ...form, day })} min={1} max={31} label={`Dia ${form.day}`} />
            </View>
            <Text variant="caption" color="textSecondary">
              Em meses sem esse dia, conta o último dia do mês.
            </Text>
            <View style={styles.between}>
              <Text style={{ flex: 1 }}>Ativo</Text>
              <Toggle value={form.active} onChange={(active) => setForm({ ...form, active })} label="Ativo" />
            </View>
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  add: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56 },
  between: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
