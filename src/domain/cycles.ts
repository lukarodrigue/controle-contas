import type { ISODate } from '@/lib/format';

/**
 * Regra 1 do documento de referência: ciclo do salário.
 * Contagem do dia útil para salário: sábado conta; domingo e feriado nacional não.
 * A data calculada é só previsão: o ciclo novo começa quando o usuário confirma "Salário caiu".
 */

export type PaydayRule =
  | { type: 'business_day'; number: number } // Nº dia útil do mês
  | { type: 'fixed_day'; number: number }; // dia fixo do mês

const pad = (n: number) => n.toString().padStart(2, '0');
const toISO = (d: Date): ISODate => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher), em UTC. */
function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

/**
 * Feriados nacionais (fixos + Sexta-feira Santa). Carnaval e Corpus Christi são ponto
 * facultativo, não feriado nacional, por isso ficam de fora. Feriados municipais e estaduais
 * não entram: é por isso que o app só prevê a data e o usuário confirma.
 */
export function nationalHolidays(year: number): Set<ISODate> {
  const fixed = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'];
  const set = new Set(fixed.map((md) => `${year}-${md}`));
  const goodFriday = easterSunday(year);
  goodFriday.setUTCDate(goodFriday.getUTCDate() - 2);
  set.add(toISO(goodFriday));
  return set;
}

export function isSalaryBusinessDay(iso: ISODate): boolean {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCDay() === 0) return false; // domingo
  return !nationalHolidays(y).has(iso);
}

/** N-ésimo dia útil (contando sábado) do mês. Ex.: 5º de dez/2026 = 2026-12-05 (sábado). */
export function nthBusinessDay(year: number, month1to12: number, n: number): ISODate {
  let count = 0;
  for (let day = 1; day <= 31; day++) {
    const date = new Date(Date.UTC(year, month1to12 - 1, day));
    if (date.getUTCMonth() !== month1to12 - 1) break;
    const iso = toISO(date);
    if (isSalaryBusinessDay(iso)) {
      count++;
      if (count === n) return iso;
    }
  }
  throw new Error(`O mês ${month1to12}/${year} não tem ${n} dias úteis.`);
}

/** Data prevista do pagamento num mês, pela regra do usuário. */
export function paydayInMonth(year: number, month1to12: number, rule: PaydayRule): ISODate {
  if (rule.type === 'business_day') return nthBusinessDay(year, month1to12, rule.number);
  const last = new Date(Date.UTC(year, month1to12, 0)).getUTCDate();
  return `${year}-${pad(month1to12)}-${pad(Math.min(rule.number, last))}`;
}

/** Próximo pagamento previsto: o do mês seguinte ao início do ciclo. */
export function nextPaydayAfter(cycleStart: ISODate, rule: PaydayRule): ISODate {
  const [y, m] = cycleStart.split('-').map(Number);
  const next = m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 };
  return paydayInMonth(next.y, next.m, rule);
}

/** Fim previsto do ciclo: véspera do próximo pagamento previsto. */
export function predictedCycleEnd(cycleStart: ISODate, rule: PaydayRule): ISODate {
  const [y, m, d] = nextPaydayAfter(cycleStart, rule).split('-').map(Number);
  return toISO(new Date(Date.UTC(y, m - 1, d - 1)));
}
