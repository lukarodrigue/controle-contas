import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Card, Divider } from '@/components/Surface';
import { ChipGroup } from '@/components/Chip';
import { Stepper, TextField } from '@/components/Fields';
import { Icon, type AnyIconName } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { useToast } from '@/components/Toast';
import { errorMessage, useStore } from '@/data/store';
import type { PaymentMethod, PaymentType } from '@/data/types';
import { spacing, TOUCH } from '@/theme';

const TYPES: { value: PaymentType; label: string; icon: AnyIconName }[] = [
  { value: 'debit', label: 'Débito', icon: 'wallet' },
  { value: 'credit', label: 'Crédito', icon: 'credit-card' },
  { value: 'pix', label: 'Pix', icon: 'zap' },
  { value: 'cash', label: 'Dinheiro', icon: 'wallet' },
];

const caption = (m: PaymentMethod) =>
  m.type === 'credit' ? `Crédito · fecha dia ${m.closingDay}, vence dia ${m.dueDay}` : TYPES.find((t) => t.value === m.type)?.label ?? '';

export default function Pagamentos() {
  const { state, actions } = useStore();
  const toast = useToast();
  const [form, setForm] = useState<PaymentMethod | null>(null);
  const [saving, setSaving] = useState(false);
  const isCredit = form?.type === 'credit';
  const canSave = !!form && form.name.trim().length > 0 && (!isCredit || (!!form.closingDay && !!form.dueDay));

  // id vazio = forma nova: o banco cria a linha e gera o id.
  const persist = async (method: PaymentMethod, done: string) => {
    setSaving(true);
    try {
      await actions.upsertPaymentMethod(method);
      setForm(null);
      toast(done);
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const save = () => {
    if (!form || !canSave) return;
    persist(
      { ...form, name: form.name.trim(), closingDay: isCredit ? form.closingDay : null, dueDay: isCredit ? form.dueDay : null },
      'Salvo',
    );
  };

  const list = state.paymentMethods.filter((m) => !m.archived);

  return (
    <Screen
      back
      title="Formas de pagamento"
      edges={['top', 'bottom']}
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Nova forma de pagamento"
          onPress={() => setForm({ id: '', name: '', type: 'credit', closingDay: 3, dueDay: 10 })}
          style={styles.add}
        >
          <Icon name="plus" color="primary" />
        </Pressable>
      }
    >
      <Card style={{ paddingVertical: spacing.xs, gap: 0 }}>
        {list.map((m, i) => (
          <View key={m.id}>
            {i > 0 ? <Divider /> : null}
            <Pressable accessibilityRole="button" onPress={() => setForm(m)} style={styles.row}>
              <Icon name={TYPES.find((t) => t.value === m.type)?.icon ?? 'wallet'} />
              <View style={{ flex: 1 }}>
                <Text>{m.name}</Text>
                <Text variant="caption" color="textSecondary">
                  {caption(m)}
                </Text>
              </View>
              <Icon name="chevron-right" size={20} />
            </Pressable>
          </View>
        ))}
      </Card>

      <Sheet
        visible={form !== null}
        onClose={() => setForm(null)}
        title={form?.id ? 'Editar forma de pagamento' : 'Nova forma de pagamento'}
        footer={
          <View style={{ gap: spacing.xs }}>
            <Button label="Salvar" disabled={!canSave} loading={saving} onPress={save} />
            {form?.id ? (
              <Button
                variant="danger-text"
                label="Arquivar"
                disabled={saving}
                onPress={() => persist({ ...form, archived: true }, 'Forma de pagamento arquivada')}
              />
            ) : null}
          </View>
        }
      >
        {form ? (
          <>
            <TextField label="Nome" value={form.name} onChangeText={(name) => setForm({ ...form, name })} placeholder="Ex.: Nubank" />
            <View style={{ gap: spacing.xs }}>
              <Text variant="caption" color="textSecondary">
                Tipo
              </Text>
              <ChipGroup options={TYPES} value={form.type} onChange={(type) => setForm({ ...form, type })} />
            </View>
            {isCredit ? (
              <>
                <View style={styles.between}>
                  <Text style={{ flex: 1 }}>Dia do fechamento</Text>
                  <Stepper value={form.closingDay ?? 1} onChange={(v) => setForm({ ...form, closingDay: v })} min={1} max={31} label={`Dia ${form.closingDay ?? 1}`} />
                </View>
                <View style={styles.between}>
                  <Text style={{ flex: 1 }}>Dia do vencimento</Text>
                  <Stepper value={form.dueDay ?? 1} onChange={(v) => setForm({ ...form, dueDay: v })} min={1} max={31} label={`Dia ${form.dueDay ?? 1}`} />
                </View>
                <Text variant="caption" color="textSecondary">
                  Compras feitas no dia do fechamento entram na fatura seguinte.
                </Text>
              </>
            ) : null}
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  add: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  between: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
