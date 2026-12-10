-- Adds 12-second rounds to an existing project that already ran the first setup.sql.
-- The server owns the deadline and the outcome: votes are only accepted while a round is open,
-- and close_round() writes the result once, so a refresh or a late vote can't rewrite the ending.
begin;

create table if not exists public.delivery_rounds (
  room text not null check (room ~ '^[a-z0-9-]{1,32}$'),
  round_no int not null check (round_no > 0),
  ends_at timestamptz not null,
  outcome text check (outcome in ('lift', 'pole', 'tie', 'empty')),
  lift_votes int,
  pole_votes int,
  primary key (room, round_no)
);
alter table public.delivery_rounds enable row level security;
revoke all on public.delivery_rounds from anon, authenticated;
grant select on public.delivery_rounds to anon, authenticated;
drop policy if exists "Read public rounds" on public.delivery_rounds;
create policy "Read public rounds" on public.delivery_rounds for select to anon, authenticated using (true);

alter table public.delivery_votes add column if not exists round_no int not null default 0;
alter table public.delivery_votes drop constraint if exists delivery_votes_pkey;
alter table public.delivery_votes add primary key (room, round_no, voter);

-- A vote is accepted only for a round that exists, is still open, and hasn't hit its deadline.
drop policy if exists "Cast a public game vote" on public.delivery_votes;
create policy "Cast a public game vote" on public.delivery_votes
  for insert to anon, authenticated with check (
    exists (
      select 1 from public.delivery_rounds r
      where r.room = delivery_votes.room and r.round_no = delivery_votes.round_no
        and r.outcome is null and r.ends_at > now()
    )
  );

-- Closes a round once its deadline has passed. Safe to call from every screen at once.
create or replace function public.close_round(p_room text, p_round int)
returns public.delivery_rounds
language plpgsql security definer set search_path = public as $$
declare
  r public.delivery_rounds;
  l int;
  p int;
begin
  select * into r from public.delivery_rounds where room = p_room and round_no = p_round for update;
  if not found or r.outcome is not null or r.ends_at > now() then
    return r;
  end if;
  select count(*) filter (where choice = 'lift'), count(*) filter (where choice = 'pole')
    into l, p from public.delivery_votes where room = p_room and round_no = p_round;
  update public.delivery_rounds
    set lift_votes = l, pole_votes = p,
        outcome = case when l + p = 0 then 'empty' when l = p then 'tie' when l > p then 'lift' else 'pole' end
    where room = p_room and round_no = p_round
    returning * into r;
  return r;
end $$;

-- Starts the next round, or returns the one already running. Pressing Start on two screens yields one round.
create or replace function public.start_round(p_room text)
returns public.delivery_rounds
language plpgsql security definer set search_path = public as $$
declare
  r public.delivery_rounds;
begin
  if p_room !~ '^[a-z0-9-]{1,32}$' then
    raise exception 'bad room';
  end if;
  perform pg_advisory_xact_lock(hashtext('santa-round:' || p_room));
  select * into r from public.delivery_rounds where room = p_room order by round_no desc limit 1;
  if found and r.outcome is null then
    if r.ends_at > now() then
      return r;
    end if;
    perform public.close_round(p_room, r.round_no);
  end if;
  insert into public.delivery_rounds (room, round_no, ends_at)
    values (p_room, coalesce(r.round_no, 0) + 1, now() + interval '12 seconds')
    returning * into r;
  return r;
end $$;

revoke all on function public.close_round(text, int) from public;
revoke all on function public.start_round(text) from public;
grant execute on function public.close_round(text, int) to anon, authenticated;
grant execute on function public.start_round(text) to anon, authenticated;

do $$ begin
  alter publication supabase_realtime add table public.delivery_rounds;
exception when duplicate_object then null;
end $$;

commit;
