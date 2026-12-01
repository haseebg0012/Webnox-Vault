-- =====================================================================
-- Webnox Vault: Phase 3 (Auth + Security), Phase 4 (Master Admin),
-- Phase 5 (Workspaces). Run this whole file once in Supabase SQL Editor.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Shared: updated_at trigger
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- TABLES
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text check (full_name is null or char_length(full_name) <= 100),
  phone text check (phone is null or phone ~ '^\+?[0-9 ()-]{6,20}$'),
  date_of_birth date check (date_of_birth is null or date_of_birth between '1900-01-01' and current_date),
  avatar_url text,
  status text not null default 'active' check (status in ('active', 'locked', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists profiles_email_lower_key on public.profiles (lower(email));

create table if not exists public.platform_admins (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.auth_lockouts (
  email text primary key,
  failed_count int not null default 0,
  locked_until timestamptz,
  permanently_locked boolean not null default false,
  last_failed_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  description text check (description is null or char_length(description) <= 500),
  logo_url text,
  type text not null default 'team' check (type in ('personal', 'team')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  base_currency text not null default 'USD' check (base_currency in ('PKR', 'TRY', 'USD', 'EUR', 'GBP', 'USDT')),
  timezone text not null default 'UTC',
  date_format text not null default 'DD/MM/YYYY' check (date_format in ('DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD')),
  number_format text not null default '1,234.56' check (number_format in ('1,234.56', '1.234,56', '1 234,56')),
  owner_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists workspaces_owner_idx on public.workspaces (owner_id);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'finance_manager', 'member', 'viewer')),
  invited_by uuid references public.profiles(id) on delete set null,
  joined_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index if not exists workspace_members_user_idx on public.workspace_members (user_id);

create table if not exists public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null,
  role text not null check (role in ('admin', 'finance_manager', 'member', 'viewer')),
  token uuid not null unique default gen_random_uuid(),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked')),
  invited_by uuid references public.profiles(id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  created_at timestamptz not null default now()
);
create index if not exists workspace_invitations_ws_idx on public.workspace_invitations (workspace_id);
create index if not exists workspace_invitations_email_idx on public.workspace_invitations (lower(email));

create table if not exists public.workspace_creation_requests (
  id uuid primary key default gen_random_uuid(),
  requested_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  description text check (description is null or char_length(description) <= 500),
  base_currency text not null default 'USD' check (base_currency in ('PKR', 'TRY', 'USD', 'EUR', 'GBP', 'USDT')),
  reason text check (reason is null or char_length(reason) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_note text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  workspace_id uuid references public.workspaces(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ws_requests_status_idx on public.workspace_creation_requests (status, created_at desc);

create table if not exists public.permissions (
  key text primary key,
  label text not null,
  category text not null,
  sort int not null default 0
);

create table if not exists public.role_permissions (
  role text not null check (role in ('admin', 'finance_manager', 'member', 'viewer')),
  permission_key text not null references public.permissions(key) on delete cascade,
  primary key (role, permission_key)
);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  workspace_id uuid references public.workspaces(id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);
create index if not exists audit_logs_ws_idx on public.audit_logs (workspace_id, created_at desc);

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
drop trigger if exists workspaces_updated_at on public.workspaces;
create trigger workspaces_updated_at before update on public.workspaces for each row execute function public.set_updated_at();
drop trigger if exists auth_lockouts_updated_at on public.auth_lockouts;
create trigger auth_lockouts_updated_at before update on public.auth_lockouts for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- SEED: permissions and default role permissions
-- ---------------------------------------------------------------------
insert into public.permissions (key, label, category, sort) values
  ('transactions.view',   'View transactions',        'Transactions', 10),
  ('transactions.add',    'Add transactions',         'Transactions', 11),
  ('transactions.edit',   'Edit transactions',        'Transactions', 12),
  ('transactions.delete', 'Delete transactions',      'Transactions', 13),
  ('investments.view',    'View investments',         'Investments', 20),
  ('investments.manage',  'Manage investments',       'Investments', 21),
  ('budgets.manage',      'Manage budgets',           'Budgets', 30),
  ('reports.view',        'View reports',             'Reports', 40),
  ('reports.export',      'Export reports',           'Reports', 41),
  ('members.view',        'View members',             'Members', 50),
  ('members.invite',      'Invite members',           'Members', 51),
  ('members.manage',      'Manage member roles',      'Members', 52),
  ('settings.manage',     'Manage workspace settings','Workspace', 60)
on conflict (key) do update set label = excluded.label, category = excluded.category, sort = excluded.sort;

insert into public.role_permissions (role, permission_key)
select 'admin', key from public.permissions
on conflict do nothing;

insert into public.role_permissions (role, permission_key) values
  ('finance_manager', 'transactions.view'), ('finance_manager', 'transactions.add'),
  ('finance_manager', 'transactions.edit'), ('finance_manager', 'transactions.delete'),
  ('finance_manager', 'investments.view'), ('finance_manager', 'investments.manage'),
  ('finance_manager', 'budgets.manage'), ('finance_manager', 'reports.view'),
  ('finance_manager', 'reports.export'), ('finance_manager', 'members.view'),
  ('member', 'transactions.view'), ('member', 'transactions.add'),
  ('member', 'investments.view'), ('member', 'reports.view'), ('member', 'members.view'),
  ('viewer', 'transactions.view'), ('viewer', 'investments.view'),
  ('viewer', 'reports.view'), ('viewer', 'members.view')
on conflict do nothing;

-- ---------------------------------------------------------------------
-- HELPER FUNCTIONS (used by RLS)
-- ---------------------------------------------------------------------
create or replace function public.is_master_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from platform_admins where user_id = auth.uid());
$$;

create or replace function public.is_member_of(ws uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from workspace_members where workspace_id = ws and user_id = auth.uid());
$$;

create or replace function public.shares_workspace_with(other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from workspace_members a
    join workspace_members b on a.workspace_id = b.workspace_id
    where a.user_id = auth.uid() and b.user_id = other
  );
$$;

create or replace function public.workspace_role(ws uuid)
returns text language sql stable security definer set search_path = public as $$
  select role from workspace_members where workspace_id = ws and user_id = auth.uid();
$$;

create or replace function public.has_permission(ws uuid, perm text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from workspace_members m
    join workspaces w on w.id = m.workspace_id
    where m.workspace_id = ws
      and m.user_id = auth.uid()
      and w.status = 'active'
      and (
        m.role = 'owner'
        or exists (select 1 from role_permissions rp where rp.role = m.role and rp.permission_key = perm)
      )
  );
$$;

create or replace function public.my_permissions(ws uuid)
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(p.key order by p.sort), '{}')
  from permissions p
  where public.has_permission(ws, p.key);
$$;

create or replace function public.log_audit(
  p_action text, p_workspace uuid default null, p_target_type text default null,
  p_target_id text default null, p_details jsonb default '{}'::jsonb
) returns void language sql security definer set search_path = public as $$
  insert into audit_logs (actor_id, workspace_id, action, target_type, target_id, details)
  values (auth.uid(), p_workspace, p_action, p_target_type, p_target_id, coalesce(p_details, '{}'::jsonb));
$$;

-- ---------------------------------------------------------------------
-- NEW USER: profile + personal workspace
-- ---------------------------------------------------------------------
create or replace function public.setup_new_user(
  p_id uuid, p_email text, p_meta jsonb
) returns void language plpgsql security definer set search_path = public as $$
declare
  v_name text;
  v_phone text;
  v_dob date;
  v_ws uuid;
begin
  v_name := coalesce(nullif(trim(p_meta->>'full_name'), ''), split_part(p_email, '@', 1));
  v_phone := nullif(trim(p_meta->>'phone'), '');
  if v_phone is not null and v_phone !~ '^\+?[0-9 ()-]{6,20}$' then v_phone := null; end if;
  begin
    v_dob := nullif(p_meta->>'date_of_birth', '')::date;
    if v_dob < '1900-01-01' or v_dob > current_date then v_dob := null; end if;
  exception when others then v_dob := null;
  end;

  insert into profiles (id, email, full_name, phone, date_of_birth)
  values (p_id, lower(p_email), left(v_name, 100), v_phone, v_dob)
  on conflict (id) do nothing;

  if not exists (select 1 from workspaces where owner_id = p_id and type = 'personal') then
    insert into workspaces (name, type, owner_id)
    values (left(v_name, 70) || '''s Vault', 'personal', p_id)
    returning id into v_ws;
    insert into workspace_members (workspace_id, user_id, role) values (v_ws, p_id, 'owner');
  end if;
end $$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.setup_new_user(new.id, new.email, coalesce(new.raw_user_meta_data, '{}'::jsonb));
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_user_email_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email is distinct from old.email then
    update profiles set email = lower(new.email) where id = new.id;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row execute function public.handle_user_email_change();

-- Backfill users that signed up before this migration
do $$
declare r record;
begin
  for r in select id, email, raw_user_meta_data from auth.users loop
    perform public.setup_new_user(r.id, r.email, coalesce(r.raw_user_meta_data, '{}'::jsonb));
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- WORKSPACE FUNCTIONS (members)
-- ---------------------------------------------------------------------
create or replace function public.invite_member(p_workspace uuid, p_email text, p_role text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_ws workspaces%rowtype;
  v_email text := lower(trim(p_email));
  v_token uuid;
begin
  select * into v_ws from workspaces where id = p_workspace;
  if not found then raise exception 'Workspace not found'; end if;
  if v_ws.type = 'personal' then raise exception 'Personal workspaces cannot have members. Request a team workspace instead.'; end if;
  if not public.has_permission(p_workspace, 'members.invite') then raise exception 'You do not have permission to invite members'; end if;
  if p_role not in ('admin', 'finance_manager', 'member', 'viewer') then raise exception 'Invalid role'; end if;
  if p_role = 'admin' and public.workspace_role(p_workspace) <> 'owner' then raise exception 'Only the owner can invite admins'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Invalid email address'; end if;
  if exists (
    select 1 from workspace_members m join profiles p on p.id = m.user_id
    where m.workspace_id = p_workspace and lower(p.email) = v_email
  ) then raise exception 'This person is already a member'; end if;

  update workspace_invitations set status = 'revoked'
  where workspace_id = p_workspace and lower(email) = v_email and status = 'pending';

  insert into workspace_invitations (workspace_id, email, role, invited_by)
  values (p_workspace, v_email, p_role, auth.uid())
  returning token into v_token;

  perform public.log_audit('member.invited', p_workspace, 'invitation', v_email, jsonb_build_object('role', p_role));
  return v_token;
end $$;

create or replace function public.revoke_invitation(p_invitation uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_inv workspace_invitations%rowtype;
begin
  select * into v_inv from workspace_invitations where id = p_invitation;
  if not found then raise exception 'Invitation not found'; end if;
  if not public.has_permission(v_inv.workspace_id, 'members.invite') then raise exception 'Not allowed'; end if;
  update workspace_invitations set status = 'revoked' where id = p_invitation and status = 'pending';
  perform public.log_audit('member.invite_revoked', v_inv.workspace_id, 'invitation', v_inv.email, '{}'::jsonb);
end $$;

create or replace function public.get_invitation(p_token uuid)
returns table (workspace_name text, role text, email text, status text, expired boolean)
language sql stable security definer set search_path = public as $$
  select w.name, i.role, i.email, i.status, i.expires_at < now()
  from workspace_invitations i join workspaces w on w.id = i.workspace_id
  where i.token = p_token;
$$;

create or replace function public.accept_invitation(p_token uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_inv workspace_invitations%rowtype;
  v_email text := lower(coalesce(auth.jwt()->>'email', ''));
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  select * into v_inv from workspace_invitations where token = p_token for update;
  if not found or v_inv.status <> 'pending' then raise exception 'This invitation is no longer valid'; end if;
  if v_inv.expires_at < now() then raise exception 'This invitation has expired'; end if;
  if lower(v_inv.email) <> v_email then raise exception 'This invitation was sent to a different email address'; end if;
  if exists (select 1 from workspaces where id = v_inv.workspace_id and status <> 'active') then
    raise exception 'This workspace is suspended';
  end if;

  insert into workspace_members (workspace_id, user_id, role, invited_by)
  values (v_inv.workspace_id, auth.uid(), v_inv.role, v_inv.invited_by)
  on conflict (workspace_id, user_id) do nothing;

  update workspace_invitations set status = 'accepted' where id = v_inv.id;
  perform public.log_audit('member.joined', v_inv.workspace_id, 'user', auth.uid()::text, jsonb_build_object('role', v_inv.role));
  return v_inv.workspace_id;
end $$;

create or replace function public.update_member_role(p_workspace uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
declare v_target_role text;
begin
  if not public.has_permission(p_workspace, 'members.manage') then raise exception 'You do not have permission to manage members'; end if;
  if p_user = auth.uid() then raise exception 'You cannot change your own role'; end if;
  if p_role not in ('admin', 'finance_manager', 'member', 'viewer') then raise exception 'Invalid role'; end if;
  select role into v_target_role from workspace_members where workspace_id = p_workspace and user_id = p_user;
  if v_target_role is null then raise exception 'Member not found'; end if;
  if v_target_role = 'owner' then raise exception 'The owner role cannot be changed here'; end if;
  if (p_role = 'admin' or v_target_role = 'admin') and public.workspace_role(p_workspace) <> 'owner' then
    raise exception 'Only the owner can change admin roles';
  end if;
  update workspace_members set role = p_role where workspace_id = p_workspace and user_id = p_user;
  perform public.log_audit('member.role_changed', p_workspace, 'user', p_user::text, jsonb_build_object('from', v_target_role, 'to', p_role));
end $$;

create or replace function public.remove_member(p_workspace uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_target_role text;
begin
  select role into v_target_role from workspace_members where workspace_id = p_workspace and user_id = p_user;
  if v_target_role is null then raise exception 'Member not found'; end if;
  if v_target_role = 'owner' then raise exception 'The owner cannot be removed'; end if;
  if p_user <> auth.uid() then
    if not public.has_permission(p_workspace, 'members.manage') then raise exception 'You do not have permission to remove members'; end if;
    if v_target_role = 'admin' and public.workspace_role(p_workspace) <> 'owner' then raise exception 'Only the owner can remove admins'; end if;
  end if;
  delete from workspace_members where workspace_id = p_workspace and user_id = p_user;
  perform public.log_audit(case when p_user = auth.uid() then 'member.left' else 'member.removed' end, p_workspace, 'user', p_user::text, '{}'::jsonb);
end $$;

create or replace function public.transfer_ownership(p_workspace uuid, p_new_owner uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.workspace_role(p_workspace) <> 'owner' then raise exception 'Only the owner can transfer ownership'; end if;
  if exists (select 1 from workspaces where id = p_workspace and type = 'personal') then raise exception 'Personal workspaces cannot be transferred'; end if;
  if not exists (select 1 from workspace_members where workspace_id = p_workspace and user_id = p_new_owner) then
    raise exception 'The new owner must already be a member';
  end if;
  update workspace_members set role = 'admin' where workspace_id = p_workspace and user_id = auth.uid();
  update workspace_members set role = 'owner' where workspace_id = p_workspace and user_id = p_new_owner;
  update workspaces set owner_id = p_new_owner where id = p_workspace;
  perform public.log_audit('workspace.ownership_transferred', p_workspace, 'user', p_new_owner::text, '{}'::jsonb);
end $$;

-- ---------------------------------------------------------------------
-- MASTER ADMIN FUNCTIONS
-- ---------------------------------------------------------------------
create or replace function public.assert_master_admin()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_master_admin() then raise exception 'Master Admin access required'; end if;
end $$;

create or replace function public.admin_create_workspace(p_name text, p_owner_email text, p_currency text default 'USD', p_description text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_owner uuid; v_ws uuid;
begin
  perform public.assert_master_admin();
  select id into v_owner from profiles where lower(email) = lower(trim(p_owner_email));
  if v_owner is null then raise exception 'No user found with that email. They must sign up first.'; end if;
  insert into workspaces (name, description, base_currency, type, owner_id)
  values (trim(p_name), nullif(trim(p_description), ''), p_currency, 'team', v_owner)
  returning id into v_ws;
  insert into workspace_members (workspace_id, user_id, role) values (v_ws, v_owner, 'owner');
  perform public.log_audit('workspace.created', v_ws, 'workspace', v_ws::text, jsonb_build_object('name', p_name, 'owner', p_owner_email));
  return v_ws;
end $$;

create or replace function public.approve_workspace_request(p_request uuid, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_req workspace_creation_requests%rowtype; v_ws uuid;
begin
  perform public.assert_master_admin();
  select * into v_req from workspace_creation_requests where id = p_request for update;
  if not found then raise exception 'Request not found'; end if;
  if v_req.status <> 'pending' then raise exception 'This request was already reviewed'; end if;

  insert into workspaces (name, description, base_currency, type, owner_id)
  values (v_req.name, v_req.description, v_req.base_currency, 'team', v_req.requested_by)
  returning id into v_ws;
  insert into workspace_members (workspace_id, user_id, role) values (v_ws, v_req.requested_by, 'owner');

  update workspace_creation_requests
  set status = 'approved', review_note = nullif(trim(p_note), ''), reviewed_by = auth.uid(), reviewed_at = now(), workspace_id = v_ws
  where id = p_request;

  perform public.log_audit('workspace.request_approved', v_ws, 'request', p_request::text, jsonb_build_object('name', v_req.name));
  return v_ws;
end $$;

create or replace function public.reject_workspace_request(p_request uuid, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_master_admin();
  if coalesce(trim(p_note), '') = '' then raise exception 'Please give a reason'; end if;
  update workspace_creation_requests
  set status = 'rejected', review_note = trim(p_note), reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_request and status = 'pending';
  if not found then raise exception 'Request not found or already reviewed'; end if;
  perform public.log_audit('workspace.request_rejected', null, 'request', p_request::text, jsonb_build_object('note', p_note));
end $$;

create or replace function public.admin_set_workspace_status(p_workspace uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_master_admin();
  if p_status not in ('active', 'suspended') then raise exception 'Invalid status'; end if;
  update workspaces set status = p_status where id = p_workspace;
  if not found then raise exception 'Workspace not found'; end if;
  perform public.log_audit('workspace.' || case when p_status = 'active' then 'reactivated' else 'suspended' end, p_workspace, 'workspace', p_workspace::text, '{}'::jsonb);
end $$;

create or replace function public.admin_delete_workspace(p_workspace uuid, p_confirm_name text)
returns void language plpgsql security definer set search_path = public as $$
declare v_ws workspaces%rowtype;
begin
  perform public.assert_master_admin();
  select * into v_ws from workspaces where id = p_workspace;
  if not found then raise exception 'Workspace not found'; end if;
  if v_ws.name <> p_confirm_name then raise exception 'The name you typed does not match'; end if;
  if v_ws.type = 'personal' then raise exception 'Personal workspaces are removed only with the user account'; end if;
  perform public.log_audit('workspace.deleted', null, 'workspace', p_workspace::text, jsonb_build_object('name', v_ws.name, 'owner_id', v_ws.owner_id));
  delete from workspaces where id = p_workspace;
end $$;

create or replace function public.admin_set_user_status(p_user uuid, p_status text)
returns void language plpgsql security definer set search_path = public, auth as $$
declare v_email text;
begin
  perform public.assert_master_admin();
  if p_user = auth.uid() then raise exception 'You cannot change your own status'; end if;
  if p_status not in ('active', 'suspended') then raise exception 'Invalid status'; end if;
  select email into v_email from profiles where id = p_user;
  if v_email is null then raise exception 'User not found'; end if;

  if p_status = 'active' then
    update auth.users set banned_until = null where id = p_user;
    delete from auth_lockouts where email = lower(v_email);
  else
    update auth.users set banned_until = 'infinity' where id = p_user;
  end if;
  update profiles set status = p_status where id = p_user;
  perform public.log_audit('user.' || case when p_status = 'active' then 'reactivated' else 'suspended' end, null, 'user', p_user::text, jsonb_build_object('email', v_email));
end $$;

create or replace function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_master_admin();
  return jsonb_build_object(
    'users', (select count(*) from profiles),
    'users_7d', (select count(*) from profiles where created_at > now() - interval '7 days'),
    'locked_users', (select count(*) from profiles where status <> 'active'),
    'workspaces', (select count(*) from workspaces),
    'team_workspaces', (select count(*) from workspaces where type = 'team'),
    'active_workspaces', (select count(*) from workspaces where status = 'active'),
    'suspended_workspaces', (select count(*) from workspaces where status = 'suspended'),
    'pending_requests', (select count(*) from workspace_creation_requests where status = 'pending')
  );
end $$;

-- ---------------------------------------------------------------------
-- ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.platform_admins enable row level security;
alter table public.auth_lockouts enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_invitations enable row level security;
alter table public.workspace_creation_requests enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.audit_logs enable row level security;

-- Start from zero access, then grant only what is needed
revoke all on public.profiles, public.platform_admins, public.auth_lockouts, public.workspaces,
  public.workspace_members, public.workspace_invitations, public.workspace_creation_requests,
  public.permissions, public.role_permissions, public.audit_logs from anon, authenticated;

grant select on public.profiles, public.platform_admins, public.auth_lockouts, public.workspaces,
  public.workspace_members, public.workspace_invitations, public.workspace_creation_requests,
  public.permissions, public.role_permissions, public.audit_logs to authenticated;

grant update (full_name, phone, date_of_birth, avatar_url) on public.profiles to authenticated;
grant update (name, description, logo_url, base_currency, timezone, date_format, number_format) on public.workspaces to authenticated;
grant insert (name, description, base_currency, reason) on public.workspace_creation_requests to authenticated;
grant insert, delete on public.role_permissions to authenticated;

-- profiles
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_master_admin() or public.shares_workspace_with(id));
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- platform_admins
drop policy if exists platform_admins_select on public.platform_admins;
create policy platform_admins_select on public.platform_admins for select to authenticated
  using (user_id = auth.uid() or public.is_master_admin());

-- auth_lockouts (written only by the secure-login function with the service key)
drop policy if exists auth_lockouts_select on public.auth_lockouts;
create policy auth_lockouts_select on public.auth_lockouts for select to authenticated
  using (public.is_master_admin());

-- workspaces
drop policy if exists workspaces_select on public.workspaces;
create policy workspaces_select on public.workspaces for select to authenticated
  using (public.is_member_of(id) or public.is_master_admin());
drop policy if exists workspaces_update on public.workspaces;
create policy workspaces_update on public.workspaces for update to authenticated
  using (public.has_permission(id, 'settings.manage')) with check (public.has_permission(id, 'settings.manage'));

-- workspace_members
drop policy if exists members_select on public.workspace_members;
create policy members_select on public.workspace_members for select to authenticated
  using (public.is_member_of(workspace_id) or public.is_master_admin());

-- invitations
drop policy if exists invitations_select on public.workspace_invitations;
create policy invitations_select on public.workspace_invitations for select to authenticated
  using (
    public.has_permission(workspace_id, 'members.invite')
    or public.is_master_admin()
    or (status = 'pending' and lower(email) = lower(coalesce(auth.jwt()->>'email', '')))
  );

-- creation requests
drop policy if exists requests_select on public.workspace_creation_requests;
create policy requests_select on public.workspace_creation_requests for select to authenticated
  using (requested_by = auth.uid() or public.is_master_admin());
drop policy if exists requests_insert on public.workspace_creation_requests;
create policy requests_insert on public.workspace_creation_requests for insert to authenticated
  with check (
    requested_by = auth.uid()
    and status = 'pending'
    and (select count(*) from public.workspace_creation_requests r where r.requested_by = auth.uid() and r.status = 'pending') < 3
  );

-- permissions
drop policy if exists permissions_select on public.permissions;
create policy permissions_select on public.permissions for select to authenticated using (true);
drop policy if exists role_permissions_select on public.role_permissions;
create policy role_permissions_select on public.role_permissions for select to authenticated using (true);
drop policy if exists role_permissions_insert on public.role_permissions;
create policy role_permissions_insert on public.role_permissions for insert to authenticated with check (public.is_master_admin());
drop policy if exists role_permissions_delete on public.role_permissions;
create policy role_permissions_delete on public.role_permissions for delete to authenticated using (public.is_master_admin());

-- audit logs
drop policy if exists audit_select on public.audit_logs;
create policy audit_select on public.audit_logs for select to authenticated
  using (public.is_master_admin() or (workspace_id is not null and public.has_permission(workspace_id, 'settings.manage')));

-- Log permission changes made by Master Admin
create or replace function public.audit_role_permission_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_audit('permission.granted', null, 'role', new.role, jsonb_build_object('permission', new.permission_key));
    return new;
  else
    perform public.log_audit('permission.revoked', null, 'role', old.role, jsonb_build_object('permission', old.permission_key));
    return old;
  end if;
end $$;
drop trigger if exists role_permissions_audit on public.role_permissions;
create trigger role_permissions_audit after insert or delete on public.role_permissions
  for each row execute function public.audit_role_permission_change();

-- Log workspace settings changes
create or replace function public.audit_workspace_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null
     and new.status is not distinct from old.status
     and new.owner_id is not distinct from old.owner_id
     and (to_jsonb(new) - 'updated_at') <> (to_jsonb(old) - 'updated_at') then
    perform public.log_audit('workspace.settings_updated', new.id, 'workspace', new.id::text, '{}'::jsonb);
  end if;
  return new;
end $$;
drop trigger if exists workspaces_audit on public.workspaces;
create trigger workspaces_audit after update on public.workspaces
  for each row execute function public.audit_workspace_update();

-- ---------------------------------------------------------------------
-- FUNCTION ACCESS: nothing for anon, only public API for signed in users
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function public.log_audit(text, uuid, text, text, jsonb) from authenticated;
revoke execute on function public.setup_new_user(uuid, text, jsonb) from authenticated;
revoke execute on function public.handle_new_user() from authenticated;
revoke execute on function public.handle_user_email_change() from authenticated;
revoke execute on function public.audit_role_permission_change() from authenticated;
revoke execute on function public.audit_workspace_update() from authenticated;
revoke execute on function public.set_updated_at() from authenticated;

-- ---------------------------------------------------------------------
-- STORAGE: avatars and workspace logos
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp']),
  ('workspace-logos', 'workspace-logos', true, 2097152, array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
on conflict (id) do nothing;

drop policy if exists "avatars read" on storage.objects;
create policy "avatars read" on storage.objects for select using (bucket_id = 'avatars');
drop policy if exists "avatars insert own" on storage.objects;
create policy "avatars insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "avatars update own" on storage.objects;
create policy "avatars update own" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "avatars delete own" on storage.objects;
create policy "avatars delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "logos read" on storage.objects;
create policy "logos read" on storage.objects for select using (bucket_id = 'workspace-logos');
drop policy if exists "logos write" on storage.objects;
create policy "logos write" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'workspace-logos'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and public.has_permission(((storage.foldername(name))[1])::uuid, 'settings.manage')
  );
drop policy if exists "logos delete" on storage.objects;
create policy "logos delete" on storage.objects for delete to authenticated
  using (
    bucket_id = 'workspace-logos'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and public.has_permission(((storage.foldername(name))[1])::uuid, 'settings.manage')
  );
