-- Run once in the SQL Editor of a fresh Builder Day project.
begin;
create table public.delivery_votes (
  room text not null check (room ~ '^[a-z0-9-]{1,32}$'),
  voter uuid not null,
  choice text not null check (choice in ('lift', 'pole')),
  primary key (room, voter)
);
alter table public.delivery_votes enable row level security;
revoke all on public.delivery_votes from anon, authenticated;
grant select, insert on public.delivery_votes to anon, authenticated;
create policy "Read public game votes" on public.delivery_votes
  for select to anon, authenticated using (true);
create policy "Cast a public game vote" on public.delivery_votes
  for insert to anon, authenticated with check (true);
alter publication supabase_realtime add table public.delivery_votes;
commit;
