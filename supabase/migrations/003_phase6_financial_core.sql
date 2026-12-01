-- =====================================================================
-- Webnox Vault: Phase 6 (Financial Core)
-- Accounts, categories, transactions (ledger), exchange rates,
-- savings goals, investments, budgets. Run once in Supabase SQL Editor
-- after 001_phase3_4_5.sql.
-- Money is stored as numeric(24,8). Never float.
-- =====================================================================

-- ---------------------------------------------------------------------
-- New permissions
-- ---------------------------------------------------------------------
insert into public.permissions (key, label, category, sort) values
  ('accounts.manage',   'Manage accounts and wallets', 'Accounts', 5),
  ('categories.manage', 'Manage categories',           'Transactions', 14),
  ('savings.manage',    'Manage savings goals',        'Savings', 25)
on conflict (key) do update set label = excluded.label, category = excluded.category, sort = excluded.sort;

insert into public.role_permissions (role, permission_key) values
  ('admin', 'accounts.manage'), ('admin', 'categories.manage'), ('admin', 'savings.manage'),
  ('finance_manager', 'accounts.manage'), ('finance_manager', 'categories.manage'), ('finance_manager', 'savings.manage'),
  ('member', 'savings.manage')
on conflict do nothing;

-- ---------------------------------------------------------------------
-- Currencies
-- ---------------------------------------------------------------------
create table if not exists public.currencies (
  code text primary key,
  name text not null,
  symbol text not null,
  decimals int not null default 2 check (decimals between 0 and 8),
  is_crypto boolean not null default false
);

insert into public.currencies (code, name, symbol, decimals, is_crypto) values
  ('PKR', 'Pakistani Rupee', 'Rs', 2, false),
  ('TRY', 'Turkish Lira', '₺', 2, false),
  ('USD', 'US Dollar', '$', 2, false),
  ('EUR', 'Euro', '€', 2, false),
  ('GBP', 'British Pound', '£', 2, false),
  ('USDT', 'Tether', '₮', 6, true)
on conflict (code) do update set name = excluded.name, symbol = excluded.symbol, decimals = excluded.decimals, is_crypto = excluded.is_crypto;

-- Workspaces and requests can now use any listed currency
alter table public.workspaces drop constraint if exists workspaces_base_currency_check;
alter table public.workspace_creation_requests drop constraint if exists workspace_creation_requests_base_currency_check;
do $$ begin
  alter table public.workspaces add constraint workspaces_base_currency_fkey foreign key (base_currency) references public.currencies(code);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.workspace_creation_requests add constraint ws_requests_base_currency_fkey foreign key (base_currency) references public.currencies(code);
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- Shared trigger: lock workspace_id and created_by
-- ---------------------------------------------------------------------
create or replace function public.protect_owned_row()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
  else
    if new.workspace_id is distinct from old.workspace_id then raise exception 'Records cannot move between workspaces'; end if;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.updated_at := now();
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Accounts and wallets
-- ---------------------------------------------------------------------
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  type text not null check (type in ('cash', 'bank', 'digital_wallet', 'crypto_wallet', 'card', 'other')),
  currency text not null references public.currencies(code),
  opening_balance numeric(24, 8) not null default 0,
  institution text check (institution is null or char_length(institution) <= 80),
  color text not null default '#4f46e5' check (color ~ '^#[0-9a-fA-F]{6}$'),
  notes text check (notes is null or char_length(notes) <= 500),
  is_archived boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists accounts_ws_idx on public.accounts (workspace_id);

-- Currency of an account cannot change once it has transactions
create or replace function public.guard_account_currency()
returns trigger language plpgsql as $$
begin
  if new.currency <> old.currency and exists (
    select 1 from public.transactions where account_id = old.id or to_account_id = old.id
  ) then
    raise exception 'The currency of an account with transactions cannot be changed';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Categories
-- ---------------------------------------------------------------------
create table if not exists public.transaction_categories (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  kind text not null check (kind in ('income', 'expense')),
  color text not null default '#64748b' check (color ~ '^#[0-9a-fA-F]{6}$'),
  is_archived boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, kind, name)
);
create index if not exists categories_ws_idx on public.transaction_categories (workspace_id);

