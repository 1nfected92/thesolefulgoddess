-- The signed-in owner can see and restore hidden services in the live dashboard.
create policy services_owner_read on public.services
for select to authenticated
using (exists (select 1 from public.owner_profiles p where p.id = (select auth.uid())));
