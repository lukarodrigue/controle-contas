import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Card, Divider } from '@/components/Surface';
import { ChipGroup } from '@/components/Chip';
import { MoneyInput, TextField, Toggle } from '@/components/Fields';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { useToast } from '@/components/Toast';
import { errorMessage, useStore } from '@/data/store';
import type { BudgetClass, Category, IconName } from '@/data/types';
import { formatAmount } from '@/lib/format';
import { colors, radius, spacing, TOUCH } from '@/theme';

const CLASSES: { value: BudgetClass; label: string }[] = [
  { value: 'essential', label: 'Essencial' },
  { value: 'non_essential', label: 'Não essencial' },
  { value: 'savings', label: 'Poupança' },
];

const ICONS: IconName[] = [
  'home', 'shopping-cart', 'zap', 'car', 'heart-pulse', 'book-open', 'coffee',
  'bike', 'ticket', 'tv', 'shopping-bag', 'ellipsis', 'piggy-bank', 'trending-up',
];

const empty = (): Category => ({ id: '', name: '', budgetClass: 'non_essential', limitCents: null, icon: 'ellipsis' });

export default function Categorias() {
  const { state, actions } = useStore();
  const toast = useToast();
  const [form, setForm] = useState<Category | null>(null);
  const [hasLimit, setHasLimit] = useState(false);
  const [saving, setSaving] = useState(false);

  const open = (c: Category) => {
    setForm(c);
    setHasLimit(c.limitCents !== null);
  };

  const nameTaken =
    !!form &&
    state.categories.some((c) => c.id !== form.id && !c.archived && c.name.trim().toLowerCase() === form.name.trim().toLowerCase());
  const canSave = !!form && form.name.trim().length > 0 && !nameTaken && (!hasLimit || (form.limitCents ?? 0) > 0);

  // id vazio = categoria nova: o banco cria a linha e gera o id.
  const persist = async (category: Category, done: string) => {
    setSaving(true);
    try {
      await actions.upsertCategory(category);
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
    persist({ ...form, name: form.name.trim(), limitCents: hasLimit ? form.limitCents : null }, 'Salvo');
  };

  return (
    <Screen
      back
      title="Categorias"
      edges={['top', 'bottom']}
      right={
        <Pressable accessibilityRole="button" accessibilityLabel="Nova categoria" onPress={() => open(empty())} style={styles.add}>
          <Icon name="plus" color="primary" />
        </Pressable>
      }
    >
      {CLASSES.map((cls) => {
        const list = state.categories.filter((c) => c.budgetClass === cls.value && !c.archived);
        if (list.length === 0) return null;
        return (
          <View key={cls.value} style={{ gap: spacing.sm }}>
            <Text variant="caption" color="textSecondary" style={{ marginTop: spacing.sm }}>
              {cls.label}
            </Text>
            <Card style={{ paddingVertical: spacing.xs, gap: 0 }}>
              {list.map((c, i) => (
                <View key={c.id}>
                  {i > 0 ? <Divider /> : null}
                  <Pressable accessibilityRole="button" onPress={() => open(c)} style={styles.row}>
                    <Icon name={c.icon} />
                    <View style={{ flex: 1 }}>
                      <Text>{c.name}</Text>
                      <Text variant="caption" color="textSecondary">
                        {c.limitCents !== null ? `Limite de ${formatAmount(c.limitCents)} por ciclo` : 'Sem limite'}
                      </Text>
                    </View>
                    <Icon name="chevron-right" size={20} />
                  </Pressable>
                </View>
              ))}
            </Card>
          </View>
        );
      })}

      <Sheet
        visible={form !== null}
        onClose={() => setForm(null)}
        title={form?.id ? 'Editar categoria' : 'Nova categoria'}
        footer={
          <View style={{ gap: spacing.xs }}>
            <Button label="Salvar" disabled={!canSave} loading={saving} onPress={save} />
            {form?.id ? (
              <Button
                variant="danger-text"
                label="Arquivar categoria"
                disabled={saving}
                onPress={() => persist({ ...form, archived: true }, 'Categoria arquivada')}
              />
            ) : null}
          </View>
        }
      >
        {form ? (
          <>
            <TextField
              label="Nome"
              value={form.name}
              onChangeText={(name) => setForm({ ...form, name })}
              error={nameTaken ? 'Já existe uma categoria com esse nome.' : null}
            />
            <View style={{ gap: spacing.xs }}>
              <Text variant="caption" color="textSecondary">
                Classe
              </Text>
              <ChipGroup options={CLASSES} value={form.budgetClass} onChange={(budgetClass) => setForm({ ...form, budgetClass })} />
            </View>
            <View style={styles.between}>
              <Text style={{ flex: 1 }}>Definir limite por ciclo</Text>
              <Toggle value={hasLimit} onChange={setHasLimit} label="Definir limite por ciclo" />
            </View>
            {hasLimit ? (
              <MoneyInput size="field" label="Limite por ciclo" value={form.limitCents ?? 0} onChange={(v) => setForm({ ...form, limitCents: v })} />
            ) : null}
            <View style={{ gap: spacing.xs }}>
              <Text variant="caption" color="textSecondary">
                Ícone
              </Text>
              <View style={styles.iconGrid}>
                {ICONS.map((icon) => {
                  const selected = form.icon === icon;
                  return (
                    <Pressable
                      key={icon}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      accessibilityLabel={icon}
                      onPress={() => setForm({ ...form, icon })}
                      style={[styles.iconCell, selected && styles.iconSelected]}
                    >
                      <Icon name={icon} color={selected ? 'primary' : 'textSecondary'} />
                    </Pressable>
                  );
                })}
              </View>
            </View>
            {form.id ? (
              <Text variant="caption" color="textSecondary">
                Ao arquivar, ela some das opções, mas os gastos antigos continuam.
              </Text>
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
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  iconCell: {
    width: '22%',
    height: 52,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
});
