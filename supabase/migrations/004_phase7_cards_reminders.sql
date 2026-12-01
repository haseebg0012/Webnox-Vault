-- =====================================================================
-- Webnox Vault: Phase 7 (Cards and Payment Reminders)
-- Run once in Supabase SQL Editor after 003_phase6_financial_core.sql.
--
-- Cards store ONLY a nickname, bank name and the last 4 digits.
-- Never a full card number, expiry date or CVV. The bank name and the
-- last 4 digits are encrypted in the database (pgcrypto) and are only
-- readable through list_cards(), which checks workspace permission.
-- =====================================================================

create extension if not exists pgcrypto;
set search_path = public, extensions;

-- ---------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------
insert into public.permissions (key, label, category, sort) values
  ('cards.view',        'View cards',             'Cards', 70),
  ('cards.manage',      'Manage cards',           'Cards', 71),
  ('reminders.view',    'View payment reminders', 'Reminders', 80),
  ('reminders.manage',  'Manage payment reminders','Reminders', 81)
on conflict (key) do update set label = excluded.label, category = excluded.category, sort = excluded.sort;

insert into public.role_permissions (role, permission_key) values
  ('admin', 'cards.view'), ('admin', 'cards.manage'), ('admin', 'reminders.view'), ('admin', 'reminders.manage'),
  ('finance_manager', 'cards.view'), ('finance_manager', 'cards.manage'),
  ('finance_manager', 'reminders.view'), ('finance_manager', 'reminders.manage'),
  ('member', 'reminders.view'), ('member', 'reminders.manage'),
  ('viewer', 'reminders.view')
on conflict do nothing;

-- ---------------------------------------------------------------------
-- Encryption key (private schema, no access for API roles)
-- ---------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.app_secrets (
  name text primary key,
  value text not null
);
revoke all on private.app_secrets from public, anon, authenticated;

insert into private.app_secrets (name, value)
values ('card_key', encode(gen_random_bytes(32), 'hex'))
on conflict (name) do nothing;

create or replace function private.card_encrypt(p_text text)
returns bytea language sql security definer set search_path = public, extensions as $$
  select pgp_sym_encrypt(p_text, (select value from private.app_secrets where name = 'card_key'));
$$;

create or replace function private.card_decrypt(p_data bytea)
returns text language sql security definer set search_path = public, extensions as $$
  select pgp_sym_decrypt(p_data, (select value from private.app_secrets where name = 'card_key'));
$$;
revoke all on function private.card_encrypt(text), private.card_decrypt(bytea) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Cards
-- ---------------------------------------------------------------------
create table if not exists public.payment_cards (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 40),
  bank_enc bytea not null,
  last4_enc bytea not null,
  card_type text not null default 'debit' check (card_type in ('debit', 'credit', 'prepaid')),
  network text check (network is null or network in ('visa', 'mastercard', 'unionpay', 'amex', 'other')),
  account_id uuid references public.accounts(id) on delete set null,
  is_archived boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cards_ws_idx on public.payment_cards (workspace_id);

-- Manual history of payments made with a card (online or in person)
create table if not exists public.card_payments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  card_id uuid not null references public.payment_cards(id) on delete cascade,
  merchant text not null check (char_length(merchant) between 1 and 80),
  amount numeric(24, 8) not null check (amount > 0),
  currency text not null references public.currencies(code),
  paid_on date not null default current_date,
  is_online boolean not null default true,
  note text check (note is null or char_length(note) <= 300),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists card_payments_ws_idx on public.card_payments (workspace_id, paid_on desc);
create index if not exists card_payments_card_idx on public.card_payments (card_id);

