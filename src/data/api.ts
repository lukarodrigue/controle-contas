import { supabase } from '@/lib/supabase';
import type { ISODate } from '@/lib/format';
import { predictedCycleEnd, type PaydayRule } from '@/domain/cycles';
import { buildCharges, cycleSeqForDate } from '@/domain/transactions';
import type {
  Category,
  Cycle,
  IconName,
  Income,
  PaymentMethod,
  Recurring,
  Targets,
  Transaction,
} from './types';

/**
 * Acesso ao Supabase. Converte as linhas do banco (snake_case, tabelas do 0001_init.sql)
 * para os tipos do app e chama as funções create_transaction, start_first_cycle e close_cycle.
 * As telas não usam este arquivo direto: passam pela store (src/data/store.tsx).
 */

/* ---------- Erros com mensagem para o usuário ---------- */

export class AppError extends Error {}

const AUTH_MESSAGES: [RegExp, string][] = [
  [/invalid login credentials/i, 'E-mail ou senha incorretos.'],
  [/email not confirmed/i, 'Confirme seu e-mail pelo link que enviamos.'],
  [/already registered|already been registered|user_already_exists/i, 'Esse e-mail já tem conta. Entre ou recupere a senha.'],
  [/password should be at least|weak_password/i, 'Use pelo menos 8 caracteres.'],
  [/rate limit|too many/i, 'Muitas tentativas. Espere um pouco e tente de novo.'],
  [/network|fetch failed|failed to fetch/i, 'Sem conexão. Verifique a internet e tente de novo.'],
];

const DB_MESSAGES: [RegExp, string][] = [
  [/categories_user_name_active/i, 'Já existe uma categoria com esse nome.'],
  [/transactions_recurring_once_per_cycle/i, 'Esse fixo já foi pago neste ciclo.'],
  [/payment_methods_credit_days/i, 'Informe o dia do fechamento e do vencimento.'],
  [/network|fetch failed|failed to fetch/i, 'Sem conexão. Verifique a internet e tente de novo.'],
];

function friendly(error: { message?: string } | null, table: [RegExp, string][], fallback: string): AppError {
  const message = error?.message ?? '';
  const hit = table.find(([re]) => re.test(message));
  // As funções do banco já levantam mensagens em português (ex.: "A soma passou da sobra.").
  const ownMessage = /[ãçéêíóôúà]/i.test(message) && message.length < 140 ? message : null;
  return new AppError(hit?.[1] ?? ownMessage ?? fallback);
}

const fail = (error: { message?: string } | null, fallback = 'Não deu para salvar. Tente de novo.') => {
  throw friendly(error, DB_MESSAGES, fallback);
};

/* ---------- Autenticação ---------- */

export async function signIn(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw friendly(error, AUTH_MESSAGES, 'Não deu para entrar. Tente de novo.');
}

/** Devolve true quando o Supabase pede confirmação do e-mail antes do primeiro login. */
export async function signUp(email: string, password: string): Promise<boolean> {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw friendly(error, AUTH_MESSAGES, 'Não deu para criar a conta. Tente de novo.');
  // Com confirmação ligada, o Supabase não devolve sessão. E-mail já cadastrado volta sem identidades.
  if (data.user && data.user.identities && data.user.identities.length === 0) {
    throw new AppError('Esse e-mail já tem conta. Entre ou recupere a senha.');
  }
  return !data.session;
}

export async function resendConfirmation(email: string) {
  const { error } = await supabase.auth.resend({ type: 'signup', email });
  if (error) throw friendly(error, AUTH_MESSAGES, 'Não deu para reenviar o link.');
}

export async function resetPassword(email: string) {
  // Por segurança, a tela sempre mostra a mesma mensagem, exista a conta ou não.
  await supabase.auth.resetPasswordForEmail(email);
}

export async function signOut() {
  await supabase.auth.signOut();
}

/* ---------- Leitura ---------- */

