// Testa a migração num Postgres embutido (PGlite), simulando o que o Supabase fornece:
// schema auth com auth.users e auth.uid(), e os papéis anon/authenticated.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

const migrations = process.argv.slice(2).map((f) => readFileSync(f, 'utf8'));
const db = new PGlite();
let failures = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'OK  ' : 'FALHOU'} ${msg}`);
  if (!cond) failures++;
};
const q = async (sql, params) => (await db.query(sql, params)).rows;
async function expectError(sql, params, pattern, msg) {
  try {
    await db.query(sql, params);
    ok(false, `${msg} (não deu erro)`);
  } catch (e) {
    ok(pattern.test(e.message), `${msg} -> "${e.message}"`);
  }
}

// --- Stubs do Supabase ---
await db.exec(`
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role anon nologin;
  create role authenticated nologin;
  grant usage on schema public to anon, authenticated;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`);

for (const m of migrations) await db.exec(m);
console.log(`${migrations.length} migração(ões) aplicada(s) sem erro.`);

// Privilégios padrão que o Supabase dá às tabelas do schema public.
await db.exec(`
  grant select, insert, update, delete on all tables in schema public to anon, authenticated;
`);

const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
await db.exec(`insert into auth.users (id, email) values ('${A}', 'a@x.com'), ('${B}', 'b@x.com');`);

const asUser = async (id) => {
  await db.exec(`reset role;`);
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [id]);
  await db.exec(`set role authenticated;`);
};

// --- Trigger de cadastro ---
await db.exec('reset role;');
const seeded = await q(`select (select count(*) from public.categories where user_id = $1)::int as cats,
                               (select count(*) from public.payment_methods where user_id = $1)::int as pms,
                               (select count(*) from public.profiles where id = $1)::int as prof`, [A]);
ok(seeded[0].cats === 14 && seeded[0].pms === 3 && seeded[0].prof === 1, 'cadastro cria 14 categorias, 3 formas e o perfil');

// --- Usuário A ---
await asUser(A);
ok((await q('select count(*)::int c from public.categories'))[0].c === 14, 'A vê só as próprias 14 categorias');

const cat = async (name) => (await q('select id from public.categories where name = $1', [name]))[0].id;
const pm = async (name) => (await q('select id from public.payment_methods where name = $1', [name]))[0].id;

await expectError(`insert into public.payment_methods (name, type) values ('Cartão sem dias', 'credit')`, [], /payment_methods_credit_days/, 'crédito sem fechamento/vencimento é recusado');
await q(`insert into public.payment_methods (name, type, closing_day, due_day) values ('Nubank', 'credit', 3, 10)`);

const cycle1 = (await q(`select public.start_first_cycle('2026-12-05', '2027-01-06', 200000, 0) as id`))[0].id;
ok(!!cycle1, 'primeiro ciclo criado');
await expectError(`select public.start_first_cycle('2026-12-05', '2027-01-06', 200000, 0)`, [], /já existe/, 'segundo "primeiro ciclo" é recusado');

const internet = (await q(`insert into public.recurring_expenses (description, amount_cents, category_id, payment_method_id, day_of_month)
  values ('Internet', 10000, $1, $2, 25) returning id`, [await cat('Contas da casa'), await pm('Pix')]))[0].id;
const aluguel = (await q(`insert into public.recurring_expenses (description, amount_cents, category_id, payment_method_id, day_of_month)
  values ('Aluguel', 40000, $1, $2, 28) returning id`, [await cat('Moradia'), await pm('Pix')]))[0].id;

// Os 10 lançamentos dos dados de exemplo (cobranças como o app calcula em src/domain).
const tx = async (date, desc, catName, pmName, amount, charges, extra = {}) =>
  (await q(`select public.create_transaction($1::jsonb, $2::jsonb) as id`, [
    JSON.stringify({ description: desc, amount_cents: amount, purchased_on: date, category_id: await cat(catName),
      payment_method_id: await pm(pmName), installments: charges.length, ...extra }),
    JSON.stringify(charges),
  ]))[0].id;
const one = (amount, due = null) => [{ installment_number: 1, amount_cents: amount, cycle_seq: 1, due_date: due }];

await tx('2026-12-20', 'Padaria', 'Lanches e restaurantes', 'Débito', 4253, one(4253));
await tx('2026-12-19', 'Lanche', 'Lanches e restaurantes', 'Débito', 2800, one(2800));
await tx('2026-12-18', 'Caldo de cana + pastel', 'Lanches e restaurantes', 'Débito', 1500, one(1500));
await tx('2026-12-17', 'Netflix', 'Assinaturas', 'Nubank', 4490, one(4490, '2027-01-10'));
await tx('2026-12-15', 'Cinema', 'Lazer', 'Débito', 4400, one(4400));
const tenis = await tx('2026-12-14', 'Tênis', 'Compras', 'Nubank', 19999, [
  { installment_number: 1, amount_cents: 6667, cycle_seq: 1, due_date: '2027-01-10' },
  { installment_number: 2, amount_cents: 6666, cycle_seq: 2, due_date: '2027-02-10' },
  { installment_number: 3, amount_cents: 6666, cycle_seq: 3, due_date: '2027-03-10' },
]);
await tx('2026-12-12', 'iFood', 'Delivery', 'Nubank', 5890, one(5890, '2027-01-10'));
await tx('2026-12-10', 'Farmácia', 'Saúde', 'Pix', 3420, one(3420));
await tx('2026-12-08', 'Combustível', 'Transporte', 'Nubank', 12000, one(12000, '2027-01-10'));
await tx('2026-12-06', 'Mercado', 'Mercado', 'Débito', 24580, one(24580));

const free = async (id) => Number((await q('select public.cycle_free_cents($1) as v', [id]))[0].v);
ok((await free(cycle1)) === 80000, `livre do ciclo = 800,00 (deu ${(await free(cycle1)) / 100})`);
ok((await q(`select sum(amount_cents)::int s from public.charges where cycle_seq = 1`))[0].s === 70000, 'gasto do ciclo = 700,00');
ok((await q(`select count(*)::int c from public.charges where transaction_id = $1`, [tenis]))[0].c === 3, 'tênis gerou 3 cobranças');

// Validações do create_transaction
await expectError(`select public.create_transaction($1::jsonb, $2::jsonb)`, [
  JSON.stringify({ amount_cents: 3000, purchased_on: '2026-12-20', category_id: await cat('Outros'), payment_method_id: await pm('Débito'), installments: 3 }),
  JSON.stringify([1, 2, 3].map((n) => ({ installment_number: n, amount_cents: 1000, cycle_seq: n }))),
], /só existe no crédito/, 'parcelar no débito é recusado');
await expectError(`select public.create_transaction($1::jsonb, $2::jsonb)`, [
  JSON.stringify({ amount_cents: 3000, purchased_on: '2026-12-20', category_id: await cat('Outros'), payment_method_id: await pm('Débito'), installments: 1 }),
  JSON.stringify([{ installment_number: 1, amount_cents: 2999, cycle_seq: 1 }]),
], /não fecham/, 'parcelas que não somam o total são recusadas');
await expectError(`select public.create_transaction($1::jsonb, $2::jsonb)`, [
  JSON.stringify({ amount_cents: 3000, purchased_on: '2026-12-20', category_id: await cat('Outros'), payment_method_id: await pm('Nubank'), installments: 2 }),
  JSON.stringify([{ installment_number: 1, amount_cents: 1500, cycle_seq: 1 }, { installment_number: 2, amount_cents: 1500, cycle_seq: 5 }]),
], /ciclo errado/, 'parcela no ciclo errado é recusada');
await expectError(`select public.create_transaction($1::jsonb, $2::jsonb)`, [
  JSON.stringify({ amount_cents: 3000, purchased_on: '2026-11-01', category_id: await cat('Outros'), payment_method_id: await pm('Débito'), installments: 1 }),
  JSON.stringify([{ installment_number: 1, amount_cents: 3000, cycle_seq: 1 }]),
], /anterior ao primeiro ciclo/, 'compra antes do primeiro ciclo é recusada');

// Pagar um fixo: o livre não muda quando o valor pago é igual ao previsto.
await tx('2026-12-20', 'Aluguel', 'Moradia', 'Pix', 40000, one(40000), { recurring_expense_id: aluguel });
ok((await free(cycle1)) === 80000, 'pagar o aluguel não muda o livre (800,00)');
await expectError(`select public.create_transaction($1::jsonb, $2::jsonb)`, [
  JSON.stringify({ amount_cents: 40000, purchased_on: '2026-12-20', category_id: await cat('Moradia'), payment_method_id: await pm('Pix'), installments: 1, recurring_expense_id: aluguel }),
  JSON.stringify(one(40000)),
], /recurring_once_per_cycle/, 'o mesmo fixo não é pago duas vezes no ciclo');

// Fechamento do ciclo
await expectError(`select public.close_cycle(200000, '2026-12-20', '2027-01-06', $1::jsonb)`, [
  JSON.stringify([{ kind: 'reserve', category_id: await cat('Reserva'), payment_method_id: await pm('Pix'), amount_cents: 90001 }]),
], /passou da sobra/, 'destinar mais que a sobra é recusado');
await expectError(`select public.close_cycle(200000, '2026-12-20', '2027-01-06', $1::jsonb)`, [
  JSON.stringify([{ kind: 'reserve', category_id: await cat('Lazer'), payment_method_id: await pm('Pix'), amount_cents: 1000 }]),
], /categorias de poupança/, 'sobra para categoria que não é poupança é recusada');

// Entradas extras (migração 0002)
const income = async (desc, amount, date, saveCat = null, savePm = null) =>
  (await q(`select public.create_income($1, $2, $3, $4, $5) as id`, [desc, amount, date, saveCat, savePm]))[0].id;
await income('Serviço extra', 30000, '2026-12-08');
ok((await free(cycle1)) === 110000, `entrada de 300,00 sobe o livre para 1.100,00 (deu ${(await free(cycle1)) / 100})`);
await income('Venda', 5000, '2026-12-09', await cat('Reserva'), await pm('Pix'));
ok((await free(cycle1)) === 110000, 'entrada guardada na Reserva não muda o livre');
ok((await q(`select count(*)::int c from public.transactions where description = 'Guardado: Venda'`))[0].c === 1, 'guardar cria o lançamento na Reserva');
await expectError(`select public.create_income('x', 1000, '2026-11-01', null, null)`, [], /anterior ao primeiro ciclo/, 'entrada antes do primeiro ciclo é recusada');
await expectError(`select public.create_income('x', 1000, '2026-12-10', $1, $2)`, [await cat('Lazer'), await pm('Pix')], /categoria de poupança/, 'guardar entrada em categoria que não é poupança é recusado (e nada é gravado)');
ok((await q(`select count(*)::int c from public.incomes`))[0].c === 2, 'a entrada recusada não ficou gravada (tudo ou nada)');
// Excluir uma entrada guardada apaga junto o lançamento na Reserva; o livre fica igual.
const temp = await income('Bico', 7000, '2026-12-11', await cat('Reserva'), await pm('Pix'));
ok((await q(`select count(*)::int c from public.transactions where description = 'Guardado: Bico'`))[0].c === 1, 'entrada guardada ligada ao lançamento na Reserva');
await q(`select public.delete_income($1)`, [temp]);
ok((await q(`select count(*)::int c from public.transactions where description = 'Guardado: Bico'`))[0].c === 0
  && (await q(`select count(*)::int c from public.incomes where id = $1`, [temp]))[0].c === 0, 'excluir a entrada apaga os dois');
ok((await free(cycle1)) === 110000, 'depois de excluir, o livre volta a 1.100,00');

const cycle2 = (await q(`select public.close_cycle(200000, '2026-12-20', '2027-01-06', $1::jsonb) as id`, [
  JSON.stringify([
    { kind: 'reserve', category_id: await cat('Reserva'), payment_method_id: await pm('Pix'), amount_cents: 20000 },
    { kind: 'invest', category_id: await cat('Investimento'), payment_method_id: await pm('Pix'), amount_cents: 10000 },
  ]),
]))[0].id;
const closed = (await q(`select end_date::text, leftover_cents::int, to_next_cents::int, to_reserve_cents::int, to_invest_cents::int,
                                closed_at is not null as closed from public.pay_cycles where id = $1`, [cycle1]))[0];
ok(closed.closed && closed.end_date === '2026-12-19', `ciclo 1 fechado na véspera (${closed.end_date})`);
// Sobra = 1.100 livres + 100 da internet não paga (passa para o próximo ciclo) = 1.200.
ok(closed.leftover_cents === 120000 && closed.to_next_cents === 90000 && closed.to_reserve_cents === 20000 && closed.to_invest_cents === 10000,
  `sobra 1.200,00 = 900,00 próximo + 200,00 reserva + 100,00 investimento (${JSON.stringify(closed)})`);
const c2 = (await q(`select seq, opening_balance_cents::int o from public.pay_cycles where id = $1`, [cycle2]))[0];
ok(c2.seq === 2 && c2.o === 90000, 'ciclo 2 abre com saldo inicial de 900,00');
// Ciclo 2: 900 + 2.000 − tênis 2/3 (66,66) − fixos pendentes (internet 100 + aluguel 400) = 2.333,34
ok((await free(cycle2)) === 233334, `livre do ciclo 2 = 2.333,34 (deu ${(await free(cycle2)) / 100})`);
ok((await free(cycle1)) === 90000, 'ciclo 1 fechado: livre restante = o que foi para o próximo ciclo (900,00)');

// --- Usuário B: não enxerga nem mexe em nada de A ---
await asUser(B);
ok((await q('select count(*)::int c from public.transactions'))[0].c === 0, 'B não vê lançamentos de A');
ok((await q('select count(*)::int c from public.pay_cycles'))[0].c === 0, 'B não vê ciclos de A');
ok((await q('select count(*)::int c from public.incomes'))[0].c === 0, 'B não vê entradas de A');
ok((await q('select public.cycle_free_cents($1) as v', [cycle1]))[0].v === null, 'B não consegue calcular o livre de A');
const upd = await db.query(`update public.pay_cycles set income_cents = 1 where id = $1`, [cycle1]);
ok(upd.affectedRows === 0, 'B não consegue alterar ciclo de A');
await db.exec('reset role;');
const catA = (await q(`select id from public.categories where user_id = $1 limit 1`, [A]))[0].id;
await asUser(B);
await q(`select public.start_first_cycle('2026-12-05', '2027-01-06', 100000, 0)`);
const pmB = (await q(`select id from public.payment_methods where name = 'Pix'`))[0].id;
await expectError(`select public.create_transaction($1::jsonb, $2::jsonb)`, [
  JSON.stringify({ amount_cents: 1000, purchased_on: '2026-12-10', category_id: catA, payment_method_id: pmB, installments: 1 }),
  JSON.stringify(one(1000)),
], /transactions_category_fk/, 'B não consegue usar uma categoria de A');
await expectError(`insert into public.categories (user_id, name, class) values ($1, 'Invasão', 'essential')`, [A], /row-level security/, 'B não consegue criar linha em nome de A');

// --- Anônimo ---
await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false); set role anon;`);
await expectError(`select public.create_transaction('{}'::jsonb, '[]'::jsonb)`, [], /permission denied/, 'anônimo não executa funções');
ok((await q('select count(*)::int c from public.categories'))[0].c === 0, 'anônimo não lê nada');

console.log(failures === 0 ? '\nTUDO CERTO' : `\n${failures} FALHA(S)`);
process.exit(failures === 0 ? 0 : 1);
