-- =============================================================================
-- Controle de Contas — migração 0002: entradas extras (renda além do salário)
--
-- Como rodar: Supabase → SQL Editor → New query → colar este arquivo → Run.
-- Rode depois da 0001. Não apaga nem altera nenhum dado já lançado.
--
-- Regra: uma entrada (ex.: serviço extra de R$ 300) soma no livre do ciclo em que caiu
-- e na base do 50/30/20. Ao lançar, o usuário pode guardar o valor direto na Reserva:
-- aí a entrada e a ida para a Reserva são gravadas juntas e o livre não muda.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Tabela
-- -----------------------------------------------------------------------------

create table public.incomes (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  description  text not null default '' check (length(description) <= 80),
  amount_cents bigint not null check (amount_cents > 0),
  received_on  date not null,
  cycle_seq    integer not null check (cycle_seq > 0), -- ciclo que contém received_on
  -- Lançamento na Reserva criado junto, quando o usuário escolhe "Guardar na Reserva".
  saved_transaction_id uuid,
  created_at   timestamptz not null default now(),
  constraint incomes_saved_transaction_fk
    foreign key (saved_transaction_id, user_id) references public.transactions (id, user_id)
    on delete set null (saved_transaction_id)
);
create index incomes_user_cycle on public.incomes (user_id, cycle_seq);

alter table public.incomes enable row level security;

create policy "entradas: só as próprias" on public.incomes
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));


-- -----------------------------------------------------------------------------
-- 2. Lançar uma entrada (opcionalmente já guardando na Reserva)
--    p_save_category_id + p_save_payment_method_id preenchidos = guardar tudo na poupança.
-- -----------------------------------------------------------------------------

create function public.create_income(
  p_description            text,
  p_amount_cents           bigint,
  p_received_on            date,
  p_save_category_id       uuid default null,
  p_save_payment_method_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_seq  integer;
  v_id   uuid;
  v_tx   uuid;
begin
  if v_user is null then
    raise exception 'É preciso estar logado.' using errcode = '42501';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'Informe o valor da entrada.' using errcode = '22023';
  end if;

  -- Mesmo critério das compras: o ciclo de maior início que seja <= data.
  select seq into v_seq
    from public.pay_cycles
   where user_id = v_user and start_date <= p_received_on
   order by start_date desc
   limit 1;
  if v_seq is null then
    raise exception 'A data da entrada é anterior ao primeiro ciclo.' using errcode = '22023';
  end if;

  insert into public.incomes (user_id, description, amount_cents, received_on, cycle_seq)
  values (v_user, coalesce(p_description, ''), p_amount_cents, p_received_on, v_seq)
  returning id into v_id;

  if p_save_category_id is not null then
    if not exists (select 1 from public.categories
                    where id = p_save_category_id and user_id = v_user and class = 'savings') then
      raise exception 'A entrada só pode ser guardada numa categoria de poupança.' using errcode = '22023';
    end if;
    v_tx := public.create_transaction(
      jsonb_build_object(
        'description',       left('Guardado: ' || coalesce(nullif(p_description, ''), 'entrada extra'), 80),
        'amount_cents',      p_amount_cents,
        'purchased_on',      p_received_on,
        'category_id',       p_save_category_id,
        'payment_method_id', p_save_payment_method_id,
        'installments',      1),
      jsonb_build_array(jsonb_build_object(
        'installment_number', 1,
        'amount_cents',       p_amount_cents,
        'cycle_seq',          v_seq)));
    update public.incomes set saved_transaction_id = v_tx where id = v_id;
  end if;

  return v_id;
end;
$$;


-- Excluir uma entrada apaga junto o lançamento na Reserva que ela criou (tudo ou nada).
create function public.delete_income(p_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_saved uuid;
begin
  select saved_transaction_id into v_saved from public.incomes where id = p_id;
  delete from public.incomes where id = p_id;
  if v_saved is not null then
    delete from public.transactions where id = v_saved;
  end if;
end;
$$;


-- -----------------------------------------------------------------------------
-- 3. Livre e fechamento passam a somar as entradas do ciclo
-- -----------------------------------------------------------------------------

create or replace function public.cycle_free_cents(p_cycle_id uuid)
returns bigint
language sql
stable
security invoker
set search_path = ''
as $$
  select c.opening_balance_cents
       + c.income_cents
       + coalesce((select sum(i.amount_cents) from public.incomes i
                    where i.user_id = c.user_id and i.cycle_seq = c.seq), 0)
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

create or replace function public.close_cycle(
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

  -- Sobra = saldo inicial + salário + entradas extras − cobranças do ciclo. Fixos ainda não pagos
  -- NÃO saem daqui: passam para o próximo ciclo, que os conta como pendentes (sem desconto duplo).
  v_leftover := v_cycle.opening_balance_cents + v_cycle.income_cents
              + coalesce((select sum(i.amount_cents) from public.incomes i
                           where i.user_id = v_user and i.cycle_seq = v_cycle.seq), 0)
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
-- 4. Permissões
-- -----------------------------------------------------------------------------

revoke execute on function public.create_income(text, bigint, date, uuid, uuid) from public, anon;
grant execute on function public.create_income(text, bigint, date, uuid, uuid) to authenticated;
revoke execute on function public.delete_income(uuid) from public, anon;
grant execute on function public.delete_income(uuid) to authenticated;