interface ProfileRow {
  payday_rule: 'business_day' | 'fixed_day';
  payday_number: number;
  target_essential_pct: number;
  target_non_essential_pct: number;
  target_savings_pct: number;
}
interface CycleRow {
  id: string;
  seq: number;
  start_date: string;
  end_date: string;
  income_cents: number;
  opening_balance_cents: number;
  closed_at: string | null;
  leftover_cents: number | null;
  to_next_cents: number | null;
  to_reserve_cents: number | null;
  to_invest_cents: number | null;
}
interface CategoryRow {
  id: string;
  name: string;
  class: Category['budgetClass'];
  cycle_limit_cents: number | null;
  icon: string;
  archived: boolean;
}
interface MethodRow {
  id: string;
  name: string;
  type: PaymentMethod['type'];
  closing_day: number | null;
  due_day: number | null;
  archived: boolean;
}
interface RecurringRow {
  id: string;
  description: string;
  amount_cents: number;
  category_id: string;
  payment_method_id: string;
  day_of_month: number;
  active: boolean;
}
interface ChargeRow {
  installment_number: number;
  amount_cents: number;
  cycle_seq: number;
  due_date: string | null;
}
interface TransactionRow {
  id: string;
  description: string;
  amount_cents: number;
  purchased_on: string;
  category_id: string;
  payment_method_id: string;
  installments: number;
  recurring_expense_id: string | null;
  recurring_cycle_seq: number | null;
  charges: ChargeRow[];
}

interface IncomeRow {
  id: string;
  description: string;
  amount_cents: number;
  received_on: string;
  cycle_seq: number;
}

/** Lançamentos carregados por vez (os mais recentes). Paginação fica para depois. */
const TRANSACTION_LIMIT = 1000;

export interface Snapshot {
  paydayRule: PaydayRule;
  targets: Targets;
  cycles: Cycle[];
  categories: Category[];
  paymentMethods: PaymentMethod[];
  recurring: Recurring[];
  transactions: Transaction[];
  incomes: Income[];
}

const n = (v: number | string | null): number => (v === null ? 0 : Number(v));

export function mapCycle(r: CycleRow): Cycle {
  return {
    id: r.id,
    seq: r.seq,
    start: r.start_date,
    end: r.end_date,
    incomeCents: n(r.income_cents),
    openingCents: n(r.opening_balance_cents),
    closing: r.closed_at
      ? {
          leftoverCents: n(r.leftover_cents),
          toNextCents: n(r.to_next_cents),
          toReserveCents: n(r.to_reserve_cents),
          toInvestCents: n(r.to_invest_cents),
        }
      : undefined,
  };
}

export function mapTransaction(r: TransactionRow): Transaction {
  return {
    id: r.id,
    description: r.description,
    amountCents: n(r.amount_cents),
    date: r.purchased_on,
    categoryId: r.category_id,
    paymentMethodId: r.payment_method_id,
    installments: r.installments,
    charges: [...r.charges]
      .sort((a, b) => a.installment_number - b.installment_number)
      .map((c) => ({
        installment: c.installment_number,
        amountCents: n(c.amount_cents),
        cycleSeq: c.cycle_seq,
        dueDate: c.due_date,
      })),
    recurringId: r.recurring_expense_id ?? undefined,
    recurringCycleSeq: r.recurring_cycle_seq ?? undefined,
  };
}

export async function loadSnapshot(): Promise<Snapshot> {
  const [profile, cycles, categories, methods, recurring, transactions, incomes] = await Promise.all([
    supabase
      .from('profiles')
      .select('payday_rule, payday_number, target_essential_pct, target_non_essential_pct, target_savings_pct')
      .single<ProfileRow>(),
    supabase.from('pay_cycles').select('*').order('seq').returns<CycleRow[]>(),
    supabase.from('categories').select('id, name, class, cycle_limit_cents, icon, archived').order('created_at').returns<CategoryRow[]>(),
    supabase.from('payment_methods').select('id, name, type, closing_day, due_day, archived').order('created_at').returns<MethodRow[]>(),
    supabase
      .from('recurring_expenses')
      .select('id, description, amount_cents, category_id, payment_method_id, day_of_month, active')
      .order('created_at')
      .returns<RecurringRow[]>(),
    supabase
      .from('transactions')
      .select(
        'id, description, amount_cents, purchased_on, category_id, payment_method_id, installments, recurring_expense_id, recurring_cycle_seq, charges(installment_number, amount_cents, cycle_seq, due_date)',
      )
      .order('purchased_on', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(TRANSACTION_LIMIT)
      .returns<TransactionRow[]>(),
    supabase
      .from('incomes')
      .select('id, description, amount_cents, received_on, cycle_seq')
      .order('received_on', { ascending: false })
      .limit(TRANSACTION_LIMIT)
      .returns<IncomeRow[]>(),
  ]);

  const firstError =
    [profile, cycles, categories, methods, recurring, transactions, incomes].find((r) => r.error)?.error ?? null;
  if (firstError || !profile.data) throw friendly(firstError, DB_MESSAGES, 'Não deu para carregar seus dados.');

  return {
    paydayRule: { type: profile.data.payday_rule, number: profile.data.payday_number },
    targets: {
      essential: profile.data.target_essential_pct,
      nonEssential: profile.data.target_non_essential_pct,
      savings: profile.data.target_savings_pct,
    },
    cycles: (cycles.data ?? []).map(mapCycle),
    categories: (categories.data ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      budgetClass: c.class,
      limitCents: c.cycle_limit_cents === null ? null : n(c.cycle_limit_cents),
      icon: c.icon as IconName,
      archived: c.archived,
    })),
    paymentMethods: (methods.data ?? []).map((m) => ({
      id: m.id,
      name: m.name,
      type: m.type,
      closingDay: m.closing_day,
      dueDay: m.due_day,
      archived: m.archived,
    })),
    recurring: (recurring.data ?? []).map((r) => ({
      id: r.id,
      description: r.description,
      amountCents: n(r.amount_cents),
      categoryId: r.category_id,
      paymentMethodId: r.payment_method_id,
      day: r.day_of_month,
      active: r.active,
    })),
    transactions: (transactions.data ?? []).map(mapTransaction),
    incomes: (incomes.data ?? []).map((i) => ({
      id: i.id,
      description: i.description,
      amountCents: n(i.amount_cents),
      date: i.received_on,
      cycleSeq: i.cycle_seq,
    })),
  };
}

