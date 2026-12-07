-- Mettle schema. Run once in the Supabase SQL editor, or with `supabase db push`.

-- Cached CMC responses. One row per thing cached: "map", "daily:1", "quote:5426:NGN"...
-- Server only: row level security is on and no policy grants access.
create table public.cmc_cache (
  key        text primary key,
  value      jsonb not null,
  fetched_at timestamptz not null default now()
);
alter table public.cmc_cache enable row level security;

-- Finished replays of signed-in users. Written by the server after it has recomputed the
-- result from the encrypted token, so a made-up score can't be saved.
create table public.runs (
  user_id     uuid not null references auth.users (id) on delete cascade,
  id          text not null,
  token       text not null,
  summary     jsonb not null,
  finished_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index runs_by_user on public.runs (user_id, finished_at desc);
alter table public.runs enable row level security;

create policy "Read own runs" on public.runs for select to authenticated using ((select auth.uid()) = user_id);
create policy "Delete own runs" on public.runs for delete to authenticated using ((select auth.uid()) = user_id);

-- Stated explicitly so the schema doesn't depend on a project's default grants.
revoke all on public.cmc_cache, public.runs from anon, authenticated;
grant select, delete on public.runs to authenticated;
grant select, insert, update, delete on public.cmc_cache, public.runs to service_role;
