import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState as RNAppState } from 'react-native';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { ISODate } from '@/lib/format';
import * as api from './api';
import type { Category, Cycle, Income, PaymentMethod, PaydayRule, Recurring, Targets, Transaction } from './types';

/**
 * Estado do app vindo do Supabase.
 * As telas só conhecem estas ações e seletores; quem fala com o banco é src/data/api.ts.
 * Cada ação grava no banco e depois recarrega tudo (simples e sempre consistente).
 */

export type Status = 'loading' | 'signedOut' | 'ready' | 'error' | 'notConfigured';

export interface AppState {
  status: Status;
  loadError: string | null;
  today: ISODate;
  session: { email: string } | null;
  /** Conta logada que ainda não tem ciclo: passa pelo primeiro acesso. */
  needsOnboarding: boolean;
  paydayRule: PaydayRule;
  targets: Targets;
  cycles: Cycle[];
  categories: Category[];
  paymentMethods: PaymentMethod[];
  transactions: Transaction[];
  recurring: Recurring[];
  incomes: Income[];
  /** Forma usada no último lançamento (vem selecionada no lançamento rápido). */
  lastPaymentMethodId: string;
}

export type NewTransaction = api.NewTransactionInput;

/** Data de hoje no fuso do aparelho, em "AAAA-MM-DD". */
export function todayISO(): ISODate {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const emptyState = (status: Status): AppState => ({
  status,
  loadError: null,
  today: todayISO(),
  session: null,
  needsOnboarding: false,
  paydayRule: { type: 'business_day', number: 5 },
  targets: { essential: 50, nonEssential: 30, savings: 20 },
  cycles: [],
  categories: [],
  paymentMethods: [],
  transactions: [],
  recurring: [],
  incomes: [],
  lastPaymentMethodId: '',
});

/** Ciclo aberto (ou o último, se todos estiverem fechados). Só chame com ao menos um ciclo. */
export function currentCycle(state: Pick<AppState, 'cycles'>): Cycle {
  return state.cycles.find((c) => !c.closing) ?? state.cycles[state.cycles.length - 1];
}

function lastMethod(snapshot: api.Snapshot): string {
  const recent = snapshot.transactions.find((t) => !t.recurringId && snapshot.paymentMethods.some((m) => m.id === t.paymentMethodId && !m.archived));
  return recent?.paymentMethodId ?? snapshot.paymentMethods.find((m) => !m.archived)?.id ?? '';
}

function useAppStore() {
  const [state, setState] = useState<AppState>(() => emptyState(isSupabaseConfigured ? 'loading' : 'notConfigured'));
  const stateRef = useRef(state);
  stateRef.current = state;

  const load = useCallback(async (email: string) => {
    try {
      const snapshot = await api.loadSnapshot();
      setState((s) => ({
        ...s,
        ...snapshot,
        status: 'ready',
        loadError: null,
        today: todayISO(),
        session: { email },
        needsOnboarding: snapshot.cycles.length === 0,
        lastPaymentMethodId: s.lastPaymentMethodId && snapshot.paymentMethods.some((m) => m.id === s.lastPaymentMethodId)
          ? s.lastPaymentMethodId
          : lastMethod(snapshot),
      }));
    } catch (e) {
      setState((s) => ({ ...s, status: 'error', session: { email }, loadError: e instanceof Error ? e.message : 'Não deu para carregar seus dados.' }));
    }
  }, []);

  // Sessão: ao abrir o app, ao entrar e ao sair.
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // Chamadas ao Supabase dentro deste callback podem travar: agenda para depois.
      setTimeout(() => {
        if (!session) {
          setState(emptyState('signedOut'));
        } else if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'USER_UPDATED') {
          load(session.user.email ?? '');
        }
      }, 0);
    });
    return () => data.subscription.unsubscribe();
  }, [load]);

  // Ao voltar para o app: atualiza "hoje" e os dados (pode ter virado o dia ou mudado em outro aparelho).
  useEffect(() => {
    const sub = RNAppState.addEventListener('change', (next) => {
      const s = stateRef.current;
      if (next === 'active' && s.session && (s.status === 'ready' || s.status === 'error')) load(s.session.email);
    });
    return () => sub.remove();
  }, [load]);

  const reload = useCallback(async () => {
    const s = stateRef.current;
    if (s.session) await load(s.session.email);
  }, [load]);

  /** Grava e recarrega. Erros sobem com mensagem pronta para mostrar ao usuário. */
  const write = useCallback(
    async (fn: (s: AppState) => Promise<unknown>) => {
      await fn(stateRef.current);
      await reload();
    },
    [reload],
  );

  const actions = useMemo(
    () => ({
      reload,
      signIn: (email: string, password: string) => api.signIn(email, password),
      signUp: (email: string, password: string) => api.signUp(email, password),
      resendConfirmation: (email: string) => api.resendConfirmation(email),
      resetPassword: (email: string) => api.resetPassword(email),
      signOut: () => api.signOut(),
      completeOnboarding: (p: { rule: PaydayRule; incomeCents: number; startDate: ISODate; openInvoicesCents: number }) =>
        write(() => api.completeOnboarding(p)),
      addTransaction: (input: NewTransaction) =>
        write((s) => api.createTransaction(input, s.paymentMethods, s.cycles)).then(() => {
          if (!input.recurringId) setState((s) => ({ ...s, lastPaymentMethodId: input.paymentMethodId }));
        }),
      deleteTransaction: (id: string) => write(() => api.deleteTransaction(id)),
      addIncome: (p: { description: string; amountCents: number; date: ISODate; saveToReserve: boolean }) =>
        write((s) => api.createIncome(p, { categories: s.categories, methods: s.paymentMethods })),
      deleteIncome: (id: string) => write(() => api.deleteIncome(id)),
      closeCycle: (p: { incomeCents: number; startDate: ISODate; toReserveCents: number; toInvestCents: number }) =>
        write((s) => api.closeCycle(p, { rule: s.paydayRule, categories: s.categories, methods: s.paymentMethods })),
      setTargets: (targets: Targets) => write(() => api.updateTargets(targets)),
      setPaydayRule: (rule: PaydayRule) =>
        write((s) => api.updatePaydayRule(rule, s.cycles.find((c) => !c.closing) ?? null)),
      upsertCategory: (category: Category) => write(() => api.upsertCategory(category)),
      upsertPaymentMethod: (method: PaymentMethod) => write(() => api.upsertPaymentMethod(method)),
      upsertRecurring: (recurring: Recurring) => write(() => api.upsertRecurring(recurring)),
    }),
    [reload, write],
  );

  return { state, actions };
}

export type AppActions = ReturnType<typeof useAppStore>['actions'];

const StoreContext = createContext<{ state: AppState; actions: AppActions } | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const value = useAppStore();
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore precisa estar dentro de <StoreProvider>.');
  return ctx;
}

/** Mensagem de erro pronta para o toast. */
export const errorMessage = (e: unknown, fallback = 'Não deu para salvar. Tente de novo.') =>
  e instanceof api.AppError ? e.message : fallback;
