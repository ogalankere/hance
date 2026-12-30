-- Waiting list for the public landing site.
-- The website talks to Supabase with the PUBLIC key, so everything here is built on the assumption that anyone on the
-- internet can call it. What the public can do: add one row (4 fields). What the public cannot do: read, change or
-- delete anything, including their own row. Only admins can read the list.

create table public.waitlist (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(trim(name)) between 1 and 120),
  email      text not null check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  store_url  text check (store_url is null or char_length(store_url) <= 300),
  interest   text check (interest is null or interest in ('ad_creative','landing_pages','brand_refresh','all')),
  created_at timestamptz not null default now()
);
-- one row per email address, ignoring upper/lower case
create unique index waitlist_email_key on public.waitlist (lower(email));

create function app_private.waitlist_clean() returns trigger language plpgsql as $$
begin
  new.email := lower(trim(new.email));
  new.name  := trim(new.name);
  new.store_url := nullif(trim(coalesce(new.store_url, '')), '');
  return new;
end $$;
create trigger waitlist_clean before insert on public.waitlist
  for each row execute function app_private.waitlist_clean();

alter table public.waitlist enable row level security;

revoke all on public.waitlist from anon, authenticated;
-- INSERT is limited to these four columns, so nobody can choose their own id or created_at.
grant insert (name, email, store_url, interest) on public.waitlist to anon, authenticated;
grant select on public.waitlist to authenticated;           -- rows are still filtered by the policy below

create policy waitlist_insert on public.waitlist for insert to anon, authenticated with check (true);
create policy waitlist_admin_read on public.waitlist for select to authenticated using (app_private.is_admin());
-- no update or delete policy and no grant: the list can only be changed from the Supabase dashboard / service role.
