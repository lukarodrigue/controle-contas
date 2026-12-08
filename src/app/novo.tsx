import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Chip, ChipGroup } from '@/components/Chip';
import { DateField, MoneyInput, Segmented, Stepper, TextField } from '@/components/Fields';
import { useToast } from '@/components/Toast';
import { errorMessage, useStore } from '@/data/store';
import { useCycleData } from '@/data/selectors';
import { splitInstallments } from '@/domain/installments';
import { cycleSeqForDate } from '@/domain/transactions';
import { formatAmount, formatDayMonth, formatMoney } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';

const VISIBLE_CATEGORIES = 7;

export default function NovoGasto() {
  const { state, actions } = useStore();
  const toast = useToast();
  const { summary, current } = useCycleData();

  const [visible, setVisible] = useState(true);
  const [amount, setAmount] = useState(0);
  const [methodId, setMethodId] = useState(state.lastPaymentMethodId);
  const [installments, setInstallments] = useState(1);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(state.today);
  const [recentKey, setRecentKey] = useState<string | null>(null);
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [saving, setSaving] = useState(false);
  // Gasto ou entrada (renda além do salário, ex.: serviço extra).
  const [kind, setKind] = useState<'gasto' | 'entrada'>('gasto');
  const [saveToReserve, setSaveToReserve] = useState(false);
  const isExpense = kind === 'gasto';

  const methods = state.paymentMethods.filter((m) => !m.archived);
  const method = methods.find((m) => m.id === methodId);
  const isCredit = method?.type === 'credit';

  // Recentes: as 5 últimas combinações distintas (sem fixos).
  const recents = useMemo(() => {
    const seen = new Set<string>();
    const list: { key: string; tx: (typeof state.transactions)[number] }[] = [];
    const sorted = [...state.transactions].filter((t) => !t.recurringId).sort((a, b) => (a.date < b.date ? 1 : -1));
    for (const tx of sorted) {
      const key = `${tx.description}|${tx.paymentMethodId}|${tx.amountCents}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({ key, tx });
      if (list.length === 5) break;
    }
    return list;
  }, [state.transactions]);

  // Categorias mais usadas primeiro.
  const categories = useMemo(() => {
    const uses = new Map<string, number>();
    for (const t of state.transactions) uses.set(t.categoryId, (uses.get(t.categoryId) ?? 0) + 1);
    return state.categories.filter((c) => !c.archived).sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0));
  }, [state.categories, state.transactions]);
  const shownCategories = showAllCategories ? categories : categories.slice(0, VISIBLE_CATEGORIES);
  // Garante que a categoria escolhida por um recente apareça mesmo fora das primeiras.
  if (categoryId && !shownCategories.some((c) => c.id === categoryId)) {
    const picked = categories.find((c) => c.id === categoryId);
    if (picked) shownCategories.push(picked);
  }

  const close = () => {
    setVisible(false);
    setTimeout(() => router.back(), 200);
  };

  const requestClose = () => {
    if (amount === 0) return close();
    Alert.alert('Descartar este gasto?', undefined, [
      { text: 'Continuar editando', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: close },
    ]);
  };

  const applyRecent = (key: string) => {
    const r = recents.find((x) => x.key === key);
    if (!r) return;
    setRecentKey(key);
    setAmount(r.tx.amountCents);
    setMethodId(r.tx.paymentMethodId);
    setCategoryId(r.tx.categoryId);
    setDescription(r.tx.description);
    setInstallments(r.tx.installments);
  };

  const firstInstallment = amount > 0 ? splitInstallments(amount, isCredit ? installments : 1)[0] : 0;

  const save = async () => {
    if (!categoryId || amount === 0) return;
    setSaving(true);
    try {
      await actions.addTransaction({
        description: description.trim(),
        amountCents: amount,
        date,
        categoryId,
        paymentMethodId: methodId,
        installments: isCredit ? installments : 1,
      });
      const inCurrent = cycleSeqForDate(state.cycles, date) === current.seq;
      const newFree = summary.freeCents - (inCurrent ? firstInstallment : 0);
      toast(`${formatMoney(amount)} lançado · livre ${formatMoney(newFree)}`);
      close();
    } catch (e) {
      // A folha continua aberta e preenchida.
      setSaving(false);
      toast(errorMessage(e, 'Não deu para salvar. Seu gasto continua aqui.'));
    }
  };

  const saveIncome = async () => {
    if (amount === 0) return;
    setSaving(true);
    try {
      await actions.addIncome({ description: description.trim(), amountCents: amount, date, saveToReserve });
      const inCurrent = cycleSeqForDate(state.cycles, date) === current.seq;
      toast(
        saveToReserve
          ? `${formatMoney(amount)} guardado na Reserva`
          : `${formatMoney(amount)} recebido · livre ${formatMoney(summary.freeCents + (inCurrent ? amount : 0))}`,
      );
      close();
    } catch (e) {
      setSaving(false);
      toast(errorMessage(e, 'Não deu para salvar. Sua entrada continua aqui.'));
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={requestClose}
      title={isExpense ? 'Novo gasto' : 'Nova entrada'}
      heightRatio={0.92}
      footer={
        <Button
          label={isExpense ? `Salvar ${formatMoney(amount)}` : `Salvar entrada ${formatMoney(amount)}`}
          disabled={amount === 0 || (isExpense && !categoryId)}
          loading={saving}
          onPress={isExpense ? save : saveIncome}
        />
      }
    >
      <Segmented
        options={[
          { value: 'gasto', label: 'Gasto' },
          { value: 'entrada', label: 'Entrada' },
        ]}
        value={kind}
        onChange={(k) => {
          setKind(k);
          setRecentKey(null);
        }}
      />

      {isExpense && recents.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.recents}
          keyboardShouldPersistTaps="handled"
        >
          {recents.map((r) => {
            const selected = recentKey === r.key;
            return (
              <Pressable
                key={r.key}
                accessibilityRole="button"
                accessibilityLabel={`Repetir ${r.tx.description}, ${formatMoney(r.tx.amountCents)}`}
                onPress={() => applyRecent(r.key)}
                style={[styles.recent, selected && styles.recentSelected]}
              >
                <Text variant="caption" color="textPrimary" numberOfLines={1} style={{ fontFamily: 'Inter_500Medium' }}>
                  {r.tx.description}
                </Text>
                <Text variant="caption" color="textSecondary" numberOfLines={1}>
                  {`${state.paymentMethods.find((m) => m.id === r.tx.paymentMethodId)?.name ?? ''} · ${formatAmount(r.tx.amountCents)}`}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      <MoneyInput
        value={amount}
        onChange={setAmount}
        autoFocus
        accessibilityLabel={isExpense ? 'Valor do gasto' : 'Valor da entrada'}
      />

      {isExpense ? (
        <>
          <ChipGroup
            scroll
            options={methods.map((m) => ({ value: m.id, label: m.name }))}
            value={methodId}
            onChange={(v) => {
              setMethodId(v);
              setRecentKey(null);
            }}
          />

          {isCredit ? (
            <View style={styles.installments}>
              <View style={styles.between}>
                <Text variant="caption" color="textSecondary">
                  Parcelas
                </Text>
                <Stepper
                  value={installments}
                  onChange={setInstallments}
                  min={1}
                  max={48}
                  label={`${installments}x`}
                  decreaseLabel="Diminuir parcelas"
                  increaseLabel="Aumentar parcelas"
                />
              </View>
              {installments > 1 && amount > 0 ? (
                <Text variant="caption" color="textSecondary" style={{ fontVariant: ['tabular-nums'] }}>
                  {`${installments}x de ${formatMoney(firstInstallment)} · a 1ª sai deste ciclo`}
                </Text>
              ) : null}
            </View>
          ) : null}

          <View style={styles.categories} accessibilityRole="radiogroup">
            {shownCategories.map((c) => (
              <Chip
                key={c.id}
                label={c.name}
                icon={c.icon}
                selected={c.id === categoryId}
                onPress={() => {
                  setCategoryId(c.id);
                  setRecentKey(null);
                }}
              />
            ))}
            {categories.length > VISIBLE_CATEGORIES ? (
              <Chip
                label={showAllCategories ? 'Ver menos' : 'Ver todas'}
                selected={false}
                onPress={() => setShowAllCategories((v) => !v)}
              />
            ) : null}
          </View>
        </>
      ) : null}

      <TextField
        value={description}
        onChangeText={setDescription}
        placeholder={isExpense ? 'Ex.: caldo de cana + pastel' : 'Ex.: serviço extra'}
        returnKeyType="done"
      />

      <DateField
        value={date}
        onChange={setDate}
        maximumDate={state.today}
        displayText={date === state.today ? `Hoje, ${formatDayMonth(date)}` : formatDayMonth(date)}
      />

      {!isExpense ? (
        <View style={{ gap: spacing.xs }}>
          <ChipGroup
            options={[
              { value: 'usar', label: 'Usar no ciclo' },
              { value: 'guardar', label: 'Guardar na Reserva' },
            ]}
            value={saveToReserve ? 'guardar' : 'usar'}
            onChange={(v) => setSaveToReserve(v === 'guardar')}
          />
          <Text variant="caption" color="textSecondary">
            {saveToReserve
              ? 'O valor vai direto para a Reserva e não aparece como dinheiro livre para gastar.'
              : 'O valor soma no livre deste ciclo e na base das metas 50/30/20.'}
          </Text>
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  recents: { gap: spacing.sm },
  recent: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.primarySoft,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    maxWidth: 180,
  },
  recentSelected: { borderColor: colors.primary },
  installments: { gap: spacing.xs },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
