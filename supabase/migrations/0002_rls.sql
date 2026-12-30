-- Row-level security. Principle: deny by default, then allow the narrowest thing.
-- Roles: admin (everything), freelancer (only requests assigned to them), client (only their own company).

alter table public.clients       enable row level security;
alter table public.profiles      enable row level security;
alter table public.requests      enable row level security;
alter table public.messages      enable row level security;
alter table public.message_reads enable row level security;
alter table public.assets        enable row level security;
alter table public.feedback      enable row level security;
alter table public.invites       enable row level security;
alter table public.invoices      enable row level security;
alter table public.stripe_events enable row level security;
alter table public.audit_log     enable row level security;

-- Start from nothing, then grant per table. (service_role bypasses RLS and is used only on the server.)
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;

grant select on public.profiles, public.clients, public.requests, public.messages, public.message_reads,
                public.assets, public.feedback, public.invites, public.invoices, public.audit_log to authenticated;
grant update (full_name, available, settings) on public.profiles to authenticated;
grant insert on public.clients, public.requests, public.messages, public.message_reads, public.assets, public.feedback to authenticated;
grant update (name, contact_email, brand, goals, onboarding_step, onboarding_done, plan, status) on public.clients to authenticated;
grant update (title, kind, description, priority, due_date, status, assignee_id) on public.requests to authenticated;
grant delete on public.assets to authenticated;
-- no UPDATE/DELETE on messages, feedback, audit_log, invoices, invites for anyone: they are append-only for users.

-- profiles: you see yourself; admins see everyone. Everyone else is reached through the `people` view below.
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or app_private.is_admin());
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- clients
create policy clients_select on public.clients for select to authenticated
  using (app_private.is_admin() or id = app_private.auth_client_id());
create policy clients_insert on public.clients for insert to authenticated
  with check (app_private.is_admin());
create policy clients_update on public.clients for update to authenticated
  using (app_private.is_admin() or id = app_private.auth_client_id())
  with check (app_private.is_admin() or id = app_private.auth_client_id());

-- requests
create policy requests_select on public.requests for select to authenticated
  using (app_private.is_admin() or client_id = app_private.auth_client_id() or assignee_id = auth.uid());
create policy requests_insert on public.requests for insert to authenticated
  with check (
    app_private.is_admin()
    or (app_private.auth_role() = 'client'
        and client_id = app_private.auth_client_id()
        and status = 'new' and assignee_id is null
        and app_private.client_is_paid(client_id))      -- no active subscription, no new requests
  );
create policy requests_update on public.requests for update to authenticated
  using      (app_private.is_admin() or client_id = app_private.auth_client_id() or assignee_id = auth.uid())
  with check (app_private.is_admin() or client_id = app_private.auth_client_id() or assignee_id = auth.uid());

-- messages (internal = staff only)
create policy messages_select on public.messages for select to authenticated
  using (
    app_private.is_admin()
    or (client_id = app_private.auth_client_id() and not internal)
    or (request_id is not null and app_private.assigned_to_me(request_id))
  );
create policy messages_insert on public.messages for insert to authenticated
  with check (
    author_id = auth.uid() and (
      app_private.is_admin()
      or (app_private.auth_role() = 'client' and client_id = app_private.auth_client_id() and not internal)
      or (app_private.auth_role() = 'freelancer' and internal and request_id is not null and app_private.assigned_to_me(request_id))
    )
  );

create policy reads_select on public.message_reads for select to authenticated using (user_id = auth.uid());
create policy reads_insert on public.message_reads for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.messages m where m.id = message_id));  -- RLS applies inside

-- assets
create policy assets_select on public.assets for select to authenticated
  using (app_private.is_admin() or client_id = app_private.auth_client_id()
         or (request_id is not null and app_private.assigned_to_me(request_id)));
create policy assets_insert on public.assets for insert to authenticated
  with check (
    uploaded_by = auth.uid() and (
      app_private.is_admin()
      or (app_private.auth_role() = 'client' and client_id = app_private.auth_client_id() and kind <> 'deliverable')
      or (app_private.auth_role() = 'freelancer' and kind = 'deliverable' and request_id is not null and app_private.assigned_to_me(request_id))
    )
  );
create policy assets_delete on public.assets for delete to authenticated using (app_private.is_admin());

-- feedback
create policy feedback_select on public.feedback for select to authenticated
  using (app_private.is_admin() or client_id = app_private.auth_client_id() or app_private.assigned_to_me(request_id));
create policy feedback_insert on public.feedback for insert to authenticated
  with check (author_id = auth.uid() and app_private.auth_role() = 'client' and client_id = app_private.auth_client_id());

-- invites, invoices, audit_log
create policy invites_select  on public.invites   for select to authenticated using (app_private.is_admin());
create policy invoices_select on public.invoices   for select to authenticated
  using (app_private.is_admin() or client_id = app_private.auth_client_id());
create policy audit_select    on public.audit_log  for select to authenticated using (app_private.is_admin());
-- stripe_events: RLS on and no policy and no grant = unreachable except by the service role.

-- Narrow, read-only views so staff can see names / briefs without seeing billing or emails.
create view public.people as
  select p.id, p.full_name, p.role, p.client_id
    from public.profiles p
   where (p.role in ('admin','freelancer') and app_private.auth_role() is not null)
      or (p.client_id is not null and app_private.can_see_client(p.client_id));

create view public.client_briefs as
  select c.id, c.name, c.brand, c.goals
    from public.clients c
   where app_private.can_see_client(c.id);

revoke all on public.people, public.client_briefs from anon, public;
grant select on public.people, public.client_briefs to authenticated;