create or replace function public.seed_default_categories(p_workspace uuid)
returns void language sql security definer set search_path = public as $$
  insert into transaction_categories (workspace_id, name, kind, color) values
    (p_workspace, 'Salary', 'income', '#10b981'),
    (p_workspace, 'Hourly wages', 'income', '#059669'),
    (p_workspace, 'Freelance', 'income', '#14b8a6'),
    (p_workspace, 'Business', 'income', '#0ea5e9'),
    (p_workspace, 'Other income', 'income', '#64748b'),
    (p_workspace, 'Food', 'expense', '#f97316'),
    (p_workspace, 'Transport', 'expense', '#eab308'),
    (p_workspace, 'Rent', 'expense', '#8b5cf6'),
    (p_workspace, 'Bills', 'expense', '#ef4444'),
    (p_workspace, 'Shopping', 'expense', '#ec4899'),
    (p_workspace, 'Subscriptions', 'expense', '#6366f1'),
    (p_workspace, 'Travel', 'expense', '#06b6d4'),
    (p_workspace, 'Health', 'expense', '#22c55e'),
    (p_workspace, 'Personal', 'expense', '#a855f7'),
    (p_workspace, 'Other', 'expense', '#64748b')
  on conflict (workspace_id, kind, name) do nothing;
$$;

create or replace function public.handle_new_workspace()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.seed_default_categories(new.id);
  return new;
end $$;

drop trigger if exists on_workspace_created on public.workspaces;
create trigger on_workspace_created after insert on public.workspaces
  for each row execute function public.handle_new_workspace();

do $$ declare r record; begin
  for r in select id from public.workspaces loop perform public.seed_default_categories(r.id); end loop;
end $$;

