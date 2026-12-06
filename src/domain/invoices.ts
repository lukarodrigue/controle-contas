import type { ISODate } from '@/lib/format';

/**
 * Regra 4 do documento de referência: fatura do cartão de crédito.
 * 1. Dia da compra < fechamento -> fatura que fecha no mês da compra; senão, no mês seguinte.
 * 2. Vencimento > fechamento -> vence no mesmo mês em que fecha; senão, no mês seguinte.
 * 3. Dia inexistente no mês vira o último dia daquele mês.
 * 4. A parcela k cai na fatura k-1 meses depois da primeira.
 */

const pad = (n: number) => n.toString().padStart(2, '0');

function daysInMonth(year: number, month1to12: number): number {
  return new Date(Date.UTC(year, month1to12, 0)).getUTCDate();
}

/** Soma meses a (ano, mês) e devolve o par normalizado. */
function addMonths(year: number, month1to12: number, add: number): { year: number; month: number } {
  const zeroBased = month1to12 - 1 + add;
  return { year: year + Math.floor(zeroBased / 12), month: (((zeroBased % 12) + 12) % 12) + 1 };
}

function clampedDate(year: number, month: number, day: number): ISODate {
  return `${year}-${pad(month)}-${pad(Math.min(day, daysInMonth(year, month)))}`;
}

export interface InvoiceDates {
  closingDate: ISODate;
  dueDate: ISODate;
}

/** Data de fechamento da fatura que vence em `dueDate`. */
export function closingForDue(dueDate: ISODate, closingDay: number, dueDay: number): ISODate {
  const [y, m] = dueDate.split('-').map(Number);
  const closing = addMonths(y, m, dueDay > closingDay ? 0 : -1);
  return clampedDate(closing.year, closing.month, closingDay);
}

/**
 * Datas de fechamento e vencimento da fatura em que cai a parcela `installmentNumber` (1..n)
 * de uma compra feita em `purchaseDate`.
 */
export function invoiceFor(
  purchaseDate: ISODate,
  closingDay: number,
  dueDay: number,
  installmentNumber = 1,
): InvoiceDates {
  const [y, m, d] = purchaseDate.split('-').map(Number);
  // O fechamento efetivo do mês da compra respeita meses curtos (31 em fevereiro -> 28/29).
  const closingThisMonth = Math.min(closingDay, daysInMonth(y, m));
  const firstClosingOffset = d < closingThisMonth ? 0 : 1;
  const closing = addMonths(y, m, firstClosingOffset + (installmentNumber - 1));
  const due = addMonths(closing.year, closing.month, dueDay > closingDay ? 0 : 1);
  return {
    closingDate: clampedDate(closing.year, closing.month, closingDay),
    dueDate: clampedDate(due.year, due.month, dueDay),
  };
}
