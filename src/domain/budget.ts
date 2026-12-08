import { daysBetween, type ISODate } from '@/lib/format';
import type {
  BudgetClass,
  Category,
  Cycle,
  Income,
  PaymentMethod,
  Recurring,
  Targets,
  Transaction,
} from '@/data/types';

/**
 * Regras 5 a 10 do documento de referência: fixos, saldo livre, 50/30/20,
 * status crítico e sugestões de corte. Funções puras: recebem dados, devolvem números.
 */

export interface ChargeRow {
  tx: Transaction;
  installment: number;
  amountCents: number;
  dueDate: ISODate | null;
}

/** Cobranças que saem de um ciclo (inclui parcelas de compras de ciclos anteriores). */
export function chargesInCycle(transactions: Transaction[], cycleSeq: number): ChargeRow[] {
  const rows: ChargeRow[] = [];
  for (const tx of transactions) {
    for (const ch of tx.charges) {
      if (ch.cycleSeq === cycleSeq) {
        rows.push({ tx, installment: ch.installment, amountCents: ch.amountCents, dueDate: ch.dueDate });
      }
    }
  }
  return rows.sort((a, b) => (a.tx.date < b.tx.date ? 1 : a.tx.date > b.tx.date ? -1 : 0));
}

/** Fixos ativos ainda não pagos no ciclo. */
export function pendingRecurring(recurring: Recurring[], transactions: Transaction[], cycleSeq: number): Recurring[] {
  return recurring.filter(
    (r) => r.active && !transactions.some((t) => t.recurringId === r.id && t.recurringCycleSeq === cycleSeq),
  );
}

