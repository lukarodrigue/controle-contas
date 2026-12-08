import { useMemo } from 'react';
import {
  chargesInCycle,
  classBreakdown,
  criticalCategories,
  cutSuggestions,
  incomesInCycle,
  pendingRecurring,
  summarizeCycle,
} from '@/domain/budget';
import { currentCycle, useStore } from './store';

/** Tudo o que o dashboard e a lista precisam de um ciclo, calculado pelas regras de src/domain. */
export function useCycleData(seq?: number) {
  const { state } = useStore();
  return useMemo(() => {
    const current = currentCycle(state);
    const cycle = state.cycles.find((c) => c.seq === (seq ?? current.seq)) ?? current;
    const isCurrent = cycle.seq === current.seq;
    const summary = summarizeCycle(cycle, state.transactions, state.recurring, state.today, state.incomes);
    const classes = classBreakdown(cycle, state.transactions, state.recurring, state.categories, state.targets, state.incomes);
    const critical = criticalCategories(cycle, state.transactions, state.recurring, state.categories, summary);
    const cuts = cutSuggestions(cycle, state.transactions, state.categories, classes);
    const charges = chargesInCycle(state.transactions, cycle.seq);
    const pending = isCurrent ? pendingRecurring(state.recurring, state.transactions, cycle.seq) : [];
    const incomes = incomesInCycle(state.incomes, cycle.seq);
    return { cycle, current, isCurrent, summary, classes, critical, cuts, charges, pending, incomes };
  }, [state, seq]);
}

export function useLookups() {
  const { state } = useStore();
  return useMemo(
    () => ({
      category: (id: string) => state.categories.find((c) => c.id === id),
      method: (id: string) => state.paymentMethods.find((m) => m.id === id),
      cycleBySeq: (seq: number) => state.cycles.find((c) => c.seq === seq),
    }),
    [state.categories, state.paymentMethods, state.cycles],
  );
}
