-- Yearly best picks from Taste. Separate from taste_stores so older app builds cannot drop them.
create table if not exists planner.taste_best (
  user_id uuid not null references auth.users(id) on delete cascade,
  year int not null check (year between 1900 and 2200),
  sticker_id text not null,
  category_winner boolean not null default false,
  overall_winner boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, year, sticker_id)
);

alter table planner.taste_best enable row level security;

drop policy if exists "taste_best_own" on planner.taste_best;
create policy "taste_best_own" on planner.taste_best
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on planner.taste_best to authenticated;
grant all on planner.taste_best to service_role;
