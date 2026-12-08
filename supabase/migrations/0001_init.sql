-- =============================================================================
-- Controle de Contas — migração inicial (etapa 2 do roadmap)
--
-- Como rodar: Supabase → SQL Editor → New query → colar este arquivo → Run.
-- Roda uma vez só, num projeto novo. Tudo fica no schema public e cada linha
-- pertence a um usuário (user_id). As regras de acesso (RLS) garantem que um
-- usuário só lê e grava as próprias linhas, mesmo usando a chave publishable.
--
-- Dinheiro é sempre inteiro em centavos (bigint): R$ 15,00 = 1500.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Tipos
-- -----------------------------------------------------------------------------

create type public.budget_class as enum ('essential', 'non_essential', 'savings');
create type public.payment_type as enum ('debit', 'credit', 'pix', 'cash');
create type public.payday_rule as enum ('business_day', 'fixed_day');


-- -----------------------------------------------------------------------------
-- 2. Tabelas
-- -----------------------------------------------------------------------------

-- Perfil: regra do pagamento e metas 50/30/20. Criado pelo trigger de cadastro.
create table public.profiles (
  id                       uuid primary key references auth.users (id) on delete cascade,
  display_name             text,
  payday_rule              public.payday_rule not null default 'business_day',
  payday_number            smallint not null default 5,
  target_essential_pct     smallint not null default 50 check (target_essential_pct between 0 and 100),
  target_non_essential_pct smallint not null default 30 check (target_non_essential_pct between 0 and 100),
  target_savings_pct       smallint not null default 20 check (target_savings_pct between 0 and 100),
  created_at               timestamptz not null default now(),
  constraint profiles_targets_sum_100
    check (target_essential_pct + target_non_essential_pct + target_savings_pct = 100),
  constraint profiles_payday_number_range check (
    (payday_rule = 'business_day' and payday_number between 1 and 23)
    or (payday_rule = 'fixed_day' and payday_number between 1 and 31)
  )
);

-- Ciclo do salário: do dia em que o salário caiu até a véspera do próximo.
-- end_date é o fim previsto enquanto o ciclo está aberto e o fim real depois de fechado.
create table public.pay_cycles (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null default auth.uid() references auth.users (id) on delete cascade,
  seq                   integer not null check (seq > 0),
  start_date            date not null,
  end_date              date not null,
  income_cents          bigint not null check (income_cents >= 0),
  opening_balance_cents bigint not null default 0,
  -- Preenchidos no fechamento ("Salário caiu"):
  closed_at             timestamptz,
  leftover_cents        bigint,
  to_next_cents         bigint,
  to_reserve_cents      bigint,
  to_invest_cents       bigint,
  created_at            timestamptz not null default now(),
  constraint pay_cycles_dates check (end_date >= start_date),
  constraint pay_cycles_user_seq_key unique (user_id, seq),
  constraint pay_cycles_user_start_key unique (user_id, start_date)
);
-- Só um ciclo aberto por usuário.
create unique index pay_cycles_one_open_per_user on public.pay_cycles (user_id) where closed_at is null;

create table public.categories (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name              text not null check (length(trim(name)) between 1 and 60),
  class             public.budget_class not null,
  cycle_limit_cents bigint check (cycle_limit_cents > 0), -- nulo = sem limite (sem status crítico)
  icon              text not null default 'ellipsis',
  archived          boolean not null default false,       -- arquivar em vez de apagar: o histórico continua
  created_at        timestamptz not null default now(),
  constraint categories_id_user_key unique (id, user_id)  -- alvo das FKs compostas abaixo
);
-- Nome único por usuário entre as categorias ativas (sem diferenciar maiúsculas).
create unique index categories_user_name_active on public.categories (user_id, lower(name)) where not archived;

create table public.payment_methods (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 60),
  type        public.payment_type not null,
  closing_day smallint,
  due_day     smallint,
  archived    boolean not null default false,
  created_at  timestamptz not null default now(),
  constraint payment_methods_id_user_key unique (id, user_id),
  -- Cartão de crédito exige fechamento e vencimento; as outras formas não têm.
  constraint payment_methods_credit_days check (
    (type = 'credit' and closing_day is not null and due_day is not null
                     and closing_day between 1 and 31 and due_day between 1 and 31)
    or (type <> 'credit' and closing_day is null and due_day is null)
  )
);

