import { createContext, useContext, useMemo, useReducer, type ReactNode } from 'react';
import type { ISODate } from '@/lib/format';
import { predictedCycleEnd } from '@/domain/cycles';
import { buildCharges, cycleSeqForDate } from '@/domain/transactions';
import * as mock from './mock';
import type { Category, Cycle, PaydayRule, PaymentMethod, Recurring, Targets, Transaction } from './types';

/**
 * Estado do app em memória, com os dados de exemplo.
 * Esta camada é a que será trocada pelo Supabase (etapa 2 do roadmap):
 * as telas só conhecem estas ações e seletores.
 */

export interface AppState {
  today: ISODate;
  session: { email: string } | null;
  /** Conta criada nesta sessão que ainda não passou pelo primeiro acesso. */
  needsOnboarding: boolean;
  pendingConfirmationEmail: string | null;
  paydayRule: PaydayRule;
  targets: Targets;
  cycles: Cycle[];
  categories: Category[];
  paymentMethods: PaymentMethod[];
  transactions: Transaction[];
  recurring: Recurring[];
  lastPaymentMethodId: string;
}

const initialState: AppState = {
  today: mock.TODAY,
  session: null,
  needsOnboarding: false,
  pendingConfirmationEmail: null,
  paydayRule: mock.paydayRule,
  targets: mock.targets,
  cycles: mock.cycles,
  categories: mock.categories,
  paymentMethods: mock.paymentMethods,
  transactions: mock.transactions,
  recurring: mock.recurring,
  lastPaymentMethodId: 'pm-debito',
};

export interface NewTransaction {
  description: string;
  amountCents: number;
  date: ISODate;
  categoryId: string;
  paymentMethodId: string;
  installments: number;
  recurringId?: string;
}

type Action =
  | { type: 'signIn'; email: string }
  | { type: 'signUp'; email: string }
  | { type: 'signOut' }
  | { type: 'completeOnboarding'; rule: PaydayRule; incomeCents: number; startDate: ISODate; openInvoicesCents: number }
  | { type: 'addTransaction'; input: NewTransaction; id: string }
  | { type: 'deleteTransaction'; id: string }
  | { type: 'closeCycle'; incomeCents: number; startDate: ISODate; toReserveCents: number; toInvestCents: number; ids: [string, string] }
  | { type: 'setTargets'; targets: Targets }
  | { type: 'setPaydayRule'; rule: PaydayRule }
  | { type: 'upsertCategory'; category: Category }
  | { type: 'upsertPaymentMethod'; method: PaymentMethod }
  | { type: 'upsertRecurring'; recurring: Recurring };

export function currentCycle(state: AppState): Cycle {
  return state.cycles.find((c) => !c.closing) ?? state.cycles[state.cycles.length - 1];
}

function makeTransaction(state: AppState, input: NewTransaction, id: string): Transaction {
  const method = state.paymentMethods.find((m) => m.id === input.paymentMethodId);
  if (!method) throw new Error('Forma de pagamento não encontrada.');
  const seq = cycleSeqForDate(state.cycles, input.date) ?? currentCycle(state).seq;
  return {
    id,
    description: input.description,
    amountCents: input.amountCents,
    date: input.date,
    categoryId: input.categoryId,
    paymentMethodId: input.paymentMethodId,
    installments: method.type === 'credit' ? input.installments : 1,
    charges: buildCharges(input.amountCents, input.installments, input.date, method, seq),
    recurringId: input.recurringId,
    recurringCycleSeq: input.recurringId ? seq : undefined,
  };
}

function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  return list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];
}