/* ---------- Escrita ---------- */

export async function completeOnboarding(p: {
  rule: PaydayRule;
  incomeCents: number;
  startDate: ISODate;
  openInvoicesCents: number;
}) {
  await updatePaydayRule(p.rule, null);
  const { error } = await supabase.rpc('start_first_cycle', {
    p_start_date: p.startDate,
    p_end_date: predictedCycleEnd(p.startDate, p.rule),
    p_income_cents: p.incomeCents,
    p_open_invoices_cents: p.openInvoicesCents,
  });
  if (error) fail(error, 'Não deu para salvar. Tente de novo.');
}

export interface NewTransactionInput {
  description: string;
  amountCents: number;
  date: ISODate;
  categoryId: string;
  paymentMethodId: string;
  installments: number;
  recurringId?: string;
}

/** As parcelas são calculadas aqui (src/domain) e o banco confere se fecham com a compra. */
export async function createTransaction(input: NewTransactionInput, methods: PaymentMethod[], cycles: Cycle[]) {
  const method = methods.find((m) => m.id === input.paymentMethodId);
  if (!method) throw new AppError('Forma de pagamento não encontrada.');
  const seq = cycleSeqForDate(cycles, input.date);
  if (seq === null) throw new AppError('A data da compra é anterior ao primeiro ciclo.');
  const installments = method.type === 'credit' ? input.installments : 1;
  const charges = buildCharges(input.amountCents, installments, input.date, method, seq);
  const { error } = await supabase.rpc('create_transaction', {
    p_tx: {
      description: input.description,
      amount_cents: input.amountCents,
      purchased_on: input.date,
      category_id: input.categoryId,
      payment_method_id: input.paymentMethodId,
      installments,
      recurring_expense_id: input.recurringId ?? null,
    },
    p_charges: charges.map((c) => ({
      installment_number: c.installment,
      amount_cents: c.amountCents,
      cycle_seq: c.cycleSeq,
      due_date: c.dueDate,
    })),
  });
  if (error) fail(error);
}

/**
 * Entrada extra. Com `saveToReserve`, o mesmo valor vai direto para a categoria Reserva
 * (o banco grava os dois juntos) e o livre não muda.
 */
export async function createIncome(
  p: { description: string; amountCents: number; date: ISODate; saveToReserve: boolean },
  ctx: { categories: Category[]; methods: PaymentMethod[] },
) {
  let saveCategory: string | null = null;
  let saveMethod: string | null = null;
  if (p.saveToReserve) {
    const savings = ctx.categories.filter((c) => c.budgetClass === 'savings' && !c.archived);
    const reserve = savings.find((c) => c.name === 'Reserva') ?? savings[0];
    const method =
      ctx.methods.find((m) => m.type === 'pix' && !m.archived) ?? ctx.methods.find((m) => m.type !== 'credit' && !m.archived);
    if (!reserve || !method) throw new AppError('Crie uma categoria de poupança e uma forma de pagamento que não seja crédito.');
    saveCategory = reserve.id;
    saveMethod = method.id;
  }
  const { error } = await supabase.rpc('create_income', {
    p_description: p.description,
    p_amount_cents: p.amountCents,
    p_received_on: p.date,
    p_save_category_id: saveCategory,
    p_save_payment_method_id: saveMethod,
  });
  if (error) fail(error);
}

