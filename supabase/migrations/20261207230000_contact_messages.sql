create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  email text not null check (char_length(btrim(email)) between 3 and 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  message text not null check (char_length(btrim(message)) between 1 and 4000)
);

alter table public.contact_messages enable row level security;
revoke all on public.contact_messages from public, anon, authenticated;
grant insert (name, email, message) on public.contact_messages to anon, authenticated;
grant select on public.contact_messages to authenticated;

create policy contact_submit on public.contact_messages
  for insert to anon, authenticated with check (true);

create policy contact_read_for_owner on public.contact_messages
  for select to authenticated
  using ((select lower(auth.jwt() ->> 'email')) = 'mcastro@thesolefulgoddess.com'
         and (select auth.jwt() ->> 'is_anonymous') is distinct from 'true');

create index contact_messages_newest on public.contact_messages (created_at desc, id);