function dayBefore(iso: ISODate): ISODate {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d - 1));
  return date.toISOString().slice(0, 10);
}

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'signIn':
      return { ...state, session: { email: action.email }, pendingConfirmationEmail: null };
    case 'signUp':
      return { ...state, needsOnboarding: true, pendingConfirmationEmail: action.email };
    case 'signOut':
      return { ...state, session: null };
    case 'completeOnboarding': {
      const cur = currentCycle(state);
      const cycles = state.cycles.map((c) =>
        c.seq === cur.seq
          ? {
              ...c,
              start: action.startDate,
              end: predictedCycleEnd(action.startDate, action.rule),
              incomeCents: action.incomeCents,
              openingCents: -action.openInvoicesCents,
            }
          : c,
      );
      return { ...state, needsOnboarding: false, paydayRule: action.rule, cycles };
    }
    case 'addTransaction':
      return {
        ...state,
        transactions: [makeTransaction(state, action.input, action.id), ...state.transactions],
        lastPaymentMethodId: action.input.recurringId ? state.lastPaymentMethodId : action.input.paymentMethodId,
      };
    case 'deleteTransaction':
      return { ...state, transactions: state.transactions.filter((t) => t.id !== action.id) };
    case 'closeCycle': {
      const cur = currentCycle(state);
      const closingEnd = dayBefore(action.startDate);
      // Saldo livre no fechamento (mesma conta do dashboard, com os fixos pendentes descontados).
      const spent = state.transactions
        .flatMap((t) => t.charges)
        .filter((c) => c.cycleSeq === cur.seq)
        .reduce((s, c) => s + c.amountCents, 0);
      const pendingFixed = state.recurring
        .filter((r) => r.active && !state.transactions.some((t) => t.recurringId === r.id && t.recurringCycleSeq === cur.seq))
        .reduce((s, r) => s + r.amountCents, 0);
      const leftover = cur.openingCents + cur.incomeCents - spent - pendingFixed;
      const toReserve = leftover > 0 ? action.toReserveCents : 0;
      const toInvest = leftover > 0 ? action.toInvestCents : 0;
      const toNext = leftover > 0 ? leftover - toReserve - toInvest : leftover;

      const savingsMethod = state.paymentMethods.find((m) => m.type === 'pix') ?? state.paymentMethods[0];
      const extra: Transaction[] = [];
      const savingsTx = (id: string, categoryId: string, description: string, amount: number): Transaction => ({
        id,
        description,
        amountCents: amount,
        date: closingEnd,
        categoryId,
        paymentMethodId: savingsMethod.id,
        installments: 1,
        charges: [{ installment: 1, amountCents: amount, cycleSeq: cur.seq, dueDate: null }],
      });
      if (toReserve > 0) extra.push(savingsTx(action.ids[0], 'cat-reserva', 'Sobra do ciclo', toReserve));
      if (toInvest > 0) extra.push(savingsTx(action.ids[1], 'cat-investimento', 'Sobra do ciclo', toInvest));

      const closed: Cycle = {
        ...cur,
        end: closingEnd,
        closing: { leftoverCents: leftover, toNextCents: leftover > 0 ? toNext : 0, toReserveCents: toReserve, toInvestCents: toInvest },
      };
      const next: Cycle = {
        seq: cur.seq + 1,
        start: action.startDate,
        end: predictedCycleEnd(action.startDate, state.paydayRule),
        incomeCents: action.incomeCents,
        openingCents: toNext,
      };
      return {
        ...state,
        today: action.startDate > state.today ? action.startDate : state.today,
        cycles: [...state.cycles.map((c) => (c.seq === cur.seq ? closed : c)), next],
        transactions: [...extra, ...state.transactions],
      };
    }
    case 'setTargets':
      return { ...state, targets: action.targets };
    case 'setPaydayRule': {
      const cur = currentCycle(state);
      return {
        ...state,
        paydayRule: action.rule,
        cycles: state.cycles.map((c) => (c.seq === cur.seq ? { ...c, end: predictedCycleEnd(c.start, action.rule) } : c)),
      };
    }
    case 'upsertCategory':
      return { ...state, categories: upsert(state.categories, action.category) };
    case 'upsertPaymentMethod':
      return { ...state, paymentMethods: upsert(state.paymentMethods, action.method) };
    case 'upsertRecurring':
      return { ...state, recurring: upsert(state.recurring, action.recurring) };
    default:
      return state;
  }
}

let idCounter = 0;
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(idCounter++).toString(36)}`;

function makeActions(dispatch: (a: Action) => void) {
  return {
    signIn: (email: string) => dispatch({ type: 'signIn', email }),
    signUp: (email: string) => dispatch({ type: 'signUp', email }),
    signOut: () => dispatch({ type: 'signOut' }),
    completeOnboarding: (p: { rule: PaydayRule; incomeCents: number; startDate: ISODate; openInvoicesCents: number }) =>
      dispatch({ type: 'completeOnboarding', ...p }),
    addTransaction: (input: NewTransaction) => dispatch({ type: 'addTransaction', input, id: newId('t') }),
    deleteTransaction: (id: string) => dispatch({ type: 'deleteTransaction', id }),
    closeCycle: (p: { incomeCents: number; startDate: ISODate; toReserveCents: number; toInvestCents: number }) =>
      dispatch({ type: 'closeCycle', ...p, ids: [newId('t'), newId('t')] }),
    setTargets: (targets: Targets) => dispatch({ type: 'setTargets', targets }),
    setPaydayRule: (rule: PaydayRule) => dispatch({ type: 'setPaydayRule', rule }),
    upsertCategory: (category: Category) => dispatch({ type: 'upsertCategory', category }),
    upsertPaymentMethod: (method: PaymentMethod) => dispatch({ type: 'upsertPaymentMethod', method }),
    upsertRecurring: (recurring: Recurring) => dispatch({ type: 'upsertRecurring', recurring }),
  };
}

export type AppActions = ReturnType<typeof makeActions>;

const StoreContext = createContext<{ state: AppState; actions: AppActions } | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const actions = useMemo(() => makeActions(dispatch), []);
  const value = useMemo(() => ({ state, actions }), [state, actions]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore precisa estar dentro de <StoreProvider>.');
  return ctx;
}
