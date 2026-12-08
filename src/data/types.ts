import type { ISODate } from '@/lib/format';
import type { PaydayRule } from '@/domain/cycles';

export type BudgetClass = 'essential' | 'non_essential' | 'savings';
export type PaymentType = 'debit' | 'credit' | 'pix' | 'cash';

export type IconName =
  | 'home'
  | 'shopping-cart'
  | 'zap'
  | 'car'
  | 'heart-pulse'
  | 'book-open'
  | 'coffee'
  | 'bike'
  | 'ticket'
  | 'tv'
  | 'shopping-bag'
  | 'ellipsis'
  | 'piggy-bank'
  | 'trending-up';

export interface Category {
  id: string;
  name: string;
  budgetClass: BudgetClass;
  /** Limite por ciclo em centavos; null = sem limite (sem status crítico). */
  limitCents: number | null;
  icon: IconName;
  archived?: boolean;
}

export interface PaymentMethod {
  id: string;
  name: string;
  type: PaymentType;
  closingDay: number | null;
  dueDay: number | null;
  archived?: boolean;
}

/** Cada parte de uma compra que sai de um ciclo (tabela charges do doc). */
export interface Charge {
  installment: number;
  amountCents: number;
  /** Ciclo de onde a parcela sai = ciclo da compra + (parcela - 1). */
  cycleSeq: number;
  /** Só crédito: vencimento da fatura da parcela. */
  dueDate: ISODate | null;
}

export interface Transaction {
  id: string;
  description: string;
  amountCents: number;
  date: ISODate;
  categoryId: string;
  paymentMethodId: string;
  installments: number;
  charges: Charge[];
  recurringId?: string;
  recurringCycleSeq?: number;
}

/** Entrada além do salário (ex.: serviço extra). Soma no livre do ciclo em que caiu. */
export interface Income {
  id: string;
  description: string;
  amountCents: number;
  date: ISODate;
  cycleSeq: number;
}

export interface Recurring {
  id: string;
  description: string;
  amountCents: number;
  categoryId: string;
  paymentMethodId: string;
  day: number;
  active: boolean;
}

export interface CycleClosing {
  leftoverCents: number;
  toNextCents: number;
  toReserveCents: number;
  toInvestCents: number;
}

export interface Cycle {
  /** Id da linha em pay_cycles (ausente nos dados de exemplo). */
  id?: string;
  seq: number;
  start: ISODate;
  /** Fim previsto (ciclo aberto) ou véspera do pagamento seguinte (ciclo fechado). */
  end: ISODate;
  incomeCents: number;
  openingCents: number;
  closing?: CycleClosing;
  /** Resumo guardado de ciclos antigos que não têm lançamentos nos dados de exemplo. */
  archivedSpentCents?: number;
}

export interface Targets {
  essential: number;
  nonEssential: number;
  savings: number;
}

export type { PaydayRule };
