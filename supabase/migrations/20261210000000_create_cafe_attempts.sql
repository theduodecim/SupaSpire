create table public.cafe_attempts (
  player_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contract_id text not null default 'cafe-connect' check (contract_id = 'cafe-connect'),
  revision integer not null check (revision >= 0),
  snapshot jsonb not null,
  primary key (player_id, contract_id),
  check (
    jsonb_typeof(snapshot) = 'object'
    and octet_length(snapshot::text) <= 65536
    and coalesce(snapshot #> '{contract,revision}' = to_jsonb(revision), false)
  )
);

alter table public.cafe_attempts enable row level security;

revoke all on table public.cafe_attempts from public, anon, authenticated;
grant select, insert, update on table public.cafe_attempts to authenticated;

create policy "Players read their own attempts"
  on public.cafe_attempts for select to authenticated
  using ((select auth.uid()) = player_id);

create policy "Players create their own attempts"
  on public.cafe_attempts for insert to authenticated
  with check ((select auth.uid()) = player_id);

create policy "Players update their own attempts"
  on public.cafe_attempts for update to authenticated
  using ((select auth.uid()) = player_id)
  with check ((select auth.uid()) = player_id);
