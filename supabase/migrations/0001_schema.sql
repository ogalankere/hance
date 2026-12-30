-- hance portal: schema, helper functions, guards, audit.
-- Run order: 0001 -> 0002 -> 0003. Safe to read top to bottom.

create schema if not exists app_private;           -- helpers; NOT exposed through the API
grant usage on schema app_private to authenticated, service_role;

-- ───────────────────────── tables ─────────────────────────

create table public.clients (
  id                     uuid primary key default gen_random_uuid(),
  name                   text not null check (char_length(name) between 1 and 120),
  contact_email          text check (contact_email is null or char_length(contact_email) <= 254),
  plan                   text not null default 'starter' check (plan in ('starter','growth','scale')),
  status                 text not null default 'invited' check (status in ('invited','onboarding','active','paused','cancelled')),
  onboarding_step        int  not null default 0 check (onboarding_step between 0 and 10),
  onboarding_done        boolean not null default false,
  brand                  jsonb not null default '{}'::jsonb check (pg_column_size(brand) < 20000),
  goals                  jsonb not null default '{}'::jsonb check (pg_column_size(goals) < 20000),
  -- billing fields: written ONLY by the Stripe webhook (service role), never by a user session
  stripe_customer_id     text unique,
  stripe_subscription_id text unique,
  subscription_status    text,
  current_period_end     timestamptz,
  created_at             timestamptz not null default now()
);

create table public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  full_name  text not null default '' check (char_length(full_name) <= 120),
  -- a brand-new account is a 'client' with NO client_id, which can see nothing until an invite is accepted
  role       text not null default 'client' check (role in ('admin','freelancer','client')),
  client_id  uuid references public.clients(id) on delete set null,
  available  boolean not null default true,
  settings   jsonb not null default '{}'::jsonb check (pg_column_size(settings) < 10000),
  created_at timestamptz not null default now(),
  constraint staff_have_no_client check (role = 'client' or client_id is null)
);
create index on public.profiles(client_id);

create table public.requests (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 200),
  kind        text not null default 'static_ad' check (kind in ('static_ad','video_ad','landing_page','email','brand','other')),
  description text not null default '' check (char_length(description) <= 5000),
  status      text not null default 'new' check (status in ('new','in_progress','qa','review','done')),
  priority    text not null default 'normal' check (priority in ('low','normal','high')),
  due_date    date,
  assignee_id uuid references public.profiles(id) on delete set null,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on public.requests(client_id);
create index on public.requests(assignee_id);
create index on public.requests(due_date);

create table public.messages (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid not null references public.clients(id) on delete cascade,
  request_id uuid references public.requests(id) on delete cascade,
  author_id  uuid references public.profiles(id) on delete set null,
  body       text not null check (char_length(body) between 1 and 4000),
  internal   boolean not null default false,   -- internal = staff-only, never shown to the client
  created_at timestamptz not null default now()
);
create index on public.messages(client_id, created_at desc);
create index on public.messages(request_id);

create table public.message_reads (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  read_at    timestamptz not null default now(),
  primary key (message_id, user_id)
);

create table public.assets (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients(id) on delete cascade,
  request_id  uuid references public.requests(id) on delete set null,
  name        text not null check (char_length(name) between 1 and 255),
  path        text not null unique,
  mime        text,
  size_bytes  bigint not null default 0 check (size_bytes between 0 and 52428800),
  kind        text not null default 'upload' check (kind in ('brand','upload','deliverable')),
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  -- storage path must live inside the client's own folder: <client_id>/...
  constraint path_in_client_folder check (path like client_id::text || '/%' and path not like '%..%')
);
create index on public.assets(client_id);
create index on public.assets(request_id);

create table public.feedback (
  id         uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests(id) on delete cascade,
  client_id  uuid not null references public.clients(id) on delete cascade,
  author_id  uuid references public.profiles(id) on delete set null,
  rating     int not null check (rating between 1 and 5),
  body       text not null default '' check (char_length(body) <= 2000),
  created_at timestamptz not null default now(),
  unique (request_id, author_id)
);

create table public.invites (
  id          uuid primary key default gen_random_uuid(),
  email       text not null,
  role        text not null check (role in ('client','freelancer')),
  client_id   uuid references public.clients(id) on delete cascade,
  token_hash  text not null unique,            -- sha256 of the token; the raw token is never stored
  expires_at  timestamptz not null,
  accepted_at timestamptz,
  accepted_by uuid references public.profiles(id) on delete set null,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  constraint invite_shape check ((role = 'client' and client_id is not null) or (role = 'freelancer' and client_id is null))
);

create table public.invoices (          -- mirror of Stripe invoices, written by the webhook only
  id                 text primary key,
  client_id          uuid not null references public.clients(id) on delete cascade,
  amount_due         int not null default 0,
  amount_paid        int not null default 0,
  currency           text not null default 'usd',
  status             text,
  hosted_invoice_url text,
  created_at         timestamptz not null default now()
);
create index on public.invoices(client_id);

