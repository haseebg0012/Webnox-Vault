-- =====================================================================
-- Webnox Vault: Phase 8 (Jobs and Earnings)
-- Run once in Supabase SQL Editor after 004_phase7_cards_reminders.sql.
-- Hourly jobs, shifts (with automatic hours and earnings), and a
-- "mark as paid" step that records ONE income transaction for the
-- selected shifts. Amounts are computed in the database with numeric
-- math, never floats.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------
insert into public.permissions (key, label, category, sort) values
  ('jobs.view',   'View jobs and earnings',   'Jobs', 90),
  ('jobs.manage', 'Manage jobs and shifts',   'Jobs', 91)
on conflict (key) do update set label = excluded.label, category = excluded.category, sort = excluded.sort;

insert into public.role_permissions (role, permission_key) values
  ('admin', 'jobs.view'), ('admin', 'jobs.manage'),
  ('finance_manager', 'jobs.view'), ('finance_manager', 'jobs.manage')
on conflict do nothing;

-- ---------------------------------------------------------------------
-- Jobs
-- ---------------------------------------------------------------------
create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  employer text check (employer is null or char_length(employer) <= 80),
  hourly_rate numeric(24, 8) not null check (hourly_rate > 0),
  currency text not null references public.currencies(code),
  account_id uuid references public.accounts(id) on delete set null,
  color text not null default '#4f46e5' check (color ~ '^#[0-9a-fA-F]{6}$'),
  notes text check (notes is null or char_length(notes) <= 500),
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists jobs_ws_idx on public.jobs (workspace_id);

-- Currency of a job cannot change once it has shifts (earnings would no longer match)
create or replace function public.guard_job_currency()
returns trigger language plpgsql as $$
begin
  if new.currency <> old.currency and exists (select 1 from public.shifts where job_id = old.id) then
    raise exception 'The currency of a job with shifts cannot be changed';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Shifts
