import type { ISODate } from '@/lib/format';
import { buildCharges } from '@/domain/transactions';
import type { Category, Cycle, PaymentMethod, PaydayRule, Recurring, Targets, Transaction } from './types';

/**
 * Dados de exemplo da Especificação das Telas (seção "Dados de exemplo").
 * O app usa uma data fixa para que os números batam com o documento.
 * Quando o Supabase entrar, TODAY vira a data real do aparelho.
 */
export const TODAY: ISODate = '2026-12-20';

export const paydayRule: PaydayRule = { type: 'business_day', number: 5 };

export const targets: Targets = { essential: 50, nonEssential: 30, savings: 20 };

export const paymentMethods: PaymentMethod[] = [
  { id: 'pm-debito', name: 'Débito Caixa', type: 'debit', closingDay: null, dueDay: null },
  { id: 'pm-pix', name: 'Pix', type: 'pix', closingDay: null, dueDay: null },
  { id: 'pm-dinheiro', name: 'Dinheiro', type: 'cash', closingDay: null, dueDay: null },
  { id: 'pm-nubank', name: 'Nubank', type: 'credit', closingDay: 3, dueDay: 10 },
];

export const categories: Category[] = [
  { id: 'cat-moradia', name: 'Moradia', budgetClass: 'essential', limitCents: null, icon: 'home' },
  { id: 'cat-mercado', name: 'Mercado', budgetClass: 'essential', limitCents: 60000, icon: 'shopping-cart' },
  { id: 'cat-contas', name: 'Contas da casa', budgetClass: 'essential', limitCents: null, icon: 'zap' },
  { id: 'cat-transporte', name: 'Transporte', budgetClass: 'essential', limitCents: null, icon: 'car' },
  { id: 'cat-saude', name: 'Saúde', budgetClass: 'essential', limitCents: null, icon: 'heart-pulse' },
  { id: 'cat-educacao', name: 'Educação', budgetClass: 'essential', limitCents: null, icon: 'book-open' },
  { id: 'cat-lanches', name: 'Lanches e restaurantes', budgetClass: 'non_essential', limitCents: 8000, icon: 'coffee' },
  { id: 'cat-delivery', name: 'Delivery', budgetClass: 'non_essential', limitCents: 10000, icon: 'bike' },
  { id: 'cat-lazer', name: 'Lazer', budgetClass: 'non_essential', limitCents: null, icon: 'ticket' },
  { id: 'cat-assinaturas', name: 'Assinaturas', budgetClass: 'non_essential', limitCents: null, icon: 'tv' },
  { id: 'cat-compras', name: 'Compras', budgetClass: 'non_essential', limitCents: null, icon: 'shopping-bag' },
  { id: 'cat-outros', name: 'Outros', budgetClass: 'non_essential', limitCents: null, icon: 'ellipsis' },
  { id: 'cat-reserva', name: 'Reserva', budgetClass: 'savings', limitCents: null, icon: 'piggy-bank' },
  { id: 'cat-investimento', name: 'Investimento', budgetClass: 'savings', limitCents: null, icon: 'trending-up' },
];

/** Ciclo 1 já fechado (sobrou 70,00, tudo para a Reserva) e ciclo 2 aberto. */
export const cycles: Cycle[] = [
  {
    seq: 1,
    start: '2026-11-07',
    end: '2026-12-04',
    incomeCents: 200000,
    openingCents: 0,
    archivedSpentCents: 193000,
    closing: { leftoverCents: 7000, toNextCents: 0, toReserveCents: 7000, toInvestCents: 0 },
  },
  { seq: 2, start: '2026-12-05', end: '2027-01-06', incomeCents: 200000, openingCents: 0 },
];

const method = (id: string) => paymentMethods.find((m) => m.id === id) as PaymentMethod;

function tx(
  id: string,
  date: ISODate,
  description: string,
  categoryId: string,
  paymentMethodId: string,
  amountCents: number,
  installments = 1,
): Transaction {
  return {
    id,
    date,
    description,
    categoryId,
    paymentMethodId,
    amountCents,
    installments,
    charges: buildCharges(amountCents, installments, date, method(paymentMethodId), 2),
  };
}

export const transactions: Transaction[] = [
  tx('t10', '2026-12-20', 'Padaria', 'cat-lanches', 'pm-debito', 4253),
  tx('t09', '2026-12-19', 'Lanche', 'cat-lanches', 'pm-debito', 2800),
  tx('t08', '2026-12-18', 'Caldo de cana + pastel', 'cat-lanches', 'pm-debito', 1500),
  tx('t07', '2026-12-17', 'Netflix', 'cat-assinaturas', 'pm-nubank', 4490),
  tx('t06', '2026-12-15', 'Cinema', 'cat-lazer', 'pm-debito', 4400),
  tx('t05', '2026-12-14', 'Tênis', 'cat-compras', 'pm-nubank', 19999, 3),
  tx('t04', '2026-12-12', 'iFood', 'cat-delivery', 'pm-nubank', 5890),
  tx('t03', '2026-12-10', 'Farmácia', 'cat-saude', 'pm-pix', 3420),
  tx('t02', '2026-12-08', 'Combustível', 'cat-transporte', 'pm-nubank', 12000),
  tx('t01', '2026-12-06', 'Mercado', 'cat-mercado', 'pm-debito', 24580),
];

export const recurring: Recurring[] = [
  { id: 'r-internet', description: 'Internet', amountCents: 10000, categoryId: 'cat-contas', paymentMethodId: 'pm-pix', day: 25, active: true },
  { id: 'r-aluguel', description: 'Aluguel', amountCents: 40000, categoryId: 'cat-moradia', paymentMethodId: 'pm-pix', day: 28, active: true },
];
