/**
 * Regra 3 do documento de referência: divisão em parcelas.
 * Cada parcela = total / n arredondado para baixo em centavos; a sobra vai na primeira.
 * Ex.: 10000 em 3x -> [3334, 3333, 3333].
 */
export function splitInstallments(totalCents: number, count: number): number[] {
  if (!Number.isInteger(totalCents) || totalCents <= 0) {
    throw new Error('O total precisa ser um inteiro positivo em centavos.');
  }
  if (!Number.isInteger(count) || count < 1 || count > 48) {
    throw new Error('O número de parcelas precisa estar entre 1 e 48.');
  }
  const base = Math.floor(totalCents / count);
  const remainder = totalCents - base * count;
  return Array.from({ length: count }, (_, i) => (i === 0 ? base + remainder : base));
}
