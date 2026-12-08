/**
 * Cada exemplo numérico do Documento de Referência e da Especificação das Telas vira um teste.
 * Se um destes quebrar, o app está mostrando um número diferente do combinado.
 */
import { describe, expect, it } from '@jest/globals';
import { splitInstallments } from '../installments';
import { closingForDue, invoiceFor } from '../invoices';
import { nthBusinessDay, predictedCycleEnd, nextPaydayAfter, nationalHolidays } from '../cycles';
import {
  categoryStatus,
  classBreakdown,
  classStatus,
  criticalCategories,
  cutSuggestions,
  summarizeCycle,
  upcomingInvoices,
  type ClassRow,
} from '../budget';
import { buildCharges, cycleSeqForDate } from '../transactions';
import * as mock from '../../data/mock';
import type { Category, Transaction } from '../../data/types';
import { formatAmount, formatMoney, formatMoneyShort, formatDayHeader } from '../../lib/format';

const current = mock.cycles[1];
const nubank = mock.paymentMethods.find((m) => m.id === 'pm-nubank')!;

describe('Regra 3 — parcelamento', () => {
  it('divide arredondando para baixo e põe a sobra na primeira', () => {
    expect(splitInstallments(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(splitInstallments(19999, 3)).toEqual([6667, 6666, 6666]);
  });
  it('a soma das parcelas fecha o total', () => {
    for (const [total, n] of [[1, 1], [101, 4], [99999, 7], [123457, 12]]) {
      expect(splitInstallments(total, n).reduce((a, b) => a + b, 0)).toBe(total);
    }
  });
  it('recusa valores inválidos', () => {
    expect(() => splitInstallments(0, 1)).toThrow();
    expect(() => splitInstallments(100, 49)).toThrow();
  });
});

describe('Regra 4 — fatura do cartão', () => {
  it.each([
    // compra, fecha, vence, fechamento esperado, vencimento esperado
    ['2026-12-02', 3, 10, '2026-12-03', '2026-12-10'],
    ['2026-12-05', 3, 10, '2027-01-03', '2027-01-10'],
    ['2026-12-03', 3, 10, '2027-01-03', '2027-01-10'], // no dia do fechamento -> fatura seguinte
    ['2026-12-20', 25, 5, '2026-12-25', '2027-01-05'],
    ['2027-02-15', 31, 8, '2027-02-28', '2027-03-08'], // dia 31 em fevereiro
  ])('compra em %s (fecha %i, vence %i)', (purchase, closing, due, expClosing, expDue) => {
    expect(invoiceFor(purchase, closing, due)).toEqual({ closingDate: expClosing, dueDate: expDue });
  });
  it('a parcela 3 cai dois meses depois da primeira (vira o ano)', () => {
    expect(invoiceFor('2026-12-14', 3, 10, 3).dueDate).toBe('2027-03-10');
  });
  it('acha o fechamento a partir do vencimento', () => {
    expect(closingForDue('2027-01-10', 3, 10)).toBe('2027-01-03');
    expect(closingForDue('2027-01-05', 25, 5)).toBe('2026-12-25');
  });
});

describe('Regra 1 — ciclo do salário', () => {
  it('5º dia útil conta sábado e pula domingo e feriado', () => {
    expect(nthBusinessDay(2026, 12, 5)).toBe('2026-12-05'); // sábado
    expect(nthBusinessDay(2027, 1, 5)).toBe('2027-01-07'); // 1º de janeiro é feriado
    expect(nthBusinessDay(2027, 2, 5)).toBe('2027-02-05');
    expect(nthBusinessDay(2026, 11, 5)).toBe('2026-11-07'); // 2 de novembro é feriado
  });
  it('Sexta-feira Santa entra como feriado nacional', () => {
    expect(nationalHolidays(2027).has('2027-03-26')).toBe(true);
  });
  it('fim previsto = véspera do próximo pagamento', () => {
    expect(nextPaydayAfter('2026-12-05', mock.paydayRule)).toBe('2027-01-07');
    expect(predictedCycleEnd('2026-12-05', mock.paydayRule)).toBe('2027-01-06');
    expect(predictedCycleEnd('2027-01-07', mock.paydayRule)).toBe('2027-02-04');
  });
  it('dia fixo respeita meses curtos', () => {
    expect(nextPaydayAfter('2027-01-31', { type: 'fixed_day', number: 31 })).toBe('2027-02-28');
  });
  it('a compra pertence ao ciclo de maior início <= data', () => {
    expect(cycleSeqForDate(mock.cycles, '2026-12-05')).toBe(2);
    expect(cycleSeqForDate(mock.cycles, '2026-12-04')).toBe(1);
    expect(cycleSeqForDate(mock.cycles, '2026-01-01')).toBeNull();
  });
  it('parcelas saem de ciclos seguidos, mesmo comprando no último dia do ciclo', () => {
    const charges = buildCharges(19999, 3, '2026-12-04', nubank, 1);
    expect(charges.map((c) => c.cycleSeq)).toEqual([1, 2, 3]);
  });
});

describe('Dados de exemplo — dashboard (Especificação, seção Dados de exemplo)', () => {
  const summary = summarizeCycle(current, mock.transactions, mock.recurring, mock.TODAY);

  it('situação do ciclo', () => {
    expect(summary.spentCents).toBe(70000);
    expect(summary.pendingFixedCents).toBe(50000);
    expect(summary.freeCents).toBe(80000);
    expect(summary.dayOfCycle).toBe(16);
    expect(summary.cycleDays).toBe(33);
    expect(summary.daysRemaining).toBe(18);
    expect(formatMoneyShort(summary.perDayCents)).toBe('R$ 44');
    expect(summary.reservedCents).toBe(29047);
    expect(summary.nextDueDate).toBe('2027-01-10');
  });

  it('50/30/20', () => {
    const rows = classBreakdown(current, mock.transactions, mock.recurring, mock.categories, mock.targets);
    expect(rows.map((r) => [r.realizedCents, r.targetCents, r.pct, r.status])).toEqual([
      [90000, 100000, 90, 'atencao'],
      [30000, 60000, 50, 'dentro'],
      [0, 40000, 0, 'abaixo'],
    ]);
  });

  it('categorias críticas', () => {
    const rows = criticalCategories(current, mock.transactions, mock.recurring, mock.categories, summary);
    expect(rows.map((r) => [r.category.name, r.spentCents, r.status, r.projectionCents])).toEqual([
      ['Lanches e restaurantes', 8553, 'estourou', null],
      ['Delivery', 5890, 'em_risco', 12148],
    ]);
  });

  it('onde dá para economizar (sem excesso: 3 maiores não essenciais)', () => {
    const classes = classBreakdown(current, mock.transactions, mock.recurring, mock.categories, mock.targets);
    const cuts = cutSuggestions(current, mock.transactions, mock.categories, classes);
    expect(cuts.excessCents).toBe(0);
    expect(cuts.rows.map((r) => [r.category.name, r.spentCents])).toEqual([
      ['Lanches e restaurantes', 8553],
      ['Compras', 6667],
      ['Delivery', 5890],
    ]);
  });

  it('faturas do Nubank', () => {
    const invoices = upcomingInvoices(nubank, mock.transactions, mock.TODAY, (d) => closingForDue(d, 3, 10));
    expect(invoices.map((i) => [i.dueDate, i.closingDate, i.items.length, i.totalCents])).toEqual([
      ['2027-01-10', '2027-01-03', 4, 29047],
      ['2027-02-10', '2027-02-03', 1, 6666],
      ['2027-03-10', '2027-03-03', 1, 6666],
    ]);
  });
});

describe('Entradas extras (renda além do salário)', () => {
  const extras = [
    { id: 'i1', description: 'Serviço extra', amountCents: 30000, date: '2026-12-08', cycleSeq: 2 },
    { id: 'i0', description: 'Ciclo anterior', amountCents: 99900, date: '2026-11-20', cycleSeq: 1 },
  ];

  it('somam no livre do ciclo em que caíram (e só nele)', () => {
    const s = summarizeCycle(current, mock.transactions, mock.recurring, mock.TODAY, extras);
    expect(s.extraIncomeCents).toBe(30000);
    expect(s.freeCents).toBe(110000); // 800,00 + 300,00
  });

  it('aumentam a base do 50/30/20', () => {
    const rows = classBreakdown(current, mock.transactions, mock.recurring, mock.categories, mock.targets, extras);
    expect(rows.map((r) => r.targetCents)).toEqual([115000, 69000, 46000]); // 2.300,00 de base
  });

  it('sem entradas, nada muda', () => {
    expect(summarizeCycle(current, mock.transactions, mock.recurring, mock.TODAY).freeCents).toBe(80000);
  });
});

describe('Regras 8 a 10 — status e cortes (exemplos do Documento de Referência)', () => {
  it('status das classes', () => {
    expect(classStatus('essential', 89, 100)).toBe('dentro');
    expect(classStatus('essential', 90, 100)).toBe('atencao');
    expect(classStatus('essential', 101, 100)).toBe('estourou');
    expect(classStatus('savings', 0, 100)).toBe('abaixo');
  });

  it('Lanches: 90,00 de 200,00 no 10º dia de 30 fica em risco (projeção 270,00)', () => {
    expect(categoryStatus(9000, 0, 20000, 10, 30, true)).toEqual({ status: 'em_risco', projection: 27000 });
  });

  it('sem projeção antes do 5º dia', () => {
    expect(categoryStatus(9000, 0, 20000, 2, 30, true)).toEqual({ status: 'ok', projection: null });
  });

  it('excesso de 300,00: corta 250,00 de Lanches e 50,00 de Streaming', () => {
    const cats: Category[] = [
      { id: 'l', name: 'Lanches', budgetClass: 'non_essential', limitCents: null, icon: 'coffee' },
      { id: 's', name: 'Streaming', budgetClass: 'non_essential', limitCents: null, icon: 'tv' },
      { id: 'o', name: 'Outros', budgetClass: 'non_essential', limitCents: null, icon: 'ellipsis' },
    ];
    const debit = mock.paymentMethods[0];
    const mk = (id: string, cat: string, cents: number): Transaction => ({
      id, description: id, amountCents: cents, date: '2026-12-10', categoryId: cat, paymentMethodId: debit.id,
      installments: 1, charges: buildCharges(cents, 1, '2026-12-10', debit, 2),
    });
    const txs = [mk('a', 'l', 50000), mk('b', 's', 15000), mk('c', 'o', 55000)];
    // Outros (550,00) é o maior: corta até 50% dele primeiro.
    const classes: ClassRow[] = [
      { budgetClass: 'non_essential', label: 'Não essencial', targetPct: 30, targetCents: 90000, realizedCents: 120000, pct: 133, status: 'estourou' },
    ];
    const cuts = cutSuggestions(current, txs, cats, classes);
    expect(cuts.excessCents).toBe(30000);
    expect(cuts.rows.map((r) => [r.category.name, r.suggestedCutCents])).toEqual([['Outros', 27500], ['Lanches', 2500]]);

    // Exemplo exato do doc: só Lanches (500) e Streaming (150).
    const cuts2 = cutSuggestions(current, txs.slice(0, 2), cats, classes);
    expect(cuts2.rows.map((r) => [r.category.name, r.suggestedCutCents])).toEqual([['Lanches', 25000], ['Streaming', 5000]]);
  });
});

describe('Formatos (Especificação, seção Formatos)', () => {
  it('dinheiro e datas', () => {
    expect(formatMoney(123456)).toBe('R$ 1.234,56');
    expect(formatMoney(-8500)).toBe('−R$ 85,00');
    expect(formatAmount(24580)).toBe('245,80');
    expect(formatDayHeader('2026-12-20')).toBe('Domingo, 20/12');
  });
});
