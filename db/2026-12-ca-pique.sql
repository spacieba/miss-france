-- Ça pique (piments par tirage au sort) + notifications push
alter table public.official_results add column if not exists pique jsonb;
alter table public.scores add column if not exists pique_points integer not null default 0;
alter table public.users add column if not exists pique_out boolean not null default false;

create table if not exists public.pique_draws (
  id bigint generated always as identity primary key,
  user_id bigint not null references public.users(id) on delete cascade,
  level integer not null check (level between 1 and 20),
  status text not null default 'pending' check (status in ('pending', 'success', 'fail')),
  points integer not null default 0,
  drawn_at timestamptz not null default now(),
  resolved_at timestamptz
);
-- Un seul tirage en attente à la fois (deux requêtes simultanées ne peuvent pas tirer deux personnes)
create unique index if not exists pique_draws_one_pending on public.pique_draws ((true)) where status = 'pending';
create index if not exists pique_draws_user on public.pique_draws (user_id);

create table if not exists public.push_subs (
  endpoint text primary key,
  user_id bigint not null references public.users(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subs_user on public.push_subs (user_id);

alter table public.pique_draws enable row level security;
alter table public.push_subs enable row level security;
grant select, insert, update, delete on public.pique_draws, public.push_subs to miss_app;

-- Minuteurs (extensions pg_cron et pg_net) : tirage de « Ça pique » chaque minute, compte à rebours à 9 h (8 h UTC en hiver).
-- Remplacer l'adresse si le domaine de production change.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('ca-pique-tick', '* * * * *',
  $$select net.http_get(url := 'https://miss-france-nine.vercel.app/api/pique/tick', timeout_milliseconds := 12000)$$);
select cron.schedule('compte-a-rebours-matin', '0 8 * * *',
  $$select net.http_get(url := 'https://miss-france-nine.vercel.app/api/push/daily', timeout_milliseconds := 14000)$$);
