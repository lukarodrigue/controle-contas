/**
 * Formatação de dinheiro e datas em pt-BR, sem depender de Intl
 * (o resultado é igual em Android, iOS e nos testes).
 * Dinheiro é sempre inteiro em centavos: R$ 15,00 = 1500.
 */

const MINUS = '−'; // sinal de menos tipográfico, como no doc

/** 123456 -> "1.234,56" (sem símbolo, para listas e tabelas). */
export function formatAmount(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const reais = Math.floor(abs / 100).toString();
  const centavos = (abs % 100).toString().padStart(2, '0');
  const withDots = reais.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${negative ? MINUS : ''}${withDots},${centavos}`;
}

/** 80000 -> "R$ 800,00"; -8500 -> "−R$ 85,00". */
export function formatMoney(cents: number): string {
  if (cents < 0) return `${MINUS}R$ ${formatAmount(-cents)}`;
  return `R$ ${formatAmount(cents)}`;
}

/** 4444 -> "R$ 44" (valor por dia, sem centavos). */
export function formatMoneyShort(cents: number): string {
  const reais = Math.floor(Math.abs(cents) / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${cents < 0 ? MINUS : ''}R$ ${reais}`;
}

/* ---------- Datas ---------- */
/** Datas do app são strings ISO "AAAA-MM-DD", sem fuso. */
export type ISODate = string;

const WEEKDAYS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const WEEKDAYS_SHORT = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

function parts(iso: ISODate) {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
}

/** Dia da semana (0 = domingo) calculado em UTC para não depender do fuso. */
export function weekday(iso: ISODate): number {
  const { y, m, d } = parts(iso);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

const pad = (n: number) => n.toString().padStart(2, '0');

/** "2026-12-20" -> "20/12" */
export function formatDayMonth(iso: ISODate): string {
  const { m, d } = parts(iso);
  return `${pad(d)}/${pad(m)}`;
}

/** "2027-01-07" -> "07/01/2027" */
export function formatFullDate(iso: ISODate): string {
  const { y, m, d } = parts(iso);
  return `${pad(d)}/${pad(m)}/${y}`;
}

/** "2026-12-20" -> "Domingo, 20/12" */
export function formatDayHeader(iso: ISODate): string {
  return `${WEEKDAYS[weekday(iso)]}, ${formatDayMonth(iso)}`;
}

/** "2027-01-07" -> "quinta, 07/01/2027" */
export function formatWeekdayFull(iso: ISODate): string {
  return `${WEEKDAYS_SHORT[weekday(iso)]}, ${formatFullDate(iso)}`;
}

/** "05/12 a 06/01" */
export function formatCycleRange(start: ISODate, end: ISODate): string {
  return `${formatDayMonth(start)} a ${formatDayMonth(end)}`;
}

/** Diferença em dias entre duas datas ISO (b - a). */
export function daysBetween(a: ISODate, b: ISODate): number {
  const pa = parts(a);
  const pb = parts(b);
  const ta = Date.UTC(pa.y, pa.m - 1, pa.d);
  const tb = Date.UTC(pb.y, pb.m - 1, pb.d);
  return Math.round((tb - ta) / 86_400_000);
}

/** "dd/mm/aaaa" -> "aaaa-mm-dd" (ou null se inválida). */
export function parseBrDate(text: string): ISODate | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!match) return null;
  const [, d, m, y] = match.map(Number) as unknown as [string, number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}