/** Entradas extras de um ciclo (mais recentes primeiro). */
export function incomesInCycle(incomes: Income[], cycleSeq: number): Income[] {
  return incomes.filter((i) => i.cycleSeq === cycleSeq).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export interface CycleSummary {
  incomeCents: number;
  /** Entradas além do salário no ciclo. */
  extraIncomeCents: number;
  openingCents: number;
  spentCents: number;
  pendingFixedCents: number;
  freeCents: number;
  cycleDays: number;
  dayOfCycle: number;
  daysRemaining: number;
  perDayCents: number;
  reservedCents: number;
  nextDueDate: ISODate | null;
}

export function summarizeCycle(
  cycle: Cycle,
  transactions: Transaction[],
  recurring: Recurring[],
  today: ISODate,
  incomes: Income[] = [],
): CycleSummary {
  const charges = chargesInCycle(transactions, cycle.seq);
  const extraIncomeCents = incomesInCycle(incomes, cycle.seq).reduce((s, i) => s + i.amountCents, 0);
  const spentCents = cycle.archivedSpentCents ?? charges.reduce((s, c) => s + c.amountCents, 0);
  const pendingFixedCents = cycle.closing
    ? 0
    : pendingRecurring(recurring, transactions, cycle.seq).reduce((s, r) => s + r.amountCents, 0);
  const freeCents = cycle.openingCents + cycle.incomeCents + extraIncomeCents - spentCents - pendingFixedCents;
  const cycleDays = daysBetween(cycle.start, cycle.end) + 1;
  const dayOfCycle = Math.min(cycleDays, Math.max(1, daysBetween(cycle.start, today) + 1));
  const daysRemaining = Math.max(1, daysBetween(today, cycle.end) + 1);
  const pendingInvoices = charges.filter((c) => c.dueDate !== null && c.dueDate > today);
  const reservedCents = pendingInvoices.reduce((s, c) => s + c.amountCents, 0);
  const nextDueDate = pendingInvoices.map((c) => c.dueDate as ISODate).sort()[0] ?? null;
  return {
    incomeCents: cycle.incomeCents,
    extraIncomeCents,
    openingCents: cycle.openingCents,
    spentCents,
    pendingFixedCents,
    freeCents,
    cycleDays,
    dayOfCycle,
    daysRemaining,
    perDayCents: Math.floor(Math.max(0, freeCents) / daysRemaining),
    reservedCents,
    nextDueDate,
  };
}

/* ---------- 50/30/20 ---------- */

export type ClassStatus = 'dentro' | 'atencao' | 'estourou' | 'abaixo' | 'ok';

export interface ClassRow {
  budgetClass: BudgetClass;
  label: string;
  targetPct: number;
  targetCents: number;
  realizedCents: number;
  pct: number;
  status: ClassStatus;
}

const CLASS_LABEL: Record<BudgetClass, string> = {
  essential: 'Essencial',
  non_essential: 'Não essencial',
  savings: 'Poupança',
};

export function classStatus(budgetClass: BudgetClass, realized: number, target: number): ClassStatus {
  if (budgetClass === 'savings') return realized < target ? 'abaixo' : 'ok';
  if (target === 0) return realized > 0 ? 'estourou' : 'dentro';
  const ratio = realized / target;
  if (ratio > 1) return 'estourou';
  if (ratio >= 0.9) return 'atencao';
  return 'dentro';
}

export function classBreakdown(
  cycle: Cycle,
  transactions: Transaction[],
  recurring: Recurring[],
  categories: Category[],
  targets: Targets,
  incomes: Income[] = [],
): ClassRow[] {
  // Base do 50/30/20 = salário + entradas extras do ciclo (o saldo inicial não entra).
  const base = cycle.incomeCents + incomesInCycle(incomes, cycle.seq).reduce((s, i) => s + i.amountCents, 0);
  const classOf = new Map(categories.map((c) => [c.id, c.budgetClass]));
  const realized: Record<BudgetClass, number> = { essential: 0, non_essential: 0, savings: 0 };
  for (const row of chargesInCycle(transactions, cycle.seq)) {
    const cls = classOf.get(row.tx.categoryId);
    if (cls) realized[cls] += row.amountCents;
  }
  if (!cycle.closing) {
    for (const r of pendingRecurring(recurring, transactions, cycle.seq)) {
      const cls = classOf.get(r.categoryId);
      if (cls) realized[cls] += r.amountCents;
    }
  }
  const pcts: Record<BudgetClass, number> = {
    essential: targets.essential,
    non_essential: targets.nonEssential,
    savings: targets.savings,
  };
  return (['essential', 'non_essential', 'savings'] as BudgetClass[]).map((cls) => {
    const targetCents = Math.round((base * pcts[cls]) / 100);
    const pct = targetCents > 0 ? Math.round((realized[cls] / targetCents) * 100) : 0;
    return {
      budgetClass: cls,
      label: CLASS_LABEL[cls],
      targetPct: pcts[cls],
      targetCents,
      realizedCents: realized[cls],
      pct,
      status: classStatus(cls, realized[cls], targetCents),
    };
  });
}

/* ---------- Status crítico por categoria ---------- */

export type CategoryStatus = 'estourou' | 'em_risco' | 'atencao' | 'ok';

export interface CategoryRow {
  category: Category;
  spentCents: number;
  limitCents: number;
  projectionCents: number | null;
  status: CategoryStatus;
}

/** Projeção só a partir do 5º dia do ciclo; só o gasto variável é extrapolado. */
export function categoryStatus(
  spent: number,
  fixed: number,
  limit: number,
  dayOfCycle: number,
  cycleDays: number,
  isCurrent: boolean,
): { status: CategoryStatus; projection: number | null } {
  const projection =
    isCurrent && dayOfCycle >= 5 ? Math.round(fixed + ((spent - fixed) / dayOfCycle) * cycleDays) : null;
  if (spent >= limit) return { status: 'estourou', projection: null };
  if (projection !== null && projection >= limit) return { status: 'em_risco', projection };
  if (spent >= limit * 0.8) return { status: 'atencao', projection };
  return { status: 'ok', projection };
}

export function criticalCategories(
  cycle: Cycle,
  transactions: Transaction[],
  recurring: Recurring[],
  categories: Category[],
  summary: CycleSummary,
): CategoryRow[] {
  const charges = chargesInCycle(transactions, cycle.seq);
  const pending = cycle.closing ? [] : pendingRecurring(recurring, transactions, cycle.seq);
  const rows: CategoryRow[] = [];
  for (const category of categories) {
    if (category.limitCents === null || category.archived) continue;
    const mine = charges.filter((c) => c.tx.categoryId === category.id);
    const paidFixed = mine.filter((c) => c.tx.recurringId).reduce((s, c) => s + c.amountCents, 0);
    const pendingFixed = pending.filter((r) => r.categoryId === category.id).reduce((s, r) => s + r.amountCents, 0);
    const spent = mine.reduce((s, c) => s + c.amountCents, 0) + pendingFixed;
    const { status, projection } = categoryStatus(
      spent,
      paidFixed + pendingFixed,
      category.limitCents,
      summary.dayOfCycle,
      summary.cycleDays,
      !cycle.closing,
    );
    if (status === 'estourou' || status === 'em_risco') {
      rows.push({ category, spentCents: spent, limitCents: category.limitCents, projectionCents: projection, status });
    }
  }
  return rows;
}

/* ---------- Sugestões de corte ---------- */

export interface CutRow {
  category: Category;
  spentCents: number;
  suggestedCutCents: number | null;
}

export interface CutSuggestions {
  excessCents: number;
  rows: CutRow[];
}

export function cutSuggestions(
  cycle: Cycle,
  transactions: Transaction[],
  categories: Category[],
  classes: ClassRow[],
): CutSuggestions {
  const nonEss = classes.find((c) => c.budgetClass === 'non_essential');
  const excess = nonEss ? Math.max(0, nonEss.realizedCents - nonEss.targetCents) : 0;
  const spentBy = new Map<string, number>();
  for (const row of chargesInCycle(transactions, cycle.seq)) {
    spentBy.set(row.tx.categoryId, (spentBy.get(row.tx.categoryId) ?? 0) + row.amountCents);
  }
  const ranked = categories
    .filter((c) => c.budgetClass === 'non_essential' && (spentBy.get(c.id) ?? 0) > 0)
    .map((c) => ({ category: c, spentCents: spentBy.get(c.id) ?? 0 }))
    .sort((a, b) => b.spentCents - a.spentCents);

  if (excess === 0) {
    return { excessCents: 0, rows: ranked.slice(0, 3).map((r) => ({ ...r, suggestedCutCents: null })) };
  }
  let remaining = excess;
  const rows: CutRow[] = [];
  for (const r of ranked) {
    if (remaining <= 0) break;
    const cut = Math.min(Math.floor(r.spentCents / 2), remaining);
    if (cut <= 0) continue;
    rows.push({ ...r, suggestedCutCents: cut });
    remaining -= cut;
  }
  return { excessCents: excess, rows };
}

/* ---------- Faturas ---------- */

export interface InvoiceItem {
  tx: Transaction;
  installment: number;
  amountCents: number;
}

export interface Invoice {
  dueDate: ISODate;
  closingDate: ISODate;
  totalCents: number;
  items: InvoiceItem[];
}

export function upcomingInvoices(
  method: PaymentMethod,
  transactions: Transaction[],
  today: ISODate,
  closingDateOf: (dueDate: ISODate) => ISODate,
): Invoice[] {
  const byDue = new Map<ISODate, Invoice>();
  for (const tx of transactions) {
    if (tx.paymentMethodId !== method.id) continue;
    for (const ch of tx.charges) {
      if (!ch.dueDate || ch.dueDate <= today) continue;
      const inv = byDue.get(ch.dueDate) ?? {
        dueDate: ch.dueDate,
        closingDate: closingDateOf(ch.dueDate),
        totalCents: 0,
        items: [],
      };
      inv.items.push({ tx, installment: ch.installment, amountCents: ch.amountCents });
      inv.totalCents += ch.amountCents;
      byDue.set(ch.dueDate, inv);
    }
  }
  return [...byDue.values()].sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1));
}