-- ---------------------------------------------------------------------
-- Transactions (the ledger, source of truth for balances)
-- ---------------------------------------------------------------------
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  type text not null check (type in ('income', 'expense', 'transfer')),
  account_id uuid not null references public.accounts(id) on delete restrict,
  amount numeric(24, 8) not null check (amount > 0),
  currency text not null references public.currencies(code),
  category_id uuid references public.transaction_categories(id) on delete set null,
  to_account_id uuid references public.accounts(id) on delete restrict,
  to_amount numeric(24, 8) check (to_amount is null or to_amount > 0),
  to_currency text references public.currencies(code),
  exchange_rate numeric(24, 10),
  occurred_at timestamptz not null default now(),
  description text check (description is null or char_length(description) <= 140),
  notes text check (notes is null or char_length(notes) <= 1000),
  payment_method text check (payment_method is null or payment_method in ('cash', 'card', 'bank_transfer', 'online', 'mobile_wallet', 'crypto', 'other')),
  source text not null default 'manual' check (source in ('manual', 'ai', 'voice', 'import', 'system')),
  deleted_at timestamptz,
  deleted_by uuid references public.profiles(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tx_ws_date_idx on public.transactions (workspace_id, occurred_at desc) where deleted_at is null;
create index if not exists tx_account_idx on public.transactions (account_id) where deleted_at is null;
create index if not exists tx_to_account_idx on public.transactions (to_account_id) where deleted_at is null;
create index if not exists tx_category_idx on public.transactions (category_id);

create or replace function public.validate_transaction()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_from accounts%rowtype;
  v_to accounts%rowtype;
  v_cat transaction_categories%rowtype;
begin
  select * into v_from from accounts where id = new.account_id;
  if not found or v_from.workspace_id <> new.workspace_id then raise exception 'Account not found in this workspace'; end if;
  if tg_op = 'INSERT' and v_from.is_archived then raise exception 'This account is archived'; end if;
  new.currency := v_from.currency;

  if new.type = 'transfer' then
    if new.to_account_id is null then raise exception 'Choose the account to transfer to'; end if;
    if new.to_account_id = new.account_id then raise exception 'Choose two different accounts'; end if;
    select * into v_to from accounts where id = new.to_account_id;
    if not found or v_to.workspace_id <> new.workspace_id then raise exception 'Destination account not found in this workspace'; end if;
    if tg_op = 'INSERT' and v_to.is_archived then raise exception 'The destination account is archived'; end if;
    new.to_currency := v_to.currency;
    if v_to.currency = v_from.currency then
      if new.to_amount is not null and new.to_amount <> new.amount then
        raise exception 'Both accounts use %, so the amounts must be the same', v_from.currency;
      end if;
      new.to_amount := new.amount;
    elsif new.to_amount is null then
      raise exception 'Enter how much % arrived in the destination account', v_to.currency;
    end if;
    new.exchange_rate := round(new.to_amount / new.amount, 10);
    new.category_id := null;
  else
    new.to_account_id := null;
    new.to_amount := null;
    new.to_currency := null;
    new.exchange_rate := null;
    if new.category_id is not null then
      select * into v_cat from transaction_categories where id = new.category_id;
      if not found or v_cat.workspace_id <> new.workspace_id then raise exception 'Category not found in this workspace'; end if;
      if v_cat.kind <> new.type then raise exception 'Choose an % category', new.type; end if;
    end if;
  end if;

  if tg_op = 'UPDATE' then
    new.updated_by := auth.uid();
    if old.deleted_at is not null and new.deleted_at is not null then raise exception 'Deleted transactions cannot be edited'; end if;
  end if;
  return new;
end $$;

-- Audit edits of financial records
create or replace function public.audit_transaction_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if old.deleted_at is null and new.deleted_at is not null then
    perform public.log_audit('transaction.deleted', new.workspace_id, 'transaction', new.id::text,
      jsonb_build_object('type', new.type, 'amount', new.amount, 'currency', new.currency));
  elsif old.deleted_at is not null and new.deleted_at is null then
    perform public.log_audit('transaction.restored', new.workspace_id, 'transaction', new.id::text, '{}'::jsonb);
  elsif (old.amount, old.account_id, old.type, old.to_amount) is distinct from (new.amount, new.account_id, new.type, new.to_amount) then
    perform public.log_audit('transaction.updated', new.workspace_id, 'transaction', new.id::text,
      jsonb_build_object('from', jsonb_build_object('amount', old.amount, 'currency', old.currency, 'type', old.type),
                         'to', jsonb_build_object('amount', new.amount, 'currency', new.currency, 'type', new.type)));
  end if;
  return new;
end $$;

create or replace function public.delete_transaction(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_ws uuid;
begin
  select workspace_id into v_ws from transactions where id = p_id and deleted_at is null;
  if v_ws is null then raise exception 'Transaction not found'; end if;
  if not public.has_permission(v_ws, 'transactions.delete') then raise exception 'You do not have permission to delete transactions'; end if;
  update transactions set deleted_at = now(), deleted_by = auth.uid() where id = p_id;
end $$;

create or replace function public.restore_transaction(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_ws uuid;
begin
  select workspace_id into v_ws from transactions where id = p_id and deleted_at is not null;
  if v_ws is null then raise exception 'Transaction not found'; end if;
  if not public.has_permission(v_ws, 'transactions.delete') then raise exception 'You do not have permission to restore transactions'; end if;
  update transactions set deleted_at = null, deleted_by = null where id = p_id;
end $$;

-- Balances are always calculated from the ledger
create or replace view public.account_balances with (security_invoker = true) as
select
  a.id as account_id,
  a.workspace_id,
  a.currency,
  a.opening_balance + coalesce(sum(
    case
      when t.type = 'income' and t.account_id = a.id then t.amount
      when t.type = 'expense' and t.account_id = a.id then -t.amount
      when t.type = 'transfer' and t.account_id = a.id then -t.amount
      when t.type = 'transfer' and t.to_account_id = a.id then t.to_amount
      else 0
    end
  ), 0) as balance,
  count(t.id) as transaction_count
from public.accounts a
left join public.transactions t
  on t.deleted_at is null and (t.account_id = a.id or t.to_account_id = a.id)
group by a.id;

-- ---------------------------------------------------------------------
-- Exchange rates (entered by the workspace, kept with history)
-- 1 from_currency = rate to_currency
-- ---------------------------------------------------------------------
create table if not exists public.exchange_rates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  from_currency text not null references public.currencies(code),
  to_currency text not null references public.currencies(code),
  rate numeric(24, 10) not null check (rate > 0),
  rate_date date not null default current_date,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (from_currency <> to_currency),
  unique (workspace_id, from_currency, to_currency, rate_date)
);
create index if not exists rates_lookup_idx on public.exchange_rates (workspace_id, from_currency, to_currency, rate_date desc);

create or replace function public.rate_between(p_workspace uuid, p_from text, p_to text, p_on date default current_date)
returns numeric language plpgsql stable set search_path = public as $$
declare v numeric;
begin
  if p_from = p_to then return 1; end if;
  select rate into v from exchange_rates
   where workspace_id = p_workspace and from_currency = p_from and to_currency = p_to and rate_date <= p_on
   order by rate_date desc limit 1;
  if v is not null then return v; end if;
  select 1 / rate into v from exchange_rates
   where workspace_id = p_workspace and from_currency = p_to and to_currency = p_from and rate_date <= p_on
   order by rate_date desc limit 1;
  return v;
end $$;

-- ---------------------------------------------------------------------
-- Savings goals
-- ---------------------------------------------------------------------
create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  currency text not null references public.currencies(code),
  target_amount numeric(24, 8) not null check (target_amount > 0),
  target_date date,
  color text not null default '#10b981' check (color ~ '^#[0-9a-fA-F]{6}$'),
  notes text check (notes is null or char_length(notes) <= 500),
  status text not null default 'active' check (status in ('active', 'completed', 'archived')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists goals_ws_idx on public.savings_goals (workspace_id);

create table if not exists public.savings_contributions (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.savings_goals(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  kind text not null default 'deposit' check (kind in ('deposit', 'withdraw')),
  amount numeric(24, 8) not null check (amount > 0),
  contributed_on date not null default current_date,
  note text check (note is null or char_length(note) <= 200),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists contributions_goal_idx on public.savings_contributions (goal_id, contributed_on desc);

create or replace function public.validate_contribution()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_ws uuid; v_saved numeric;
begin
  select workspace_id into v_ws from savings_goals where id = new.goal_id;
  if v_ws is null then raise exception 'Savings goal not found'; end if;
  new.workspace_id := v_ws;
  new.created_by := coalesce(auth.uid(), new.created_by);
  if new.kind = 'withdraw' then
    select coalesce(sum(case when kind = 'deposit' then amount else -amount end), 0) into v_saved
    from savings_contributions where goal_id = new.goal_id;
    if new.amount > v_saved then raise exception 'You cannot withdraw more than is saved (%)', v_saved; end if;
  end if;
  return new;
end $$;

create or replace view public.savings_progress with (security_invoker = true) as
select
  g.id as goal_id,
  g.workspace_id,
  coalesce(sum(case when c.kind = 'deposit' then c.amount else -c.amount end), 0) as saved,
  count(c.id) as contribution_count
from public.savings_goals g
left join public.savings_contributions c on c.goal_id = g.id
group by g.id;

-- ---------------------------------------------------------------------
-- Investments (manual values, no live prices assumed)
-- ---------------------------------------------------------------------
create table if not exists public.investments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  type text not null check (type in ('stocks', 'crypto', 'gold', 'real_estate', 'business', 'fund', 'bonds', 'other')),
  currency text not null references public.currencies(code),
  quantity numeric(24, 8) check (quantity is null or quantity >= 0),
  invested_amount numeric(24, 8) not null check (invested_amount >= 0),
  current_value numeric(24, 8) not null check (current_value >= 0),
  purchase_date date,
  valuation_date date not null default current_date,
  status text not null default 'active' check (status in ('active', 'sold')),
  notes text check (notes is null or char_length(notes) <= 500),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists investments_ws_idx on public.investments (workspace_id);

create table if not exists public.investment_valuations (
  id uuid primary key default gen_random_uuid(),
  investment_id uuid not null references public.investments(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  value numeric(24, 8) not null check (value >= 0),
  valued_on date not null default current_date,
  note text check (note is null or char_length(note) <= 200),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists valuations_inv_idx on public.investment_valuations (investment_id, valued_on desc);

create or replace function public.apply_valuation()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_ws uuid;
begin
  if tg_op = 'INSERT' then
    select workspace_id into v_ws from investments where id = new.investment_id;
    if v_ws is null then raise exception 'Investment not found'; end if;
    new.workspace_id := v_ws;
    new.created_by := coalesce(auth.uid(), new.created_by);
  end if;
  return new;
end $$;

create or replace function public.sync_investment_value()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_latest investment_valuations%rowtype; v_inv uuid := coalesce(new.investment_id, old.investment_id);
begin
  select * into v_latest from investment_valuations where investment_id = v_inv order by valued_on desc, created_at desc limit 1;
  if found then
    update investments set current_value = v_latest.value, valuation_date = v_latest.valued_on where id = v_inv;
  end if;
  return null;
end $$;

-- Every new investment starts its valuation history
create or replace function public.seed_first_valuation()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into investment_valuations (investment_id, workspace_id, value, valued_on, note, created_by)
  values (new.id, new.workspace_id, new.current_value, new.valuation_date, 'Starting value', new.created_by);
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Budgets (monthly, one currency each, never mixed)
-- ---------------------------------------------------------------------
create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  category_id uuid references public.transaction_categories(id) on delete cascade,
  currency text not null references public.currencies(code),
  amount numeric(24, 8) not null check (amount > 0),
  alert_percent int not null default 80 check (alert_percent between 1 and 100),
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists budgets_ws_idx on public.budgets (workspace_id);

create or replace function public.validate_budget()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_cat transaction_categories%rowtype;
begin
  if new.category_id is not null then
    select * into v_cat from transaction_categories where id = new.category_id;
    if not found or v_cat.workspace_id <> new.workspace_id then raise exception 'Category not found in this workspace'; end if;
    if v_cat.kind <> 'expense' then raise exception 'Budgets can only use expense categories'; end if;
  end if;
  return new;
end $$;

-- Spending against each budget for a month (default: this month)
create or replace function public.budget_progress(p_workspace uuid, p_month date default current_date)
returns table (budget_id uuid, spent numeric)
language sql stable set search_path = public as $$
  select b.id,
    coalesce((
      select sum(t.amount) from transactions t
      where t.workspace_id = b.workspace_id
        and t.deleted_at is null
        and t.type = 'expense'
        and t.currency = b.currency
        and (b.category_id is null or t.category_id = b.category_id)
        and t.occurred_at >= date_trunc('month', p_month::timestamptz)
        and t.occurred_at < date_trunc('month', p_month::timestamptz) + interval '1 month'
    ), 0)
  from budgets b
  where b.workspace_id = p_workspace;
$$;

-- ---------------------------------------------------------------------
-- Dashboard summaries (run as the caller, so RLS applies)
-- ---------------------------------------------------------------------
create or replace function public.workspace_currency_summary(p_workspace uuid, p_from timestamptz, p_to timestamptz)
returns table (currency text, balance numeric, income numeric, expense numeric, investments numeric, saved numeric)
language sql stable set search_path = public as $$
  with cur as (
    select currency from accounts where workspace_id = p_workspace
    union select currency from investments where workspace_id = p_workspace and status = 'active'
    union select currency from savings_goals where workspace_id = p_workspace and status <> 'archived'
  )
  select
    c.currency,
    coalesce((select sum(b.balance) from account_balances b where b.workspace_id = p_workspace and b.currency = c.currency), 0),
    coalesce((select sum(t.amount) from transactions t where t.workspace_id = p_workspace and t.deleted_at is null and t.type = 'income' and t.currency = c.currency and t.occurred_at >= p_from and t.occurred_at < p_to), 0),
    coalesce((select sum(t.amount) from transactions t where t.workspace_id = p_workspace and t.deleted_at is null and t.type = 'expense' and t.currency = c.currency and t.occurred_at >= p_from and t.occurred_at < p_to), 0),
    coalesce((select sum(i.current_value) from investments i where i.workspace_id = p_workspace and i.status = 'active' and i.currency = c.currency), 0),
    coalesce((select sum(p.saved) from savings_progress p join savings_goals g on g.id = p.goal_id where g.workspace_id = p_workspace and g.status <> 'archived' and g.currency = c.currency), 0)
  from cur c
  order by c.currency;
$$;

-- Totals by category for a period (one row per category and currency)
create or replace function public.category_breakdown(p_workspace uuid, p_type text, p_from timestamptz, p_to timestamptz)
returns table (category_id uuid, currency text, total numeric, tx_count bigint)
language sql stable set search_path = public as $$
  select t.category_id, t.currency, sum(t.amount), count(*)
  from transactions t
  where t.workspace_id = p_workspace and t.deleted_at is null and t.type = p_type
    and t.occurred_at >= p_from and t.occurred_at < p_to
  group by t.category_id, t.currency
  order by sum(t.amount) desc;
$$;

-- Net worth in the base currency. Currencies without a rate are listed, never guessed.
create or replace function public.workspace_net_worth(p_workspace uuid)
returns jsonb language plpgsql stable set search_path = public as $$
declare
  v_base text;
  v_total numeric := 0;
  v_missing text[] := '{}';
  v_rates jsonb := '{}'::jsonb;
  r record;
  v_rate numeric;
begin
  select base_currency into v_base from workspaces where id = p_workspace;
  if v_base is null then return null; end if;
  for r in
    select s.currency, s.balance + s.investments as amount
    from public.workspace_currency_summary(p_workspace, now(), now()) s
  loop
    if r.amount = 0 then continue; end if;
    v_rate := public.rate_between(p_workspace, r.currency, v_base);
    if v_rate is null then
      v_missing := array_append(v_missing, r.currency);
    else
      v_total := v_total + r.amount * v_rate;
      v_rates := v_rates || jsonb_build_object(r.currency, v_rate);
    end if;
  end loop;
  return jsonb_build_object('base', v_base, 'total', round(v_total, 8), 'missing', to_jsonb(v_missing), 'rates', v_rates);
end $$;

-- ---------------------------------------------------------------------
-- TRIGGERS
-- ---------------------------------------------------------------------
drop trigger if exists accounts_protect on public.accounts;
create trigger accounts_protect before insert or update on public.accounts for each row execute function public.protect_owned_row();
drop trigger if exists accounts_currency_guard on public.accounts;
create trigger accounts_currency_guard before update of currency on public.accounts for each row execute function public.guard_account_currency();

drop trigger if exists categories_protect on public.transaction_categories;
create trigger categories_protect before insert or update on public.transaction_categories for each row execute function public.protect_owned_row();

drop trigger if exists transactions_protect on public.transactions;
create trigger transactions_protect before insert or update on public.transactions for each row execute function public.protect_owned_row();
drop trigger if exists transactions_validate on public.transactions;
create trigger transactions_validate before insert or update on public.transactions for each row execute function public.validate_transaction();
drop trigger if exists transactions_audit on public.transactions;
create trigger transactions_audit after update on public.transactions for each row execute function public.audit_transaction_change();

drop trigger if exists rates_protect on public.exchange_rates;
create trigger rates_protect before insert or update on public.exchange_rates for each row execute function public.protect_owned_row();

drop trigger if exists goals_protect on public.savings_goals;
create trigger goals_protect before insert or update on public.savings_goals for each row execute function public.protect_owned_row();
drop trigger if exists contributions_validate on public.savings_contributions;
create trigger contributions_validate before insert on public.savings_contributions for each row execute function public.validate_contribution();

drop trigger if exists investments_protect on public.investments;
create trigger investments_protect before insert or update on public.investments for each row execute function public.protect_owned_row();
drop trigger if exists investments_first_valuation on public.investments;
create trigger investments_first_valuation after insert on public.investments for each row execute function public.seed_first_valuation();
drop trigger if exists valuations_apply on public.investment_valuations;
create trigger valuations_apply before insert on public.investment_valuations for each row execute function public.apply_valuation();
drop trigger if exists valuations_sync on public.investment_valuations;
create trigger valuations_sync after insert or delete on public.investment_valuations for each row execute function public.sync_investment_value();

drop trigger if exists budgets_protect on public.budgets;
create trigger budgets_protect before insert or update on public.budgets for each row execute function public.protect_owned_row();
drop trigger if exists budgets_validate on public.budgets;
create trigger budgets_validate before insert or update on public.budgets for each row execute function public.validate_budget();

-- ---------------------------------------------------------------------
-- ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
alter table public.currencies enable row level security;
alter table public.accounts enable row level security;
alter table public.transaction_categories enable row level security;
alter table public.transactions enable row level security;
alter table public.exchange_rates enable row level security;
alter table public.savings_goals enable row level security;
alter table public.savings_contributions enable row level security;
alter table public.investments enable row level security;
alter table public.investment_valuations enable row level security;
alter table public.budgets enable row level security;

revoke all on public.currencies, public.accounts, public.transaction_categories, public.transactions,
  public.exchange_rates, public.savings_goals, public.savings_contributions, public.investments,
  public.investment_valuations, public.budgets, public.account_balances, public.savings_progress from anon, authenticated;

grant select on public.currencies, public.account_balances, public.savings_progress to authenticated;
grant select, insert, update, delete on public.accounts, public.transaction_categories, public.exchange_rates,
  public.savings_goals, public.investments, public.budgets to authenticated;
grant select, insert, delete on public.savings_contributions, public.investment_valuations to authenticated;
grant select, insert on public.transactions to authenticated;
grant update (type, account_id, amount, category_id, to_account_id, to_amount, occurred_at, description, notes, payment_method)
  on public.transactions to authenticated;

drop policy if exists currencies_select on public.currencies;
create policy currencies_select on public.currencies for select to authenticated using (true);

-- Accounts
drop policy if exists accounts_select on public.accounts;
create policy accounts_select on public.accounts for select to authenticated using (public.has_permission(workspace_id, 'transactions.view'));
drop policy if exists accounts_insert on public.accounts;
create policy accounts_insert on public.accounts for insert to authenticated with check (public.has_permission(workspace_id, 'accounts.manage'));
drop policy if exists accounts_update on public.accounts;
create policy accounts_update on public.accounts for update to authenticated using (public.has_permission(workspace_id, 'accounts.manage')) with check (public.has_permission(workspace_id, 'accounts.manage'));
drop policy if exists accounts_delete on public.accounts;
create policy accounts_delete on public.accounts for delete to authenticated using (public.has_permission(workspace_id, 'accounts.manage'));

-- Categories
drop policy if exists categories_select on public.transaction_categories;
create policy categories_select on public.transaction_categories for select to authenticated using (public.has_permission(workspace_id, 'transactions.view'));
drop policy if exists categories_insert on public.transaction_categories;
create policy categories_insert on public.transaction_categories for insert to authenticated with check (public.has_permission(workspace_id, 'categories.manage'));
drop policy if exists categories_update on public.transaction_categories;
create policy categories_update on public.transaction_categories for update to authenticated using (public.has_permission(workspace_id, 'categories.manage')) with check (public.has_permission(workspace_id, 'categories.manage'));
drop policy if exists categories_delete on public.transaction_categories;
create policy categories_delete on public.transaction_categories for delete to authenticated using (public.has_permission(workspace_id, 'categories.manage'));

-- Transactions (no hard delete; deletes go through delete_transaction)
drop policy if exists tx_select on public.transactions;
create policy tx_select on public.transactions for select to authenticated using (public.has_permission(workspace_id, 'transactions.view'));
drop policy if exists tx_insert on public.transactions;
create policy tx_insert on public.transactions for insert to authenticated
  with check (public.has_permission(workspace_id, 'transactions.add') and deleted_at is null);
drop policy if exists tx_update on public.transactions;
create policy tx_update on public.transactions for update to authenticated
  using (public.has_permission(workspace_id, 'transactions.edit') and deleted_at is null)
  with check (public.has_permission(workspace_id, 'transactions.edit') and deleted_at is null);

-- Exchange rates
drop policy if exists rates_select on public.exchange_rates;
create policy rates_select on public.exchange_rates for select to authenticated using (public.has_permission(workspace_id, 'transactions.view'));
drop policy if exists rates_write on public.exchange_rates;
create policy rates_write on public.exchange_rates for insert to authenticated with check (public.has_permission(workspace_id, 'settings.manage'));
drop policy if exists rates_update on public.exchange_rates;
create policy rates_update on public.exchange_rates for update to authenticated using (public.has_permission(workspace_id, 'settings.manage')) with check (public.has_permission(workspace_id, 'settings.manage'));
drop policy if exists rates_delete on public.exchange_rates;
create policy rates_delete on public.exchange_rates for delete to authenticated using (public.has_permission(workspace_id, 'settings.manage'));

-- Savings
drop policy if exists goals_select on public.savings_goals;
create policy goals_select on public.savings_goals for select to authenticated using (public.has_permission(workspace_id, 'transactions.view'));
drop policy if exists goals_insert on public.savings_goals;
create policy goals_insert on public.savings_goals for insert to authenticated with check (public.has_permission(workspace_id, 'savings.manage'));
drop policy if exists goals_update on public.savings_goals;
create policy goals_update on public.savings_goals for update to authenticated using (public.has_permission(workspace_id, 'savings.manage')) with check (public.has_permission(workspace_id, 'savings.manage'));
drop policy if exists goals_delete on public.savings_goals;
create policy goals_delete on public.savings_goals for delete to authenticated using (public.has_permission(workspace_id, 'savings.manage'));

drop policy if exists contributions_select on public.savings_contributions;
create policy contributions_select on public.savings_contributions for select to authenticated using (public.has_permission(workspace_id, 'transactions.view'));
drop policy if exists contributions_insert on public.savings_contributions;
create policy contributions_insert on public.savings_contributions for insert to authenticated
  with check (public.has_permission((select g.workspace_id from public.savings_goals g where g.id = goal_id), 'savings.manage'));
drop policy if exists contributions_delete on public.savings_contributions;
create policy contributions_delete on public.savings_contributions for delete to authenticated using (public.has_permission(workspace_id, 'savings.manage'));

-- Investments
drop policy if exists investments_select on public.investments;
create policy investments_select on public.investments for select to authenticated using (public.has_permission(workspace_id, 'investments.view'));
drop policy if exists investments_insert on public.investments;
create policy investments_insert on public.investments for insert to authenticated with check (public.has_permission(workspace_id, 'investments.manage'));
drop policy if exists investments_update on public.investments;
create policy investments_update on public.investments for update to authenticated using (public.has_permission(workspace_id, 'investments.manage')) with check (public.has_permission(workspace_id, 'investments.manage'));
drop policy if exists investments_delete on public.investments;
create policy investments_delete on public.investments for delete to authenticated using (public.has_permission(workspace_id, 'investments.manage'));

drop policy if exists valuations_select on public.investment_valuations;
create policy valuations_select on public.investment_valuations for select to authenticated using (public.has_permission(workspace_id, 'investments.view'));
drop policy if exists valuations_insert on public.investment_valuations;
create policy valuations_insert on public.investment_valuations for insert to authenticated
  with check (public.has_permission((select i.workspace_id from public.investments i where i.id = investment_id), 'investments.manage'));
drop policy if exists valuations_delete on public.investment_valuations;
create policy valuations_delete on public.investment_valuations for delete to authenticated using (public.has_permission(workspace_id, 'investments.manage'));

-- Budgets
drop policy if exists budgets_select on public.budgets;
create policy budgets_select on public.budgets for select to authenticated
  using (public.has_permission(workspace_id, 'reports.view') or public.has_permission(workspace_id, 'budgets.manage'));
drop policy if exists budgets_insert on public.budgets;
create policy budgets_insert on public.budgets for insert to authenticated with check (public.has_permission(workspace_id, 'budgets.manage'));
drop policy if exists budgets_update on public.budgets;
create policy budgets_update on public.budgets for update to authenticated using (public.has_permission(workspace_id, 'budgets.manage')) with check (public.has_permission(workspace_id, 'budgets.manage'));
drop policy if exists budgets_delete on public.budgets;
create policy budgets_delete on public.budgets for delete to authenticated using (public.has_permission(workspace_id, 'budgets.manage'));

-- ---------------------------------------------------------------------
-- FUNCTION ACCESS
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function public.log_audit(text, uuid, text, text, jsonb) from authenticated;
revoke execute on function public.setup_new_user(uuid, text, jsonb) from authenticated;
revoke execute on function public.seed_default_categories(uuid) from authenticated;
revoke execute on function public.handle_new_user() from authenticated;
revoke execute on function public.handle_user_email_change() from authenticated;
revoke execute on function public.handle_new_workspace() from authenticated;
revoke execute on function public.audit_role_permission_change() from authenticated;
revoke execute on function public.audit_workspace_update() from authenticated;
revoke execute on function public.audit_transaction_change() from authenticated;
revoke execute on function public.set_updated_at() from authenticated;