create or replace function public.validate_card_payment()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_ws uuid;
begin
  select workspace_id into v_ws from payment_cards where id = new.card_id;
  if v_ws is null then raise exception 'Card not found'; end if;
  new.workspace_id := v_ws;
  new.created_by := coalesce(auth.uid(), new.created_by);
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Payment reminders
-- ---------------------------------------------------------------------
create table if not exists public.payment_reminders (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  amount numeric(24, 8) check (amount is null or amount > 0),
  currency text not null references public.currencies(code),
  due_date date not null,
  repeat_every text not null default 'none' check (repeat_every in ('none', 'weekly', 'monthly', 'yearly')),
  remind_days_before int not null default 3 check (remind_days_before between 0 and 60),
  card_id uuid references public.payment_cards(id) on delete set null,
  notes text check (notes is null or char_length(notes) <= 500),
  status text not null default 'active' check (status in ('active', 'done', 'archived')),
  last_paid_on date,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists reminders_ws_idx on public.payment_reminders (workspace_id, status, due_date);

create or replace function public.validate_reminder()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.card_id is not null and not exists (
    select 1 from payment_cards where id = new.card_id and workspace_id = new.workspace_id
  ) then
    raise exception 'That card does not belong to this workspace';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------
drop trigger if exists cards_protect on public.payment_cards;
create trigger cards_protect before insert or update on public.payment_cards for each row execute function public.protect_owned_row();
drop trigger if exists card_payments_validate on public.card_payments;
create trigger card_payments_validate before insert on public.card_payments for each row execute function public.validate_card_payment();
drop trigger if exists reminders_protect on public.payment_reminders;
create trigger reminders_protect before insert or update on public.payment_reminders for each row execute function public.protect_owned_row();
drop trigger if exists reminders_validate on public.payment_reminders;
create trigger reminders_validate before insert or update on public.payment_reminders for each row execute function public.validate_reminder();

-- ---------------------------------------------------------------------
-- Card functions (the only way to read or write encrypted card fields)
-- ---------------------------------------------------------------------
create or replace function public.list_cards(p_workspace uuid)
returns table (
  id uuid, nickname text, bank text, last4 text, card_type text, network text,
  account_id uuid, is_archived boolean, created_at timestamptz
) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_permission(p_workspace, 'cards.view') then
    raise exception 'You do not have permission to view cards';
  end if;
  return query
    select c.id, c.nickname, private.card_decrypt(c.bank_enc), private.card_decrypt(c.last4_enc),
           c.card_type, c.network, c.account_id, c.is_archived, c.created_at
    from payment_cards c
    where c.workspace_id = p_workspace
    order by c.is_archived, c.created_at;
end $$;

create or replace function public.save_card(
  p_workspace uuid, p_id uuid, p_nickname text, p_bank text, p_last4 text,
  p_card_type text, p_network text, p_account uuid
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.has_permission(p_workspace, 'cards.manage') then
    raise exception 'You do not have permission to manage cards';
  end if;
  p_nickname := btrim(coalesce(p_nickname, ''));
  p_bank := btrim(coalesce(p_bank, ''));
  p_last4 := btrim(coalesce(p_last4, ''));
  if char_length(p_nickname) not between 1 and 40 then raise exception 'Give the card a short nickname'; end if;
  if char_length(p_bank) not between 1 and 60 then raise exception 'Enter the bank name'; end if;
  if p_last4 !~ '^[0-9]{4}$' then raise exception 'Enter exactly the last 4 digits. Never enter the full card number'; end if;
  if p_nickname ~ '[0-9]{8,}' or p_bank ~ '[0-9]{8,}' then raise exception 'Do not put a card number in the name or bank field'; end if;
  if p_account is not null and not exists (select 1 from accounts where id = p_account and workspace_id = p_workspace) then
    raise exception 'That account does not belong to this workspace';
  end if;

  if p_id is null then
    insert into payment_cards (workspace_id, nickname, bank_enc, last4_enc, card_type, network, account_id)
    values (p_workspace, p_nickname, private.card_encrypt(p_bank), private.card_encrypt(p_last4),
            coalesce(p_card_type, 'debit'), nullif(p_network, ''), p_account)
    returning id into v_id;
    perform public.log_audit('card.created', p_workspace, 'card', v_id::text, jsonb_build_object('nickname', p_nickname));
  else
    update payment_cards set nickname = p_nickname, bank_enc = private.card_encrypt(p_bank),
      last4_enc = private.card_encrypt(p_last4), card_type = coalesce(p_card_type, 'debit'),
      network = nullif(p_network, ''), account_id = p_account
    where id = p_id and workspace_id = p_workspace
    returning id into v_id;
    if v_id is null then raise exception 'Card not found'; end if;
    perform public.log_audit('card.updated', p_workspace, 'card', v_id::text, jsonb_build_object('nickname', p_nickname));
  end if;
  return v_id;
end $$;

create or replace function public.set_card_archived(p_id uuid, p_archived boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_ws uuid;
begin
  select workspace_id into v_ws from payment_cards where id = p_id;
  if v_ws is null or not public.has_permission(v_ws, 'cards.manage') then raise exception 'Not allowed'; end if;
  update payment_cards set is_archived = p_archived where id = p_id;
  perform public.log_audit(case when p_archived then 'card.archived' else 'card.restored' end, v_ws, 'card', p_id::text, '{}');
end $$;

create or replace function public.delete_card(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_ws uuid;
begin
  select workspace_id into v_ws from payment_cards where id = p_id;
  if v_ws is null or not public.has_permission(v_ws, 'cards.manage') then raise exception 'Not allowed'; end if;
  delete from payment_cards where id = p_id;
  perform public.log_audit('card.deleted', v_ws, 'card', p_id::text, '{}');
end $$;

-- ---------------------------------------------------------------------
-- Reminder function: mark as paid (moves repeating reminders forward)
-- ---------------------------------------------------------------------
create or replace function public.mark_reminder_paid(p_id uuid, p_paid_on date default current_date)
returns void language plpgsql security definer set search_path = public as $$
declare r payment_reminders;
begin
  select * into r from payment_reminders where id = p_id;
  if r.id is null or not public.has_permission(r.workspace_id, 'reminders.manage') then raise exception 'Not allowed'; end if;
  if r.status <> 'active' then raise exception 'This reminder is not active'; end if;
  if r.repeat_every = 'none' then
    update payment_reminders set status = 'done', last_paid_on = p_paid_on where id = p_id;
  else
    update payment_reminders set
      last_paid_on = p_paid_on,
      due_date = (r.due_date + case r.repeat_every
        when 'weekly' then interval '7 days'
        when 'monthly' then interval '1 month'
        else interval '1 year' end)::date
    where id = p_id;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------
alter table public.payment_cards enable row level security;
alter table public.card_payments enable row level security;
alter table public.payment_reminders enable row level security;

-- Cards are never read or written directly: only through the functions above
revoke all on public.payment_cards, public.card_payments, public.payment_reminders from anon, authenticated;

grant select, insert, delete on public.card_payments to authenticated;
grant select, insert, delete on public.payment_reminders to authenticated;
grant update (title, amount, currency, due_date, repeat_every, remind_days_before, card_id, notes, status)
  on public.payment_reminders to authenticated;

drop policy if exists card_payments_select on public.card_payments;
create policy card_payments_select on public.card_payments for select to authenticated using (public.has_permission(workspace_id, 'cards.view'));
drop policy if exists card_payments_insert on public.card_payments;
create policy card_payments_insert on public.card_payments for insert to authenticated
  with check (public.has_permission(workspace_id, 'cards.manage'));  -- workspace_id is set from the card by the validate trigger
drop policy if exists card_payments_delete on public.card_payments;
create policy card_payments_delete on public.card_payments for delete to authenticated using (public.has_permission(workspace_id, 'cards.manage'));

drop policy if exists reminders_select on public.payment_reminders;
create policy reminders_select on public.payment_reminders for select to authenticated using (public.has_permission(workspace_id, 'reminders.view'));
drop policy if exists reminders_insert on public.payment_reminders;
create policy reminders_insert on public.payment_reminders for insert to authenticated with check (public.has_permission(workspace_id, 'reminders.manage'));
drop policy if exists reminders_update on public.payment_reminders;
create policy reminders_update on public.payment_reminders for update to authenticated
  using (public.has_permission(workspace_id, 'reminders.manage')) with check (public.has_permission(workspace_id, 'reminders.manage'));
drop policy if exists reminders_delete on public.payment_reminders;
create policy reminders_delete on public.payment_reminders for delete to authenticated using (public.has_permission(workspace_id, 'reminders.manage'));

-- Function access: signed in users only (each function checks permission itself)
revoke execute on function public.list_cards(uuid), public.save_card(uuid, uuid, text, text, text, text, text, uuid),
  public.set_card_archived(uuid, boolean), public.delete_card(uuid), public.mark_reminder_paid(uuid, date),
  public.validate_card_payment(), public.validate_reminder() from public, anon;
grant execute on function public.list_cards(uuid), public.save_card(uuid, uuid, text, text, text, text, text, uuid),
  public.set_card_archived(uuid, boolean), public.delete_card(uuid), public.mark_reminder_paid(uuid, date) to authenticated;