create table public.recurring_expenses (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  description       text not null check (length(trim(description)) between 1 and 80),
  amount_cents      bigint not null check (amount_cents > 0),
  category_id       uuid not null,
  payment_method_id uuid not null,
  day_of_month      smallint not null check (day_of_month between 1 and 31),
  active            boolean not null default true,
  created_at        timestamptz not null default now(),
  constraint recurring_expenses_id_user_key unique (id, user_id),
  -- FKs compostas: a categoria e a forma precisam ser do mesmo usuário.
  constraint recurring_expenses_category_fk
    foreign key (category_id, user_id) references public.categories (id, user_id),
  constraint recurring_expenses_payment_method_fk
    foreign key (payment_method_id, user_id) references public.payment_methods (id, user_id)
);

-- A compra, como aconteceu.
create table public.transactions (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  description          text not null default '' check (length(description) <= 80),
  amount_cents         bigint not null check (amount_cents > 0),
  purchased_on         date not null,
  category_id          uuid not null,
  payment_method_id    uuid not null,
  installments         smallint not null default 1 check (installments between 1 and 48),
  recurring_expense_id uuid,
  recurring_cycle_seq  integer,
  created_at           timestamptz not null default now(),
  constraint transactions_id_user_key unique (id, user_id),
  constraint transactions_category_fk
    foreign key (category_id, user_id) references public.categories (id, user_id),
  constraint transactions_payment_method_fk
    foreign key (payment_method_id, user_id) references public.payment_methods (id, user_id),
  constraint transactions_recurring_fk
    foreign key (recurring_expense_id, user_id) references public.recurring_expenses (id, user_id),
  -- Fixo pago: as duas colunas andam juntas, e cada fixo é pago uma vez por ciclo.
  constraint transactions_recurring_pair check ((recurring_expense_id is null) = (recurring_cycle_seq is null)),
  constraint transactions_recurring_once_per_cycle unique (recurring_expense_id, recurring_cycle_seq)
);
create index transactions_user_purchased_on on public.transactions (user_id, purchased_on desc);

-- Cada parte da compra que sai de um ciclo (uma por parcela).
create table public.charges (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  transaction_id     uuid not null,
  installment_number smallint not null check (installment_number between 1 and 48),
  amount_cents       bigint not null check (amount_cents > 0),
  cycle_seq          integer not null check (cycle_seq > 0), -- pode ser um ciclo futuro, ainda sem linha em pay_cycles
  due_date           date,                                   -- só crédito: vencimento da fatura da parcela
  constraint charges_transaction_fk
    foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete cascade,
  constraint charges_transaction_installment_key unique (transaction_id, installment_number)
);
create index charges_user_cycle on public.charges (user_id, cycle_seq);


-- -----------------------------------------------------------------------------
-- 3. Row Level Security: cada usuário só enxerga e altera as próprias linhas
-- -----------------------------------------------------------------------------

alter table public.profiles           enable row level security;
alter table public.pay_cycles         enable row level security;
alter table public.categories         enable row level security;
alter table public.payment_methods    enable row level security;
alter table public.recurring_expenses enable row level security;
alter table public.transactions       enable row level security;
alter table public.charges            enable row level security;

-- Perfil: o próprio usuário lê e altera. Quem cria é o trigger; quem apaga é o cascade do auth.users.
create policy "perfil: ler o próprio" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "perfil: alterar o próprio" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Demais tabelas: tudo liberado só para as linhas do próprio usuário.
create policy "ciclos: só os próprios" on public.pay_cycles
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "categorias: só as próprias" on public.categories
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "formas de pagamento: só as próprias" on public.payment_methods
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "fixos: só os próprios" on public.recurring_expenses
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "lançamentos: só os próprios" on public.transactions
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "cobranças: só as próprias" on public.charges
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));