create table public.stripe_events (     -- idempotency: each Stripe event is processed once
  id          text primary key,
  type        text not null,
  received_at timestamptz not null default now()
);

create table public.audit_log (         -- append-only record of who changed what (names of columns, never contents)
  id           bigint generated always as identity primary key,
  at           timestamptz not null default now(),
  actor        uuid,
  actor_role   text,
  action       text not null,
  table_name   text not null,
  row_id       text,
  changed_cols text[]
);
create index on public.audit_log(at desc);

-- ───────────────────────── helpers (SECURITY DEFINER, fixed search_path) ─────────────────────────
-- Role and client come from the profiles table, NOT from the JWT. user_metadata in a JWT is user-editable;
-- the profiles table can only be changed by an admin through the RPCs below.

create function app_private.auth_role() returns text
language sql stable security definer set search_path = public as
$$ select role from public.profiles where id = auth.uid() $$;

create function app_private.auth_client_id() returns uuid
language sql stable security definer set search_path = public as
$$ select client_id from public.profiles where id = auth.uid() $$;

create function app_private.is_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false) $$;

create function app_private.assigned_to_me(rid uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.requests where id = rid and assignee_id = auth.uid()) $$;

create function app_private.works_on_client(cid uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.requests where client_id = cid and assignee_id = auth.uid()) $$;

