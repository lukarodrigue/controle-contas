import type { ISODate } from '@/lib/format';
import type { Charge, Cycle, PaymentMethod } from '@/data/types';
import { splitInstallments } from './installments';
import { invoiceFor } from './invoices';

/** Ciclo de uma compra: o de maior início que seja <= data da compra. Null se anterior ao 1º ciclo. */
export function cycleSeqForDate(cycles: Cycle[], date: ISODate): number | null {
  const candidates = cycles.filter((c) => c.start <= date).sort((a, b) => (a.start < b.start ? 1 : -1));
  return candidates[0]?.seq ?? null;
}

/**
 * Gera as cobranças de uma compra (tabela charges do doc).
 * A parcela 1 sai do ciclo da compra; cada parcela seguinte, do ciclo seguinte.
 * No crédito, cada parcela guarda o vencimento da fatura em que cai.
 */
export function buildCharges(
  amountCents: number,
  installments: number,
  purchaseDate: ISODate,
  method: PaymentMethod,
  purchaseCycleSeq: number,
): Charge[] {
  const isCredit = method.type === 'credit';
  const parts = splitInstallments(amountCents, isCredit ? installments : 1);
  return parts.map((value, i) => ({
    installment: i + 1,
    amountCents: value,
    cycleSeq: purchaseCycleSeq + i,
    dueDate:
      isCredit && method.closingDay && method.dueDay
        ? invoiceFor(purchaseDate, method.closingDay, method.dueDay, i + 1).dueDate
        : null,
  }));
}