-- -----------------------------------------------------------------------------
-- 4. Cadastro: cria perfil, categorias e formas de pagamento padrão
-- -----------------------------------------------------------------------------

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);

  insert into public.categories (user_id, name, class, icon) values
    (new.id, 'Moradia',                'essential',     'home'),
    (new.id, 'Mercado',                'essential',     'shopping-cart'),
    (new.id, 'Contas da casa',         'essential',     'zap'),
    (new.id, 'Transporte',             'essential',     'car'),
    (new.id, 'Saúde',                  'essential',     'heart-pulse'),
    (new.id, 'Educação',               'essential',     'book-open'),
    (new.id, 'Lanches e restaurantes', 'non_essential', 'coffee'),
    (new.id, 'Delivery',               'non_essential', 'bike'),
    (new.id, 'Lazer',                  'non_essential', 'ticket'),
    (new.id, 'Assinaturas',            'non_essential', 'tv'),
    (new.id, 'Compras',                'non_essential', 'shopping-bag'),
    (new.id, 'Outros',                 'non_essential', 'ellipsis'),
    (new.id, 'Reserva',                'savings',       'piggy-bank'),
    (new.id, 'Investimento',           'savings',       'trending-up');

  -- Cartão de crédito não entra: fechamento e vencimento variam por cartão.
  insert into public.payment_methods (user_id, name, type) values
    (new.id, 'Débito',   'debit'),
    (new.id, 'Pix',      'pix'),
    (new.id, 'Dinheiro', 'cash');

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


-- -----------------------------------------------------------------------------
-- 5. Funções chamadas pelo app (gravam várias linhas de uma vez: tudo ou nada)
--    Rodam como security invoker: o RLS continua valendo para quem chama.
-- -----------------------------------------------------------------------------