create function app_private.can_see_client(cid uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select app_private.is_admin()
       or cid = app_private.auth_client_id()
       or app_private.works_on_client(cid) $$;

create function app_private.client_is_paid(cid uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce((select subscription_status in ('active','trialing') from public.clients where id = cid), false) $$;

create function app_private.is_staff_profile(uid uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.profiles where id = uid and role in ('freelancer','admin')) $$;

-- ───────────────────────── new-user trigger ─────────────────────────

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, lower(new.email), left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────────────────── guard triggers (SECURITY INVOKER on purpose:
-- current_user is the caller's database role, so they bind user sessions
-- and let the service role / definer RPCs through) ─────────────────────────

create function app_private.touch_updated_at() returns trigger language plpgsql as
$$ begin new.updated_at := now(); return new; end $$;
create trigger requests_touch before update on public.requests
  for each row execute function app_private.touch_updated_at();

create function app_private.guard_profile() returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated','anon') then
    if new.id is distinct from old.id or new.email is distinct from old.email
       or new.role is distinct from old.role or new.client_id is distinct from old.client_id then
      raise exception 'role, client and email can only be changed by an admin' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function app_private.guard_profile();

create function app_private.guard_client() returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated','anon') then
    if tg_op = 'INSERT' then
      if new.stripe_customer_id is not null or new.stripe_subscription_id is not null
         or new.subscription_status is not null or new.current_period_end is not null then
        raise exception 'billing fields are managed by Stripe' using errcode = '42501';
      end if;
    else
      if new.stripe_customer_id is distinct from old.stripe_customer_id
         or new.stripe_subscription_id is distinct from old.stripe_subscription_id
         or new.subscription_status is distinct from old.subscription_status
         or new.current_period_end is distinct from old.current_period_end then
        raise exception 'billing fields are managed by Stripe' using errcode = '42501';
      end if;
      if (new.plan is distinct from old.plan or new.status is distinct from old.status)
         and app_private.auth_role() is distinct from 'admin' then
        raise exception 'plan and status are managed by hance' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger clients_guard before insert or update on public.clients
  for each row execute function app_private.guard_client();

create function app_private.guard_request() returns trigger language plpgsql as $$
declare me text;
begin
  if tg_op = 'INSERT' then
    if current_user in ('authenticated','anon') then new.created_by := auth.uid(); end if;
    if new.assignee_id is not null and not app_private.is_staff_profile(new.assignee_id) then
      raise exception 'assignee must be a freelancer or admin' using errcode = '23514';
    end if;
    return new;
  end if;

  -- UPDATE: these never change, for anyone
  if new.id is distinct from old.id or new.client_id is distinct from old.client_id
     or new.created_at is distinct from old.created_at or new.created_by is distinct from old.created_by then
    raise exception 'immutable column' using errcode = '42501';
  end if;
  if new.assignee_id is distinct from old.assignee_id and new.assignee_id is not null
     and not app_private.is_staff_profile(new.assignee_id) then
    raise exception 'assignee must be a freelancer or admin' using errcode = '23514';
  end if;
  if current_user not in ('authenticated','anon') then return new; end if;

  me := app_private.auth_role();
  if me = 'admin' then return new; end if;

  if me = 'freelancer' then
    if (new.title, new.kind, new.description, new.priority, new.due_date, new.assignee_id)
       is distinct from (old.title, old.kind, old.description, old.priority, old.due_date, old.assignee_id) then
      raise exception 'freelancers can only change the status' using errcode = '42501';
    end if;
    if old.status = 'done' or new.status not in ('in_progress','qa','review') then
      raise exception 'freelancers can move work to in_progress, qa or review' using errcode = '42501';
    end if;
    return new;
  end if;

  if me = 'client' then
    if (new.title, new.kind, new.description, new.priority, new.due_date, new.assignee_id)
       is distinct from (old.title, old.kind, old.description, old.priority, old.due_date, old.assignee_id) then
      raise exception 'clients can only approve or request changes' using errcode = '42501';
    end if;
    if not (old.status = 'review' and new.status in ('done','in_progress')) then
      raise exception 'clients can approve or request changes on work in review' using errcode = '42501';
    end if;
    return new;
  end if;

  raise exception 'not allowed' using errcode = '42501';
end $$;
create trigger requests_guard before insert or update on public.requests
  for each row execute function app_private.guard_request();

-- A message / asset / feedback row may only point at a request of the SAME client (cross-tenant integrity).
create function app_private.same_client_as_request() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.request_id is not null
     and (select client_id from public.requests where id = new.request_id) is distinct from new.client_id then
    raise exception 'request belongs to a different client' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger messages_same_client before insert or update on public.messages
  for each row execute function app_private.same_client_as_request();
create trigger assets_same_client before insert or update on public.assets
  for each row execute function app_private.same_client_as_request();
create trigger feedback_same_client before insert or update on public.feedback
  for each row execute function app_private.same_client_as_request();

-- ───────────────────────── audit ─────────────────────────

create function app_private.audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare cols text[] := '{}'; rid text;
begin
  rid := case when tg_op = 'DELETE' then to_jsonb(old) ->> 'id' else to_jsonb(new) ->> 'id' end;
  if tg_op = 'UPDATE' then
    select coalesce(array_agg(n.key order by n.key), '{}') into cols
      from jsonb_each(to_jsonb(new)) n join jsonb_each(to_jsonb(old)) o on o.key = n.key
     where n.value is distinct from o.value;
    if cols = '{}' then return new; end if;
  end if;
  insert into public.audit_log(actor, actor_role, action, table_name, row_id, changed_cols)
  values (auth.uid(), app_private.auth_role(), tg_op, tg_table_name, rid, nullif(cols, '{}'));
  return null;
end $$;

create trigger audit_clients  after insert or update or delete on public.clients  for each row execute function app_private.audit();
create trigger audit_requests after insert or update or delete on public.requests for each row execute function app_private.audit();
create trigger audit_profiles after update or delete          on public.profiles for each row execute function app_private.audit();
create trigger audit_invites  after insert or update or delete on public.invites  for each row execute function app_private.audit();
create trigger audit_assets   after insert or delete          on public.assets   for each row execute function app_private.audit();

-- ───────────────────────── RPCs (the only way to change roles or accept invites) ─────────────────────────

create function public.create_invite(p_email text, p_role text, p_client_id uuid default null) returns text
language plpgsql security definer set search_path = public as $$
declare tok text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not app_private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into public.invites(email, role, client_id, token_hash, expires_at, created_by)
  values (lower(trim(p_email)), p_role, p_client_id,
          encode(sha256(convert_to(tok, 'utf8')), 'hex'), now() + interval '7 days', auth.uid());
  return tok;        -- shown to the admin once; only its hash is kept
end $$;

create function public.accept_invite(p_token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare inv public.invites; me public.profiles;
begin
  if auth.uid() is null then raise exception 'invalid invite' using errcode = '42501'; end if;
  select * into me from public.profiles where id = auth.uid();
  select * into inv from public.invites
   where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'utf8')), 'hex')
     and accepted_at is null and expires_at > now()
   for update;
  -- one generic error for every failure so the endpoint can't be used to probe tokens
  if inv.id is null or me.id is null or lower(inv.email) <> lower(me.email)
     or me.role = 'admin' or (me.client_id is not null and me.client_id is distinct from inv.client_id) then
    raise exception 'invalid invite' using errcode = '42501';
  end if;
  update public.profiles set role = inv.role, client_id = inv.client_id where id = me.id;
  update public.invites set accepted_at = now(), accepted_by = me.id where id = inv.id;
  if inv.role = 'client' then
    update public.clients set status = 'onboarding' where id = inv.client_id and status = 'invited';
  end if;
  return inv.client_id;
end $$;

create function public.admin_set_role(p_user uuid, p_role text, p_client_id uuid default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not app_private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'you cannot change your own role' using errcode = '42501'; end if;
  update public.profiles
     set role = p_role, client_id = case when p_role = 'client' then p_client_id else null end
   where id = p_user;
end $$;

revoke execute on function public.create_invite(text,text,uuid), public.accept_invite(text), public.admin_set_role(uuid,text,uuid) from public, anon;
grant  execute on function public.create_invite(text,text,uuid), public.accept_invite(text), public.admin_set_role(uuid,text,uuid) to authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on all functions in schema app_private from public, anon;
grant  execute on all functions in schema app_private to authenticated, service_role;