/** Apaga a entrada e, se ela foi guardada, o lançamento na Reserva junto (função delete_income). */
export async function deleteIncome(id: string) {
  const { error } = await supabase.rpc('delete_income', { p_id: id });
  if (error) fail(error, 'Não deu para excluir. Tente de novo.');
}

export async function deleteTransaction(id: string) {
  // As cobranças (parcelas) vão junto pelo "on delete cascade".
  const { error } = await supabase.from('transactions').delete().eq('id', id);
  if (error) fail(error, 'Não deu para excluir. Tente de novo.');
}

export async function closeCycle(
  p: { incomeCents: number; startDate: ISODate; toReserveCents: number; toInvestCents: number },
  ctx: { rule: PaydayRule; categories: Category[]; methods: PaymentMethod[] },
) {
  const savings = ctx.categories.filter((c) => c.budgetClass === 'savings' && !c.archived);
  const reserve = savings.find((c) => c.name === 'Reserva') ?? savings[0];
  const invest = savings.find((c) => c.name === 'Investimento') ?? savings[savings.length - 1];
  // Transferência para poupança: usa Pix, ou a primeira forma que não seja cartão de crédito.
  const method =
    ctx.methods.find((m) => m.type === 'pix' && !m.archived) ?? ctx.methods.find((m) => m.type !== 'credit' && !m.archived);
  const allocations = [];
  if (p.toReserveCents > 0 || p.toInvestCents > 0) {
    if (!reserve || !invest || !method) throw new AppError('Crie uma categoria de poupança e uma forma de pagamento que não seja crédito.');
  }
  if (p.toReserveCents > 0 && reserve && method) {
    allocations.push({ kind: 'reserve', category_id: reserve.id, payment_method_id: method.id, amount_cents: p.toReserveCents });
  }
  if (p.toInvestCents > 0 && invest && method) {
    allocations.push({ kind: 'invest', category_id: invest.id, payment_method_id: method.id, amount_cents: p.toInvestCents });
  }
  const { error } = await supabase.rpc('close_cycle', {
    p_income_cents: p.incomeCents,
    p_start_date: p.startDate,
    p_next_end_date: predictedCycleEnd(p.startDate, ctx.rule),
    p_allocations: allocations,
  });
  if (error) fail(error, 'Não deu para fechar o ciclo. Tente de novo.');
}

export async function updateTargets(t: Targets) {
  const { error } = await supabase
    .from('profiles')
    .update({ target_essential_pct: t.essential, target_non_essential_pct: t.nonEssential, target_savings_pct: t.savings })
    .not('id', 'is', null); // o RLS limita ao perfil do próprio usuário
  if (error) fail(error);
}

/** Atualiza a regra e, se houver ciclo aberto, o fim previsto dele. */
export async function updatePaydayRule(rule: PaydayRule, openCycle: Cycle | null) {
  const { error } = await supabase
    .from('profiles')
    .update({ payday_rule: rule.type, payday_number: rule.number })
    .not('id', 'is', null);
  if (error) fail(error);
  if (openCycle?.id) {
    const { error: cycleError } = await supabase
      .from('pay_cycles')
      .update({ end_date: predictedCycleEnd(openCycle.start, rule) })
      .eq('id', openCycle.id);
    if (cycleError) fail(cycleError);
  }
}

export async function upsertCategory(c: Category) {
  const row = {
    name: c.name,
    class: c.budgetClass,
    cycle_limit_cents: c.limitCents,
    icon: c.icon,
    archived: !!c.archived,
  };
  const { error } = c.id
    ? await supabase.from('categories').update(row).eq('id', c.id)
    : await supabase.from('categories').insert(row);
  if (error) fail(error);
}

export async function upsertPaymentMethod(m: PaymentMethod) {
  const row = {
    name: m.name,
    type: m.type,
    closing_day: m.type === 'credit' ? m.closingDay : null,
    due_day: m.type === 'credit' ? m.dueDay : null,
    archived: !!m.archived,
  };
  const { error } = m.id
    ? await supabase.from('payment_methods').update(row).eq('id', m.id)
    : await supabase.from('payment_methods').insert(row);
  if (error) fail(error);
}

export async function upsertRecurring(r: Recurring) {
  const row = {
    description: r.description,
    amount_cents: r.amountCents,
    category_id: r.categoryId,
    payment_method_id: r.paymentMethodId,
    day_of_month: r.day,
    active: r.active,
  };
  const { error } = r.id
    ? await supabase.from('recurring_expenses').update(row).eq('id', r.id)
    : await supabase.from('recurring_expenses').insert(row);
  if (error) fail(error);
}