-- Primeiro acesso: abre o ciclo 1. O saldo inicial é negativo pelas faturas já abertas.
create function public.start_first_cycle(
  p_start_date          date,
  p_end_date            date,
  p_income_cents        bigint,
  p_open_invoices_cents bigint default 0
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'É preciso estar logado.' using errcode = '42501';
  end if;
  if exists (select 1 from public.pay_cycles where user_id = (select auth.uid())) then
    raise exception 'O primeiro ciclo já existe.' using errcode = 'P0001';
  end if;
  if p_open_invoices_cents < 0 then
    raise exception 'O valor das faturas abertas não pode ser negativo.' using errcode = '22023';
  end if;

  insert into public.pay_cycles (user_id, seq, start_date, end_date, income_cents, opening_balance_cents)
  values ((select auth.uid()), 1, p_start_date, p_end_date, p_income_cents, -p_open_invoices_cents)
  returning id into v_id;

  return v_id;
end;
$$;

-- Lançamento: grava a compra e as cobranças. O app calcula as parcelas (regra em src/domain);
-- aqui o banco confere se elas fecham com a compra, para nenhum dado inconsistente entrar.
--   p_tx:      {"description", "amount_cents", "purchased_on", "category_id", "payment_method_id",
--               "installments", "recurring_expense_id"?}
--   p_charges: [{"installment_number", "amount_cents", "cycle_seq", "due_date"?}, ...]
create function public.create_transaction(p_tx jsonb, p_charges jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user         uuid := (select auth.uid());
  v_tx_id        uuid;
  v_amount       bigint := (p_tx ->> 'amount_cents')::bigint;
  v_installments smallint := coalesce((p_tx ->> 'installments')::smallint, 1);
  v_purchased_on date := (p_tx ->> 'purchased_on')::date;
  v_method_type  public.payment_type;
  v_base_seq     integer;
  v_recurring    uuid := nullif(p_tx ->> 'recurring_expense_id', '')::uuid;
  v_count        integer;
  v_sum          bigint;
  v_bad_seq      integer;
begin
  if v_user is null then
    raise exception 'É preciso estar logado.' using errcode = '42501';
  end if;

  select type into v_method_type
    from public.payment_methods
   where id = (p_tx ->> 'payment_method_id')::uuid and user_id = v_user;
  if v_method_type is null then
    raise exception 'Forma de pagamento não encontrada.' using errcode = 'P0002';
  end if;
  if v_installments > 1 and v_method_type <> 'credit' then
    raise exception 'Parcelamento só existe no crédito.' using errcode = '22023';
  end if;

  -- Ciclo da compra: o de maior início que seja <= data da compra.
  select seq into v_base_seq
    from public.pay_cycles
   where user_id = v_user and start_date <= v_purchased_on
   order by start_date desc
   limit 1;
  if v_base_seq is null then
    raise exception 'A data da compra é anterior ao primeiro ciclo.' using errcode = '22023';
  end if;

  -- As cobranças precisam fechar com a compra: quantidade, soma e um ciclo por parcela.
  select count(*), coalesce(sum((c ->> 'amount_cents')::bigint), 0)
    into v_count, v_sum
    from jsonb_array_elements(p_charges) as c;
  if v_count <> v_installments or v_sum <> v_amount then
    raise exception 'As parcelas não fecham com o valor da compra.' using errcode = '22023';
  end if;

  select (c ->> 'installment_number')::integer into v_bad_seq
    from jsonb_array_elements(p_charges) as c
   where (c ->> 'cycle_seq')::integer <> v_base_seq + (c ->> 'installment_number')::integer - 1
   limit 1;
  if v_bad_seq is not null then
    raise exception 'A parcela % está no ciclo errado.', v_bad_seq using errcode = '22023';
  end if;

  insert into public.transactions
    (user_id, description, amount_cents, purchased_on, category_id, payment_method_id,
     installments, recurring_expense_id, recurring_cycle_seq)
  values
    (v_user,
     coalesce(p_tx ->> 'description', ''),
     v_amount,
     v_purchased_on,
     (p_tx ->> 'category_id')::uuid,
     (p_tx ->> 'payment_method_id')::uuid,
     v_installments,
     v_recurring,
     case when v_recurring is null then null else v_base_seq end)
  returning id into v_tx_id;

  insert into public.charges (user_id, transaction_id, installment_number, amount_cents, cycle_seq, due_date)
  select v_user,
         v_tx_id,
         (c ->> 'installment_number')::smallint,
         (c ->> 'amount_cents')::bigint,
         (c ->> 'cycle_seq')::integer,
         case when v_method_type = 'credit' then nullif(c ->> 'due_date', '')::date end
    from jsonb_array_elements(p_charges) as c;

  return v_tx_id;
end;
$$;

-- Livre do ciclo = saldo inicial + salário − cobranças do ciclo − fixos ativos ainda não pagos.
-- Mesma conta de src/domain/budget.ts (summarizeCycle).
create function public.cycle_free_cents(p_cycle_id uuid)
returns bigint
language sql
stable
security invoker
set search_path = ''
as $$
  select c.opening_balance_cents
       + c.income_cents
       - coalesce((select sum(ch.amount_cents) from public.charges ch
                    where ch.user_id = c.user_id and ch.cycle_seq = c.seq), 0)
       - case when c.closed_at is not null then 0 else
           coalesce((select sum(r.amount_cents) from public.recurring_expenses r
                      where r.user_id = c.user_id and r.active
                        and not exists (select 1 from public.transactions t
                                         where t.recurring_expense_id = r.id
                                           and t.recurring_cycle_seq = c.seq)), 0)
         end
    from public.pay_cycles c
   where c.id = p_cycle_id;
$$;

-- "Salário caiu": fecha o ciclo aberto, grava a sobra destinada a poupança/investimento
-- e abre o próximo ciclo com o saldo inicial (sobra que ficou ou déficit).
-- Fixos não pagos até o fechamento passam para o próximo ciclo.
--   p_allocations: [{"kind": "reserve" | "invest", "category_id", "payment_method_id", "amount_cents"}, ...]
--                  (categorias da classe savings)
create function public.close_cycle(
  p_income_cents  bigint,
  p_start_date    date,
  p_next_end_date date,
  p_allocations   jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user      uuid := (select auth.uid());
  v_cycle     public.pay_cycles;
  v_leftover  bigint;
  v_allocated bigint;
  v_bad       integer;
  v_alloc     jsonb;
  v_new_id    uuid;
begin
  if v_user is null then
    raise exception 'É preciso estar logado.' using errcode = '42501';
  end if;

  select * into v_cycle from public.pay_cycles
   where user_id = v_user and closed_at is null
   for update;
  if v_cycle.id is null then
    raise exception 'Não há ciclo aberto.' using errcode = 'P0002';
  end if;
  if p_start_date <= v_cycle.start_date then
    raise exception 'A data precisa ser depois do início do ciclo atual.' using errcode = '22023';
  end if;
  if p_next_end_date < p_start_date then
    raise exception 'O fim previsto do novo ciclo é anterior ao início.' using errcode = '22023';
  end if;

  -- Sobra = saldo inicial + salário − cobranças do ciclo. Fixos ainda não pagos NÃO saem daqui:
  -- eles passam para o próximo ciclo, que os conta como pendentes (sem desconto duplo).
  v_leftover := v_cycle.opening_balance_cents + v_cycle.income_cents
              - coalesce((select sum(ch.amount_cents) from public.charges ch
                           where ch.user_id = v_user and ch.cycle_seq = v_cycle.seq), 0);

  select coalesce(sum((a ->> 'amount_cents')::bigint), 0) into v_allocated
    from jsonb_array_elements(p_allocations) as a;
  if v_allocated < 0 or (v_allocated > 0 and v_allocated > greatest(v_leftover, 0)) then
    raise exception 'A soma passou da sobra.' using errcode = '22023';
  end if;

  select count(*) into v_bad
    from jsonb_array_elements(p_allocations) as a
   where coalesce(a ->> 'kind', '') not in ('reserve', 'invest')
      or (a ->> 'amount_cents')::bigint < 0
      or not exists (select 1 from public.categories cat
                      where cat.id = (a ->> 'category_id')::uuid
                        and cat.user_id = v_user and cat.class = 'savings');
  if v_bad > 0 then
    raise exception 'A sobra só pode ir para categorias de poupança (reserva ou investimento).' using errcode = '22023';
  end if;

  -- Poupança e investimento viram lançamentos no ciclo que fecha (contam na meta de poupança).
  for v_alloc in select * from jsonb_array_elements(p_allocations) loop
    if (v_alloc ->> 'amount_cents')::bigint > 0 then
      perform public.create_transaction(
        jsonb_build_object(
          'description',       'Sobra do ciclo',
          'amount_cents',      (v_alloc ->> 'amount_cents')::bigint,
          'purchased_on',      p_start_date - 1,
          'category_id',       v_alloc ->> 'category_id',
          'payment_method_id', v_alloc ->> 'payment_method_id',
          'installments',      1),
        jsonb_build_array(jsonb_build_object(
          'installment_number', 1,
          'amount_cents',       (v_alloc ->> 'amount_cents')::bigint,
          'cycle_seq',          v_cycle.seq)));
    end if;
  end loop;

  update public.pay_cycles
     set end_date         = p_start_date - 1,
         closed_at        = now(),
         leftover_cents   = v_leftover,
         to_next_cents    = case when v_leftover > 0 then v_leftover - v_allocated else 0 end,
         to_reserve_cents = coalesce((select sum((a ->> 'amount_cents')::bigint)
                                        from jsonb_array_elements(p_allocations) a
                                       where a ->> 'kind' = 'reserve'), 0),
         to_invest_cents  = coalesce((select sum((a ->> 'amount_cents')::bigint)
                                        from jsonb_array_elements(p_allocations) a
                                       where a ->> 'kind' = 'invest'), 0)
   where id = v_cycle.id;

  insert into public.pay_cycles (user_id, seq, start_date, end_date, income_cents, opening_balance_cents)
  values (v_user, v_cycle.seq + 1, p_start_date, p_next_end_date, p_income_cents,
          case when v_leftover > 0 then v_leftover - v_allocated else v_leftover end)
  returning id into v_new_id;

  return v_new_id;
end;
$$;


-- -----------------------------------------------------------------------------
-- 6. Permissões das funções: só usuário logado chama; o trigger ninguém chama direto
-- -----------------------------------------------------------------------------

revoke execute on function public.handle_new_user() from public, anon, authenticated;

revoke execute on function public.start_first_cycle(date, date, bigint, bigint) from public, anon;
revoke execute on function public.create_transaction(jsonb, jsonb)              from public, anon;
revoke execute on function public.cycle_free_cents(uuid)                         from public, anon;
revoke execute on function public.close_cycle(bigint, date, date, jsonb)        from public, anon;

grant execute on function public.start_first_cycle(date, date, bigint, bigint) to authenticated;
grant execute on function public.create_transaction(jsonb, jsonb)              to authenticated;
grant execute on function public.cycle_free_cents(uuid)                         to authenticated;
grant execute on function public.close_cycle(bigint, date, date, jsonb)        to authenticated;