-- ---------------------------------------------------------------------
create table if not exists public.shifts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  worked_on date not null,
  start_time time,
  end_time time,
  break_minutes int not null default 0 check (break_minutes between 0 and 720),
  minutes int check (minutes is null or minutes between 1 and 1440),
  hourly_rate numeric(24, 8) check (hourly_rate is null or hourly_rate > 0),
  earned numeric(24, 8) not null default 0,
  note text check (note is null or char_length(note) <= 200),
  transaction_id uuid references public.transactions(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists shifts_ws_idx on public.shifts (workspace_id, worked_on desc);
create index if not exists shifts_job_idx on public.shifts (job_id);
create index if not exists shifts_tx_idx on public.shifts (transaction_id);

-- Works out minutes worked and earnings. Overnight shifts (end before start) are supported.
create or replace function public.compute_shift()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  j jobs%rowtype;
  v_span int;
  v_dec int;
begin
  select * into j from jobs where id = new.job_id;
  if not found then raise exception 'Job not found'; end if;
  new.workspace_id := j.workspace_id;

  if tg_op = 'UPDATE' then
    if old.transaction_id is not null and new.transaction_id is not distinct from old.transaction_id then
      raise exception 'This shift is already paid. Delete the income transaction first to change it';
    end if;
    new.job_id := old.job_id;
  else
    new.created_by := coalesce(auth.uid(), new.created_by);
  end if;

  if new.start_time is not null and new.end_time is not null then
    v_span := (extract(epoch from (new.end_time - new.start_time)) / 60)::int;
    if v_span <= 0 then v_span := v_span + 1440; end if;
    new.minutes := v_span - new.break_minutes;
    if new.minutes <= 0 then raise exception 'The break is longer than the shift'; end if;
  elsif new.start_time is not null or new.end_time is not null then
    raise exception 'Enter both a start and an end time, or enter the hours worked instead';
  elsif new.minutes is null then
    raise exception 'Enter the hours worked or the start and end time';
  end if;

  new.hourly_rate := coalesce(new.hourly_rate, j.hourly_rate);
  select decimals into v_dec from currencies where code = j.currency;
  new.earned := round(new.minutes * new.hourly_rate / 60, coalesce(v_dec, 2));
  if new.earned <= 0 then raise exception 'These hours earn nothing at this rate'; end if;
  new.updated_at := now();
  return new;
end $$;

-- A deleted income transaction releases its shifts so they can be paid again
create or replace function public.release_shifts_on_tx_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    update shifts set transaction_id = null where transaction_id = new.id;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------
drop trigger if exists jobs_protect on public.jobs;
create trigger jobs_protect before insert or update on public.jobs for each row execute function public.protect_owned_row();
drop trigger if exists jobs_currency_guard on public.jobs;
create trigger jobs_currency_guard before update on public.jobs for each row execute function public.guard_job_currency();
drop trigger if exists shifts_compute on public.shifts;
create trigger shifts_compute before insert or update on public.shifts for each row execute function public.compute_shift();
drop trigger if exists tx_release_shifts on public.transactions;
create trigger tx_release_shifts after update of deleted_at on public.transactions for each row execute function public.release_shifts_on_tx_delete();

-- ---------------------------------------------------------------------
-- Mark shifts as paid: one income transaction for the selected shifts
-- ---------------------------------------------------------------------
create or replace function public.pay_shifts(p_job uuid, p_shift_ids uuid[], p_account uuid, p_paid_on date default current_date)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  j jobs%rowtype;
  a accounts%rowtype;
  v_count int;
  v_total numeric;
  v_cat uuid;
  v_tx uuid;
begin
  select * into j from jobs where id = p_job;
  if not found then raise exception 'Job not found'; end if;
  if not public.has_permission(j.workspace_id, 'jobs.manage') then raise exception 'You do not have permission to manage jobs'; end if;
  if not public.has_permission(j.workspace_id, 'transactions.add') then raise exception 'You do not have permission to add transactions'; end if;
  if p_shift_ids is null or cardinality(p_shift_ids) = 0 then raise exception 'Select at least one shift'; end if;

  select * into a from accounts where id = p_account and workspace_id = j.workspace_id;
  if not found then raise exception 'Choose an account from this workspace'; end if;
  if a.currency <> j.currency then raise exception 'This job pays in %, so choose an account in %', j.currency, j.currency; end if;

  select count(*), coalesce(sum(earned), 0) into v_count, v_total
  from shifts where id = any(p_shift_ids) and job_id = p_job and transaction_id is null;
  if v_count <> cardinality(p_shift_ids) then raise exception 'Some selected shifts are missing or already paid'; end if;

  select id into v_cat from transaction_categories
  where workspace_id = j.workspace_id and kind = 'income' and name = 'Hourly wages' and not is_archived limit 1;

  insert into transactions (workspace_id, type, account_id, amount, category_id, occurred_at, description, source)
  values (j.workspace_id, 'income', p_account, v_total, v_cat, (p_paid_on::timestamp + interval '12 hours') at time zone 'UTC',
          left('Wages: ' || j.name || ' (' || v_count || case when v_count = 1 then ' shift)' else ' shifts)' end, 140), 'system')
  returning id into v_tx;

  update shifts set transaction_id = v_tx where id = any(p_shift_ids);
  perform public.log_audit('shifts.paid', j.workspace_id, 'job', p_job::text,
    jsonb_build_object('shifts', v_count, 'amount', v_total, 'currency', j.currency, 'transaction_id', v_tx));
  return v_tx;
end $$;

-- ---------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------
alter table public.jobs enable row level security;
alter table public.shifts enable row level security;
revoke all on public.jobs, public.shifts from anon, authenticated;

grant select, insert, update, delete on public.jobs to authenticated;
grant select, insert, delete on public.shifts to authenticated;
grant update (worked_on, start_time, end_time, break_minutes, minutes, hourly_rate, note) on public.shifts to authenticated;

drop policy if exists jobs_select on public.jobs;
create policy jobs_select on public.jobs for select to authenticated using (public.has_permission(workspace_id, 'jobs.view'));
drop policy if exists jobs_insert on public.jobs;
create policy jobs_insert on public.jobs for insert to authenticated with check (public.has_permission(workspace_id, 'jobs.manage'));
drop policy if exists jobs_update on public.jobs;
create policy jobs_update on public.jobs for update to authenticated using (public.has_permission(workspace_id, 'jobs.manage')) with check (public.has_permission(workspace_id, 'jobs.manage'));
drop policy if exists jobs_delete on public.jobs;
create policy jobs_delete on public.jobs for delete to authenticated using (public.has_permission(workspace_id, 'jobs.manage'));

-- workspace_id on shifts is set from the job by the compute trigger before these checks run
drop policy if exists shifts_select on public.shifts;
create policy shifts_select on public.shifts for select to authenticated using (public.has_permission(workspace_id, 'jobs.view'));
drop policy if exists shifts_insert on public.shifts;
create policy shifts_insert on public.shifts for insert to authenticated with check (public.has_permission(workspace_id, 'jobs.manage') and transaction_id is null);
drop policy if exists shifts_update on public.shifts;
create policy shifts_update on public.shifts for update to authenticated using (public.has_permission(workspace_id, 'jobs.manage')) with check (public.has_permission(workspace_id, 'jobs.manage'));
drop policy if exists shifts_delete on public.shifts;
create policy shifts_delete on public.shifts for delete to authenticated using (public.has_permission(workspace_id, 'jobs.manage') and transaction_id is null);

revoke execute on function public.pay_shifts(uuid, uuid[], uuid, date), public.compute_shift(),
  public.release_shifts_on_tx_delete() from public, anon;
grant execute on function public.pay_shifts(uuid, uuid[], uuid, date) to authenticated;
